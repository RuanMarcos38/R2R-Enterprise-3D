import { createHash, timingSafeEqual } from 'node:crypto';

const streams = [
  { source: 'mt5', market: 'B3', environment: 'R2R_TRADING_MT5_B3_TOKEN' },
  { source: 'profit', market: 'B3', environment: 'R2R_TRADING_PROFIT_B3_TOKEN' },
  { source: 'mt5', market: 'FOREX', environment: 'R2R_TRADING_MT5_FOREX_TOKEN' },
];
const heartbeatMs = 60_000;
const priceMaxAgeMs = 5 * 60_000;
const maxClockSkewMs = 15_000;
const prices = ['last', 'bid', 'ask'];

function digest(value) {
  return createHash('sha256').update(value).digest();
}

export function createTradingCollector(environment = process.env, clock = Date.now) {
  const snapshots = new Map();

  function ingest(req, res) {
    const { source, market, collectedAt, quotes } = req.body ?? {};
    const stream = streams.find(entry => entry.source === source && entry.market === market);
    const secret = stream ? environment[stream.environment] : undefined;
    const supplied = /^Bearer ([\x21-\x7E]{32,256})$/.exec(req.get('authorization') || '')?.[1];
    if (typeof secret !== 'string' || secret.length < 32 || !supplied ||
        !timingSafeEqual(digest(secret), digest(supplied))) {
      return res.status(401).json({ error: 'Coletor n�o autorizado' });
    }

    const now = clock();
    const observedAt = Date.parse(collectedAt);
    if (!Number.isFinite(observedAt) || observedAt > now + maxClockSkewMs ||
        now - observedAt > heartbeatMs || !Array.isArray(quotes) || quotes.length > 40) {
      return res.status(422).json({ error: 'Hor�rio ou lote de cota��es inv�lido' });
    }

    const normalized = [];
    const seen = new Set();
    for (const item of quotes) {
      const { symbol, marketAt } = item ?? {};
      const timestamp = Date.parse(marketAt);
      if (typeof symbol !== 'string' || !/^[A-Z0-9._@-]{3,16}$/.test(symbol) ||
          seen.has(symbol) || !Number.isFinite(timestamp) || timestamp > observedAt + maxClockSkewMs) {
        return res.status(422).json({ error: 'Ativo ou hor�rio de mercado inv�lido' });
      }

      const values = Object.fromEntries(prices.filter(key => item[key] !== undefined)
        .map(key => [key, item[key]]));
      const valuesList = Object.values(values);
      if (!valuesList.length || valuesList.some(value => !Number.isFinite(value) || value <= 0)) {
        return res.status(422).json({ error: 'Pre�o inv�lido' });
      }
      seen.add(symbol);
      normalized.push({ symbol, marketAt: new Date(timestamp).toISOString(), ...values });
    }

    const previous = snapshots.get(stream);
    if (previous && previous.observedAt >= observedAt) {
      return res.status(409).json({ error: 'Snapshot j� recebido ou fora de ordem' });
    }
    snapshots.set(stream, { observedAt, receivedAt: now, quotes: normalized });
    return res.status(202).json({ accepted: normalized.length });
  }

  function overview() {
    const now = clock();
    return streams.map(({ source, market, environment: variable }, index) => {
      const snapshot = snapshots.get(streams[index]);
      const connected = Boolean(snapshot && now - snapshot.receivedAt < heartbeatMs);
      return {
        source, market, connected,
        configured: Boolean(environment[variable]?.length >= 32),
        receivedAt: snapshot ? new Date(snapshot.receivedAt).toISOString() : null,
        quotes: (snapshot?.quotes || []).map(item => ({
          ...item, fresh: connected && now - Date.parse(item.marketAt) < priceMaxAgeMs,
        })),
      };
    });
  }

  return { ingest, overview };
}

export const tradingCollector = createTradingCollector();

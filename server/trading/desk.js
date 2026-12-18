import express from 'express';
import crypto from 'node:crypto';
import {tradingCollector} from './collector.js';

export const TRADING_COMPANY='Mesa de Trading B3 & Forex';
export const TRADING_TEAM=[
 ['Analista Quantitativo B3','B3','Análise de indicadores'],
 ['Analista Macro e Risco B3','B3','Análise de contexto e risco'],
 ['Operador Simulado B3 A','B3','Execução simulada de ações'],
 ['Operador Simulado B3 B','B3','Execução simulada de índices'],
 ['Operador Simulado B3 C','B3','Gestão de ordens simuladas'],
 ['Analista Técnico Forex','FOREX','Análise de preços e volatilidade'],
 ['Analista Macro Forex','FOREX','Análise de pares e indicadores'],
 ['Operador Simulado Forex A','FOREX','Execução simulada de moedas'],
 ['Operador Simulado Forex B','FOREX','Execução simulada de risco'],
 ['Operador Simulado Forex C','FOREX','Gestão de ordens simuladas']
].map(([name,market,role],i)=>({id:25+i,name,company:TRADING_COMPANY,market,role,team:(i%5)<2?'analysis':'operations'}));

const VALID_MARKETS=['B3','FOREX'];
const FRESH_MS=5*60*1000;
const CASH_LIMIT={B3:10000,FOREX:10000};
const MAX_ORDERS=250;
function localParts(timeZone,now){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(now);
 return Object.fromEntries(parts.map(x=>[x.type,x.value]));
}
export function tradingSessions(now=new Date()){
 const sp=localParts('America/Sao_Paulo',now),ny=localParts('America/New_York',now);
 const spMinute=Number(sp.hour)%24*60+Number(sp.minute);
 const nyMinute=Number(ny.hour)%24*60+Number(ny.minute);
 const b3=['Mon','Tue','Wed','Thu','Fri'].includes(sp.weekday)&&spMinute>=600&&spMinute<1075;
 const forex=!(ny.weekday==='Sat'||(ny.weekday==='Sun'&&nyMinute<17*60)||(ny.weekday==='Fri'&&nyMinute>=17*60));
 return {
 B3:{market:'B3',windowOpen:b3,clock:'America/Sao_Paulo',note:'Janela indicativa para ações: dias úteis, 10h–17h55. Não considera feriados, leilões ou mudanças oficiais.'},
 FOREX:{market:'FOREX',windowOpen:forex,clock:'America/New_York',note:'Janela indicativa: domingo 17h até sexta 17h em Nova York (24 horas por dia, 5 dias/semana). Consultar horários da corretora.'}
 };
}
function validSymbol(market,symbol){
 if(typeof symbol!=='string')return false;
 return market==='B3'?/^[A-Z0-9]{4,12}$/.test(symbol):/^[A-Z]{6}$/.test(symbol);
}
export function makeQuote(data,now=Date.now()){
 const {market,source}=data??{};
 const symbol=typeof data?.symbol==='string'?data.symbol.trim().toUpperCase():'';
 const bid=data?.bid,ask=data?.ask;
 if(!VALID_MARKETS.includes(market)||!validSymbol(market,symbol))throw Error('Mercado ou ticker inválido.');
 if(typeof source!=='string'||source.trim().length<3||source.length>120)throw Error('Informe a fonte manual e identificável.');
 if(typeof bid!=='number'||typeof ask!=='number'||!Number.isFinite(bid)||!Number.isFinite(ask)||bid<=0||ask<bid||ask/bid>1.05)throw Error('Bid/ask inválidos ou spread maior que 5%.');
 return {market,symbol,bid,ask,mid:(bid+ask)/2,source:source.trim(),sourceType:'manual-unverified',capturedAt:new Date(now).toISOString()};
}
function average(a){return a.reduce((sum,n)=>sum+n,0)/a.length;}
function rounded(n){return Number(n.toFixed(6));}
export function marketMetrics(quotes,now=Date.now()){
 const list=[...(quotes||[])].sort((a,b)=>Date.parse(a.capturedAt)-Date.parse(b.capturedAt));
 if(!list.length)return {count:0,status:'sem-cotacao',message:'Nenhuma cotação recebida. Não há métricas calculáveis.'};
 const last=list.at(-1),prices=list.map(q=>q.mid).filter(Number.isFinite);
 const price=prices.at(-1),ageMs=now-Date.parse(last.capturedAt);
 const last5=prices.slice(-5),last20=prices.slice(-20);
 const changes=prices.slice(1).map((p,i)=>(p/prices[i]-1)*100);
 const last20Changes=changes.slice(-20);
 const volatility=last20Changes.length>=2?Math.sqrt(average(last20Changes.map(v=>(v-average(last20Changes))**2))):null;
 return {
 count:list.length,symbol:last.symbol,market:last.market,source:last.source,sourceType:'manual-unverified',
 lastAt:last.capturedAt,ageSeconds:Math.max(0,Math.floor(ageMs/1000)),
 status:ageMs<=FRESH_MS&&ageMs>=0?'manual-recente':'desatualizada',
 bid:last.bid,ask:last.ask,mid:rounded(price),spreadBps:rounded((last.ask-last.bid)/price*10000),
 sma5:last5.length===5?rounded(average(last5)):null,
 sma20:last20.length===20?rounded(average(last20)):null,
 changePct:prices.length>=2?rounded((price/prices.at(-2)-1)*100):null,
 volatilityPct:volatility===null?null:rounded(volatility),
 message:'Métricas calculadas apenas das cotações manuais recebidas; sem validação por provedor de mercado e sem sinal de compra/venda.'
 };
}

let financialCache=null,financialRequest=null;
export function normalizeFinancialSnapshot(raw,now=Date.now()){
 const at=Date.parse(raw?.asOf);
 if(!Number.isFinite(at)||at>now+5000||now-at>60000||!Array.isArray(raw?.traders))throw Error('Snapshot ausente ou desatualizado');
 const seen=new Set();
 const traders=raw.traders.map(r=>{
  const agent=TRADING_TEAM.find(a=>a.id===r.agentId&&a.team==='operations');
  if(!agent||seen.has(r.agentId)||!['BRL','USD'].includes(r.currency)||typeof r.broker!=='string'||!r.broker.trim()||r.broker.length>100||!['turnover','exposure','realized','unrealized'].every(k=>typeof r[k]==='number'&&Number.isFinite(r[k])&&Math.abs(r[k])<=1e12)||r.turnover<0||r.exposure<0)throw Error('Registro financeiro inválido');
  seen.add(r.agentId);
  return {agentId:r.agentId,market:agent.market,currency:r.currency,broker:r.broker,turnover:r.turnover,exposure:r.exposure,realized:r.realized,unrealized:r.unrealized,pnl:r.realized+r.unrealized};
 });
 const totals=['BRL','USD'].map(currency=>{
  const rows=traders.filter(r=>r.currency===currency);
  return {currency,count:rows.length,...Object.fromEntries(['turnover','exposure','realized','unrealized','pnl'].map(k=>[k,rows.length?rows.reduce((s,r)=>s+r[k],0):null])),positive:rows.length?rows.reduce((s,r)=>s+Math.max(0,r.pnl),0):null,negative:rows.length?rows.reduce((s,r)=>s+Math.min(0,r.pnl),0):null};
 });
 return {status:'received',asOf:new Date(at).toISOString(),traders,totals,coverage:traders.length,source:'Adaptador externo configurado; origem declarada pelo integrador'};
}
async function financialOverview(){
 const address=process.env.TRADING_READONLY_SNAPSHOT_URL,token=process.env.TRADING_READONLY_TOKEN;
 const unavailable=status=>({status,traders:[],totals:[],coverage:0,asOf:null});
 if(!address||!token)return unavailable('disconnected');
 if(financialCache&&Date.now()-financialCache.time<3000)return financialCache.data;
 if(financialRequest)return financialRequest;
 financialRequest=(async()=>{
  let data;
  try{
   const url=new URL(address);
   if(url.protocol!=='https:'||url.username||url.password)throw Error('HTTPS obrigatório');
   const response=await fetch(url,{headers:{authorization:'Bearer '+token,accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(2500)});
   if(!response.ok)throw Error('Fonte indisponível');
   data=normalizeFinancialSnapshot(await response.json());
  }catch{data=unavailable('unavailable');}
  financialCache={time:Date.now(),data};return data;
 })();
 try{return await financialRequest;}finally{financialRequest=null;}
}

export function installTradingRoutes(app,{store,save,log}){
 const router=express.Router();
 function desk(){if(!store.trading||typeof store.trading!=='object')store.trading={quotes:[],paperOrders:[],paperEnabled:false};return store.trading;}
 function ensureArrays(){const d=desk();if(!Array.isArray(d.quotes))d.quotes=[];if(!Array.isArray(d.paperOrders))d.paperOrders=[];return d;}
 router.get('/overview',async(_req,res)=>{
  const d=ensureArrays(),groups=new Map();
  for(const q of d.quotes){const key=q.market+':'+q.symbol;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(q);}
  const metrics=[...groups.values()].map(items=>marketMetrics(items));
  const brokerFeeds = tradingCollector.overview();
  res.json({
    financial: await financialOverview(), team: TRADING_TEAM, sessions: tradingSessions(),
    metrics, paperEnabled: d.paperEnabled === true, paperOrders: d.paperOrders.slice(0,50),
    cashLimits: CASH_LIMIT, liveTrading: false, brokerFeeds,
    brokerConnected: brokerFeeds.some(feed => feed.connected),
    quoteSource: 'Observações manuais e dados identificados da corretora',
    updatedAt: new Date().toISOString(),
  });
 });
 router.post('/quotes',(req,res)=>{
  let quote;try{quote=makeQuote(req.body)}catch(error){return res.status(400).json({error:error.message});}
  const d=ensureArrays();quote.id=crypto.randomUUID();d.quotes.unshift(quote);d.quotes=d.quotes.slice(0,500);
  log('trading_quote','Cotação manual registrada: '+quote.market+' '+quote.symbol+' ('+quote.source+')');
  return res.status(201).json({quote,notice:'Cotação fornecida pelo usuário; não validada em mercado real.'});
 });
 router.post('/paper/toggle',(req,res)=>{
  if(typeof req.body?.enabled!=='boolean'||req.body.confirm!==true)return res.status(400).json({error:'Confirmação explícita obrigatória.'});
  const d=ensureArrays();d.paperEnabled=req.body.enabled;log('paper_mode','Modo de simulação '+(d.paperEnabled?'ativado':'desativado'));
  return res.json({paperEnabled:d.paperEnabled,liveTrading:false});
 });
 router.post('/paper/orders',(req,res)=>{
  const d=ensureArrays();
  if(!d.paperEnabled)return res.status(403).json({error:'Simulação está desativada.'});
  const {market,agentId,side,quantity}=req.body??{};
  const symbol=typeof req.body?.symbol==='string'?req.body.symbol.trim().toUpperCase():'';
  const agent=TRADING_TEAM.find(a=>a.id===agentId&&a.market===market&&a.team==='operations');
  if(!agent||!validSymbol(market,symbol)||!['BUY','SELL'].includes(side)||typeof quantity!=='number'||!Number.isFinite(quantity)||quantity<=0||quantity>100000)
   return res.status(400).json({error:'Operador, símbolo, lado ou quantidade inválidos.'});
  const quote=d.quotes.find(q=>q.market===market&&q.symbol===symbol);
  if(!quote||Date.now()-Date.parse(quote.capturedAt)>FRESH_MS)return res.status(409).json({error:'É necessária uma cotação manual recente (até 5 minutos).'});
  const fillPrice=side==='BUY'?quote.ask:quote.bid;
  const notional=fillPrice*quantity;
  if(!Number.isFinite(notional)||notional>CASH_LIMIT[market])return res.status(422).json({error:'Valor nocional excede o limite do simulador: '+CASH_LIMIT[market]+' unidades da moeda de cotação.'});
  const order={id:crypto.randomUUID(),market,symbol,agentId,side,quantity,fillPrice,notional,mode:'paper',sourceQuoteId:quote.id,sourceType:'manual-unverified',status:'simulated-fill',createdAt:new Date().toISOString()};
  d.paperOrders.unshift(order);d.paperOrders=d.paperOrders.slice(0,MAX_ORDERS);
  log('paper_order','Ordem simulada '+side+' '+market+' '+symbol+'; nenhuma corretora foi acionada.');
  res.status(201).json({order,notice:'Ordem exclusivamente simulada, sem execução financeira real.'});
 });
 router.post('/orders',(_req,res)=>res.status(403).json({error:'Negociação com dinheiro real desativada. Nenhum conector de corretora está instalado.'}));
 app.use('/api/trading',router);
}
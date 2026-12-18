"""Read market quotes from the already logged-in Windows terminals."""

import argparse
from contextlib import ExitStack
import ctypes as c
from ctypes import wintypes as w
from datetime import datetime, timedelta, timezone
import json
import math
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request


DEFAULT_SYMBOLS = {
    ('mt5', 'B3'): ('PETR4', 'VALE3', 'ITUB4', 'WIN@', 'WDO@'),
    ('mt5', 'FOREX'): ('EURUSD', 'GBPUSD', 'USDJPY'),
    ('profit', 'B3'): ('PETR4', 'VALE3', 'ITUB4', 'WINFUT', 'WDOFUT'),
}


def iso(when):
    return when.astimezone(timezone.utc).isoformat(timespec='milliseconds')


def quote(symbol, when, last=None, bid=None, ask=None):
    prices = {name: float(value) for name, value in
              [('last', last), ('bid', bid), ('ask', ask)]
              if value is not None and math.isfinite(value) and value > 0}
    if prices:
        return {'symbol': symbol, 'marketAt': iso(when), **prices}
    return None


def read_mt5(terminal, symbols):
    import MetaTrader5 as mt5

    if not mt5.initialize(terminal, timeout=8000):
        raise RuntimeError(f'MT5 indispon�vel ({mt5.last_error()[0]})')
    try:
        info = mt5.terminal_info()
        if not info or not info.connected:
            raise RuntimeError('MT5 est� desconectado da corretora')
        for name in symbols:
            symbol = mt5.symbol_info(name)
            if symbol is None:
                continue
            if not symbol.visible and not mt5.symbol_select(name, True):
                continue
            tick = mt5.symbol_info_tick(name)
            if tick and tick.time:
                item = quote(name, datetime.fromtimestamp(tick.time, timezone.utc),
                             last=tick.last, bid=tick.bid, ask=tick.ask)
                if item:
                    yield item
    finally:
        mt5.shutdown()


def read_profit(symbols):
    """Read only the DDE items exported by Profit's profitchart/cot service."""
    from zoneinfo import ZoneInfo

    user32 = c.WinDLL('user32', use_last_error=True)
    handle_t = c.c_void_p
    callback_t = c.WINFUNCTYPE(handle_t, w.UINT, w.UINT, handle_t, handle_t,
                              handle_t, handle_t, c.c_size_t, c.c_size_t)
    callback = callback_t(lambda *args: None)

    def api(name, result, *args):
        fn = getattr(user32, name)
        fn.restype, fn.argtypes = result, args
        return fn

    init = api('DdeInitializeA', w.UINT, c.POINTER(w.DWORD), callback_t, w.DWORD, w.DWORD)
    uninit = api('DdeUninitialize', w.BOOL, w.DWORD)
    new_string = api('DdeCreateStringHandleA', handle_t, w.DWORD, c.c_char_p, c.c_int)
    free_string = api('DdeFreeStringHandle', w.BOOL, w.DWORD, handle_t)
    connect = api('DdeConnect', handle_t, w.DWORD, handle_t, handle_t, handle_t)
    disconnect = api('DdeDisconnect', w.BOOL, handle_t)
    last_error = api('DdeGetLastError', w.UINT, w.DWORD)
    request = api('DdeClientTransaction', handle_t, handle_t, w.DWORD, handle_t,
                  handle_t, w.UINT, w.UINT, w.DWORD, c.POINTER(w.DWORD))
    get_data = api('DdeGetData', w.DWORD, handle_t, handle_t, w.DWORD, w.DWORD)
    free_data = api('DdeFreeDataHandle', w.BOOL, handle_t)
    instance = w.DWORD()
    result = init(c.byref(instance), callback, 0x10, 0)
    if result:
        raise RuntimeError(f'N�o foi poss�vel inicializar o DDE ({result})')

    with ExitStack() as stack:
        stack.callback(uninit, instance)

        def string_handle(value):
            value_handle = new_string(instance, value.encode('ascii'), 1004)
            if not value_handle:
                raise RuntimeError('N�o foi poss�vel preparar a consulta DDE')
            return value_handle

        service, topic = string_handle('profitchart'), string_handle('cot')
        stack.callback(free_string, instance, service)
        stack.callback(free_string, instance, topic)
        conversation = connect(instance, service, topic, None)
        if not conversation:
            raise RuntimeError(f'Profit DDE indispon�vel ({last_error(instance)})')
        stack.callback(disconnect, conversation)

        def item(symbol, field):
            item_handle = string_handle(f'{symbol}.{field}')
            try:
                data = request(None, 0, conversation, item_handle, 1, 0x20B0, 1000, None)
                if not data:
                    return ''
                try:
                    size = get_data(data, None, 0, 0)
                    if not 0 < size <= 256:
                        return ''
                    buffer = c.create_string_buffer(size)
                    get_data(data, buffer, size, 0)
                    return buffer.value.decode('mbcs').strip()
                finally:
                    free_data(data)
            finally:
                free_string(instance, item_handle)

        def price(symbol, field):
            raw = item(symbol, field)
            if not re.fullmatch(r'[0-9.,]+', raw):
                return None
            return float(raw.replace('.', '').replace(',', '.') if ',' in raw else raw)

        try:
            sao_paulo = ZoneInfo('America/Sao_Paulo')
        except KeyError:
            # Bras�lia no longer observes daylight saving. Never apply this to historical backfill.
            sao_paulo = timezone(timedelta(hours=-3))

        for symbol in symbols:
            date, clock = item(symbol, 'DAT'), item(symbol, 'HOR')
            try:
                when = datetime.strptime(f'{date} {clock}', '%d/%m/%Y %H:%M:%S').replace(tzinfo=sao_paulo)
            except ValueError:
                continue
            value = quote(symbol, when, last=price(symbol, 'ULT'),
                          bid=price(symbol, 'OCP'), ask=price(symbol, 'OVD'))
            if value:
                yield value


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


def publish(endpoint, token, payload):
    request = urllib.request.Request(endpoint, method='POST', headers={
        'Authorization': f'Bearer {token}', 'Content-Type': 'application/json',
    }, data=json.dumps(payload, allow_nan=False).encode())
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=8) as response:
        output = json.loads(response.read(8192))
        if output.get('accepted') != len(payload['quotes']):
            raise RuntimeError('O servidor n�o confirmou o lote')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', choices=['mt5', 'profit'], required=True)
    parser.add_argument('--market', choices=['B3', 'FOREX'], default='B3')
    parser.add_argument('--symbols', nargs='+')
    parser.add_argument('--terminal', default=r'C:\Program Files\Genial Investimentos MetaTrader 5\terminal64.exe')
    parser.add_argument('--probe', action='store_true', help='Read and print one sample locally')
    args = parser.parse_args()
    symbols = args.symbols or DEFAULT_SYMBOLS.get((args.source, args.market))
    if not symbols or args.source == 'profit' and args.market != 'B3':
        parser.error('Esta configura��o do Profit l� apenas ativos B3')
    if len(symbols) > 40 or any(not re.fullmatch(r'[A-Z0-9._@-]{3,16}', s) for s in symbols):
        parser.error('Informe at� 40 s�mbolos nativos v�lidos')

    endpoint = os.environ.get('R2R_TRADING_ENDPOINT', '')
    token = os.environ.get(f'R2R_TRADING_{args.source.upper()}_{args.market}_TOKEN', '')
    url = urllib.parse.urlsplit(endpoint)
    if not args.probe and (url.scheme != 'https' or not url.hostname or url.username
                           or url.password or url.query or url.fragment
                           or url.path != '/api/trading/collector' or len(token) < 32):
        parser.error('Configure a URL HTTPS da ponte R2R e o token da fonte')

    while True:
        try:
            reader = read_mt5(args.terminal, symbols) if args.source == 'mt5' else read_profit(symbols)
            payload = {'source': args.source, 'market': args.market,
                       'quotes': list(reader), 'collectedAt': iso(datetime.now(timezone.utc))}
            if args.probe:
                print(json.dumps(payload, ensure_ascii=False, allow_nan=False))
                return 0 if payload['quotes'] else 2
            publish(endpoint, token, payload)
        except (RuntimeError, OSError, urllib.error.URLError, ValueError, ImportError) as error:
            message = f'HTTP {error.code}' if isinstance(error, urllib.error.HTTPError) else str(error)
            print(f'{args.source}/{args.market}: {message}', flush=True)
            if args.probe:
                return 1
        time.sleep(10)


if __name__ == '__main__':
    raise SystemExit(main())

export function tradingPage(){
 return `<div class="page hidden" id="tradingPage">
 <section class="panel trading-banner">
  <div><div class="eyebrow">5º PAVIMENTO · MESA DE MERCADOS</div><h2>Day Trade · B3 e Forex</h2><p class="note">10 especialistas digitais: 5 B3 e 5 Forex · 2 analistas e 3 operadores de simulação em cada mercado. Análises com dados identificados; nenhuma ordem é enviada a corretoras.</p></div>
  <div class="trading-paper-status"><strong id="paperModeLabel">Simulação desativada</strong><button id="togglePaper" class="refresh" type="button">Ativar paper trading</button><small>DINHEIRO REAL: BLOQUEADO</small></div>
 </section>
 <section class="panel" id="financialMacro"></section>
 <div id="marketSessions" class="market-sessions"></div>
 <div class="tasksgrid trading-layout">
  <section class="panel">
   <div class="eyebrow">COTAÇÃO · FONTE MANUAL</div><h2>Registrar dados de mercado</h2>
   <p class="note">Preços precisam ser informados com fonte identificada. Não existe feed de cotações em tempo real configurado. Dados manuais não são verificados.</p>
   <form id="quoteForm">
    <label for="quoteMarket">Mercado</label><select id="quoteMarket"><option value="B3">B3</option><option value="FOREX">Forex</option></select>
    <label for="quoteSymbol">Ativo / par</label><input id="quoteSymbol" value="PETR4" maxlength="12" required placeholder="PETR4 / EURUSD">
    <label for="quoteBid">Bid / compra</label><input id="quoteBid" type="number" step="any" min="0.000001" required placeholder="Informe o preço observado">
    <label for="quoteAsk">Ask / venda</label><input id="quoteAsk" type="number" step="any" min="0.000001" required placeholder="Informe o preço observado">
    <label for="quoteSource">Fonte do preço</label><input id="quoteSource" minlength="3" maxlength="120" required placeholder="Ex.: cotação anotada do terminal">
    <button type="submit" class="primary">Registrar observação</button>
   </form>
   <hr class="trading-rule">
   <div class="eyebrow">SIMULADOR · SEM EXECUÇÃO REAL</div><h2>Ordem de treinamento</h2>
   <form id="paperForm">
    <label for="paperMarket">Mercado</label><select id="paperMarket"><option value="B3">B3</option><option value="FOREX">Forex</option></select>
    <label for="paperAgent">Operador responsável</label><select id="paperAgent"></select>
    <label for="paperSymbol">Ativo / par</label><input id="paperSymbol" maxlength="12" value="PETR4" required>
    <label for="paperSide">Simulação</label><select id="paperSide"><option value="BUY">Compra simulada</option><option value="SELL">Venda simulada</option></select>
    <label for="paperQuantity">Quantidade</label><input id="paperQuantity" type="number" min="0.001" step="any" required>
    <button class="primary" type="submit">Registrar ordem apenas simulada</button>
   </form>
  </section>
  <section class="panel">
   <div class="eyebrow">MÉTRICAS CALCULADAS · OBSERVAÇÕES MANUAIS</div><h2>Indicadores do mercado</h2>
   <div id="tradingMetrics" class="trading-metrics"></div>
   <hr class="trading-rule">
   <h2>Cotações da corretora</h2>
   <div id="brokerFeeds" class="trading-metrics"></div>
   <hr class="trading-rule">
   <div class="eyebrow">EQUIPES DE TRADING</div><h2>Analistas e operadores</h2>
   <div id="tradingTeam"></div>
   <hr class="trading-rule">
   <div class="eyebrow">REGISTROS DE TESTE</div><h2>Ordens simuladas</h2>
   <div id="paperOrders"></div>
  </section>
 </div>
 </div>`;
}
const money=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:6});
export function bindTrading({api,notify,load,getTrading,esc}){
 const marketQuote=document.getElementById('quoteMarket'),symbolQuote=document.getElementById('quoteSymbol');
 const marketPaper=document.getElementById('paperMarket'),symbolPaper=document.getElementById('paperSymbol');
 function syncAgent(){
  const market=marketPaper.value,select=document.getElementById('paperAgent'),old=select.value;
  const team=getTrading().team||[];
  select.innerHTML=team.filter(x=>x.market===market&&x.team==='operations').map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');
  if([...select.options].some(x=>x.value===old))select.value=old;
 }
 marketQuote.onchange=()=>{symbolQuote.value=marketQuote.value==='B3'?'PETR4':'EURUSD';};
 marketPaper.onchange=()=>{symbolPaper.value=marketPaper.value==='B3'?'PETR4':'EURUSD';syncAgent();};
 document.getElementById('quoteForm').onsubmit=async e=>{
  e.preventDefault();
  const body={market:marketQuote.value,symbol:symbolQuote.value,bid:Number(document.getElementById('quoteBid').value),ask:Number(document.getElementById('quoteAsk').value),source:document.getElementById('quoteSource').value};
  try{await api('/trading/quotes','POST',body);await load();notify('Observação manual registrada, sem verificação de mercado.');}
  catch(err){notify(err.message,true);}
 };
 document.getElementById('togglePaper').onclick=async()=>{
  const enabled=getTrading().paperEnabled!==true;
  if(!confirm(enabled?'Ativar somente ordens SIMULADAS? Não existe envio a corretoras.':'Desativar as ordens simuladas?'))return;
  try{await api('/trading/paper/toggle','POST',{enabled,confirm:true});await load();notify(enabled?'Simulação ativada; dinheiro real continua bloqueado.':'Simulação desativada.');}
  catch(err){notify(err.message,true);}
 };
 document.getElementById('paperForm').onsubmit=async e=>{
  e.preventDefault();
  if(!confirm('Confirmar registro exclusivamente SIMULADO, sem execução real e com cotação manual?'))return;
  const body={market:marketPaper.value,agentId:Number(document.getElementById('paperAgent').value),symbol:symbolPaper.value,side:document.getElementById('paperSide').value,quantity:Number(document.getElementById('paperQuantity').value)};
  try{await api('/trading/paper/orders','POST',body);await load();notify('Operação simulada registrada. Nenhuma corretora foi acionada.');}
  catch(err){notify(err.message,true);}
 };
 syncAgent();
 return {syncAgent};
}
export function renderTrading(data,esc){
 const mode=document.getElementById('paperModeLabel');if(!mode)return;
 renderFinancial(document.getElementById('financialMacro'),data,esc);
 mode.textContent=data.paperEnabled?'Simulação ativada · paper':'Simulação desativada';
 document.getElementById('togglePaper').textContent=data.paperEnabled?'Desativar simulador':'Ativar paper trading';
 const sessions=data.sessions||{};
 document.getElementById('marketSessions').innerHTML=['B3','FOREX'].map(market=>{
  const x=sessions[market];return '<div class="market-session"><strong>'+market+'</strong><span class="'+(x?.windowOpen?'session-on':'session-off')+'">'+(x?.windowOpen?'Janela horária indicativa ativa':'Fora da janela indicativa')+'</span><small>'+esc(x?.note||'Sessão indisponível')+'</small></div>';
 }).join('');
 document.getElementById('tradingMetrics').innerHTML=(data.metrics||[]).length?(data.metrics||[]).map(m=>{
  const label=m.status==='manual-recente'?'Manual recente':'Desatualizada';
  return '<div class="market-metric"><div class="metric-head"><b>'+esc(m.market)+' · '+esc(m.symbol)+'</b><span>'+label+'</span></div><p>Bid: '+money(m.bid)+' · Ask: '+money(m.ask)+' · Spread: '+money(m.spreadBps)+' bps</p><p>SMA 5: '+(m.sma5===null?'Aguardando amostras':money(m.sma5))+' · SMA 20: '+(m.sma20===null?'Aguardando amostras':money(m.sma20))+'</p><p>Variação por amostra: '+(m.changePct===null?'—':money(m.changePct)+'%')+' · Volatilidade: '+(m.volatilityPct===null?'—':money(m.volatilityPct)+'%')+'</p><small>Fonte manual: '+esc(m.source)+' · '+new Date(m.lastAt).toLocaleString('pt-BR')+'</small></div>';
 }).join(''):'<p class="note">Nenhuma cotação recebida. O painel não inventa valores.</p>';
 const brokerFeeds = document.getElementById('brokerFeeds');
 if (brokerFeeds) {
  brokerFeeds.innerHTML = (data.brokerFeeds || []).map(feed => {
   const label = feed.source === 'profit' ? 'Profit' : 'MetaTrader 5';
   const status = feed.connected ? 'Coletor conectado' : feed.configured ? 'Aguardando dados' : 'Sem configuração';
   const rows = feed.quotes.map(item => {
    const marketTime = new Date(item.marketAt).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo'});
    const amounts = [['Último', item.last], ['Compra', item.bid], ['Venda', item.ask]]
      .filter(([, value]) => typeof value === 'number')
      .map(([name, value]) => name + ' ' + money(value)).join(' · ');
    return '<p><b>' + esc(item.symbol) + '</b> · ' + amounts + '<br><small>' +
      esc(marketTime) + ' (Brasília) · ' + (item.fresh ? 'Recente' : 'Histórica') + '</small></p>';
   }).join('');
   return '<div class="market-metric"><div class="metric-head"><b>' + label + ' · ' +
     esc(feed.market) + '</b><span>' + status + '</span></div>' +
     (rows || '<p>Sem cotações recebidas</p>') + '</div>';
  }).join('');
 }
 const team=data.team||[];
 document.getElementById('tradingTeam').innerHTML=['B3','FOREX'].map(market=>'<div class="trading-team"><b>'+market+' · '+team.filter(x=>x.market===market).length+' especialistas</b>'+team.filter(x=>x.market===market).map(a=>'<div><span>'+esc(a.name)+'</span><small>'+(a.team==='analysis'?'Análise':'Operação simulada')+'</small></div>').join('')+'</div>').join('');
 document.getElementById('paperOrders').innerHTML=(data.paperOrders||[]).length?(data.paperOrders||[]).slice(0,12).map(o=>'<div class="paper-order"><b>'+esc(o.market)+' · '+esc(o.symbol)+'</b><span>'+esc(o.side)+' · '+money(o.quantity)+' × '+money(o.fillPrice)+'</span><small>SIMULADO · '+new Date(o.createdAt).toLocaleString('pt-BR')+'</small></div>').join(''):'<p class="note">Nenhuma operação simulada registrada.</p>';
}
export const financialMoney=(n,c)=>typeof n==='number'?new Intl.NumberFormat('pt-BR',{style:'currency',currency:c}).format(n):'—';
export function financialLabel(data,id){
 const r=data?.financial?.traders?.find(x=>x.agentId===id);
 return r?{text:'Operado '+financialMoney(r.turnover,r.currency)+'\nP&L '+financialMoney(r.pnl,r.currency),color:r.pnl>0?'#8ef0a8':r.pnl<0?'#ff9b9b':'#eee'}:{text:'Sem dados da corretora',color:'#e3e3e3'};
}
export function renderFinancial(el,data,esc,compact=false){
 if(!el)return;
 const f=data.financial||{},rows=f.traders||[];
 const fields=[['Operado','turnover'],['Exposição','exposure'],['Lucros','positive'],['Perdas','negative'],['Resultado líquido','pnl']];
 el.innerHTML='<h2>Resultado financeiro · B3 / Forex</h2><p class="note">'+(f.status==='received'?'Dados recebidos do adaptador · '+esc(new Date(f.asOf).toLocaleString('pt-BR'))+' · Cobertura '+f.coverage+'/6 operadores':'Corretora sem dados disponíveis · nenhum valor real confirmado')+'</p><div class="finance-totals">'+['BRL','USD'].map(c=>{const t=f.totals?.find(x=>x.currency===c)||{};return '<div><b>'+c+'</b>'+fields.map(([label,k])=>'<div class="finance-line"><span>'+label+'</span><strong class="'+(k==='pnl'||k==='positive'||k==='negative'?(t[k]>0?'finance-up':t[k]<0?'finance-down':''):'')+'">'+financialMoney(t[k],c)+'</strong></div>').join('')+'</div>'}).join('')+'</div>'+(compact?'':'<div class="finance-traders">'+(data.team||[]).filter(a=>a.team==='operations').map(a=>{const r=rows.find(x=>x.agentId===a.id);return '<div><b>'+esc(a.name)+'</b><small>'+esc(r?.broker||'Sem conexão')+'</small><span>Operado: '+financialMoney(r?.turnover,r?.currency||'BRL')+'</span><span>Exposição: '+financialMoney(r?.exposure,r?.currency||'BRL')+'</span><strong class="'+(r?.pnl>0?'finance-up':r?.pnl<0?'finance-down':'')+'">P&L: '+financialMoney(r?.pnl,r?.currency||'BRL')+'</strong><small>Realizado: '+financialMoney(r?.realized,r?.currency||'BRL')+' · Aberto: '+financialMoney(r?.unrealized,r?.currency||'BRL')+'</small></div>'}).join('')+'</div>');
}

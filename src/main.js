import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {permittedInteraction,visitPath,sampleVisit} from './office/interactions.js';
import {furnishArchitecture,detailAvatar} from './office/architecture.js';
import './style.css';
import {tradingPage,bindTrading,renderTrading,renderFinancial,financialLabel} from './trading/panel.js';

const companies=['R2R Marketing Digital','R&R Estratégia & Performance','R&R Bronzeamento'];
const colors=['#54b8ff','#edba7b','#ff9bb8'];
const tradingUnit='Mesa de Trading B3 & Forex';
const root=document.getElementById('app');
const themeToggle=document.createElement('button');
themeToggle.className='theme-toggle';
themeToggle.type='button';
themeToggle.setAttribute('aria-label','Alternar tema claro');
document.body.appendChild(themeToggle);
function applyTheme(theme){
 const light=theme==='light';
 document.documentElement.dataset.theme=light?'light':'dark';
 themeToggle.setAttribute('aria-pressed',String(light));
 themeToggle.textContent=light?'☾ Tema escuro':'☀ Tema claro';
}
applyTheme(localStorage.getItem('r2r-theme'));
themeToggle.addEventListener('click',()=>{
 const next=document.documentElement.dataset.theme==='light'?'dark':'light';
 localStorage.setItem('r2r-theme',next);
 applyTheme(next);
});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let token=sessionStorage.getItem('r2r-token')||'',state={agents:[],tasks:[],events:[],messages:[],integrations:{}},tradingData={team:[],sessions:{},metrics:[],paperOrders:[],paperEnabled:false},selected=1,view='office',engine=null,poll=null;
async function api(url,method='GET',body=null){
 const res=await fetch('/api'+url,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(data.error||'HTTP '+res.status);
 return data;
}
function notify(text,bad=false){const el=document.getElementById('notice');if(!el)return;el.textContent=text;el.className='notice '+(bad?'bad':'good');setTimeout(()=>{if(el.textContent===text)el.className='notice hidden'},6500);}
function bindPasswordVisibility(button,input){
 const field=document.createElement('div');
 field.className='password-field';
 input.before(field);
 field.append(input,button);
 button.classList.add('password-eye');
 button.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/><path class="password-eye-slash" d="M4 4l16 16"/></svg>';
 function sync(){
  const visible=input.type==='text';
  const label=visible?'Ocultar senha':'Mostrar senha';
  button.setAttribute('aria-label',label);
  button.setAttribute('aria-pressed',String(visible));
  button.title=label;
 }
 sync();
 button.addEventListener('click',()=>{
  input.type=input.type==='password'?'text':'password';
  sync();
 });
}
function loginScreen(){if(poll)clearInterval(poll);if(engine){engine.dispose();engine=null}
 root.innerHTML='<div class="login"><div class="loginbox"><div class="brandlogo">R<span>2</span>R</div><div class="eyebrow">CENTRO EMPRESARIAL PRIVADO</div><h1>Enterprise <em>3D</em></h1><p>Três empresas. Uma central de comando. Visibilidade operacional real.</p><form id="loginForm"><label>Senha administrativa</label><input name="password" type="password" required autocomplete="current-password" placeholder="Senha definida no EasyPanel"><button type="button" id="toggleLoginPassword">Mostrar senha</button><button type="submit">Acessar centro de comando →</button></form><button type="button" id="requestPasswordReset">Esqueci minha senha</button><div id="loginerror" role="status"></div><small>Defina APP_PASSWORD no serviço Docker. Não existe senha padrão.</small></div></div>';
 const loginForm=document.getElementById('loginForm');
 bindPasswordVisibility(document.getElementById('toggleLoginPassword'),loginForm.elements.password);
 document.getElementById('requestPasswordReset').onclick=showPasswordRecovery;
 loginForm.onsubmit=async e=>{e.preventDefault();const form=new FormData(e.currentTarget);try{const r=await api('/login','POST',{password:form.get('password')});token=r.token;sessionStorage.setItem('r2r-token',token);await load();dashboard();}catch(err){document.getElementById('loginerror').textContent=err.message}};
}
function showPasswordRecovery(){
 root.insertAdjacentHTML('beforeend',"<dialog class=\"loginbox\" aria-labelledby=\"recoveryTitle\" style=\"color:inherit;max-width:calc(100vw - 2rem);margin:auto\"><h2 id=\"recoveryTitle\">Redefinir senha</h2><p id=\"recoveryInstructions\">Solicite um identificador e encaminhe-o ao administrador autorizado da Hostinger por um canal privado.</p><button id=\"issueRecoveryRequest\" type=\"button\">Solicitar redefinição</button><p id=\"recoveryId\" role=\"status\"></p><form id=\"recoveryForm\" hidden><label for=\"recoveryCode\">Código de recuperação</label><input id=\"recoveryCode\" name=\"code\" type=\"password\" autocomplete=\"one-time-code\" required><label for=\"recoveryPassword\">Nova senha</label><input id=\"recoveryPassword\" name=\"newPassword\" type=\"password\" minlength=\"16\" maxlength=\"128\" autocomplete=\"new-password\" required><label for=\"recoveryConfirm\">Confirme a nova senha</label><input id=\"recoveryConfirm\" name=\"confirmPassword\" type=\"password\" minlength=\"16\" maxlength=\"128\" autocomplete=\"new-password\" required><button id=\"toggleRecoveryPassword\" type=\"button\">Mostrar senha</button><button type=\"submit\">Redefinir senha</button></form><p id=\"recoveryStatus\" role=\"alert\"></p><button id=\"closeRecovery\" type=\"button\">Voltar ao login</button></dialog>");
 const dialog=root.querySelector('dialog');
 const form=dialog.querySelector('form');
 const status=dialog.querySelector('#recoveryStatus');
 const requestButton=dialog.querySelector('#issueRecoveryRequest');
 let requestId;
 bindPasswordVisibility(dialog.querySelector('#toggleRecoveryPassword'),form.elements.newPassword);
 dialog.querySelector('#closeRecovery').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 requestButton.onclick=async()=>{
  requestButton.disabled=true;
  status.textContent='';
  try{
   ({requestId}=await api('/password/reset/request','POST',{}));
   dialog.querySelector('#recoveryId').textContent='Identificador para o administrador: '+requestId;
   form.hidden=false;
   form.elements.code.focus();
  }catch(error){status.textContent=error.message;requestButton.disabled=false;}
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  const {code,newPassword,confirmPassword}=Object.fromEntries(new FormData(form));
  if(newPassword!==confirmPassword){status.textContent='As novas senhas precisam ser iguais.';return;}
  const submit=form.querySelector('[type=submit]');
  submit.disabled=true;
  try{
   await api('/password/reset','POST',{requestId,code:code.trim(),newPassword});
   dialog.close();
   document.getElementById('loginerror').textContent='Senha redefinida. Entre com a nova senha.';
  }catch(error){status.textContent=error.message;}
  finally{submit.disabled=false;}
 };
 dialog.showModal();
}
async function load(){try{[state,tradingData]=await Promise.all([api('/state'),api('/trading/overview')]);if(document.getElementById('officeScene'))update();}catch(e){if(e.message.includes('Sessão')){token='';sessionStorage.removeItem('r2r-token');loginScreen()}else{const sync=document.getElementById('ac-sync');if(sync)sync.textContent='Sem atualização · última consulta '+activityTime(state.serverTime);notify(e.message,true);}}}
const icon={activity:'▥',trading:'↗',office:'◈',tasks:'▤',messages:'↔',events:'◷'};
function dashboard(){
 root.innerHTML='<div class="shell"><aside class="side"><div class="brand"><div class="brandlogo">R<span>2</span>R</div><div class="brandtext">ENTERPRISE<small>COMMAND CENTER</small></div></div><div class="sidetitle">COMANDO CENTRAL</div><nav id="nav"></nav><div class="sidetitle sectortitle">DIVISÕES</div><div id="companylist"></div><div class="sidebottom"><div class="sidetitle">INTEGRAÇÕES</div><div class="sideentry"><i class="led" id="n8nLed"></i> n8n <span id="n8nTxt"></span></div><div class="sideentry"><i class="led" id="waLed"></i> WhatsApp <span id="waCount"></span></div><div class="sideentry">Envio n8n <span id="dispatchStatus"></span></div><div class="sideentry">IA <span id="aiStatus"></span></div><button id="signout" class="logout">↪ Sair</button></div></aside><main class="content"><header><div><div class="eyebrow">R2R ENTERPRISE / OPERAÇÕES</div><h1>Centro de Comando <span>3D</span></h1><p class="intro">Acompanhe as três empresas em um único ambiente operacional.</p></div><div class="header-right"><span class="online">● Sistema conectado</span><button class="refresh" id="refresh">↻ Atualizar</button><button class="refresh" id="changePassword" type="button">Alterar senha</button></div></header><div class="kpis" id="kpis"></div><div id="notice" class="notice hidden"></div><div id="officeScene" class="page"><div class="layout"><section class="scenebox"><div class="panelhead"><div><div class="eyebrow">VISUALIZAÇÃO INTERATIVA</div><h2>Prédio de operações</h2></div><select id="officeFloor" aria-label="Pavimento do prédio"><option value="all">Prédio inteiro</option></select></div><div id="viewport"></div><div class="scenefoot"><span>Arraste para girar • scroll para zoom • clique nos funcionários</span><span>Indicadores refletem tarefas registradas</span></div></section><aside class="inspector"><section class="panel" id="selectedAgent"></section><section class="panel" id="recentEvents"></section></aside></div></div><div class="page hidden" id="tasksPage"><div class="tasksgrid"><section class="panel"><div class="eyebrow">DELEGAÇÃO CONTROLADA</div><h2>Criar ordem de trabalho</h2><p class="note">As tarefas só são enviadas a sistemas externos depois da sua autorização.</p><form id="taskform"><label>Empresa</label><select id="taskCompany" required></select><label>Funcionário</label><select id="taskAgent" required></select><label for="taskTitle">Instrução</label><textarea id="taskTitle" minlength="4" maxlength="8000" required placeholder="Ex.: Elaborar estratégia comercial para novos clientes"></textarea><small>Consultas locais são gratuitas. Outras análises usam créditos de IA quando disponíveis. Sem envio externo.</small><button class="primary" type="submit">Criar e executar análise interna</button></form></section><section class="panel"><div class="panelhead"><h2>Fila de tarefas</h2><button class="refresh" id="enableAIRoutines" type="button" hidden>Ativar rotinas diárias</button><span class="tag">DADOS REAIS</span></div><div id="tasksList"></div></section></div></div><div class="page hidden" id="messagesPage"><div class="tasksgrid"><section class="panel"><div class="eyebrow">COMUNICAÇÃO CONTROLADA</div><h2>Interação entre agentes</h2><p class="note">Dentro do mesmo setor, colegas podem interagir. Entre setores diferentes, todas as mensagens devem passar pela Presidência. Registros internos não enviam WhatsApp ou e-mail.</p><form id="messageform"><label>Setor de origem</label><select id="fromCompany"></select><label>Funcionário de origem</label><select id="fromAgent"></select><label>Setor de destino</label><select id="toCompany"></select><label>Funcionário destinatário</label><select id="toAgent"></select><label>Mensagem</label><textarea id="messageText" minlength="4" maxlength="500" required placeholder="Descreva a solicitação entre as empresas"></textarea><button class="primary">↗ Registrar comunicação</button></form></section><section class="panel"><h2>Mensagens registradas</h2><div id="messagesList"></div></section></div></div><div class="page hidden" id="eventsPage"><section class="panel"><h2>Histórico auditável</h2><div id="eventsList"></div></section></div><footer>◈ Ações externas exigem configuração e autorização. Este painel não simula conclusões de serviços.</footer></main></div>';
 root.insertAdjacentHTML('beforeend',"<dialog id=\"passwordDialog\" class=\"loginbox\" aria-labelledby=\"passwordHeading\" style=\"color:inherit;max-width:calc(100vw - 2rem);margin:auto\"><h2 id=\"passwordHeading\">Alterar senha administrativa</h2><p>A nova senha encerra as sessões abertas.</p><form id=\"passwordForm\"><label for=\"currentPassword\">Senha atual</label><input id=\"currentPassword\" name=\"currentPassword\" type=\"password\" autocomplete=\"current-password\" required><label for=\"newPassword\">Nova senha</label><input id=\"newPassword\" name=\"newPassword\" type=\"password\" autocomplete=\"new-password\" minlength=\"16\" maxlength=\"128\" required><label for=\"confirmPassword\">Confirme a nova senha</label><input id=\"confirmPassword\" name=\"confirmPassword\" type=\"password\" autocomplete=\"new-password\" minlength=\"16\" maxlength=\"128\" required><p id=\"passwordStatus\" role=\"alert\"></p><button class=\"primary\" type=\"submit\">Salvar nova senha</button><button class=\"refresh\" id=\"cancelPassword\" type=\"button\">Cancelar</button></form></dialog>");
 document.getElementById('eventsPage').insertAdjacentHTML('afterend',tradingPage());
 setupPasswordDialog();
 document.getElementById('nav').innerHTML=[['office','Escritório 3D'],['activity','Acompanhamento'],['tasks','Tarefas e execução'],['messages','Comunicação'],['trading','Trading B3 / Forex'],['events','Histórico operacional']].map(([k,t])=>'<button class="navitem '+(view===k?'active':'')+'" data-view="'+k+'" title="'+t+'" aria-label="'+t+'"><span>'+icon[k]+'</span>'+t+'</button>').join('');
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
 installAssistant();
 document.getElementById('signout').onclick=()=>{sessionStorage.removeItem('r2r-token');token='';loginScreen()};
 document.getElementById('refresh').onclick=()=>load();
 for(const id of ['taskCompany','fromCompany','toCompany'])document.getElementById(id).innerHTML=(id==='taskCompany'?[...companies,'Presidência',tradingUnit]:[...companies,tradingUnit,'Presidência']).map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
 document.getElementById('toCompany').value='Presidência';
 document.getElementById('fromCompany').addEventListener('change',syncMessageAgents);
 document.getElementById('toCompany').addEventListener('change',syncMessageAgents);
 syncMessageAgents();
 document.getElementById('taskCompany').onchange=populateAgents;
 document.getElementById('taskform').onsubmit=submitTask;
 document.getElementById('messageform').onsubmit=submitMessage;
 document.getElementById('tasksList').onclick=taskAction;
 document.getElementById('enableAIRoutines').onclick=enableAIRoutines;
 bindTrading({api,notify,load,getTrading:()=>tradingData,esc});
 mountActivity();populateAgents();init3d();update();setView(view);
 if(poll)clearInterval(poll);poll=setInterval(load,5000);
}
function setupPasswordDialog(){
 const dialog=document.getElementById('passwordDialog');
 const form=document.getElementById('passwordForm');
 const feedback=document.getElementById('passwordStatus');
 const submit=form.querySelector('[type=submit]');
 document.getElementById('changePassword').onclick=()=>dialog.showModal();
 document.getElementById('cancelPassword').onclick=()=>dialog.close();
 dialog.onclose=()=>{form.reset();feedback.textContent='';};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  const values=new FormData(form);
  const currentPassword=values.get('currentPassword');
  const newPassword=values.get('newPassword');
  if(newPassword!==values.get('confirmPassword')){feedback.textContent='As novas senhas precisam ser iguais.';return;}
  submit.disabled=true;
  feedback.textContent='';
  try{
   await api('/password','POST',{currentPassword,newPassword});
   token='';sessionStorage.removeItem('r2r-token');loginScreen();
   document.getElementById('loginerror').textContent='Senha alterada. Entre com a nova senha.';
  }catch(error){feedback.textContent=error.message;}
  finally{submit.disabled=false;}
 };
}
function populateAgents(){const company=document.getElementById('taskCompany').value;const all=state.agents.filter(a=>a.company===company);document.getElementById('taskAgent').innerHTML=all.map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join('');}
function setView(next){view=next;document.querySelector('.content').classList.toggle('monitoring',next==='activity');if(next==='activity')document.getElementById('activityPage').refreshActivity();for(const [key,id] of [['office','officeScene'],['activity','activityPage'],['tasks','tasksPage'],['messages','messagesPage'],['trading','tradingPage'],['events','eventsPage']])document.getElementById(id).classList.toggle('hidden',key!==next);document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===next));if(engine)engine.resize();}
async function submitTask(e){e.preventDefault();try{const instructions=document.getElementById('taskTitle').value.trim();const created=await api('/tasks','POST',{autoDraft:true,company:document.getElementById('taskCompany').value,agentId:Number(document.getElementById('taskAgent').value),title:instructions.slice(0,247)+(instructions.length>250?'…':instructions.slice(247)),instructions});document.getElementById('taskTitle').value='';notify(created.status==='completed'?'Consulta concluída':created.queueReason||'Tarefa registrada');await load();}catch(e){notify(e.message,true)}}
function syncMessageAgents(){
 const from=document.getElementById('fromCompany'),to=document.getElementById('toCompany');
 if(!from||!to)return;
 const oldFrom=document.getElementById('fromAgent').value;
 const oldTo=document.getElementById('toAgent').value;
 // Direct communication is limited to the same sector or the Presidency.
 const allowed=[...to.options].filter(o=>o.value===from.value||o.value==='Presidência'||from.value==='Presidência');
 if(!allowed.some(o=>o.value===to.value))to.value='Presidência';
 for(const [select,company,old] of [['fromAgent',from.value,oldFrom],['toAgent',to.value,oldTo]]){
  const field=document.getElementById(select);
  const agents=state.agents.filter(a=>a.company===company);
  field.innerHTML=agents.map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join('');
  if(agents.some(a=>String(a.id)===old))field.value=old;
  if(select==='toAgent'&&from.value===to.value&&field.value===document.getElementById('fromAgent').value&&agents.length>1)field.value=String(agents.find(a=>String(a.id)!==document.getElementById('fromAgent').value).id);
 }
}
async function submitMessage(e){
 e.preventDefault();
 const fromCompany=document.getElementById('fromCompany').value,toCompany=document.getElementById('toCompany').value;
 const fromAgentId=Number(document.getElementById('fromAgent').value),toAgentId=Number(document.getElementById('toAgent').value);
 if(!permittedInteraction(state.agents.find(a=>a.id===fromAgentId),state.agents.find(a=>a.id===toAgentId))){notify('Setores diferentes só podem interagir por meio da Presidência.',true);return;}
 try{await api('/messages','POST',{fromCompany,toCompany,fromAgentId,toAgentId,text:document.getElementById('messageText').value});document.getElementById('messageText').value='';notify('Interação registrada; visualize o deslocamento no Escritório 3D.');engine?.showLive();await load();}catch(error){notify(error.message,true)}
}
async function taskAction(e){const b=e.target.closest('button[data-task]');if(!b)return;const id=b.dataset.task;try{if(b.dataset.action==='ai'){await runTaskInOffice(id);notify('Texto de IA gerado para revisão.')}else if(b.dataset.action==='dispatch'){if(!confirm('Enviar a tarefa ao fluxo n8n configurado?'))return;const result=await api('/tasks/'+id+'/dispatch','POST',{});notify(result.status==='completed'?'Execução confirmada pelo n8n.':'Webhook n8n recebeu a tarefa; execução ainda não comprovada.')}else{const evidence=prompt('Descreva a evidência de execução real (mínimo 10 caracteres):');if(!evidence)return;await api('/tasks/'+id+'/complete','POST',{confirm:true,evidence});notify('Conclusão registrada com a evidência fornecida.')}await load();}catch(e){await load();notify(e.message,true)}}
async function enableAIRoutines(){
 if(!confirm('Ativar rotinas diárias? A primeira rotina usa crédito da API de IA.'))return;
 try{const result=await api('/ai/routines/enable','POST',{});await load();notify(result.task?.status==='failed'?result.task.result:result.task?'Primeira rotina executada.':'Rotinas diárias ativadas.',result.task?.status==='failed');}catch(error){notify(error.message,true);}
}
async function runTaskInOffice(id){
 let refreshing=false;
 let followed=false;
 const refresh=setInterval(async()=>{
  if(refreshing)return;
  refreshing=true;
  try{
   await load();
   const task=state.tasks?.find(item=>String(item.id)===id);
   if(followed||view!=='tasks'||!engine||task?.status!=='running')return;
   followed=true;
   setView('office');
   engine.follow(task.agentId);
  }finally{refreshing=false;}
 },350);
 try{await api('/tasks/'+id+'/ai','POST',{});}
 finally{clearInterval(refresh);}
}
function statusText(s){return({pending:'Pendente',running:'Em execução',draft:'Análise para revisão',submitted:'Enviado ao n8n',failed:'Falha',completed:'Concluída'})[s]||s}
function agentStatus(tasks){
 for(const status of ['running','pending','submitted','failed'])if(tasks.some(task=>task.status===status))return status;
 return tasks[0]?.status==='completed'?'completed':'idle';
}
function update(){
 const agents=state.agents||[],tasks=state.tasks||[],events=state.events||[],messages=state.messages||[];
 const pending=tasks.filter(t=>t.status==='pending').length,running=tasks.filter(t=>t.status==='running').length,completed=tasks.filter(t=>t.status==='completed').length;
 document.getElementById('kpis').innerHTML=[['AGENTES CADASTRADOS',agents.length,'34 funções previstas'],['TAREFAS PENDENTES',pending,'Aguardando execução'],['EXECUÇÕES EM ANDAMENTO',running,'Confirmadas pelo backend'],['CONCLUÍDAS',completed,'Com evidência registrada']].map(([label,n,foot])=>'<div class="kpi"><span>'+label+'</span><strong>'+n+'</strong><small>'+foot+'</small></div>').join('');
 document.getElementById('companylist').innerHTML=companies.map((c,i)=>'<div class="company"><i style="background:'+colors[i]+'"></i>'+esc(c)+'</div>').join('')+'<div class="company"><i style="background:#64d8bc"></i>'+esc(tradingUnit)+' <small>(núcleo)</small></div>';
 const links=state.integrations||{},online=(links.channels||[]).filter(c=>c.status==='Conectado').length;
 document.getElementById('waCount').textContent=online+'/3';
 document.getElementById('waLed').classList.toggle('ok',online===3);
 document.getElementById('dispatchStatus').textContent=links.external?'configurado':'sem webhook';
 document.getElementById('aiStatus').textContent=links.paused?'fila pausada':links.direct?'chave local':links.viaN8n?'via n8n':'sem chave';
 const routines=document.getElementById('enableAIRoutines');
 routines.hidden=!state.aiRoutines?.allowed||!state.integrations?.ai;
 routines.disabled=!!state.aiRoutines?.enabled;
 routines.textContent=routines.disabled?'Rotinas diárias ativas':'Ativar rotinas diárias';
 document.getElementById('n8nTxt').textContent=({authenticated:'autenticado',completed:'validado',requested:'consultando',unconfirmed:'falhou'})[links.bridge]||'não testado';
 document.getElementById('n8nLed').classList.toggle('ok',['authenticated','completed'].includes(links.bridge));
 renderSelection();populateAgentsPreserve();syncMessageAgents();
 document.getElementById('recentEvents').innerHTML='<div class="eyebrow">ÚLTIMAS ATIVIDADES</div>'+(events.length?events.slice(0,4).map(ev=>'<div class="log"><i></i><div><p>'+esc(ev.text)+'</p><small>'+new Date(ev.time).toLocaleString('pt-BR')+'</small></div></div>').join(''):'<p class="note">Nenhuma atividade registrada.</p>');
 document.getElementById('eventsList').innerHTML=events.length?events.map(ev=>'<div class="log"><i></i><div><p>'+esc(ev.text)+'</p><small>'+new Date(ev.time).toLocaleString('pt-BR')+'</small></div></div>').join(''):'<p class="note">Nenhum evento registrado.</p>';
 document.getElementById('tasksList').innerHTML=tasks.length?tasks.map(t=>'<div class="taskrow"><div><b>'+esc(t.title)+'</b><p>'+esc(t.company)+' · '+esc(agents.find(a=>a.id===t.agentId)?.name||'Agente')+'</p><small>'+new Date(t.createdAt).toLocaleString('pt-BR')+'</small>'+(t.queueReason?'<p class="result">'+esc(t.queueReason)+'</p>':'')+(t.result?'<p class="result">'+esc(t.result)+'</p>':'')+'</div><div class="taskactions"><span class="taskstatus '+esc(t.status)+'">'+(t.status==='pending'&&t.queueReason&&!t.queueReason.startsWith('Na fila')&&!t.queueReason.startsWith('Consulta local')?'Aguardando requisito':statusText(t.status))+'</span>'+(['pending','failed'].includes(t.status)?'<button data-task="'+esc(t.id)+'" data-action="ai">Gerar análise</button><button data-task="'+esc(t.id)+'" data-action="dispatch">Enviar ao n8n</button>':t.status==='draft'&&t.company!=='Mesa de Trading B3 & Forex'?'<button data-task="'+esc(t.id)+'" data-action="dispatch">Enviar ao n8n</button>':t.status==='submitted'?'<button data-task="'+t.id+'" data-action="complete">Registrar conclusão</button>':'')+'</div></div>').join(''):'<p class="note">A fila está vazia.</p>';
 document.getElementById('messagesList').innerHTML=messages.length?messages.map(m=>'<div class="message"><div><b>'+esc(agents.find(a=>a.id===m.fromAgentId)?.name||m.fromCompany)+'</b><span> → </span><b>'+esc(agents.find(a=>a.id===m.toAgentId)?.name||m.toCompany)+'</b></div><p>'+esc(m.text)+'</p><small>'+new Date(m.at).toLocaleString('pt-BR')+'</small></div>').join(''):'<p class="note">Ainda não há mensagens entre agentes.</p>';
 if(view==='activity')document.getElementById('activityPage')?.refreshActivity();
 renderTrading(tradingData,esc);
 if(engine)engine.sync(tasks,messages);
}
function populateAgentsPreserve(){const el=document.getElementById('taskAgent'),old=el.value;populateAgents();if([...el.options].some(o=>o.value===old))el.value=old;}
function renderSelection(){const a=state.agents.find(x=>x.id===selected);if(!a)return;const tasks=state.tasks.filter(t=>t.agentId===selected);const status=agentStatus(tasks);document.getElementById('selectedAgent').innerHTML='<div class="eyebrow">FUNCIONÁRIO SELECIONADO</div><div class="avatar">♟</div><h2>'+esc(a.name)+'</h2><p class="note">'+esc(a.role)+'</p><div class="detail"><span>Empresa</span><b>'+esc(a.company)+'</b></div><div class="detail"><span>Status</span><b>'+(status==='idle'?'Ocioso':statusText(status))+'</b></div><div class="detail"><span>Tarefas</span><b>'+tasks.length+'</b></div><button id="delegate" class="delegate">＋ Delegar tarefa</button>';document.getElementById('delegate').onclick=()=>{document.getElementById('taskCompany').value=a.company;populateAgents();document.getElementById('taskAgent').value=String(a.id);setView('tasks')};}
const displayNames=["Ruan Marcos","Mariana","Lucas","Camila","Bruno","Isabela","Gabriel","Juliana","Felipe","Renata","André","Patrícia","Diego","Larissa","Marcelo","Beatriz","Thiago","Carolina","Eduardo","Fernanda","Gustavo","Aline","Ricardo","Daniel","Vinícius","Sofia","Leonardo","Amanda","Henrique","Natália","Pedro","Clara","Matheus","Bianca"];
function init3d(){
 const mount=document.getElementById('viewport');const scene=new THREE.Scene();scene.background=new THREE.Color('#b4cce0');scene.fog=new THREE.Fog('#b4cce0',62,110);
 const camera=new THREE.OrthographicCamera(-16,16,10,-10,.1,140);camera.position.set(24,21,34);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.domElement.style.imageRendering='auto';renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;mount.appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight('#ecf6ff','#857c70',2.15));const sun=new THREE.DirectionalLight('#fff2dc',2.65);sun.position.set(-9,24,15);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-32;sun.shadow.camera.right=32;sun.shadow.camera.top=32;sun.shadow.camera.bottom=-32;scene.add(sun);
 const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.07;controls.target.set(0,7,0);controls.minZoom=.62;controls.maxZoom=3;controls.maxPolarAngle=Math.PI/2.05;
 const material=color=>new THREE.MeshStandardMaterial({color,roughness:.67});
 function box(parent,x,y,z,w,h,d,color,cast=true){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material(color));mesh.position.set(x,y,z);mesh.castShadow=cast;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
 function label(parent,text,x,y,z,color='#fff',width=7,height=.7){const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=200;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,2048,200);ctx.font='bold 98px Arial';ctx.fillStyle=color;ctx.textAlign='center';ctx.fillText(text,1024,134,1940);const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;const plane=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));plane.position.set(x,y,z);parent.add(plane);}
 box(scene,0,-.34,0,70,.3,56,'#192a39',false);
 box(scene,0,-.12,0,26,.22,16,'#405364',false);
 box(scene,0,-.01,9,7,.1,4,'#637589',false);
 const floors=[];
 const floorPitch=3.65;
 const facade=new THREE.Group();
 scene.add(facade);
 const units=[...companies,tradingUnit,'Presidência Digital'];
 const floorSelect=document.getElementById('officeFloor');
 const overlay=document.createElement('aside');
 overlay.setAttribute('aria-label','Atividade do pavimento');
 overlay.style.cssText='position:absolute;top:12px;left:12px;width:min(280px,45%);background:#101713e8;border:2px solid #738083;color:#b4edb0;font:12px monospace;pointer-events:none;z-index:1';
 const finance=document.createElement('section');finance.className='floor-finance';finance.hidden=true;mount.parentElement.appendChild(finance);
 const overlayHeader=document.createElement('div');
 overlayHeader.textContent='ATIVIDADE OPERACIONAL';
 overlayHeader.style.cssText='background:#39494e;color:#f0eee6;padding:6px 8px;border-bottom:1px solid #8a999b';
 const overlayBody=document.createElement('div');
 overlayBody.style.cssText='padding:8px;white-space:pre-line;overflow-wrap:anywhere';
 overlay.append(overlayHeader,overlayBody);
 mount.style.position='relative';
 mount.parentElement.insertBefore(overlay,mount);overlay.style.position='relative';overlay.style.top='auto';overlay.style.left='auto';overlay.style.width='100%';overlay.style.font='13px system-ui';
 let currentTasks=[];
 function updateOverlay(){
  const company=units[Number(floorSelect.value)];
  overlay.hidden=floorSelect.value==='facade'||company===tradingUnit;
  finance.hidden=company!==tradingUnit;
  if(!finance.hidden)renderFinancial(finance,tradingData,esc,true);
  const visible=currentTasks.filter(task=>!company||task.company===(company==='Presidência Digital'?'Presidência':company));
  const active=visible.filter(task=>task.status==='running');
  const counts=visible.reduce((acc,task)=>({...acc,[task.status]:(acc[task.status]||0)+1}),{});
  overlayBody.textContent=[
   `${counts.running||0} em execução · ${counts.pending||0} pendentes · ${counts.completed||0} concluídas`,
   ...active.slice(0,3).map(task=>`${state.agents.find(agent=>agent.id===task.agentId)?.name||'Agente'}: ${task.title.slice(0,80)}`),
   ...(active.length?[]:['Nenhuma execução ativa'])
  ].join('\n');
 }
 floorSelect.add(new Option('Fachada principal','facade'));
 const glass=new THREE.MeshPhysicalMaterial({color:'#83bddb',transparent:true,opacity:.22,roughness:.27,metalness:.14,depthWrite:false});
 function pane(parent,x,y,z,w,h,d){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),glass);
  mesh.position.set(x,y,z);
  parent.add(mesh);
 }
 function sculpt(parent,color,x,y,z,sx,sy,sz){
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),material(color));
  mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
  mesh.castShadow=true;parent.add(mesh);return mesh;
 }
 function planter(parent,x,z){
  box(parent,x,.24,z,.66,.48,.55,'#617686');
  const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(.43,1),material('#407a66'));
  leaf.scale.set(.84,1.15,.8);leaf.position.set(x,.81,z);parent.add(leaf);
 }
 let avatars=[];
 function person(parent,x,z,agent,color){const group=new THREE.Group();group.position.set(x,.02,z);group.userData.agentId=agent.id;parent.add(group);
  const complexion=['#d3a083','#9d654c','#eabca2','#755040'][agent.id%4]||'#bd896e';
  const outfit=['#253954','#744858','#536d66','#e0d6bf','#344451'][agent.id%5]||color;
  const body=sculpt(group,outfit,0,.91,0,.195,.30,.125);
  sculpt(body,'#f7f0e6',0,.66,-.68,.42,.25,.24);
  sculpt(group,complexion,0,1.195,0,.067,.089,.062);
  sculpt(group,complexion,0,1.34,0,.129,.173,.122);
  const hair=['#322925','#231f20','#593c2d'][agent.id%3];
  sculpt(group,hair,0,1.425,.024,.135,.105,.132);
  if([2,4,6,8,10,12,14,16,18,20,22,26,28,30,32,34].includes(agent.id))sculpt(group,hair,0,1.25,.105,.139,.24,.085);
  for(const side of [-1,1]){
   sculpt(group,complexion,side*.126,1.332,0,.022,.039,.026);
   sculpt(group,'#40332e',side*.047,1.356,-.111,.018,.008,.006);
  }
  sculpt(group,complexion,0,1.329,-.123,.027,.033,.027);
  const legs=[-.092,.092].map(x=>{
   const leg=new THREE.Group();leg.position.set(x,.62,0);group.add(leg);
   sculpt(leg,'#303943',0,-.235,0,.071,.244,.069);
   sculpt(leg,'#231f1c',0,-.532,-.048,.077,.049,.123);
   return leg;
  });
  const arms=[-.205,.205].map(x=>{
   const arm=new THREE.Group();arm.position.set(x,1.075,0);group.add(arm);
   sculpt(arm,outfit,0,-.154,0,.061,.177,.058);
   sculpt(arm,complexion,0,-.336,0,.049,.068,.042);
   return arm;
  });
  const badge=new THREE.Mesh(new THREE.SphereGeometry(.075,8,8),new THREE.MeshStandardMaterial({color:'#233b4b',emissive:'#071112',emissiveIntensity:.5}));badge.position.y=1.73;group.add(badge);
  const bubble=document.createElement('span');
  bubble.hidden=true;
  bubble.style.cssText='position:absolute;pointer-events:none;transform:translate(-50%,-100%);padding:4px 7px;background:#101713;border:1px solid #83df83;color:#aeeda7;font:11px monospace;white-space:nowrap';
  mount.appendChild(bubble);
  detailAvatar(THREE,group,agent);
  avatars.push({group,badgeMat:badge.material,bubble,agentId:agent.id,body,legs,arms,status:'idle',homeX:x,homeZ:z,changedAt:0,route:null});return group;
 }
 function desk(parent,x,z,agent,theme){box(parent,x,.46,z,1.6,.09,.72,'#ac8562');for(let side of [-.68,.68])box(parent,x+side,.21,z-.23,.08,.43,.09,'#394d60');box(parent,x,.77,z-.25,.57,.37,.06,'#122434');box(parent,x,.79,z-.205,.49,.27,.02,'#42a4d2');box(parent,x,.25,z+.55,.53,.13,.45,'#35485f');box(parent,x,.52,z+.08,.38,.026,.12,'#d9e3e5');box(parent,x+.33,.52,z+.09,.08,.025,.11,'#394454');box(parent,x-.53,.55,z-.12,.18,.09,.12,'#eee0c9');person(parent,x,z+.65,agent,theme);}
 units.forEach((company,i)=>{
  const floor=new THREE.Group();
  const y=i*floorPitch+.3;
  floor.position.y=y;
  scene.add(floor);
  floors.push(floor);
  const accent=colors[i]||(i===3?'#65d1b7':'#d6dfe9');
  const executive=company==='Presidência Digital';
  const trading=company===tradingUnit;
  floorSelect.add(new Option(`${i+1}º piso · ${company}`,String(i)));
  box(floor,0,-.15,0,17,.3,10,'#536576');
  box(floor,0,.015,0,16.65,.03,9.65,executive?'#9b7760':trading?'#a8beb7':['#c2a786','#a7b7b0','#c4a5aa'][i]);
  box(floor,0,-.13,5.02,16.95,.07,.045,accent);
  box(floor,0,1.56,-4.85,16.8,3.15,.16,'#ede3d4');
  box(floor,-7.35,1.56,-1.2,1.9,3.12,6.95,'#405568');
  box(floor,0,2.73,-4.69,11,.72,.08,'#172838');
  for(const x of [-4,0,4])box(floor,x,3.06,0,2.6,.045,.12,'#fff8e8',false);
  label(floor,company.toUpperCase(),0,2.73,-4.61,accent);
  label(floor,String(i+1).padStart(2,'0'),-7.35,2.22,2.32,accent);
  for(const x of [-8.4,8.4]){
   for(const z of [-4.9,4.9])box(floor,x,1.63,z,.18,3.55,.18,'#758b9d');
   for(const z of [-3.7,-1.25,1.25,3.7]){
    pane(floor,x,1.82,z,.065,2.54,2.37);
    box(floor,x,1.82,z-1.16,.09,2.58,.05,'#6b8296');
   }
  }
  box(floor,0,.023,3.58,15.9,.04,1.15,'#ded7c9');
  planter(floor,-6.1,3.65);planter(floor,7.3,-3.48);
  box(floor,6.3,.04,-.7,3.2,.04,3.25,accent);
  box(floor,6.9,.49,-.65,.78,.2,2.25,'#5d6a75');
  box(floor,7.27,.75,-.65,.19,.46,2.25,'#6d7f8d');
  box(floor,5.8,.45,-.65,.68,.12,1.12,'#e5d5ba');
  box(floor,5.8,.22,-.65,.09,.43,.51,'#4a555e');
  const own=executive?state.agents.filter(a=>a.company==='Presidência'):state.agents.filter(a=>a.company===company);
  if(trading){label(floor,'B3 · ANÁLISE E SIMULAÇÃO',-4,2.0,-4.45,accent,7,.4);label(floor,'FOREX · ANÁLISE E SIMULAÇÃO',3.9,2.0,-4.45,accent,7,.4);}
  own.forEach((agent,j)=>{
   const x=executive?(j-(own.length-1)/2)*3:trading?(j<5?-5.1+(j%2)*2.4:1.25+((j-5)%2)*2.4):-4.25+(j%4)*2.76;
   const z=executive?-.2:trading?-2.2+Math.floor((j%5)/2)*1.9:-2.2+Math.floor(j/4)*2.14;
   if(!executive){
    box(floor,x-1.02,.78,z+.05,.075,1.56,1.62,'#c0bfb1');
    box(floor,x,.78,z-.69,2.08,1.56,.075,'#c0bfb1');
    box(floor,x-1.02,1.57,z+.05,.089,.06,1.65,'#747a75');
    box(floor,x,1.57,z-.69,2.12,.06,.089,'#747a75');
    box(floor,x-.62,1.2,z-.641,.27,.28,.02,'#f1efe3');
    box(floor,x+.55,1.22,z-.641,.14,.15,.02,'#e7d284');
   }
   desk(floor,x,z,agent,accent);
  });
 });
 const roof=new THREE.Group();
 roof.position.y=floors.length*floorPitch+.04;
 scene.add(roof);
 box(roof,0,0,0,17.25,.3,10.25,'#63798b');
 box(roof,-5,.47,-2.65,4.1,.8,3.25,'#405568');
 box(roof,4.3,.2,-1,5,.25,4.2,'#344959');
 box(roof,0,.21,5.02,16.9,.73,.15,'#132a41');
 label(roof,'GROUP R2R MARKETING DIGITAL',0,.24,5.11,'#f0fbff',15,.82);
 for(let i=0;i<floors.length;i++){
  const y=i*floorPitch+.28;
  for(let bay=0;bay<8;bay++){
   const x=-7.35+bay*2.1;
   if(i===0&&(bay===3||bay===4))continue;
   pane(facade,x,y+1.68,4.91,2.02,2.83,.065);
   box(facade,x-1.02,y+1.68,4.94,.075,2.91,.14,'#698999');
   box(facade,x,y+3.11,4.96,2.07,.08,.14,'#698999');
  }
 }
 box(facade,0,2.94,5.72,5.25,.17,2.18,'#142c44');
 box(facade,0,2.95,6.83,5.25,.08,.045,'#52baff');
 for(const x of [-1.03,0,1.03])box(facade,x,1.45,5.02,.08,2.55,.08,'#627a8a');
 for(const x of [-.51,.51])pane(facade,x,1.45,5.02,.94,2.53,.06);
 for(const x of [-4.15,4.15])planter(facade,x,6.8);
 facade.visible=false;
 // Procedural high-detail 3D layers remain editable from any camera direction.
 furnishArchitecture(THREE,{scene,floors,facade,roof,units,tradingUnit});
 const cameraBar=document.createElement('div');cameraBar.className='office-camera-bar';
 cameraBar.setAttribute('role','group');cameraBar.setAttribute('aria-label','Ângulos da câmera 3D');
 const viewpoints=[
  ['Frente','front'],['Lateral','side'],['Fundos','rear'],['Superior','top'],['Interior','inside'],['Operação ao vivo','live']
 ];
 let activeView='live';
 const cameraButtons=[];
 for(const [title,key] of viewpoints){
  const btn=document.createElement('button');btn.type='button';btn.textContent=title;
  btn.setAttribute('aria-label','Ver prédio: '+title.toLowerCase());
  btn.className='office-camera-button';
  btn.addEventListener('click',()=>{
   activeView=key;
   if(key==='inside'&&(floorSelect.value==='all'||floorSelect.value==='facade'))floorSelect.value='0';
   else if(key!=='inside'&&floorSelect.value!=='all'&&floorSelect.value!=='facade')floorSelect.value='all';
   focusFloor();
  });
  cameraBar.appendChild(btn);cameraButtons.push({btn,key});
 }
 mount.parentElement.insertBefore(cameraBar,mount);
 function focusFloor(){
  const all=floorSelect.value==='all';
  const exterior=floorSelect.value==='facade';
  const index=Number(floorSelect.value);
  floors.forEach((floor,i)=>floor.visible=all||exterior||i===index);
  roof.visible=all||exterior;
  facade.visible=exterior;
  signal.visible=false;signalLine.visible=false;
  camera.zoom=1;
  if(all||exterior){
   controls.target.set(0,9,0);
   if(activeView==='side')camera.position.set(42,19,0);
   else if(activeView==='rear')camera.position.set(0,19,-42);
   else if(activeView==='top')camera.position.set(22,49,23);
   else if(activeView==='live')camera.position.set(22,20,38);
   else camera.position.set(19,19,42);
  } else{
   const y=floors[index].position.y;
   controls.target.set(0,y+1,0);
   if(activeView==='side')camera.position.set(20,y+9,0);
   else if(activeView==='rear')camera.position.set(0,y+11,-21);
   else if(activeView==='top')camera.position.set(9,y+25,9);
   else camera.position.set(16,y+12,20);
  }
  cameraButtons.forEach(({btn,key})=>btn.setAttribute('aria-pressed',String(activeView===key)));
  controls.maxPolarAngle=Math.PI*.485;
  controls.update();resize();updateOverlay();
 }
 floorSelect.addEventListener('change',()=>{activeView=/^[0-4]$/.test(floorSelect.value)?'inside':'live';focusFloor();});
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
 renderer.domElement.addEventListener('pointerdown',e=>down={x:e.clientX,y:e.clientY});
 renderer.domElement.addEventListener('pointerup',e=>{if(facade.visible||!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)return;const rect=renderer.domElement.getBoundingClientRect();pointer.x=(e.clientX-rect.left)/rect.width*2-1;pointer.y=-(e.clientY-rect.top)/rect.height*2+1;ray.setFromCamera(pointer,camera);for(const hit of ray.intersectObjects(scene.children,true)){let n=hit.object;while(n&&!n.userData.agentId)n=n.parent;if(n?.userData.agentId&&n.parent.visible){selected=n.userData.agentId;renderSelection();return;}}});
 const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const statusColors={idle:'#365363',pending:'#e7b057',running:'#41e4ab',submitted:'#56b8ff',completed:'#87e38c',failed:'#ff7b78'};
 const signal=new THREE.Mesh(new THREE.SphereGeometry(.13,12,10),new THREE.MeshBasicMaterial({color:'#6ddfff'}));
 signal.visible=false;scene.add(signal);
 const signalLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#6ddfff',transparent:true,opacity:.55}));
 signalLine.visible=false;scene.add(signalLine);
 let lastMessage=null,messagePath=null,messageAt=0,stopped=false;
 let messageParticipants=[];
 const visitStatus=document.createElement('div');visitStatus.className='office-visit-status';visitStatus.hidden=true;mount.appendChild(visitStatus);
 let currentVisit=null;
 let nextPeerVisitAt=0,peerCycle=0;
 function startInteractionVisit(message,{ambient=false}={}){
  const from=state.agents.find(a=>a.id===message.fromAgentId),to=state.agents.find(a=>a.id===message.toAgentId);
  if(!permittedInteraction(from,to))return;
  const visitor=avatars.find(a=>a.agentId===from.id),recipient=avatars.find(a=>a.agentId===to.id);
  if(!visitor||!recipient||visitor===recipient)return;
  if(currentVisit?.visitor){finishInteractionVisit();}
  visitor.route=null;
  const originalParent=visitor.group.parent;
  const startWorld=visitor.group.getWorldPosition(new THREE.Vector3());
  const endWorld=recipient.group.getWorldPosition(new THREE.Vector3());
  scene.attach(visitor.group);
  const path=visitPath(THREE,startWorld,endWorld);
  const startedAt=performance.now();
  const duration=from.company===to.company?8500:16000;
  currentVisit={visitor,recipient,originalParent,path,startedAt,duration,fromName:from.name,toName:to.name,ambient};
  visitStatus.hidden=false;visitStatus.textContent=from.name+' → '+to.name+(ambient?' · encontro visual de rotina':' · visita autorizada e registrada');
 }
 function finishInteractionVisit(){
  if(!currentVisit)return;
  const {visitor,originalParent}=currentVisit;
  originalParent.attach(visitor.group);
  visitor.group.position.set(visitor.homeX,.02,visitor.homeZ);visitor.group.rotation.y=0;
  currentVisit=null;visitStatus.hidden=true;
 }
 function advanceInteractionVisit(now){
  if(!currentVisit)return;
  const {visitor,path,startedAt,duration,recipient}=currentVisit;
  if(reducedMotion){finishInteractionVisit();return;}
  const progress=Math.max(0,Math.min(1,(now-startedAt)/duration));
  const previous=visitor.group.position.clone();
  visitor.group.position.copy(sampleVisit(THREE,path,progress));
  const direction=visitor.group.position.clone().sub(previous);
  if(Math.hypot(direction.x,direction.z)>.0002)visitor.group.rotation.y=Math.atan2(-direction.x,-direction.z);
  visitor.legs.forEach((leg,i)=>leg.rotation.x=Math.sin(now*.011)*(i===0?-.52:.52));
  visitor.arms.forEach((arm,i)=>arm.rotation.x=Math.sin(now*.011)*(i===0?.38:-.38));
  if(progress>=1)finishInteractionVisit();
 }

 function beginWalk(avatar,now){
  const {homeX:x,homeZ:z}=avatar;
  const side=x>3?-1:1;
  const lane=x+1.35*side;
  const corridor=3.5;
  const points=[[x,z],[lane,z],[lane,corridor],[lane+.58*side,corridor],[lane,corridor],[lane,z],[x,z]];
  const distance=points.slice(1).reduce((total,[px,pz],i)=>total+Math.hypot(px-points[i][0],pz-points[i][1]),0);
  avatar.route={points,distance,startedAt:now};
  avatar.nextPatrolAt=now+21000+(avatar.agentId%9)*1600;
 }
 function advanceWalk(avatar,now){
  if(!avatar.route)return false;
  const {points,distance,startedAt}=avatar.route;
  let remaining=(now-startedAt)*.0025;
  if(remaining>=distance){
   avatar.group.position.set(avatar.homeX,.02,avatar.homeZ);
   avatar.route=null;
   return false;
  }
  for(let i=1;i<points.length;i++){
   const [x,z]=points[i-1];
   const dx=points[i][0]-x,dz=points[i][1]-z;
   const span=Math.hypot(dx,dz);
   if(remaining<=span){
    const fraction=remaining/span;
    avatar.group.position.set(x+dx*fraction,.02+Math.abs(Math.sin(remaining*12))* .034,z+dz*fraction);
    avatar.group.rotation.y=Math.atan2(-dx,-dz);
    return true;
   }
   remaining-=span;
  }
  return false;
 }
 function draw(now=performance.now()){
  if(stopped)return;
  requestAnimationFrame(draw);
  if(view!=='office')return;
  controls.update();
  const time=now/1000;
  const progress=(now-messageAt)/4200;
  const exchanging=Boolean(messagePath&&progress<1&&!reducedMotion);
  advanceInteractionVisit(now);
  // Ambient colleague meetings are local to ONE sector; they do not register
  // communications, change backend state or impersonate intersector activity.
  if(!reducedMotion&&!currentVisit&&now>=nextPeerVisitAt){
   const sectors=[...companies,tradingUnit];
   const sector=sectors[peerCycle%sectors.length];peerCycle++;
   const colleagues=state.agents.filter(agent=>agent.company===sector);
   const from=colleagues[Math.floor(peerCycle/4)%colleagues.length];
   const to=colleagues[(Math.floor(peerCycle/4)+1)%colleagues.length];
   if(from&&to&&permittedInteraction(from,to))startInteractionVisit({fromAgentId:from.id,toAgentId:to.id},{ambient:true});
   nextPeerVisitAt=now+14500;
  }
  // Each employee performs a local patrol in a loop. This is visual presence,
  // not proof that the employee executed an autonomous AI task.
  // Employees never leave their own sector unless a permitted recorded interaction
  // initiates a visit to the Presidency or a colleague in the same sector.
  if(!reducedMotion){
   for(const a of avatars){
    if(currentVisit?.visitor===a||a.route)continue;
    if(a.nextPatrolAt===undefined)a.nextPatrolAt=now+2200+(a.agentId%11)*1700;
    if(now>=a.nextPatrolAt){
     const sector=state.agents.find(agent=>agent.id===a.agentId)?.company;
     const busy=avatars.some(other=>other!==a&&other.route&&state.agents.find(agent=>agent.id===other.agentId)?.company===sector);
     if(busy)a.nextPatrolAt=now+1800+(a.agentId%5)*600;
     else beginWalk(a,now);
    }
   }
  }
  for(const a of avatars){
   const color=statusColors[a.status];
   a.badgeMat.color.set(a.agentId===selected&&a.status==='idle'?'#e7d68b':color);
   a.badgeMat.emissive.set(a.status==='idle'?'#111823':color);
   const working=a.status==='running'&&!reducedMotion;
   const participant=exchanging&&messageParticipants.includes(a);
   const headingOut=participant?Math.sin(Math.PI*Math.max(0,progress)):0;
   const wave=working||participant?Math.sin(time*8+Number(a.agentId)):0;
   const visiting=currentVisit?.visitor===a;
   const walking=visiting||advanceWalk(a,now);
   const workingInPlace=working&&!participant&&!walking;
   const stride=Math.sin(time*12);
   const targetX=a.homeX+headingOut*.2;
   const targetZ=a.homeZ+headingOut*.77-(workingInPlace?.21:0);
   if(!walking)a.group.position.x=THREE.MathUtils.lerp(a.group.position.x,targetX,.1);
   const justFinished=a.status==='completed'&&a.changedAt>0&&now-a.changedAt<1600&&!reducedMotion;
   if(!walking)a.group.position.z=THREE.MathUtils.lerp(a.group.position.z,targetZ,.1);
   if(!walking)a.group.rotation.y=THREE.MathUtils.lerp(a.group.rotation.y,headingOut*2.1,.14);
   a.body.rotation.x=workingInPlace?.13:0;
   a.arms.forEach((arm,i)=>arm.rotation.x=walking?stride*.48*(i===0?1:-1):workingInPlace?-.85+wave*.19*(i===0?1:-1):participant?wave*.47:justFinished?-.95:0);
   a.legs.forEach((leg,i)=>leg.rotation.x=walking?stride*.55*(i===0?-1:1):participant?wave*.35*(i===0?1:-1):0);
  }
  signalLine.visible=Boolean(floorSelect.value==='all'&&messagePath&&progress<1);
  signal.visible=signalLine.visible&&!reducedMotion;
  if(signal.visible)signal.position.copy(messagePath.getPoint(Math.max(0,progress)));
  renderer.render(scene,camera);
  for(const avatar of avatars){
   const isTrader=tradingData.team?.some(a=>a.id===avatar.agentId&&a.team==='operations')&&floorSelect.value===String(units.indexOf(tradingUnit));
   if(isTrader){const label=financialLabel(tradingData,avatar.agentId);avatar.bubble.textContent=label.text;avatar.bubble.style.color=label.color;avatar.bubble.style.whiteSpace='pre-line';avatar.bubble.style.fontSize='12px';}
   const focused=floorSelect.value!=='all'&&floorSelect.value!=='facade';
   const name=displayNames[avatar.agentId-1]||'Agente '+avatar.agentId;
   avatar.bubble.textContent=name+(isTrader?'\n'+financialLabel(tradingData,avatar.agentId).text:avatar.status==='running'?' · Em execução':'');
   avatar.bubble.style.whiteSpace='pre-line';avatar.bubble.style.fontFamily='system-ui';avatar.bubble.style.fontSize='12px';
   const show=(focused||avatar.status==='running'||avatar===currentVisit?.visitor)&&avatar.group.visible&&avatar.group.parent.visible&&!facade.visible;
   avatar.bubble.hidden=!show;
   if(!show)continue;
   const projected=avatar.group.getWorldPosition(bubblePoint);
   projected.y+=1.94;
   projected.project(camera);
   if(Math.abs(projected.x)>.9||Math.abs(projected.y)>.92){avatar.bubble.hidden=true;continue;}
   avatar.bubble.style.left=`${(projected.x+1)*50}%`;
   avatar.bubble.style.top=`${(1-projected.y)*50}%`;
  }
 }
 const bubblePoint=new THREE.Vector3();
 function resize(){
  if(!mount.clientWidth||!mount.clientHeight)return;
  const all=floorSelect.value==='all';
  const aspect=mount.clientWidth/mount.clientHeight;
  const halfHeight=Math.max(all?12.5:7.8,(all?17:10)/aspect);
  camera.left=-halfHeight*aspect;
  camera.right=halfHeight*aspect;
  camera.top=halfHeight;
  camera.bottom=-halfHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(mount.clientWidth,mount.clientHeight);
 }
 const observer=new ResizeObserver(resize);observer.observe(mount);floorSelect.value='all';activeView='live';focusFloor();draw();
 engine={resize,showLive(){floorSelect.value='all';activeView='live';focusFloor();setView('office');},follow(agentId){
  const avatar=avatars.find(item=>item.agentId===agentId);
  if(!avatar)return;
  selected=agentId;
  renderSelection();
  floorSelect.value=String(floors.indexOf(currentVisit?.visitor===avatar?currentVisit.originalParent:avatar.group.parent));
  activeView='inside';focusFloor();
 },sync(tasks,messages){
  currentTasks=tasks;
  updateOverlay();
  for(const a of avatars){
   const next=agentStatus(tasks.filter(task=>task.agentId===a.agentId));
   a.bubble.textContent=next==='running'?'EM EXECUÇÃO':'';
   if(next!==a.status){if(next==='running'&&!reducedMotion)beginWalk(a,performance.now());if(a.status!=='idle')a.changedAt=performance.now();a.status=next;}
  }
  const latest=messages[0];
  if(lastMessage===null){lastMessage=latest?.id??'';return;}
  if(!latest||latest.id===lastMessage)return;
  lastMessage=latest.id;
  const from=units.indexOf(latest.fromCompany==='Presidência'?'Presidência Digital':latest.fromCompany),to=units.indexOf(latest.toCompany==='Presidência'?'Presidência Digital':latest.toCompany);
  if(from<0||to<0)return;
  if(latest.fromAgentId&&latest.toAgentId)startInteractionVisit(latest);
  messageParticipants=[from,to].map(index=>{
   const agentId=index===from?latest.fromAgentId:latest.toAgentId;
   // A company-level message has no individual sender. Render only the signal in that case.
   return avatars.find(avatar=>avatar.group.parent===floors[index]&&avatar.agentId===agentId);
  }).filter(Boolean);
  const start=new THREE.Vector3(6.4,floors[from].position.y+.75,4.9),end=new THREE.Vector3(6.4,floors[to].position.y+.75,4.9);
  messagePath=new THREE.QuadraticBezierCurve3(start,new THREE.Vector3(8.4,(start.y+end.y)/2,7.3),end);
  signalLine.geometry.dispose();signalLine.geometry=new THREE.BufferGeometry().setFromPoints(messagePath.getPoints(32));
  messageAt=performance.now();
 },dispose(){stopped=true;observer.disconnect();controls.dispose();signalLine.geometry.dispose();signalLine.material.dispose();signal.geometry.dispose();signal.material.dispose();renderer.dispose();finance.remove();overlay.remove();cameraBar.remove();finishInteractionVisit();visitStatus.remove();avatars.forEach(a=>a.bubble.remove());mount.replaceChildren();}};
}
if(token){load().then(()=>{if(token)dashboard()}).catch(()=>loginScreen())}else loginScreen();

function installAssistant(){
 const open=document.createElement('button');
 open.className='logout';open.textContent='Chat e integrações';
 const exit=document.getElementById('signout');exit.before(open);
 const d=document.createElement('dialog');d.className='loginbox';
 d.style.cssText='margin:auto;color:inherit;width:min(540px,94vw);max-height:88vh;overflow:auto';
 d.innerHTML='<form method="dialog"><button style="float:right">Fechar</button></form><h2>Chat operacional</h2><p>Consulte o painel ou envie uma instrução para o agente selecionado.</p><div id="commands"></div><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:28vh;overflow:auto;margin:12px 0" aria-live="polite"></pre><form id="ask"><select aria-label="Agente"></select><input required maxlength="2000" placeholder="Ex. Quantos agentes temos?" aria-label="Comando"><button type="submit">Executar</button></form><details><summary>Configurar credenciais</summary><p>Preencha somente a integração desejada. Os valores ficam no volume privado do servidor. Para n8n, use um fluxo dedicado com autenticação por cabeçalho.</p><form id="setup" autocomplete="off"></form></details>';
 root.append(d);
 const output=d.querySelector('pre'),buttons=d.querySelector('#commands'),ask=d.querySelector('#ask'),select=ask.querySelector('select'),input=ask.querySelector('input'),setup=d.querySelector('#setup');
 const say=t=>{output.textContent=t};
 let seq=0;
 async function rpc(method,params){
  const response=await api('/mcp','POST',{jsonrpc:'2.0',id:++seq,method,params});
  if(response.error||!response.result)throw Error(response.error?.message||'Resposta MCP inválida');
  return response.result;
 }
 async function command(name){
  say('Consultando…');
  try{
   if(name==='status'){
    const info=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'enterprise-chat',version:'1'}});
    const list=await rpc('tools/list',{});
    const connections=(await api('/state')).integrations;
    return say('MCP autenticado · '+info.serverInfo.name+' · '+list.tools.length+' ferramentas\n'+Object.entries(connections).map(([key,value])=>key+' · '+(value?'configuração presente':'sem configuração')).join('\n'));
   }
   const r=await rpc('tools/call',{name,arguments:{}});
   const raw=r.content[0].text;if(r.isError)return say(raw);
   const data=JSON.parse(raw);
   if(name==='listar_agentes')return say(data.length+' agentes\n'+data.map(a=>a.name+' · '+a.company).join('\n'));
   const names={pending:'Pendentes',draft:'Análises para revisão',completed:'Concluídas',running:'Em execução',submitted:'Encaminhadas',failed:'Falhas'};
   say(Object.entries(data).map(([k,v])=>(names[k]||k)+' · '+v).join('\n')||'Nenhuma tarefa registrada.');
  }catch(e){say(e.message)}
 }
 for(const [label,key] of Object.entries({Integrações:'status',Agentes:'listar_agentes',Tarefas:'resumo_tarefas',Instagram:'instagram_perfil',Facebook:'facebook_pagina'})){
  const b=document.createElement('button');b.textContent=label;b.style.margin='3px';b.onclick=()=>command(key);buttons.append(b);
 }
 open.onclick=()=>{select.replaceChildren(...state.agents.map(a=>new Option(a.name+' · '+a.company,a.id)));syncWA();d.showModal();command('status')};
 ask.onsubmit=async e=>{
  e.preventDefault();const text=input.value.trim();if(!text)return;
  const q=text.toLowerCase().replace(/[?!.]+$/,'');
  if(/^(quantos agentes temos|listar agentes|agentes|equipe)$/.test(q))return command('listar_agentes');
  if(/^(tarefas|resumo de tarefas|resumo das tarefas|quantas tarefas temos)$/.test(q))return command('resumo_tarefas');
  if(/^(status|integrações|diagnóstico)$/.test(q))return command('status');
  if(/^(?:consultar seguidores do |ver a página do |consultar perfil do )?(instagram|facebook)$/.test(q))return command(q.endsWith('instagram')?'instagram_perfil':'facebook_pagina');
  if(!state.integrations.ai&&!state.integrations.viaN8n)return say('IA sem credencial no Enterprise. As consultas do painel continuam disponíveis.');
  const agent=state.agents.find(a=>String(a.id)===select.value);if(!agent)return;
  const submit=ask.querySelector('button');if(submit.disabled)return;submit.disabled=true;say('Aguardando o agente…');
  try{
   const task=await api('/tasks','POST',{agentId:agent.id,company:agent.company,title:text.length<4?'Chat · '+text:text.slice(0,240),instructions:text});
   const result=task.status==='completed'?task:await api('/tasks/'+task.id+'/ai','POST',{});
   say(result.result||'Sem resposta registrada.');
  }catch(e){say(e.message)}finally{submit.disabled=false;await load()}
 };
 const wa=document.createElement('details');
 wa.innerHTML='<summary>WhatsApp por empresa</summary><p>Selecione a empresa e gere o QR Code quando estiver com o celular. No WhatsApp do número correspondente, abra Aparelhos conectados e toque em Conectar aparelho.</p><form autocomplete="off" style="display:grid;gap:8px"><select aria-label="Empresa do WhatsApp"></select><input type="password" name="admin" placeholder="Chave Evolution para criação"><input type="password" name="password" placeholder="Senha do painel para enviar"><div><button type="button" data-act="create">Criar instância</button> <button type="button" data-act="pair">Gerar QR Code</button> <button type="button" data-act="check">Verificar</button></div><output></output><img hidden width="240" alt="QR de pareamento"><input name="number" placeholder="Número com DDI e DDD"><textarea name="text" placeholder="Mensagem para revisão"></textarea><button type="button" data-act="send">Revisar envio</button></form>';
 setup.parentElement.after(wa);
 const company=wa.querySelector('select'),wf=wa.querySelector('form'),qr=wa.querySelector('img'),note=wa.querySelector('output');
 wf.onsubmit=e=>e.preventDefault();
 let qrTimer,qrEpoch=0;
 const clearQR=()=>{qrEpoch++;clearTimeout(qrTimer);qr.hidden=true;qr.removeAttribute('src')};
 function syncWA(){const before=company.value;company.replaceChildren(...(state.integrations.channels||[]).map(c=>new Option(c.company+' · '+c.status,c.key)));if(before)company.value=before;showWA()}
 function showWA(){
 const c=state.integrations.channels?.find(v=>v.key===company.value),missing=c?.status==='Não criada',connected=c?.status==='Conectado';
 wf.elements.admin.hidden=!missing;wf.querySelector('[data-act=create]').hidden=!missing;
 wf.querySelector('[data-act=pair]').hidden=missing||connected;
 for(const el of wf.querySelectorAll('[name=password],[name=number],[name=text],[data-act=send]'))el.hidden=!connected
 }
 function waitPair(k,epoch,until){
  const active=()=>d.open&&wa.open&&epoch===qrEpoch&&company.value===k;
  qrTimer=setTimeout(async()=>{
   if(!active())return;
   try{const r=await api('/whatsapp/'+k+'/check','POST',{});
    if(!active())return;
    if(r.status==='Conectado'){clearQR();note.textContent='WhatsApp conectado.';await load();syncWA();return}
   }catch{}
   if(!active())return;
   if(Date.now()>=until){clearQR();note.textContent='Confirme a conexão em Verificar ou gere outro código.';return}
   waitPair(k,epoch,until)
  },5000)
 }
 wa.addEventListener('toggle',()=>{if(!wa.open)clearQR()});
 company.onchange=()=>{clearQR();showWA();note.textContent='';for(const el of wf.querySelectorAll('input,textarea'))el.value=''};
 wf.onclick=async e=>{
  const action=e.target.dataset.act;if(!action)return;
  const k=company.value,c=state.integrations.channels.find(x=>x.key===k);
  const {admin,password,number,text}=Object.fromEntries(new FormData(wf));
  if(action==='send'&&!confirm('Enviar por '+c.company+' para '+number+'?\n'+text))return;
  const body=action==='create'?{admin}:action==='send'?{password,number,text,confirm:true}:{};
  clearQR();const epoch=qrEpoch;note.textContent='Consultando…';wf.elements.admin.value='';wf.elements.password.value='';
  for(const el of wf.querySelectorAll('select,button'))el.disabled=true;
  try{const r=await api('/whatsapp/'+k+'/'+action,'POST',body);
   if(!d.open)return;
   note.textContent=r.receipt?'Aceita pela Evolution · '+r.receipt:r.status;
   if(r.qr&&epoch===qrEpoch&&wa.open){qr.src=r.qr;qr.hidden=false;note.textContent='Leia o QR Code com o celular de '+c.company;waitPair(k,epoch,Date.now()+40000)}
   if(r.receipt){wf.elements.text.value='';wf.elements.number.value=''}
  }catch(err){note.textContent=err.message}
  finally{for(const el of wf.querySelectorAll('select,button'))el.disabled=false;await load();syncWA()}
 };
 d.addEventListener('close',()=>{clearQR();wf.reset();note.textContent='';wa.open=false});
 const labels={OPENAI_API_KEY:'Chave OpenAI',R2R_META_PAGE_ID:'ID da página R2R',R2R_META_PAGE_TOKEN:'Token da página',R2R_META_VERSION:'Versão da API Meta',N8N_WEBHOOK_URL:'Webhook de produção n8n',N8N_WEBHOOK_TOKEN:'Token do webhook',R2R_MCP_TOKEN:'Token dedicado para clientes MCP',password:'Senha atual do painel'};
 for(const [key,label] of Object.entries(labels)){
  const field=document.createElement('input');field.name=key;field.type='password';field.autocomplete='off';field.placeholder=label;field.setAttribute('aria-label',label);field.required=key==='password';setup.append(field);
 }
 const save=document.createElement('button');save.textContent='Salvar configuração';setup.append(save);
 setup.onsubmit=async e=>{
  e.preventDefault();save.disabled=true;
  try{
   const {password,...settings}=Object.fromEntries([...new FormData(setup)].filter(([,v])=>v));
   await api('/integrations/setup','POST',{password,settings});setup.reset();d.querySelector('details').open=false;await load();await command('status');
  }catch(e){say(e.message);setup.elements.password.value=''}finally{save.disabled=false}
 };
 d.onclose=()=>{setup.reset();input.value='';say('')};
}

// Acompanhamento — read-only projection of existing operational records.
const activityLabels={running:'Em execução',pending:'Pendente',draft:'Para revisão',submitted:'Encaminhada',failed:'Falha',completed:'Concluída',message:'Comunicado',open:'Em atendimento',won:'Ganho',lost:'Perdido',closed:'Encerrado',simulation:'Simulação',event:'Registro'};
const activityZone='America/Sao_Paulo';
const activityStamp=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:activityZone});
const activityDay=new Intl.DateTimeFormat('sv-SE',{timeZone:activityZone});
const activityTime=v=>v&&Number.isFinite(Date.parse(v))?activityStamp.format(new Date(v)):'Horário indisponível';
const activityNorm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function activityRows(data){
 const agents=new Map(data.agents.map(a=>[String(a.id),a])),rows=[];
 function add(type,id,company,agentId,at,status,title,detail,extra={}){
  const agent=agents.get(String(agentId));
  rows.push({type,id:String(id),company:company||agent?.company||'Sistema',agentId:String(agentId??''),agent:agent?.name||'Sistema',at,status,title,detail,...extra});
 }
 for(const t of data.tasks){
  const at=({running:t.startedAt,submitted:t.submittedAt,completed:t.completedAt,failed:t.failedAt,draft:t.aiExecution?.completedAt})[t.status]||t.createdAt;
  const source=t.executor==='n8n'?'n8n':t.aiExecution?'Análise de IA':({diagnostico_local:'Consulta local',openai:'OpenAI',internal:'Execução interna',meta:'Meta',anthropic:'Anthropic'})[t.executor]||t.executor||'Fila interna';
  add('Tarefa',t.id,t.company,t.agentId,at,t.status,t.title,t.queueReason||t.result||'Sem resultado registrado.',{source,task:t});
 }
 for(const m of data.messages){
  const to=agents.get(String(m.toAgentId))?.name||m.toCompany;
  add('Comunicação',m.id,m.fromCompany,m.fromAgentId,m.at,'message','Mensagem para '+to,m.text,{source:'Destino · '+m.toCompany});
 }
 for(const o of data.operations||[])for(const c of o.cases||[])add('CRM',c.id,o.company,c.agentId,c.completedAt||c.startedAt,c.stage,'Atendimento '+c.id,'Abertura em '+activityTime(c.startedAt),{source:'CRM interno'});
 for(const o of data.trading?.paperOrders||[])add('Trading',o.id,tradingUnit,o.agentId,o.createdAt,'simulation','Simulação · '+o.symbol,(o.side==='buy'?'Compra':o.side==='sell'?'Venda':o.side)+' · Quantidade '+o.quantity+' · Preço '+o.fillPrice,{source:'Simulador sem ordem real'});
 for(const e of new Map([...(data.channelHistory||[]),...data.events].map(e=>[e.id,e])).values()){
  const company=companies.find(c=>e.text?.startsWith(c+' ·')||e.text?.endsWith('para '+c));
  add(e.type==='whatsapp'?'WhatsApp':'Evento',e.id,company,null,e.time,'event',e.text,e.type,{source:'Histórico operacional'});
 }
 return rows.sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0));
}
function mountActivity(){
 const el=document.createElement('section');
 el.id='activityPage';el.className='hidden';
 document.getElementById('eventsPage').after(el);
 el.innerHTML=`<style>
 .content.monitoring>.kpis,.content.monitoring>header .intro,.content.monitoring>header h1,.content.monitoring>header .eyebrow,.content.monitoring .header-right .online{display:none}
 .content.monitoring>header:before{content:'Acompanhamento';font-weight:700;font-size:clamp(20px,2vw,27px)}
 #activityPage{--surface:#111f2e;--fg:#edf5fc;--hint:#abc0d4;--line:#304259;--accent:#64d8ca;--soft:#183139;--warn:#ffbd71;--bad:#ff958f;--blue:#88c6ff;color:var(--fg);font:14px/1.5 'DM Sans',Arial,sans-serif;padding-bottom:24px;min-width:0}
 [data-theme=light] #activityPage{--surface:#fff;--fg:#152b43;--hint:#4f637a;--line:#d1dfeb;--accent:#086a60;--soft:#e7f7f4;--warn:#91500a;--bad:#ae3036;--blue:#155ca1}
 #activityPage :is(button,input,select,dialog){font:inherit;background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:9px;padding:9px 12px;min-width:0;max-width:100%}
 #activityPage button{cursor:pointer;text-align:left}#activityPage button:hover,#activityPage [aria-pressed=true]{border-color:var(--accent);background:var(--soft)}
 #activityPage button:disabled{opacity:.48;cursor:default}
 #activityPage .ac-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:12px 0}
 #activityPage .ac-muted,#activityPage small{color:var(--hint);font-size:13px;display:block}
 #activityPage .ac-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:9px;margin:16px 0}
 #activityPage .ac-stats b{font-size:23px;display:block;line-height:1.35}
 #activityPage .ac-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px;margin-bottom:14px}
 #activityPage .ac-search{grid-template-columns:minmax(210px,2fr) repeat(2,minmax(140px,1fr))}@media(max-width:880px){#activityPage .ac-search{grid-template-columns:1fr 1fr}#activityPage .ac-search label:first-child{grid-column:1/-1}}
 #activityPage label{display:grid;gap:4px;color:var(--hint);font-size:13px;min-width:0}
 #activityPage label>*{width:100%;height:41px}
 #activityPage .ac-list{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--surface)}
 #activityPage .ac-row{width:100%;border:0;border-radius:0;border-bottom:1px solid var(--line);display:grid;grid-template-columns:134px minmax(145px,1fr) minmax(170px,2fr) 124px 14px;align-items:center;gap:14px;padding:15px}
 #activityPage .ac-head{font-size:12px;color:var(--hint)}
 #activityPage .ac-row>*{min-width:0;overflow-wrap:anywhere}
 #activityPage .ac-row:last-child{border:0}
 #activityPage .ac-title,#activityPage .ac-preview{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
 #activityPage .ac-preview{margin-top:4px}
 #activityPage .ac-state{font-size:13px;font-weight:600;color:var(--blue)}
 #activityPage [data-s=failed],#activityPage [data-s=lost]{color:var(--bad)}
 #activityPage [data-s=pending],#activityPage [data-s=draft]{color:var(--warn)}
 #activityPage [data-s=completed],#activityPage [data-s=won],#activityPage [data-s=running]{color:var(--accent)}
 #activityPage dialog{width:min(680px,92vw);margin:auto;max-height:86vh;overflow:auto;padding:22px;overflow-wrap:anywhere}
 #activityPage dialog::backdrop{background:#051321af}
 #activityPage .ac-detail{white-space:pre-wrap;line-height:1.65;border-top:1px solid var(--line);padding:13px 0}
 #activityPage .ac-empty{padding:28px;text-align:center}
 @media(max-width:1120px){#activityPage .ac-row{grid-template-columns:1fr auto;gap:7px 14px}#activityPage .ac-row>:nth-child(3){grid-row:3;grid-column:1/-1}#activityPage .ac-row>:nth-child(2){grid-row:2;grid-column:1/-1}#activityPage .ac-row>:last-child{display:none}#activityPage .ac-head{display:none}}
 </style>
 <div class="ac-bar"><span id="ac-sync" class="ac-muted" role="status"></span><button id="ac-reset">Limpar filtros</button></div>
 <div class="ac-fields"><label>Empresa<select id="ac-company"></select></label><label>Agente<select id="ac-agent"></select></label><label>Tipo<select id="ac-type"><option value="">Todos os tipos</option></select></label><label>Situação<select id="ac-state"><option value="">Todas as situações</option></select></label></div>
 <div class="ac-fields ac-search"><label>Buscar no histórico<input id="ac-q" type="search" placeholder="Tarefa, agente, resultado ou identificador"></label><label>De<input id="ac-from" type="date"></label><label>Até<input id="ac-to" type="date"></label></div>
 <div class="ac-stats" id="ac-stats"></div>
 <div class="ac-bar"><strong id="ac-count"></strong><span class="ac-muted">Horário de Brasília · Selecione um registro para ver detalhes</span></div>
 <div class="ac-list"><div class="ac-row ac-head"><b>Última atividade</b><b>Agente e empresa</b><b>Atividade e resultado</b><b>Situação</b><span></span></div><div id="ac-rows"></div></div>
 <div class="ac-bar"><button id="ac-prev">Anterior</button><span id="ac-page"></span><button id="ac-next">Próxima</button></div>
 <small>Comunicações agrupadas pela empresa de origem. Eventos gerais sem empresa identificada aparecem em Sistema. O histórico operacional mantém os últimos 250 eventos.</small>
 <dialog aria-label="Detalhes da atividade"><div class="ac-bar"><strong>Detalhes da atividade</strong><button id="ac-close">Fechar</button></div><div id="ac-body"></div></dialog>`;
 const get=k=>el.querySelector('#ac-'+k),val=k=>get(k).value,dialog=el.querySelector('dialog');
 let page=0,visible=[],last='',active=null;
 const limit=15;
 function options(key,values,all){const old=val(key);get(key).replaceChildren(new Option(all,''),...values.map(([k,v])=>new Option(v,k)));if(values.some(([k])=>String(k)===old))get(key).value=old}
 options('company',[...new Set([...state.agents.map(a=>a.company),'Sistema'])].map(c=>[c,c]),'Todas as empresas');
 function agents(){options('agent',state.agents.filter(a=>!val('company')||a.company===val('company')).map(a=>[a.id,a.name]),'Todos os agentes')}
 agents();
 options('type',['Tarefa','Comunicação','CRM','WhatsApp','Trading','Evento'].map(t=>[t,t]),'Todos os tipos');
 options('state',Object.entries(activityLabels),'Todas as situações');
 const block=(label,v)=>v?'<div class="ac-detail"><small>'+esc(label)+'</small>'+esc(v)+'</div>':'';
 function details(r){
  const t=r.task||{},h=t.activityHistory||[];
  const html=block(r.type+' · '+(activityLabels[r.status]||r.status),r.title)+block('Responsável',r.agent+' · '+r.company)+block('Origem',r.source)+block('Solicitação',t.instructions!==r.title?t.instructions:'')+block(r.status==='failed'?'Falha registrada':r.status==='pending'?'Motivo da espera':'Resultado ou registro',r.detail)+block('Criada em',t.createdAt&&activityTime(t.createdAt))+block('Última atividade',activityTime(r.at))+block('Identificador',r.id)+block('Execução da IA',t.aiExecution?.id)+block('Execução n8n',t.n8nExecutionId)+block('Ciclo',t.cycle)+block('Análise anterior',t.draft&&!String(r.detail).includes(t.draft)?t.draft:'')+(h.length?'<strong>Etapas anteriores</strong>'+h.slice().reverse().map(a=>block(activityTime(a.at)+' · '+(activityLabels[a.status]||a.status),[a.executor,a.result,a.executionId].filter(Boolean).join(' · ')||'Etapa registrada')).join(''):'');
  if(get('body').innerHTML!==html)get('body').innerHTML=html;
 }
 function render(){
  const rows=activityRows(state),q=activityNorm(val('q').trim()),from=val('from'),to=val('to'),status=val('state');
  const selectedCompany=val('company'),selectedAgent=val('agent'),selectedType=val('type');
  const base=rows.filter(r=>{
   if(selectedCompany&&r.company!==selectedCompany||selectedAgent&&r.agentId!==selectedAgent||selectedType&&r.type!==selectedType)return false;
   if(from||to){if(!Number.isFinite(Date.parse(r.at)))return false;const d=activityDay.format(new Date(r.at));if(from&&d<from||to&&d>to)return false}
   return !q||activityNorm([r.id,r.agent,r.company,r.title,r.detail,r.task?.instructions,r.task?.n8nExecutionId,r.task?.aiExecution?.id,...(r.task?.activityHistory||[]).map(a=>a.result)].join(' ')).includes(q)
  });
  const filtered=status?base.filter(r=>r.status===status):base;
  const pages=Math.max(1,Math.ceil(filtered.length/limit));page=Math.min(page,pages-1);
  visible=filtered.slice(page*limit,(page+1)*limit);
  const stats=[['','Registros'],['running','Em execução'],['pending','Pendentes'],['draft','Para revisão'],['completed','Concluídas'],['failed','Falhas']].map(([k,label])=>'<button data-filter="'+k+'" aria-pressed="'+(k===status)+'"><small>'+label+'</small><b data-s="'+k+'">'+(k?base.filter(r=>r.status===k).length:base.length)+'</b></button>').join('');
  if(get('stats').innerHTML!==stats)get('stats').innerHTML=stats;
  get('count').textContent=filtered.length+(filtered.length===1?' registro · ':' registros · ')+(val('company')||'Todas as empresas');
  get('page').textContent='Página '+(page+1)+' de '+pages;
  get('prev').disabled=!page;get('next').disabled=page+1>=pages;
  const html=visible.map((r,i)=>'<button class="ac-row" data-row="'+i+'"><span>'+esc(activityTime(r.at))+'<small>'+esc(r.type)+'</small></span><span><b>'+esc(r.agent)+'</b><small>'+esc(r.company)+'</small></span><span><b class="ac-title">'+esc(r.title)+'</b><small class="ac-preview">'+esc(String(r.detail||'').slice(0,190))+'</small></span><span class="ac-state" data-s="'+esc(r.status)+'">'+esc(activityLabels[r.status]||r.status)+'</span><span aria-hidden="true">›</span></button>').join('')||'<div class="ac-empty">'+(from&&to&&from>to?'A data inicial deve ser anterior ou igual à final.':'Nenhum registro encontrado com esses filtros.')+'</div>';
  if(html!==last){get('rows').innerHTML=html;last=html}
  if(active&&dialog.open){const row=rows.find(r=>r.id===active.id&&r.type===active.type&&r.company===active.company);if(row)details(row)}
  get('sync').textContent='Atualização automática a cada 5 s · Última consulta '+activityTime(state.serverTime);
 }
 el.oninput=e=>{if(!e.target.matches('select,input'))return;if(e.target===get('company'))agents();page=0;render()};
 el.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b===get('close')){dialog.close();return}
  if(b.dataset.row!=null){active=visible[+b.dataset.row];details(active);dialog.showModal();dialog.scrollTop=0;return}
  if(b===get('reset')){el.querySelectorAll('select,input').forEach(x=>x.value='');agents();page=0}
  else if(b.dataset.filter!=null){get('state').value=b.dataset.filter;page=0}
  else if(b===get('prev'))page=Math.max(0,page-1);else if(b===get('next'))page++;else return;
  render()
 };
 el.refreshActivity=render;
}

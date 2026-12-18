import express from 'express';
import {openaiDraft} from './ai/openai.js';
import {agentModel,agentPrompt} from './agents/index.js';
import {TRADING_COMPANY,TRADING_TEAM,installTradingRoutes} from './trading/desk.js';
import {tradingCollector} from './trading/collector.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const base=path.dirname(fileURLToPath(import.meta.url));
const app=express();
app.disable('x-powered-by');
app.use(express.json({limit:'48kb'}));
const folder=process.env.DATA_DIR||path.join(process.cwd(),'state');
fs.mkdirSync(folder,{recursive:true});
const file=path.join(folder,'data.json');
const passwordFile=path.join(folder,'.app-password');
if(fs.existsSync(passwordFile))process.env.APP_PASSWORD=fs.readFileSync(passwordFile,'utf8');
const resetFile=path.join(folder,'.password-reset.json');
const requestPattern=/^[a-f0-9]{32}$/;
const resetDigest=(id,code)=>crypto.createHash('sha256').update(id+':'+code).digest('hex');
function writePrivateFile(target,value){
 const temporary=target+'.'+crypto.randomUUID()+'.tmp';
 try{fs.writeFileSync(temporary,value,{mode:0o600,flag:'wx'});fs.renameSync(temporary,target);}
 catch(error){try{fs.unlinkSync(temporary);}catch{}throw error;}
}
if(process.argv[2]==='--issue-reset-code'){
 const requestId=process.argv[3];
 if(!requestPattern.test(requestId??'')){console.error('Informe o identificador de solicitação da tela de login.');process.exit(1);}
 const code=crypto.randomBytes(32).toString('base64url');
 writePrivateFile(resetFile,JSON.stringify({requestId,digest:resetDigest(requestId,code),expiresAt:Date.now()+15*60*1000}));
 console.log(code);
 process.exit(0);
}
const departments=[
 ['Ruan Marcos','Presidência','Direção estratégica'],
 ['Gerente de Marketing','R2R Marketing Digital','Coordenação'],['Prospector','R2R Marketing Digital','Prospecção'],['Consultor Comercial','R2R Marketing Digital','Vendas'],['Gestor Meta Ads','R2R Marketing Digital','Meta Ads'],['Gestor Google Ads','R2R Marketing Digital','Google Ads'],['Designer','R2R Marketing Digital','Design'],['Produtor de Conteúdo','R2R Marketing Digital','Conteúdo'],['Especialista SEO','R2R Marketing Digital','SEO'],['Engenheiro de Software','R2R Marketing Digital','Desenvolvimento'],['Especialista em IA','R2R Marketing Digital','Automação'],
 ['Gerente de Cobrança','R&R Estratégia & Performance','Gestão'],['Analista de Carteiras','R&R Estratégia & Performance','Carteiras'],['Negociador','R&R Estratégia & Performance','Negociação'],['Especialista em Cobrança','R&R Estratégia & Performance','Recuperação'],['Analista Financeiro','R&R Estratégia & Performance','Financeiro'],['Prospector B2B','R&R Estratégia & Performance','Comercial'],['Prestação de Contas','R&R Estratégia & Performance','Relatórios'],
 ['Gerente de Bronzeamento','R&R Bronzeamento','Gestão'],['Recepcionista','R&R Bronzeamento','Atendimento'],['Agendamento','R&R Bronzeamento','Agenda'],['Consultor de Vendas','R&R Bronzeamento','Vendas'],['Marketing Bronzeamento','R&R Bronzeamento','Marketing'],['Pós-Venda','R&R Bronzeamento','Relacionamento']
];
const agents=[...departments.map(([name,company,role],i)=>({id:i+1,name,company,role})),...TRADING_TEAM];
let store={tasks:[],messages:[],events:[]};
try{const loaded=JSON.parse(fs.readFileSync(file,'utf8'));if(Array.isArray(loaded.tasks)&&Array.isArray(loaded.events)&&Array.isArray(loaded.messages))store=loaded;}catch{}
// Keep per-task transitions separate from the bounded operational feed.
function taskSnapshot(t){
 const at=({pending:t.createdAt,running:t.startedAt,failed:t.failedAt,submitted:t.submittedAt,draft:t.aiExecution?.completedAt,completed:t.completedAt})[t.status]||t.createdAt;
 return {status:t.status,at,executor:t.executor,result:t.result||undefined,executionId:t.n8nExecutionId||t.aiExecution?.id};
}
const lastTaskState=new Map(store.tasks.map(t=>[t.id,taskSnapshot(t)]));
function trackTransitions(){
 for(const task of store.tasks){
  const prior=lastTaskState.get(task.id),next=taskSnapshot(task);
  if(prior&&(prior.status!==next.status||prior.at!==next.at||prior.result!==next.result)){
   if(!Array.isArray(task.activityHistory))task.activityHistory=[];
   task.activityHistory.push(prior);
  }
  lastTaskState.set(task.id,next);
 }
}
function save(){trackTransitions();const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(store,null,2),{mode:0o600});fs.renameSync(temp,file);}
function log(type,text){store.events.unshift({id:crypto.randomUUID(),type,text,time:new Date().toISOString()});if(type==='whatsapp'){store.channelHistory??=[];store.channelHistory.unshift(store.events[0])}store.events=store.events.slice(0,250);save();}
const sessions=new Map();
function equal(a,b){return crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(),crypto.createHash('sha256').update(b).digest());}
app.get('/api/health',(_req,res)=>res.json({ok:true,configured:!!process.env.APP_PASSWORD}));
app.post('/api/login',(req,res)=>{
 const pass=typeof req.body.password==='string'?req.body.password:'';
 if(!process.env.APP_PASSWORD)return res.status(503).json({error:'Defina APP_PASSWORD nas variáveis de ambiente do EasyPanel.'});
 if(!equal(pass,process.env.APP_PASSWORD))return res.status(401).json({error:'Senha inválida'});
 const token=crypto.randomBytes(32).toString('hex');
 sessions.set(token,Date.now()+8*60*60*1000);
 res.json({token});
});
function validNewPassword(password){
 return typeof password==='string'&&password.length>=16&&password.length<=128&&password.trim()===password&&!/[\u0000-\u001f\u007f]/.test(password)&&!equal(password,process.env.APP_PASSWORD??'');
}
function invalidNewPassword(res){
 return res.status(400).json({error:'Use uma senha nova de 16 a 128 caracteres, sem espaços nas extremidades.'});
}
function saveNewPassword(password,res){
 try{writePrivateFile(passwordFile,password);}
 catch{return res.status(503).json({error:'Não foi possível salvar a senha no armazenamento persistente.'});}
 process.env.APP_PASSWORD=password;
 sessions.clear();
 return res.json({ok:true});
}
app.post('/api/password/reset/request',(_req,res)=>{
 res.set('Cache-Control','no-store').status(201).json({requestId:crypto.randomBytes(16).toString('hex')});
});
app.post('/api/password/reset',(req,res)=>{
 const {requestId,code,newPassword}=req.body||{};
 res.set('Cache-Control','no-store');
 const invalid=()=>res.status(403).json({error:'Código inválido, expirado ou já utilizado.'});
 if(typeof requestId!=='string'||!requestPattern.test(requestId)||typeof code!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(code))return invalid();
 let reset;
 try{reset=JSON.parse(fs.readFileSync(resetFile,'utf8'));}catch{return invalid();}
 if(reset?.requestId!==requestId||typeof reset.digest!=='string'||!Number.isFinite(reset.expiresAt)||reset.expiresAt<=Date.now()||!equal(reset.digest,resetDigest(requestId,code)))return invalid();
 if(!validNewPassword(newPassword))return invalidNewPassword(res);
 try{fs.unlinkSync(resetFile);}catch{return invalid();}
 return saveNewPassword(newPassword,res);
});
// Stateless MCP over HTTP. Read-only tools, no task content or credentials.
const profiles={
 instagram_perfil:{description:'Consultar perfil, seguidores e publicações do Instagram da R2R.',fields:'instagram_business_account{id,username,followers_count,media_count}'},
 facebook_pagina:{description:'Consultar a página do Facebook da R2R e o número de seguidores.',fields:'name,followers_count,fan_count'}
};
function metaReady(){
 return /^\d{5,25}$/.test(process.env.R2R_META_PAGE_ID||'')&&!!process.env.R2R_META_PAGE_TOKEN?.trim()&&/^v\d{1,3}\.\d$/.test(process.env.R2R_META_VERSION||'');
}
async function profile(name){
 if(!metaReady())throw Error('Configure o ID da página, token e versão da API Meta da R2R.');
 const page=process.env.R2R_META_PAGE_ID;
 const url=new URL('https://graph.facebook.com/'+process.env.R2R_META_VERSION+'/'+page);
 url.searchParams.set('fields',profiles[name].fields);
 const response=await fetch(url,{headers:{Authorization:'Bearer '+process.env.R2R_META_PAGE_TOKEN.trim()},redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Meta HTTP '+response.status);
 const data=await response.json();
 if(data.id!==page)throw Error('Página divergente');
 if(name==='instagram_perfil'){
  const ig=data.instagram_business_account;
  if(ig?.username!=='r2rmarketingdigitall'||!Number.isInteger(ig.followers_count))throw Error('Perfil ou métricas indisponíveis');
  return {instagram:ig.username,seguidores:ig.followers_count,publicacoes:ig.media_count};
 }
 if(!data.name||!Number.isInteger(data.followers_count))throw Error('Métricas da página indisponíveis');
 return {facebook:data.name,seguidores:data.followers_count,curtidas:data.fan_count};
}
function profileCommand(task){
 if(task.company!=='R2R Marketing Digital'||(task.instructions?.trim()&&task.instructions.trim()!==task.title.trim()))return;
 const match=/^(?:consultar|ver|mostrar) (?:o perfil|a página|os seguidores|seguidores|perfil|métricas) (?:do |no |da )?(instagram|facebook)[.!?]?$/i.exec(task.title.trim());
 if(match)return match[1].toLowerCase()==='instagram'?'instagram_perfil':'facebook_pagina';
}
async function runProfile(task,res){
 task.startedAt=new Date().toISOString();delete task.failedAt;task.status='running';task.executor='meta';log('task_running','Consulta Meta: '+task.title);
 try{
  const result=await profile(profileCommand(task));
  task.result=JSON.stringify(result);task.completedAt=new Date().toISOString();task.status='completed';task.completedAt=new Date().toISOString();
 }catch{
  task.failedAt=new Date().toISOString();task.status='failed';task.result=metaReady()?'Consulta Meta falhou. Verifique o acesso à página e ao Instagram.':'Configure R2R_META_PAGE_ID, R2R_META_PAGE_TOKEN e R2R_META_VERSION.';
 }
 log('task_'+task.status,'Consulta Meta: '+task.title);
 return task.status==='completed'?res.json(task):res.status(502).json({error:task.result,task});
}
async function enterpriseMcp(req,res){
 res.set('Cache-Control','no-store');
 const {id,method,params={},jsonrpc}=req.body??{};
 const reply=result=>res.json({jsonrpc:'2.0',id,result});
 const error=(code,message)=>res.json({jsonrpc:'2.0',id:id??null,error:{code,message}});
 if(jsonrpc!=='2.0'||typeof method!=='string'||!params||typeof params!=='object'||Array.isArray(params))return error(-32600,'Invalid Request');
 if(id===undefined)return res.status(202).end();
 if(typeof id!=='string'&&!Number.isInteger(id))return error(-32600,'Invalid id');
 if(method==='initialize')return reply({protocolVersion:'2025-06-18',capabilities:{tools:{listChanged:false}},serverInfo:{name:'r2r-enterprise',version:'1.0.0'}});
 if(method==='ping')return reply({});
 const tools=[
  ...Object.entries(profiles).map(([name,{description}])=>({name,description})),
  {name:'indicadores_setoriais',description:'Volumes internos e pendências por empresa.'},
  {name:'auditar_rotinas',description:'Último ciclo, IDs e evidências de análise interna.'},
  {name:'listar_agentes',description:'Consulta os agentes cadastrados e suas funções.'},
  {name:'resumo_tarefas',description:'Conta tarefas por estado sem divulgar o conteúdo.'}
 ];
 if(method==='tools/list')return reply({tools:tools.map(t=>({...t,inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:Object.hasOwn(profiles,t.name)}}))});
 if(method!=='tools/call')return error(-32601,'Method not found');
 const args=params.arguments===undefined?{}:params.arguments;
 if(!tools.some(t=>t.name===params.name)||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)return error(-32602,'Invalid params');
 if(Object.hasOwn(profiles,params.name)){
  try{return reply({content:[{type:'text',text:JSON.stringify(await profile(params.name))}]});}
  catch{return reply({isError:true,content:[{type:'text',text:metaReady()?'Falha ao consultar a conta Meta da R2R.':'Meta da R2R sem configuração completa.'}]});}
 }
 if(['indicadores_setoriais','auditar_rotinas'].includes(params.name)){
  const info=params.name==='indicadores_setoriais'?heads.map(h=>indicators(h)):store.tasks.filter(t=>t.cycle).slice(0,6).map(t=>({ciclo:t.cycle,id:t.id,agente:t.agentId,data:t.createdAt,status:t.status,executor:t.executor,ia:t.aiExecution?.id,bloqueio:queueReason(t)}));
  return reply({content:[{type:'text',text:JSON.stringify(info)}]});
 }
 const data=params.name==='listar_agentes'?agents.map(({id,name,company,role})=>({id,name,company,role})):store.tasks.reduce((counts,{status})=>{counts[status]=(counts[status]||0)+1;return counts},Object.create(null));
 return reply({content:[{type:'text',text:JSON.stringify(data)}]});
}
app.all('/api/mcp',(req,res,next)=>{
 if(req.get('origin')&&req.get('origin')!=='https://'+req.get('host'))return res.sendStatus(403);
 if(req.method!=='POST')return res.set('Allow','POST').sendStatus(405);
 const secret=process.env.R2R_MCP_TOKEN?.trim();
 if(secret?.length>=32&&equal(req.get('authorization')||'','Bearer '+secret))return enterpriseMcp(req,res);
 next();
});
const tickets=new Map();
app.post('/api/bridge/claim',(req,res)=>{
 res.set('Cache-Control','no-store');
 const body=req.body;
 const raw=body?.ticket??(body&&Object.keys(body).length===1?body['']:undefined);
 const ticket=typeof raw==='string'?raw.trim().replace(/^=(?=[a-f0-9]{64}$)/,''):'';
 const item=tickets.get(ticket);
 if(!item)console.warn('R2R autenticação n8n:',!ticket?'campo ticket ausente':!/^[a-f0-9]{64}$/.test(ticket)?'formato inválido':'ticket expirado, reutilizado ou de outra instância');
 if(!item||Date.now()>item.until)return res.sendStatus(403);
 tickets.delete(ticket);item.claimed=true;
 res.json({id:item.id,prompt:item.prompt});
});
async function throughN8n(task,instructions,input){
 const ticket=crypto.randomBytes(32).toString('hex'),item={id:task.id,prompt:instructions+'\nSomente análise interna em português. Não execute ações externas.\n'+input,until:Date.now()+60000};
 tickets.set(ticket,item);task.bridge='requested';
 try{
 const r=await fetch('https://n8n-n8n.ke4n49.easypanel.host/webhook/r2r-enterprise-internal-v1',{method:'POST',redirect:'error',signal:AbortSignal.timeout(95000),headers:{'content-type':'application/json'},body:JSON.stringify({ticket})});
 task.bridge=item.claimed?'authenticated':'unconfirmed';
 if(!r.ok)throw Error((item.claimed?'Autenticação aceita. ':'Autenticação não concluída. ')+'n8n HTTP '+r.status+' · confira a execução no fluxo Analise autenticada v1');
 const o=await r.json();
 if(!item.claimed||o.taskId!==task.id||!/^\d+$/.test(o.executionId)||typeof o.evidence!=='string'||!o.evidence.trim())throw Error('n8n sem evidência correlacionada');
 task.bridge='completed';task.n8nExecutionId=String(o.executionId);
 return {ok:true,json:async()=>({id:'n8n-'+o.executionId,model:'gpt-4.1-mini',content:[{type:'text',text:o.evidence}]})};
 }finally{tickets.delete(ticket)}
}
const divisions={'marketing':departments[1][1],'cobranca':departments[11][1],'bronzeamento':departments[18][1]};
const crmFile=path.join(folder,'.operations.json');
const ops=fs.existsSync(crmFile)?JSON.parse(fs.readFileSync(crmFile,'utf8')):{};
function saveOps(){fs.writeFileSync(crmFile+'.tmp',JSON.stringify(ops),{mode:0o600});fs.renameSync(crmFile+'.tmp',crmFile)}
function space(k){return ops[k]??={cases:[],presence:{}}}
app.use('/api/v1/crm/:division',(req,res,next)=>{
 const k=req.params.division;
 if(!Object.hasOwn(divisions,k))return res.sendStatus(404);
 const crm=space(k),bearer=req.get('authorization')||'';
 const internal=(sessions.get(bearer.replace(/^Bearer /,''))||0)>Date.now();
 if(!internal&&(!crm.digest||!bearer.startsWith('Bearer ')||!equal(crypto.createHash('sha256').update(bearer.slice(7)).digest('hex'),crm.digest)))return res.sendStatus(401);
 res.set('Cache-Control','no-store');
 const data=req.body||{},now=new Date().toISOString(),team=agents.filter(a=>a.company===divisions[k]);
 if(req.method==='GET'&&req.path==='/')return res.json({division:k,team,cases:crm.cases,presence:crm.presence});
 if(req.method!=='POST')return res.sendStatus(405);
 if(req.path==='/key'&&internal){
  if(data.action==='revoke'){delete crm.digest;saveOps();return res.json({ok:true})}
  if(data.action!=='create'||crm.digest)return res.sendStatus(409);
  const token=crypto.randomBytes(32).toString('hex');crm.digest=crypto.createHash('sha256').update(token).digest('hex');saveOps();return res.json({token});
 }
 const agent=team.find(a=>a.id===data.agentId);
 if(!agent)return res.status(400).json({error:'Agente inválido para esta operação.'});
 if(req.path==='/presence'&&['online','offline'].includes(data.status)){
  crm.presence[agent.id]={at:now,status:data.status};saveOps();return res.json(crm.presence[agent.id]);
 }
 if(req.path!=='/cases'||typeof data.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(data.id))return res.status(400).json({error:'Use um ID alfanumérico sem espaços.'});
 let c=crm.cases.find(x=>x.id===data.id);
 if(c&&c.agentId!==agent.id)return res.status(409).json({error:'Atendimento de outro agente.'});
 if(c&&c.stage===data.stage)return res.json(c);
 if(!c&&data.stage==='open'&&typeof data.customer==='string'&&data.customer.trim()&&data.customer.length<=100){
  c={id:data.id,agentId:agent.id,customer:data.customer.trim(),stage:'open',startedAt:now};crm.cases.unshift(c);
 }else if(c?.stage==='open'&&['won','lost','closed'].includes(data.stage)){
  c.stage=data.stage;c.completedAt=now;
 }else return res.status(409).json({error:'Confira cliente, ID e etapa.'});
 saveOps();log('crm',agent.name+' · atendimento '+c.id+' · '+c.stage);return res.json(c);
});
function crmSummary(){return Object.entries(divisions).map(([key,company])=>{const c=space(key);return {key,company,configured:!!c.digest,cases:c.cases,presence:c.presence}})}
app.post('/api/trading/collector', tradingCollector.ingest);
app.use('/api',(req,res,next)=>{
 const token=(req.get('authorization')||'').replace(/^Bearer /,'');
 const expires=sessions.get(token);
 if(!expires||expires<Date.now()){sessions.delete(token);return res.status(401).json({error:'Sessão inválida ou expirada'});}
 next();
});
const waBase='https://r2rmarketingdigital-evolution-api.ke4n49.easypanel.host';
const waKeys=Object.keys(divisions),waLocks=new Set(),waCache={};
const waName=k=>'enterprise3d-r2r-'+k;
const waFile=k=>path.join(folder,'.wa-'+k+'.json');
function waKey(k){try{return JSON.parse(fs.readFileSync(waFile(k),'utf8')).key}catch{return null}}
function waList(){return waKeys.map(k=>({key:k,company:divisions[k],name:waName(k),status:!waKey(k)?'Não criada':Date.now()-(waCache[k]?.time||0)>300000?'Verificar':waCache[k].status}))}
async function waCall(route,key,data){
 const r=await fetch(waBase+route,{method:data?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{apikey:key,'content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
 if(!r.ok)throw Error('Evolution HTTP '+r.status);
 return r.json()
}
async function waCheck(k){
 const status=await waCall('/instance/connectionState/'+waName(k),waKey(k));
 if(status.instance?.instanceName!==waName(k))throw Error('Instância não confirmada');
 return waCache[k]={time:Date.now(),status:status.instance.state==='open'?'Conectado':'Pareamento pendente'}
}
app.post('/api/whatsapp/:division/:action',async(req,res)=>{
 res.set('Cache-Control','no-store');
 const {division:k,action}=req.params;
 if(!waKeys.includes(k)||!['create','check','pair','send'].includes(action))return res.sendStatus(404);
 const {admin,password,number,text,confirm}=req.body||{},name=waName(k);
 if(action==='send'&&(!process.env.APP_PASSWORD||typeof password!=='string'||!equal(password,process.env.APP_PASSWORD)))return res.status(403).json({error:'Confirme a senha do painel.'});
 if(waLocks.has(k))return res.status(409).json({error:'Operação em andamento.'});
 waLocks.add(k);
 try{
  if(action==='create'){
   if(fs.existsSync(waFile(k))||typeof admin!=='string'||!/^[!-~]{12,512}$/.test(admin))return res.status(400).json({error:'Verifique a chave de criação ou a instância existente.'});
   const key=crypto.randomBytes(32).toString('hex');
   const created=await waCall('/instance/create',admin,{instanceName:name,integration:'WHATSAPP-BAILEYS',token:key,qrcode:false,readMessages:false,readStatus:false,alwaysOnline:false});
   if(created.instance?.instanceName!==name)throw Error('Criação não confirmada');
   fs.writeFileSync(waFile(k),JSON.stringify({key}),{mode:0o600,flag:'wx'});
   log('whatsapp','Instância criada para '+divisions[k]);
  }
  if(!waKey(k))return res.status(409).json({error:'Crie a instância desta empresa.'});
  const {status}=await waCheck(k);
  if(action==='pair'&&status!=='Conectado'){
   const qr=await waCall('/instance/connect/'+name,waKey(k));
   if(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(qr.base64||''))throw Error('QR indisponível');
   return res.json({status,qr:qr.base64})
  }
  if(action==='send'){
   if(status!=='Conectado'||confirm!==true||typeof number!=='string'||!/^\d{10,15}$/.test(number)||typeof text!=='string'||!text.trim()||text.length>3000)return res.status(400).json({error:'Confira conexão, número e texto.'});
   const receipt=await waCall('/message/sendText/'+name,waKey(k),{number,text:text.trim()});
   if(!receipt.key?.id)throw Error('Envio sem confirmação');
   log('whatsapp',divisions[k]+' · solicitação aceita pela Evolution · '+receipt.key.id);
   return res.json({status,receipt:receipt.key.id})
  }
  res.json({status})
 }catch(e){delete waCache[k];res.status(502).json({error:(/^Evolution HTTP \d+$/.test(e.message)?e.message:'Operação sem confirmação')+' · '+divisions[k]+'. Verifique a instância antes de repetir.'})}
 finally{waLocks.delete(k)}
});

app.post('/api/mcp',enterpriseMcp);
app.post('/api/password',(req,res)=>{
 const {currentPassword,newPassword}=req.body||{};
 if(typeof currentPassword!=='string'||!process.env.APP_PASSWORD||!equal(currentPassword,process.env.APP_PASSWORD))return res.status(403).json({error:'Senha atual inválida.'});
 if(!validNewPassword(newPassword))return invalidNewPassword(res);
 return saveNewPassword(newPassword,res);
});

const configPath=path.join(folder,'.r2r-integrations.json');
const configNames=['OPENAI_API_KEY','R2R_META_PAGE_ID','R2R_META_PAGE_TOKEN','R2R_META_VERSION','N8N_WEBHOOK_URL','N8N_WEBHOOK_TOKEN','R2R_MCP_TOKEN'];
let savedConfig={};
if(fs.existsSync(configPath)){
 try{savedConfig=JSON.parse(fs.readFileSync(configPath,'utf8'))||{};}catch{console.error('Configuração de integrações ilegível');}
}
for(const k of configNames)if(typeof savedConfig[k]==='string'&&!process.env[k])process.env[k]=savedConfig[k];
const webhookValid=value=>/^https:\/\/n8n-n8n\.ke4n49\.easypanel\.host\/webhook\/[a-zA-Z0-9_-]{6,160}$/.test(value);
app.post('/api/integrations/setup',async(req,res)=>{
 res.set('Cache-Control','no-store');
 const {password,settings}=req.body||{};
 if(typeof password!=='string'||!process.env.APP_PASSWORD||!equal(password,process.env.APP_PASSWORD))return res.status(403).json({error:'Confirme a senha do painel.'});
 if(!settings||typeof settings!=='object'||Array.isArray(settings))return res.sendStatus(400);
 const keys=Object.keys(settings);
 if(!keys.length||keys.some(k=>!configNames.includes(k)||typeof settings[k]!=='string'||!/^[!-~]{1,4096}$/.test(settings[k])))return res.status(400).json({error:'Confira os campos enviados.'});
 const invalid=message=>res.status(400).json({error:message});
 if(keys.some(k=>k.startsWith('N8N_'))&&(!webhookValid(settings.N8N_WEBHOOK_URL)||!(settings.N8N_WEBHOOK_TOKEN?.length>=32)))return invalid('Informe o webhook de produção da R2R e um token de ao menos 32 caracteres.');
 if(keys.some(k=>k.startsWith('R2R_META_'))&&(!/^\d{5,25}$/.test(settings.R2R_META_PAGE_ID||'')||!/^v\d{1,3}\.\d$/.test(settings.R2R_META_VERSION||'')||!(settings.R2R_META_PAGE_TOKEN?.length>=32)))return invalid('Informe o ID da página, a versão e o token da Meta.');
 if(settings.R2R_MCP_TOKEN&&settings.R2R_MCP_TOKEN.length<32)return invalid('Use um token MCP de ao menos 32 caracteres.');
 if(keys.some(k=>process.env[k]&&process.env[k]!==savedConfig[k]))return invalid('Há uma credencial gerenciada pelo ambiente do servidor. Atualize-a na origem.');
 if(settings.OPENAI_API_KEY){
  if(process.env.AI_PROVIDER&&process.env.AI_PROVIDER.trim()!=='openai')return invalid('O servidor usa outro provedor de IA.');
  try{
   const check=await fetch('https://api.openai.com/v1/models/'+encodeURIComponent(process.env.OPENAI_MODEL||process.env.AI_MODEL||'gpt-4.1-mini'),{headers:{authorization:'Bearer '+settings.OPENAI_API_KEY},signal:AbortSignal.timeout(12000),redirect:'error'});
   if(!check.ok)return invalid('OpenAI recusou a consulta ao modelo (HTTP '+check.status+').');
  }catch{return invalid('Não foi possível verificar o modelo na OpenAI.');}
 }
 if(!equal(password,process.env.APP_PASSWORD))return res.sendStatus(403);
 const next={...savedConfig,...settings};
 try{
  fs.writeFileSync(configPath+'.tmp',JSON.stringify(next),{mode:0o600});
  fs.renameSync(configPath+'.tmp',configPath);
 }catch{return res.status(500).json({error:'Falha ao persistir integrações.'});}
 savedConfig=next;
 for(const k of keys)process.env[k]=settings[k];
 if(settings.OPENAI_API_KEY){aiProvider='openai';aiKey=settings.OPENAI_API_KEY;delete store.queuePause;save();setImmediate(kickQueue);}
 res.json({ok:true});
});

function providerKey(name){
 const secretFile=path.join(folder,'.'+name+'-api-key');
 return process.env[name.toUpperCase()+'_API_KEY']?.trim()||(fs.existsSync(secretFile)?fs.readFileSync(secretFile,'utf8').trim():'');
}
const openaiKey=providerKey('openai');
let aiProvider=process.env.AI_PROVIDER?.trim()||(!openaiKey&&providerKey('anthropic')?'anthropic':'openai');
let aiKey=aiProvider==='openai'?openaiKey:aiProvider==='anthropic'?providerKey('anthropic'):'';
const aiLimit=Math.min(50,Math.max(0,Number.parseInt(process.env.AI_DAILY_LIMIT??'50',10)||0));
const routinesAllowed=process.env.R2R_AUTO_ANALYSIS!=='false';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const aiUsed=()=>store.aiBudget?.date===day()?store.aiBudget.count:0;
for(const task of store.tasks){
 if(task.status==='running'&&['openai','anthropic','meta','n8n'].includes(task.executor)){
  task.failedAt=new Date().toISOString();task.status='failed';
  task.result='A execução anterior foi interrompida. Você pode tentar novamente.';
 }
}
function aiBlock(){
 if(!aiKey&&aiProvider!=='openai')return [503,'IA sem credencial configurada para o provedor '+(aiProvider==='openai'?'OpenAI':aiProvider==='anthropic'?'Anthropic':'selecionado')+'.'];
 if(aiUsed()>=aiLimit)return [429,'Limite diário de IA atingido no painel.'];
 return null;
}
async function executeWithAI(task){
 const agent=agents.find(item=>item.id===task.agentId);
 const aiModel=aiProvider==='openai'?(process.env.OPENAI_MODEL?.trim()||process.env.AI_MODEL?.trim()||'gpt-4.1-mini'):agentModel(agent.id);
 store.aiBudget={date:day(),count:aiUsed()+1};
 task.startedAt=new Date().toISOString();delete task.failedAt;task.status='running';task.executor=aiProvider;task.result=null;
 log('task_running','Executando com IA: '+task.title);
 try{
  const companyTasks=store.tasks.filter(t=>t.id!==task.id&&(agent.id===1||t.company===agent.company));
  const internal={fila:{},atendimentos:{},origem:'Registros internos R2R, sem consulta a serviços externos'};
  for(const t of companyTasks)internal.fila[t.status]=(internal.fila[t.status]||0)+1;
  for(const c of crmSummary().filter(c=>agent.id===1||c.company===agent.company)){
   internal.atendimentos[c.company]={total:c.cases.length,abertos:c.cases.filter(x=>x.stage==='open').length};
  }
  if (agent.company === TRADING_COMPANY) {
    internal.simulador = {
      mercado: agent.market,
      ordens: (store.trading?.paperOrders || []).filter(order => order.market === agent.market).length,
    };
    internal.fontesCorretora = tradingCollector.overview().filter(source => source.market === agent.market);
  }
  const input=JSON.stringify({empresa:agent.company,funcao:agent.role,tarefa:task.instructions??task.title,internal});
  const instructions=agentPrompt(agent)+(agent.company===TRADING_COMPANY?'\nSomente análise interna dos dados fornecidos. Não emita ordens nem alegue cotações em tempo real. Se faltarem dados, identifique-os.':'');
  const response=!aiKey&&aiProvider==='openai'?await throughN8n(task,instructions,input):aiProvider==='openai'
   ?await openaiDraft({key:aiKey,model:aiModel,instructions,input})
   :await fetch('https://api.anthropic.com/v1/messages',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(95000),
   headers:{'content-type':'application/json','anthropic-version':'2023-06-01','x-api-key':aiKey},
   body:JSON.stringify({model:aiModel,max_tokens:900,system:instructions,messages:[{role:'user',content:input}]})
  });
  if(!response.ok){
   const errors={401:'Chave do provedor de IA inválida.',403:'A chave não tem permissão para executar o modelo.',404:'Modelo de IA indisponível para esta conta.',429:'Limite ou saldo da API de IA atingido.'};
   const error=new Error(errors[response.status]||'Provedor de IA respondeu HTTP '+response.status+'.');
   error.providerStatus=response.status;
   throw error;
  }
  const result=await response.json();
  const text=result.content?.filter(item=>item.type==='text').map(item=>item.text).join('\n').trim();
  if(!text||typeof result.id!=='string'||!result.id.trim())throw Error('O provedor retornou uma resposta sem texto ou identificador de execução.');
  task.status=task.cycle?'completed':'draft';if(task.cycle)task.completedAt=new Date().toISOString();task.draft=text.slice(0,12000);task.result='Análise interna de '+agent.name+' · sem ação externa\n'+text.slice(0,12000);
  task.aiExecution={provider:aiProvider,model:result.model||aiModel,id:result.id||null,completedAt:new Date().toISOString()};
  if(task.cycle&&task.strategyId===(store.strategy?.id||null)){
   for(const a of agents.filter(x=>x.company===agent.company&&x!==agent)){
    store.messages.unshift({id:crypto.randomUUID(),fromCompany:agent.company,toCompany:a.company,fromAgentId:agent.id,toAgentId:a.id,text:'Análise interna · '+task.id+' · '+task.result.slice(0,430),at:task.aiExecution.completedAt});
   }
  }
  log(task.cycle?'task_completed':'task_draft','Texto de IA registrado para revisão: '+task.title);
  return 200;
 }catch(error){
  task.failedAt=new Date().toISOString();task.status='failed';
  task.result=error.name==='TimeoutError'?'O provedor de IA excedeu o tempo de resposta.':error.message;
  log('task_failed','Falha na execução de IA: '+task.title);
  return [401,403,404,429].includes(error.providerStatus)?error.providerStatus:502;
 }
}

function localQuery(task){
 const text=(task.instructions||task.title).trim().replace(/^\[[^\]\n]{1,45}\]\s*/,'').toLowerCase();
 if(/^(identifique em leitura o bloqueio entre fila e execução das tarefas|verifique disponibilidade de ia e n8n e proponha teste de delegação sem expor credenciais|diagnóstico da fila|status das integrações)(?:[.?!]?\s*(?:informe à presidência evidências, lacunas e próximo passo\.\s*)?(?:só análise interna, sem envios, publicações, gastos ou alterações externas\.)?)?$/.test(text))return 'diagnosis';
 if(/^(listar agentes|quantos agentes temos|resumo das tarefas|resumo de tarefas|quantas tarefas temos)[?.!]?$/.test(text))return text.includes('agentes')?'agents':'tasks';
}
function noSpend(t){return /sem (?:[^.\n]{0,100}\b)?(?:gastos|custos|consumo de créditos)\b/i.test(t.instructions||t.title)}
function missingSource(t){
 const text=t.instructions||t.title;
 const needs=[
  [/termos com gasto sem conversão/i,'Relatório de termos do Google Ads com custo e conversões.'],
  [/custo por lead qualificado/i,'Gasto da conta Meta da R2R e leads qualificados por campanha.'],
  [/títulos por idade/i,'Carteira de títulos com identificação, saldo e vencimento.'],
  [/régua para evitar contatos/i,'Regras atuais da régua, histórico de envios e acordos ativos.'],
  [/baixas e recebimentos|resumo por credor/i,'Baixas, recebimentos e regras de comissão por credor.'],
  [/captar credores/i,'Histórico de prospecção B2B por segmento e resultado.'],
  [/ocupação por profissional|conflitos e vagas/i,'Agendas internas com reservas e bloqueios. Vagas públicas não comprovam ocupação.'],
  [/entrar em contato apresentando/i,'Validar destinatários e autorização de envio antes de abordar contatos.']
 ];
 return needs.find(([re])=>re.test(text))?.[1];
}

function queueReason(t){
 if(t.status!=='pending')return '';
 if(localQuery(t))return 'Consulta local na fila';

 if(t.company===TRADING_COMPANY&&!t.requestedAnalysis)return 'Apenas análise manual nesta divisão.';
 if(missingSource(t))return 'Requisito: '+missingSource(t);
 if(noSpend(t))return 'A ordem não autoriza consumo de créditos. Requer análise interna.';
 if(!t.autoDraft)return 'Aguardando execução manual ou integração específica.';
 return aiBlock()?.[1]||store.queuePause||'Na fila de análise interna';
}
function reportLocal(t,kind){
 const counts={};
 for(const item of store.tasks)counts[item.status]=(counts[item.status]||0)+1;
 const now=new Date().toISOString();
 const hasHook=!!(process.env.N8N_WEBHOOK_URL&&process.env.N8N_WEBHOOK_TOKEN);
 let report=kind==='agents'?agents.length+' agentes cadastrados. '+agents.map(a=>a.name).join(', '):
 'Fila antes desta consulta: '+(counts.pending||0)+' pendentes, '+(counts.running||0)+' em execução, '+(counts.failed||0)+' falhas, '+(counts.completed||0)+' concluídas.';
 if(kind==='diagnosis')report+=' IA: '+(aiBlock()?.[1]||(!aiKey?'via n8n, sem chave local. Verifique a execução do fluxo interno.':'credencial presente, saldo não verificado.'))+' n8n: '+(hasHook?'webhook e token presentes, execução não validada.':'webhook ou token ausente.')+' O registro da tarefa não executa serviços externos. Teste: delegar “Resumo das tarefas” e comparar com o painel. Para IA, validar saldo e testar uma instrução curta.';
 t.result=report;t.status='completed';t.executor='diagnostico_local';t.completedAt=now;
 const agent=agents.find(a=>a.id===t.agentId),ceo=agents.find(a=>a.company==='Presidência');
 if(agent&&ceo&&agent.id!==ceo.id&&/informe à presidência/i.test(t.instructions||t.title)){
  store.messages.unshift({id:crypto.randomUUID(),fromCompany:agent.company,toCompany:ceo.company,fromAgentId:agent.id,toAgentId:ceo.id,text:('Diagnóstico automático · '+report).slice(0,500),at:now});
 }
 log('task_completed','Consulta local concluída: '+t.title);
 console.log('R2R fila: consulta local concluída',kind,'pendentes',store.tasks.filter(item=>item.status==='pending').length);
}
let draining=false;
async function drainQueue(){
 if(draining)return;
 draining=true;
 try{
  for(const t of [...store.tasks].reverse()){
   if(t.status!=='pending')continue;
   const kind=localQuery(t);
   if(kind){reportLocal(t,kind);continue;}
   if(!t.autoDraft||(t.company===TRADING_COMPANY&&!t.requestedAnalysis)||aiBlock()||store.queuePause||missingSource(t)||noSpend(t))continue;
   const code=await executeWithAI(t);
   if(code!==200){store.queuePause='Fila de IA pausada após falha. Verifique o provedor e tente novamente.';save();}
  }
 }finally{draining=false}
}
function kickQueue(){drainQueue().catch(()=>console.error('Falha no processamento da fila interna'));}
setInterval(kickQueue,15000).unref();
// Link reviewed internal reports without accepting arbitrary message text as proof.
function linkReports(store,agents,receipts,hash){
 const linked=[];
 const ceo=agents.find(a=>a.company==='Presidência');
 if(!ceo)return linked;
 for(const {reference,digest,subjectHash,words} of receipts){
  const tasks=store.tasks.filter(t=>t.title.startsWith(reference+' '));
  if(tasks.length!==1)continue;
  const task=tasks[0];
  if(task.status!=='pending'||hash(task.title.split(' ').slice(1,1+words).join(' '))!==subjectHash)continue;
  const agent=agents.find(a=>a.id===task.agentId&&a.company===task.company);
  if(!agent)continue;
  const message=store.messages.find(m=>m.fromCompany===task.company&&m.fromAgentId===agent.id&&
    m.toAgentId===ceo.id&&m.toCompany===ceo.company&&Date.parse(m.at)<Date.parse("2026-12-15T03:00:00Z")&&Date.parse(m.at)>=Date.parse(task.createdAt)&&
    typeof m.text==='string'&&m.text.startsWith(reference+' Entrega assistida · ')&&hash(m.text)===digest);
  if(!message||!message.id||store.tasks.some(t=>t.evidenceMessageId===message.id))continue;
  task.executor='relatorio_assistido';
  task.evidenceMessageId=message.id;
  task.result=message.text;
  task.completedAt=message.at;
  task.completedAt=new Date().toISOString();task.status='completed';
  linked.push(reference);
 }
 return linked;
}

const reviewedReports=[
 {
  "reference": "[R2R-1412-10]",
  "words": 5,
  "subjectHash": "df4b1aedb09c36dead4c9a70be57d6d452bffbcc302a305962cda163f6df5437",
  "digest": "c30cda5c73727915ae2fad617044a68e396fe47764060baa7b11a2ebe36a0621"
 },
 {
  "reference": "[R2R-1412-12]",
  "words": 6,
  "subjectHash": "91daff6c865555c347b5fdfdc94dcbada3399688d3e7620d81d9272bbba811ef",
  "digest": "66371e6121cef5f60087695d3ca3023c11be8d94603bfedb8015decf35d177d3"
 },
 {
  "reference": "[R2R-1412-21]",
  "words": 5,
  "subjectHash": "e01116a5a0b90d3cbac993c5faff3e45541400e64d7845bbd6e7e04fbb0f5466",
  "digest": "203864aebf7745cc3e46fe081cf743525640eb19e014f2e153eb9c15b26bd166"
 },
 {
  "reference": "[R2R-1412-23]",
  "words": 5,
  "subjectHash": "ed8c605dbe1759d5dfb390562e79daa1d4bdd6d859b6e7617a114dd2782f56e4",
  "digest": "15472e6ec273d823a84d326d3dc1e82f51ece7b45441dfba29c8f499c01e9d93"
 },
 {
  "reference": "[R2R-1412-24]",
  "words": 5,
  "subjectHash": "ca895c4b0a2c47c8d47362834cae1820fb72088230fe3df44bf505f6829db737",
  "digest": "683c4361bbd8e376a87d821b9593761fdd496a4cf9bbdbd35cb01c7e505c8ed3"
 },
 {
  "reference": "[R2R-1412-25]",
  "words": 4,
  "subjectHash": "fbe702cf3a2480beec7679a9b8c94b4bda9ebddaa1bae88510ebee9be8a5603a",
  "digest": "f311145bf2efbeab2a62bb01124c9e18d8e5834b1a8a8c57ae2777f4213b31e0"
 },
 {
  "reference": "[R2R-1412-00]",
  "words": 6,
  "subjectHash": "447f2b11f4a0c0e9311fb647de07679739c08813e79933ffced9fae165def1d6",
  "digest": "0c4736aaaf46e984d3cb9e040d0e6d52379bbda241e29c4f7d087fc0042d9c1a"
 },
 {
  "reference": "[R2R-1412-01]",
  "words": 4,
  "subjectHash": "2c95cb0045451cc81e795c3ad0f5bcf0b0010b85f35f89cce294c125072118eb",
  "digest": "102c973453f3ae1e379028f60d232b4d11b72f9e548ef1bf47ae56a13dca293d"
 },
 {
  "reference": "[R2R-1412-02]",
  "words": 4,
  "subjectHash": "e79506f4e2504bc8ac9bb9cd36992b9d5b02fe324e6b354bd5988c5f02ebcdf9",
  "digest": "3a1eefcc33f63b11f1950439295da522e7e75b5c0052250e5955afa5ffd6f7b3"
 },
 {
  "reference": "[R2R-1412-05]",
  "words": 3,
  "subjectHash": "84a4172d4c99fb9318f8c1a7bd5d4e66164974dfc75cda58f1a0cf06136409d0",
  "digest": "3daa43c9fc6c620fe3e6ae5e0e37cf7385906549433eff31dccf882662ac3813"
 },
 {
  "reference": "[R2R-1412-06]",
  "words": 4,
  "subjectHash": "852cd03c0f97c11fcb24c641ac85f312b093e29a87ea585753d3727fa0727830",
  "digest": "7332d08af1178d1cc7d9314ab7e3066fe967a4b9e4f28d4af9dfc3c2b5618c95"
 },
 {
  "reference": "[R2R-1412-07]",
  "words": 5,
  "subjectHash": "034cba092712a200f4e8440966dc170a2f416ad0174a702a371884f0f1a4da87",
  "digest": "cb3fd8f281b82027702e976d02a42003fe5d3559a98a08fd3622e2f090701467"
 }
];
const linkedReports=linkReports(store,agents,reviewedReports,text=>crypto.createHash('sha256').update(text).digest('hex'));
if(linkedReports.length){
 log('reports_linked','Entregas assistidas vinculadas às mensagens da Presidência: '+linkedReports.join(', '));
 console.log('R2R relatórios internos vinculados:',linkedReports.length);
}
setImmediate(kickQueue);

const heads=[2,12,19].map(id=>agents.find(a=>a.id===id));
function indicators(head,now=Date.now()){
 const rows=store.tasks.filter(t=>t.company===head.company&&!t.cycle);
 const week=i=>{
  const list=rows.filter(t=>{const age=now-Date.parse(t.createdAt);return age>=i*604800000&&age<(i+1)*604800000});
  return {criadas:list.length,concluidas:list.filter(t=>t.status==='completed').length,falhas:list.filter(t=>t.status==='failed').length};
 };
 const waiting=rows.filter(t=>t.status==='pending');
 const late=waiting.filter(t=>now-Date.parse(t.createdAt)>=86400000);
 return {empresa:head.company,gestor:head.name,ultimos7dias:week(0),seteDiasAnteriores:week(1),pendentes:waiting.length,acima24h:late.length,falhasAbertas:rows.filter(t=>t.status==='failed').length};
}
function distribute(order,value){
 const id=crypto.randomUUID(),at=new Date().toISOString();
 store.strategy={id,value,at};
 let count=0;
 for(const head of heads){
  for(const a of agents.filter(x=>x.company===head.company)){
   const from=a===head?agents[0]:head;
   store.messages.unshift({id:crypto.randomUUID(),fromCompany:from.company,toCompany:a.company,fromAgentId:from.id,toAgentId:a.id,text:value,at,strategyId:id});
   count++;
  }
 }
 order.status='completed';order.executor='internal';order.result='Diretriz '+id+' registrada em Comunicação. '+count+' entregas internas via três gestores. Aplicação na próxima análise diária. Nenhuma ação externa.';
 order.completedAt=at;
 log('strategy_distributed',order.result);
}
async function runDaily(){
 const today=day();
 if(!routinesAllowed||store.aiRoutines?.enabled===false||store.aiRoutines?.lastDate===today)return null;
 store.aiRoutines={enabled:true,lastDate:today};
 const cycle=crypto.randomUUID(),createdAt=new Date().toISOString();
 let first;
 for(const head of heads){
  const stats=indicators(head);
  const action=stats.falhasAbertas?'Revisar falhas antes de abrir novas demandas':stats.acima24h?'Priorizar pendências com mais de 24 horas':'Verificar requisitos da fila e acompanhar prazos';
  const record={id:crypto.randomUUID(),cycle,createdAt,company:head.company,agentId:head.id};
  const report={...record,title:'Indicadores internos '+today+' · '+head.name,status:'completed',executor:'internal',completedAt:createdAt,result:JSON.stringify(stats)+' — '+action+'. Fonte: fila interna, sem rotinas automáticas. Ciclo '+cycle};
  first??=report;
  store.tasks.unshift(report);
  const instruction=action+'. Analise exclusivamente a fila interna por data de criação. Compare volumes e falhas das duas semanas. Indique uma correção, responsável, prazo e indicador de validação. Se faltar evidência declare a lacuna. Não infira vendas nem ações externas. '+JSON.stringify(stats)+' Diretriz vigente: '+(store.strategy?.value||'Reduzir atrasos e falhas.');
  for(const t of store.tasks)if(t.cycle&&t.agentId===head.id&&t.status==='pending'){t.status='failed';t.result='Análise expirada e substituída pelo ciclo '+cycle;}
  store.tasks.unshift({...record,strategyId:store.strategy?.id||null,id:crypto.randomUUID(),title:'Análise gerencial '+today+' · '+head.name,instructions:instruction,status:'pending',autoDraft:true,result:null});
  for(const a of agents.filter(x=>x.company===head.company&&x!==head)){
   store.messages.unshift({id:crypto.randomUUID(),fromCompany:head.company,toCompany:a.company,fromAgentId:head.id,toAgentId:a.id,text:today+' · '+a.role+' · '+action+'. Registrar evidência e informar bloqueios ao gestor. Ciclo '+cycle,at:createdAt});
  }
 }
 log('daily','Ciclo '+cycle+' · três relatórios internos e três análises gerenciais enfileiradas.');
 setImmediate(kickQueue);
 return first;
}
app.post('/api/ai/routines/enable',async(_req,res)=>{
 if(!routinesAllowed)return res.status(403).json({error:'Rotinas desativadas no servidor.'});
 store.aiRoutines={...store.aiRoutines,enabled:true};
 save();
 try{res.json({enabled:true,task:await runDaily()})}catch{res.sendStatus(500)}
});
app.post('/api/tasks/:id/ai',async(req,res)=>{
 const task=store.tasks.find(item=>item.id===req.params.id);
 if(!task)return res.status(404).json({error:'Tarefa não encontrada.'});
 if(!['pending','failed'].includes(task.status))return res.status(409).json({error:'Tarefa já iniciada ou concluída.'});
 const blocked=aiBlock();if(blocked)return res.status(blocked[0]).json({error:blocked[1]});
 const status=await executeWithAI(task);
 if(status===200&&store.queuePause){delete store.queuePause;save();setImmediate(kickQueue);}
 return res.status(status).json(status===200?task:{error:task.result,task});
});
if(routinesAllowed)setImmediate(()=>runDaily().catch(()=>console.error('Falha no ciclo inicial')));
if(routinesAllowed)setInterval(()=>{runDaily().catch(()=>console.error('Falha ao salvar rotina diária de IA'));},60000).unref();
function integrationView(){
 const recent=store.tasks.filter(t=>t.bridge||t.n8nExecutionId||t.aiExecution).sort((a,b)=>String(b.startedAt||b.createdAt).localeCompare(String(a.startedAt||a.createdAt)))[0];
 const bridge=recent?.bridge||(recent?.n8nExecutionId?'completed':'unknown');
 const channels=waList();
 return {channels,whatsapp:channels.filter(x=>x.status==='Conectado').length===waKeys.length,bridge,external:!!(process.env.N8N_WEBHOOK_URL&&process.env.N8N_WEBHOOK_TOKEN),direct:!!aiKey,viaN8n:aiProvider==='openai'&&!aiKey,paused:!!store.queuePause};
}
app.get('/api/state',(_req,res)=>res.json({...store,operations:crmSummary(),tasks:store.tasks.map(t=>({...t,queueReason:queueReason(t)})),agents,integrations:{n8n:store.tasks.some(t=>t.n8nExecutionId)||!!(process.env.N8N_WEBHOOK_URL&&process.env.N8N_WEBHOOK_TOKEN),meta:metaReady(),mcpToken:(process.env.R2R_MCP_TOKEN?.trim().length||0)>=32,ai:!!aiKey||store.tasks.some(t=>t.n8nExecutionId),...integrationView(),crm:true,ads:false},aiRoutines:{allowed:routinesAllowed,enabled:!!store.aiRoutines?.enabled},serverTime:new Date().toISOString()}));
app.post('/api/tasks',(req,res)=>{
 const {company,agentId,title,instructions}=req.body??{};
 const agent=agents.find(a=>a.id===Number(agentId));
 if(!agent||agent.company!==company||typeof title!=='string'||title.trim().length<4||title.length>250)return res.status(400).json({error:'Informe tarefa, empresa e agente válidos.'});
 if(instructions!==undefined&&(typeof instructions!=='string'||instructions.length>8000||!instructions.trim()))return res.status(400).json({error:'A instrução deve ter entre 1 e 8.000 caracteres.'});
 const task={id:crypto.randomUUID(),title:title.trim(),...(instructions===undefined?{}:{instructions:instructions.trim()}),company,agentId:agent.id,status:'pending',createdAt:new Date().toISOString(),result:null};
 const command=(instructions||title).trim().match(/^estrat[eé]gia\s*:\s*([\s\S]*)$/i);
 if(command){
  const value=command[1].trim();
  if(agent.id!==1||value.length<4||value.length>500)return res.status(400).json({error:'Selecione Ruan Marcos e informe uma estratégia de 4 a 500 caracteres.'});
  if(store.strategy?.value===value)return res.status(409).json({error:'Diretriz já vigente.'});
  store.tasks.unshift(task);distribute(task,value);return res.status(201).json(task);
 }
 task.autoDraft=req.body.autoDraft===true;
 if(task.autoDraft&&company===TRADING_COMPANY)task.requestedAnalysis=true;
 store.tasks.unshift(task);log('task_created',agent.name+' recebeu tarefa: '+task.title);if(profileCommand(task))return runProfile(task,res).catch(()=>res.sendStatus(500));if(localQuery(task))reportLocal(task,localQuery(task));else if(task.autoDraft)setImmediate(kickQueue);res.status(201).json({...task,queueReason:queueReason(task)});
});
app.post('/api/messages',(req,res)=>{
 const {fromCompany,toCompany,text,fromAgentId,toAgentId}=req.body||{};
 const choices=['R2R Marketing Digital','R&R Estratégia & Performance','R&R Bronzeamento',TRADING_COMPANY,'Presidência'];
 if(!choices.includes(fromCompany)||!choices.includes(toCompany)||typeof text!=='string'||text.trim().length<4||text.length>500)return res.status(400).json({error:'Mensagem inválida'});
 // Only colleagues inside their sector, or a sector and the Presidency,
 // may communicate directly. Other departments need the CEO as intermediary.
 if(fromCompany!==toCompany&&fromCompany!=='Presidência'&&toCompany!=='Presidência')return res.status(403).json({error:'Comunicação entre setores deve passar pela Presidência Digital.'});
 const fromAgent=agents.find(a=>a.id===Number(fromAgentId));
 const toAgent=agents.find(a=>a.id===Number(toAgentId));
 if(!fromAgent||!toAgent||fromAgent.company!==fromCompany||toAgent.company!==toCompany||fromAgent.id===toAgent.id)return res.status(400).json({error:'Selecione funcionários diferentes e vinculados aos setores informados.'});
 const message={id:crypto.randomUUID(),fromCompany,toCompany,fromAgentId:fromAgent.id,toAgentId:toAgent.id,text:text.trim(),at:new Date().toISOString()};
 store.messages.unshift(message);log('message_created','Comunicação interna: '+fromAgent.name+' → '+toAgent.name);res.status(201).json(message);
});
installTradingRoutes(app,{store,save,log});
app.post('/api/tasks/:id/dispatch',async(req,res)=>{
 const task=store.tasks.find(t=>t.id===req.params.id);
 if(!task)return res.status(404).json({error:'Tarefa não encontrada'});
 if(task.company===TRADING_COMPANY)return res.status(403).json({error:'Envio externo de atividades de trading bloqueado. Use análises ou o simulador interno.'});
 if(!['pending','failed','draft'].includes(task.status))return res.status(409).json({error:'Tarefa já encaminhada'});
 if(profileCommand(task))return runProfile(task,res);
 const address=process.env.N8N_WEBHOOK_URL;
 const headerName=process.env.N8N_WEBHOOK_HEADER?.toLowerCase()||'x-r2r-token';
 if(!['x-r2r-token','x-sdr-token'].includes(headerName))return res.status(503).json({error:'Cabeçalho de autenticação do webhook inválido'});
 if(!address||!process.env.N8N_WEBHOOK_TOKEN)return res.status(503).json({error:'Envio indisponível. Configure o webhook externo autenticado no n8n. A tarefa foi preservada.'});
 let url;try{url=new URL(address)}catch{return res.status(503).json({error:'Webhook inválido'})}
 if(url.protocol!=='https:'&&url.hostname!=='localhost'&&url.hostname!=='127.0.0.1')return res.status(503).json({error:'Configure URL HTTPS para integração'});
 task.startedAt=new Date().toISOString();delete task.failedAt;task.executor='n8n';task.status='running';log('task_running','Encaminhando ao n8n: '+task.title);
 try{
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),15000);
 let response, outcome;
 try{response=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...(process.env.N8N_WEBHOOK_TOKEN?{[headerName]:process.env.N8N_WEBHOOK_TOKEN}:{})},body:JSON.stringify({id:task.id,title:task.title,...(task.draft?{draft:task.draft}:{}),...(task.instructions?{instructions:task.instructions}:{}),company:task.company,agent:agents.find(a=>a.id===task.agentId)}),signal:controller.signal,redirect:'error'});
 if(response.ok && process.env.N8N_WEBHOOK_TOKEN && response.headers.get('content-type')?.includes('application/json')){
  try{outcome=await response.json();}catch(error){if(controller.signal.aborted)throw error;}
 }
 }finally{clearTimeout(timer)}
 if(!response.ok)throw Error('n8n respondeu HTTP '+response.status);
 if(outcome?.ok===true && outcome.status==='completed' && outcome.taskId===task.id && /^[a-zA-Z0-9_-]{1,64}$/.test(String(outcome.executionId??'')) && typeof outcome.evidence==='string' && outcome.evidence.trim().length>=10){
  task.completedAt=new Date().toISOString();task.status='completed';
  task.result=('Execução n8n '+outcome.executionId+': '+outcome.evidence.trim()).slice(0,1200);
  log('task_completed','Conclusão registrada pelo n8n: '+task.title);
  return res.json(task);
 }
 task.submittedAt=new Date().toISOString();task.status='submitted';task.result='Webhook aceito, mas execução externa ainda não comprovada';
 log('task_submitted','n8n confirmou recebimento da tarefa: '+task.title);res.json(task);
 }catch(e){task.failedAt=new Date().toISOString();task.status='failed';task.result=String(e.message).slice(0,250);log('task_failed','Erro no envio da tarefa: '+task.title);res.status(502).json({error:'Falha no webhook: '+task.result});}
});
app.post('/api/tasks/:id/complete',(req,res)=>{
 const task=store.tasks.find(t=>t.id===req.params.id);
 if(!task)return res.status(404).json({error:'Tarefa inexistente'});
 if(task.status!=='submitted'||req.body.confirm!==true||typeof req.body.evidence!=='string'||req.body.evidence.trim().length<10)return res.status(400).json({error:'É necessário envio ao n8n e evidência de conclusão (10+ caracteres).'});
 task.completedAt=new Date().toISOString();task.status='completed';task.result=req.body.evidence.slice(0,1200);
 log('task_completed','Evidência registrada de conclusão: '+task.title);res.json(task);
});
app.use(express.static(path.join(base,'../dist')));
app.get('*',(_req,res)=>res.sendFile(path.join(base,'../dist/index.html')));
function verifyAgentRegistry(){
 const verified=agents.filter(a=>{try{return agentPrompt(a).includes('['+a.id+'] '+a.name)&&a.company&&a.role}catch{return false}});
 console.log('R2R fichas operacionais validadas no backend: '+new Set(verified.map(a=>a.id)).size+'/'+agents.length);
}
verifyAgentRegistry();
const port=Number(process.env.PORT)||3000;
app.listen(port,'0.0.0.0',()=>console.log('R2R Enterprise 3D pronto na porta '+port+'; senha configurada: '+Boolean(process.env.APP_PASSWORD)));
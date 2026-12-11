import express from 'express';
import {planDaily,routineSummary} from './routines.js';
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
const departments=[
 ['CEO Digital','Presidência','Direção estratégica'],
 ['Gerente de Marketing','R2R Marketing Digital','Coordenação'],['Prospector','R2R Marketing Digital','Prospecção'],['Consultor Comercial','R2R Marketing Digital','Vendas'],['Gestor Meta Ads','R2R Marketing Digital','Meta Ads'],['Gestor Google Ads','R2R Marketing Digital','Google Ads'],['Designer','R2R Marketing Digital','Design'],['Produtor de Conteúdo','R2R Marketing Digital','Conteúdo'],['Especialista SEO','R2R Marketing Digital','SEO'],['Engenheiro de Software','R2R Marketing Digital','Desenvolvimento'],['Especialista em IA','R2R Marketing Digital','Automação'],
 ['Gerente de Cobrança','R&R Estratégia & Performance','Gestão'],['Analista de Carteiras','R&R Estratégia & Performance','Carteiras'],['Negociador','R&R Estratégia & Performance','Negociação'],['Especialista em Cobrança','R&R Estratégia & Performance','Recuperação'],['Analista Financeiro','R&R Estratégia & Performance','Financeiro'],['Prospector B2B','R&R Estratégia & Performance','Comercial'],['Prestação de Contas','R&R Estratégia & Performance','Relatórios'],
 ['Gerente de Bronzeamento','R&R Bronzeamento','Gestão'],['Recepcionista','R&R Bronzeamento','Atendimento'],['Agendamento','R&R Bronzeamento','Agenda'],['Consultor de Vendas','R&R Bronzeamento','Vendas'],['Marketing Bronzeamento','R&R Bronzeamento','Marketing'],['Pós-Venda','R&R Bronzeamento','Relacionamento']
];
const agents=departments.map(([name,company,role],i)=>({id:i+1,name,company,role}));
let store={tasks:[],messages:[],events:[]};
try{const loaded=JSON.parse(fs.readFileSync(file,'utf8'));if(Array.isArray(loaded.tasks)&&Array.isArray(loaded.events)&&Array.isArray(loaded.messages))store=loaded;}catch{}
function save(){const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(store,null,2),{mode:0o600});fs.renameSync(temp,file);}
function log(type,text){store.events.unshift({id:crypto.randomUUID(),type,text,time:new Date().toISOString()});store.events=store.events.slice(0,250);save();}
// Persist the preference and keep manual dispatch available. Never enable external work implicitly.
function routineEnabled(){return store.routinesEnabled===true;}
function automaticAnalysisEnabled(){return routineEnabled()&&process.env.R2R_AUTO_ANALYSIS==='true'&&!!process.env.N8N_WEBHOOK_URL&&!!process.env.N8N_WEBHOOK_TOKEN;}
function generateRoutines(){
 if(!routineEnabled())return 0;
 const planned=planDaily(agents,store.tasks);
 for(const p of planned)store.tasks.unshift({...p,id:crypto.randomUUID(),status:'pending',createdAt:new Date().toISOString(),result:null});
 if(planned.length)log('routine_generated',planned.length+' rotinas internas registradas automaticamente');
 return planned.length;
}
let routineWorkerBusy=false;
async function tickRoutines(){
 if(routineWorkerBusy)return;
 routineWorkerBusy=true;
 try{
  generateRoutines();
  if(automaticAnalysisEnabled()&&!store.tasks.some(t=>t.status==='running')){
   const next=store.tasks.filter(t=>t.routineKey&&t.scope==='analysis_only'&&t.status==='pending').at(-1);
   if(next)await dispatchTask(next);
  }
 }catch(e){console.error('Falha nas rotinas:',e.message);}
 finally{routineWorkerBusy=false;}
}
// A process restart cannot prove the outcome of an interrupted request. Do not resend automatically.
for(const t of store.tasks.filter(t=>t.status==='running')){
 t.status='submitted';t.result='Envio interrompido; verifique a execução externa antes de qualquer reenvio.';
 log('task_interrupted','Execução requer conferência: '+t.title);
}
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
app.use('/api',(req,res,next)=>{
 const token=(req.get('authorization')||'').replace(/^Bearer /,'');
 const expires=sessions.get(token);
 if(!expires||expires<Date.now()){sessions.delete(token);return res.status(401).json({error:'Sessão inválida ou expirada'});}
 next();
});
app.post('/api/password',(req,res)=>{
 const {currentPassword,newPassword}=req.body||{};
 if(typeof currentPassword!=='string'||!process.env.APP_PASSWORD||!equal(currentPassword,process.env.APP_PASSWORD))return res.status(403).json({error:'Senha atual inválida.'});
 if(typeof newPassword!=='string'||newPassword.length<16||newPassword.length>128||newPassword.trim()!==newPassword||/[\u0000-\u001f\u007f]/.test(newPassword)||equal(newPassword,currentPassword))return res.status(400).json({error:'Use uma senha nova de 16 a 128 caracteres, sem espaços nas extremidades.'});
 const temporary=passwordFile+'.'+crypto.randomUUID()+'.tmp';
 try{
  fs.writeFileSync(temporary,newPassword,{mode:0o600,flag:'wx'});
  fs.renameSync(temporary,passwordFile);
 }catch(error){
  try{fs.unlinkSync(temporary);}catch{}
  return res.status(503).json({error:'Não foi possível salvar a senha no armazenamento persistente.'});
 }
 process.env.APP_PASSWORD=newPassword;
 sessions.clear();
 res.json({ok:true});
});
app.get('/api/state',(_req,res)=>res.json({...store,agents,integrations:{n8n:!!process.env.N8N_WEBHOOK_URL,whatsapp:false,crm:false,ads:false},routines:{enabled:routineEnabled(),autoAnalysis:automaticAnalysisEnabled(),...routineSummary(agents,store.tasks)},serverTime:new Date().toISOString()}));
app.post('/api/routines/settings',(req,res)=>{
 if(typeof req.body.enabled!=='boolean')return res.status(400).json({error:'Informe enabled booleano.'});
 store.routinesEnabled=req.body.enabled;log('routine_settings',routineEnabled()?'Rotinas diárias ativadas':'Rotinas diárias pausadas');
 const generated=generateRoutines();res.json({enabled:routineEnabled(),generated,autoAnalysis:automaticAnalysisEnabled()});
});
app.post('/api/tasks',(req,res)=>{
 const {company,agentId,title}=req.body;
 const agent=agents.find(a=>a.id===Number(agentId));
 if(!agent||agent.company!==company||typeof title!=='string'||title.trim().length<4||title.length>250)return res.status(400).json({error:'Informe tarefa, empresa e agente válidos.'});
 const task={id:crypto.randomUUID(),title:title.trim(),company,agentId:agent.id,status:'pending',createdAt:new Date().toISOString(),result:null};
 store.tasks.unshift(task);log('task_created',agent.name+' recebeu tarefa: '+task.title);res.status(201).json(task);
});
app.post('/api/messages',(req,res)=>{
 const {fromCompany,toCompany,text}=req.body;
 const choices=['R2R Marketing Digital','R&R Estratégia & Performance','R&R Bronzeamento'];
 if(!choices.includes(fromCompany)||!choices.includes(toCompany)||fromCompany===toCompany||typeof text!=='string'||text.trim().length<4||text.length>500)return res.status(400).json({error:'Mensagem inválida'});
 const message={id:crypto.randomUUID(),fromCompany,toCompany,text:text.trim(),at:new Date().toISOString()};
 store.messages.unshift(message);log('message_created','Mensagem registrada de '+fromCompany+' para '+toCompany);res.status(201).json(message);
});
async function dispatchTask(task){
 const respond=(status,body)=>({status,body});
 if(!['pending','failed'].includes(task.status))return respond(409,{error:'Tarefa já encaminhada'});
 const address=process.env.N8N_WEBHOOK_URL;
 if(!address)return respond(503,{error:'Webhook n8n ainda não configurado. Nenhuma ação externa foi executada.'});
 let url;try{url=new URL(address)}catch{return respond(503,{error:'Webhook inválido'})}
 if(url.protocol!=='https:'&&url.hostname!=='localhost'&&url.hostname!=='127.0.0.1')return respond(503,{error:'Configure URL HTTPS para integração'});
 task.status='running';log('task_running','Encaminhando ao n8n: '+task.title);
 try{
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),15000);
 let response, outcome;
 try{response=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...(process.env.N8N_WEBHOOK_TOKEN?{'x-r2r-token':process.env.N8N_WEBHOOK_TOKEN}:{})},body:JSON.stringify({id:task.id,title:task.title,company:task.company,agent:agents.find(a=>a.id===task.agentId),...(task.routineKey?{routine:{key:task.routineKey,scope:task.scope,kpi:task.kpi,externalWrites:false}}:{})}),signal:controller.signal,redirect:'error'});
 if(response.ok && process.env.N8N_WEBHOOK_TOKEN && response.headers.get('content-type')?.includes('application/json')){
  try{outcome=await response.json();}catch(error){if(controller.signal.aborted)throw error;}
 }
 }finally{clearTimeout(timer)}
 if(!response.ok)throw Error('n8n respondeu HTTP '+response.status);
 if(outcome?.ok===true && outcome.status==='completed' && outcome.taskId===task.id && /^[a-zA-Z0-9_-]{1,64}$/.test(String(outcome.executionId??'')) && typeof outcome.evidence==='string' && outcome.evidence.trim().length>=10){
  task.status='completed';
  task.result=('Execução n8n '+outcome.executionId+': '+outcome.evidence.trim()).slice(0,1200);
  log('task_completed','Conclusão registrada pelo n8n: '+task.title);
  return respond(200,task);
 }
 task.status='submitted';task.result='Webhook aceito, mas execução externa ainda não comprovada';
 log('task_submitted','n8n confirmou recebimento da tarefa: '+task.title);return respond(200,task);
 }catch(e){task.status='failed';task.result=String(e.message).slice(0,250);log('task_failed','Erro no envio da tarefa: '+task.title);return respond(502,{error:'Falha no webhook: '+task.result});}
}
app.post('/api/tasks/:id/dispatch',async(req,res)=>{
 const task=store.tasks.find(t=>t.id===req.params.id);
 if(!task)return res.status(404).json({error:'Tarefa não encontrada'});
 const outcome=await dispatchTask(task);res.status(outcome.status).json(outcome.body);
});
app.post('/api/tasks/:id/complete',(req,res)=>{
 const task=store.tasks.find(t=>t.id===req.params.id);
 if(!task)return res.status(404).json({error:'Tarefa inexistente'});
 if(task.status!=='submitted'||req.body.confirm!==true||typeof req.body.evidence!=='string'||req.body.evidence.trim().length<10)return res.status(400).json({error:'É necessário envio ao n8n e evidência de conclusão (10+ caracteres).'});
 task.status='completed';task.result=req.body.evidence.slice(0,1200);
 log('task_completed','Evidência registrada de conclusão: '+task.title);res.json(task);
});
app.use(express.static(path.join(base,'../dist')));
app.get('*',(_req,res)=>res.sendFile(path.join(base,'../dist/index.html')));
const port=Number(process.env.PORT)||3000;
app.listen(port,'0.0.0.0',()=>{console.log('R2R Enterprise 3D pronto na porta '+port+'; senha configurada: '+Boolean(process.env.APP_PASSWORD));void tickRoutines();setInterval(()=>void tickRoutines(),60000).unref();});

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const base=path.dirname(fileURLToPath(import.meta.url));
const app=express();
app.disable('x-powered-by');
app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('X-Frame-Options','DENY');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');if(req.path.startsWith('/api/'))res.setHeader('Cache-Control','no-store');next();});
app.use(express.json({limit:'48kb',strict:true}));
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
const sessions=new Map();
const loginAttempts=new Map();
const LOGIN_WINDOW_MS=15*60*1000;
const LOGIN_MAX_ATTEMPTS=8;
function pruneLoginAttempts(now=Date.now()){for(const [key,item] of loginAttempts)if(now-item.startedAt>LOGIN_WINDOW_MS)loginAttempts.delete(key);}
function equal(a,b){return crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(),crypto.createHash('sha256').update(b).digest());}
app.get('/api/health',(_req,res)=>res.json({ok:true,configured:!!process.env.APP_PASSWORD}));
app.post('/api/login',(req,res)=>{
 pruneLoginAttempts();const key=String(req.ip||req.socket.remoteAddress||'unknown').slice(0,100),now=Date.now();let attempt=loginAttempts.get(key);
 if(!attempt||now-attempt.startedAt>LOGIN_WINDOW_MS)attempt={startedAt:now,count:0};
 if(attempt.count>=LOGIN_MAX_ATTEMPTS){res.setHeader('Retry-After',String(Math.ceil((LOGIN_WINDOW_MS-(now-attempt.startedAt))/1000)));return res.status(429).json({error:'Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.'});}
 const pass=typeof req.body?.password==='string'?req.body.password:'';
 if(!process.env.APP_PASSWORD)return res.status(503).json({error:'Defina APP_PASSWORD nas variáveis de ambiente do EasyPanel.'});
 if(!equal(pass,process.env.APP_PASSWORD)){attempt.count++;loginAttempts.set(key,attempt);return res.status(401).json({error:'Senha inválida'});}
 loginAttempts.delete(key);const token=crypto.randomBytes(32).toString('hex');sessions.set(token,Date.now()+8*60*60*1000);res.json({token,expiresIn:8*60*60});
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
app.get('/api/state',(_req,res)=>res.json({...store,agents,integrations:{n8n:!!process.env.N8N_WEBHOOK_URL,whatsapp:false,crm:false,ads:false},serverTime:new Date().toISOString()}));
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
app.post('/api/tasks/:id/dispatch',async(req,res)=>{
 const task=store.tasks.find(t=>t.id===req.params.id);
 if(!task)return res.status(404).json({error:'Tarefa não encontrada'});
 if(!['pending','failed'].includes(task.status))return res.status(409).json({error:'Tarefa já encaminhada'});
 const address=process.env.N8N_WEBHOOK_URL;
 if(!address)return res.status(503).json({error:'Webhook n8n ainda não configurado. Nenhuma ação externa foi executada.'});
 let url;try{url=new URL(address)}catch{return res.status(503).json({error:'Webhook inválido'})}
 if(url.protocol!=='https:'&&url.hostname!=='localhost'&&url.hostname!=='127.0.0.1')return res.status(503).json({error:'Configure URL HTTPS para integração'});
 task.status='running';log('task_running','Encaminhando ao n8n: '+task.title);
 try{
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),15000);
 let response, outcome;
 try{response=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...(process.env.N8N_WEBHOOK_TOKEN?{'x-r2r-token':process.env.N8N_WEBHOOK_TOKEN}:{})},body:JSON.stringify({id:task.id,title:task.title,company:task.company,agent:agents.find(a=>a.id===task.agentId)}),signal:controller.signal,redirect:'error'});
 if(response.ok && process.env.N8N_WEBHOOK_TOKEN && response.headers.get('content-type')?.includes('application/json')){
  try{outcome=await response.json();}catch(error){if(controller.signal.aborted)throw error;}
 }
 }finally{clearTimeout(timer)}
 if(!response.ok)throw Error('n8n respondeu HTTP '+response.status);
 if(outcome?.ok===true && outcome.status==='completed' && outcome.taskId===task.id && /^[a-zA-Z0-9_-]{1,64}$/.test(String(outcome.executionId??'')) && typeof outcome.evidence==='string' && outcome.evidence.trim().length>=10){
  task.status='completed';
  task.result=('Execução n8n '+outcome.executionId+': '+outcome.evidence.trim()).slice(0,1200);
  log('task_completed','Conclusão registrada pelo n8n: '+task.title);
  return res.json(task);
 }
 task.status='submitted';task.result='Webhook aceito, mas execução externa ainda não comprovada';
 log('task_submitted','n8n confirmou recebimento da tarefa: '+task.title);res.json(task);
 }catch(e){task.status='failed';task.result=String(e.message).slice(0,250);log('task_failed','Erro no envio da tarefa: '+task.title);res.status(502).json({error:'Falha no webhook: '+task.result});}
});
app.post('/api/tasks/:id/complete',(req,res)=>{
 const task=store.tasks.find(t=>t.id===req.params.id);
 if(!task)return res.status(404).json({error:'Tarefa inexistente'});
 if(task.status!=='submitted'||req.body.confirm!==true||typeof req.body.evidence!=='string'||req.body.evidence.trim().length<10)return res.status(400).json({error:'É necessário envio ao n8n e evidência de conclusão (10+ caracteres).'});
 task.status='completed';task.result=req.body.evidence.slice(0,1200);
 log('task_completed','Evidência registrada de conclusão: '+task.title);res.json(task);
});
app.use('/api',(req,res)=>res.status(404).json({error:'Endpoint não encontrado'}));
app.use(express.static(path.join(base,'../dist'),{etag:true,maxAge:'1h',index:false}));
app.get('*',(_req,res)=>res.sendFile(path.join(base,'../dist/index.html')));
const port=Number(process.env.PORT)||3000;
app.listen(port,'0.0.0.0',()=>console.log('R2R Enterprise 3D pronto na porta '+port+'; senha configurada: '+Boolean(process.env.APP_PASSWORD)));

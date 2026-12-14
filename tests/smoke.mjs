import assert from 'node:assert/strict';
import {openaiDraft} from '../server/ai/openai.js';

const args={key:'chave-somente-ci',model:'modelo-ci',instructions:'Ficha',input:'Ordem interna'};
const draft=await openaiDraft(args,async(url,options)=>{
 assert.equal(url,'https://api.openai.com/v1/responses');
 assert.equal(options.headers.authorization,'Bearer chave-somente-ci');
 assert.deepEqual(JSON.parse(options.body),{model:'modelo-ci',instructions:'Ficha',input:'Ordem interna',max_output_tokens:1200,store:false});
 return Response.json({status:'completed',id:'resp_ci',output:[{type:'reasoning'},{type:'message',role:'assistant',content:[{type:'output_text',text:'Rascunho'}]}]});
});
assert.deepEqual(await draft.json(),{id:'resp_ci',content:[{type:'text',text:'Rascunho'}]});
assert.equal((await openaiDraft(args,async()=>new Response('{}',{status:429}))).status,429);
await assert.rejects(openaiDraft(args,async()=>Response.json({status:'incomplete'})),/não concluiu/);

import {agentPrompt,agentModel} from '../server/agents/index.js';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {once} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

const folder=fs.mkdtempSync(path.join(os.tmpdir(),'r2r-3d-test-'));
const port=Number(process.env.TEST_PORT||39127);
const child=spawn(process.execPath,['server/index.js'],{cwd:process.cwd(),env:{...process.env,PORT:String(port),DATA_DIR:folder,APP_PASSWORD:'senha-teste-somente-ci',ANTHROPIC_API_KEY:'',OPENAI_API_KEY:'',AI_PROVIDER:'anthropic',R2R_AUTO_ANALYSIS:'false'},stdio:'pipe'});
let stderr='';
child.stderr.on('data',b=>stderr+=String(b));
const url='http://127.0.0.1:'+port;
let token='';
async function call(route,method='GET',body,auth=token){
 const res=await fetch(url+'/api'+route,{method,headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:res.status,data:await res.json()};
}
try{
 let alive=false;for(let i=0;i<35;i++){try{const r=await call('/health');if(r.data.ok){alive=true;break;}}catch{}await pause(200);}
 assert(alive,'Servidor não iniciou: '+stderr);
 assert.equal((await call('/state')).status,401);
 assert.equal((await call('/login','POST',{password:'errada'})).status,401);
 let logged=await call('/login','POST',{password:'senha-teste-somente-ci'});assert.equal(logged.status,200);token=logged.data.token;assert(token);
 let initial=await call('/state');assert.equal(initial.data.agents.length,24);
 for(const agent of initial.data.agents){
  const prompt=agentPrompt(agent);
  assert(prompt.includes('['+agent.id+'] '+agent.name));
  assert(prompt.includes(agent.company));
  assert(prompt.includes('somente um rascunho'));
 }
 const models={AI_MODEL_COMPLEX:'complexo',AI_MODEL_DEFAULT:'padrão',AI_MODEL:'legado'};
 assert.equal(agentModel(2,models),'complexo');
 assert.equal(agentModel(3,models),'padrão');
 assert.equal(agentModel(2,{AI_MODEL:'legado'}),'legado');
 assert(agentPrompt(initial.data.agents[12]).includes('Cobrança respeitosa'));
 assert(agentPrompt(initial.data.agents[20]).includes('Não dê orientação médica'));
 assert.equal(initial.data.integrations.n8n,false);
 assert.equal((await call('/tasks','POST',{title:'Tarefa válida de teste',company:'R&R Bronzeamento',agentId:2})).status,400,'Isolamento por empresa');
 let created=await call('/tasks','POST',{title:'Preparar roteiro comercial para clientes',company:'R2R Marketing Digital',agentId:2});assert.equal(created.status,201);
 assert.equal(created.data.status,'pending');
 const id=created.data.id;
 const instruction='Instrução interna com resultado esperado. '.repeat(35).trim();
 const detailed=await call('/tasks','POST',{title:'Validação de instruções',instructions:instruction,company:'Presidência',agentId:1});
 assert.equal(detailed.status,201);
 assert.equal(detailed.data.instructions,instruction);
 assert.equal((await call('/tasks','POST',{title:'Instrução inválida',instructions:'x'.repeat(8001),company:'Presidência',agentId:1})).status,400);
 assert.equal((await call('/tasks/'+id+'/ai','POST',{})).status,503);
 assert.equal((await call('/ai/routines/enable','POST',{})).status,403);
 assert.equal((await call('/tasks/'+id+'/dispatch','POST',{})).status,503);
 let pending=await call('/state');assert.equal(pending.data.tasks.find(task=>task.id===id).status,'pending','Não pode declarar execução sem webhook');
 assert.equal((await call('/messages','POST',{fromCompany:'R2R Marketing Digital',toCompany:'R&R Bronzeamento',text:'Preparar a campanha de dezembro'})).status,201);
 assert.equal((await call('/messages','POST',{fromCompany:'R&R Bronzeamento',toCompany:'R&R Bronzeamento',text:'Autocomunicação inválida'})).status,400);
 const stored=await call('/state');assert.equal(stored.data.tasks.length,2);assert.equal(stored.data.tasks.find(task=>task.id===detailed.data.id).instructions,instruction);assert.equal(stored.data.messages.length,1);assert(stored.data.events.length>=2);
 assert(fs.existsSync(path.join(folder,'data.json')),'Persistência ausente');
 const rotatedPassword='senha-rotacionada-somente-ci';
 const rotation={currentPassword:'senha-teste-somente-ci',newPassword:rotatedPassword};
 assert.equal((await call('/password','POST',rotation,'')).status,401);
 assert.equal((await call('/password','POST',{...rotation,currentPassword:'errada'})).status,403);
 assert.equal((await call('/password','POST',{...rotation,newPassword:'curta'})).status,400);
 assert.equal((await call('/password','POST',rotation)).status,200);
 assert.equal((await call('/state')).status,401,'Sessão antiga deve ser revogada');
 assert.equal((await call('/login','POST',{password:rotation.currentPassword},'')).status,401);
 assert.equal((await call('/login','POST',{password:rotatedPassword},'')).status,200);
 const passwordFile=path.join(folder,'.app-password');
 assert.equal(fs.readFileSync(passwordFile,'utf8'),rotatedPassword);
 assert.equal(fs.statSync(passwordFile).mode&0o777,0o600);
 const recoveryRequest=await call('/password/reset/request','POST',{},'');
 assert.equal(recoveryRequest.status,201);
 const {requestId}=recoveryRequest.data;
 assert.match(requestId,/^[a-f0-9]{32}$/);
 const issue=spawnSync(process.execPath,['server/index.js','--issue-reset-code',requestId],{env:{...process.env,DATA_DIR:folder},encoding:'utf8'});
 assert.equal(issue.status,0,issue.stderr);
 const code=issue.stdout.trim();
 assert.match(code,/^[A-Za-z0-9_-]{43}$/);
 const recovery={requestId,code,newPassword:'nova-senha-recuperada-somente-ci'};
 const active=(await call('/login','POST',{password:rotatedPassword},'')).data.token;
 assert.equal((await call('/password/reset','POST',{...recovery,code:'a'.repeat(43)},'')).status,403);
 assert.equal((await call('/password/reset','POST',{...recovery,newPassword:'curta'},'')).status,400);
 assert.equal((await call('/password/reset','POST',recovery,'')).status,200);
 assert.equal((await call('/password/reset','POST',recovery,'')).status,403);
 assert.equal((await call('/state','GET',undefined,active)).status,401);
 assert.equal((await call('/login','POST',{password:rotatedPassword},'')).status,401);
 assert.equal((await call('/login','POST',{password:recovery.newPassword},'')).status,200);
 assert.equal(fs.readFileSync(passwordFile,'utf8'),recovery.newPassword);
 console.log('PASS: recuperação com código de uso único, validação da senha e revogação de sessão.');
 console.log('PASS: troca autenticada, revogação de sessão e gravação da credencial.');
 console.log('PASS: health, autenticação, 24 agentes, isolamento, tarefas, webhook desativado, mensagens, histórico, persistência.');
}finally{child.kill('SIGTERM');fs.rmSync(folder,{recursive:true,force:true});}

// Exercise the dispatcher in isolation without calling production workflows.
const dispatchFolder=fs.mkdtempSync(path.join(os.tmpdir(),'r2r-3d-dispatch-'));
const received=[];
const testToken='somente-ci-token-webhook';
const webhook=createServer(async(req,res)=>{
 if(req.method!=='POST'||req.headers['x-r2r-token']!==testToken){res.writeHead(401).end();return;}
 let raw='';for await(const chunk of req)raw+=chunk;
 const job=JSON.parse(raw);
 received.push(job);
 res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({
  ok:true,status:'completed',taskId:job.title==='QA retorno divergente'?'outro-id':job.id,
  executionId:'qa-'+received.length,evidence:'Processamento da tarefa confirmado no teste isolado.'
 }));
});
webhook.listen(0,'127.0.0.1');
await once(webhook,'listening');
const dispatchPort=port+1;
const dispatchChild=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:String(dispatchPort),DATA_DIR:dispatchFolder,APP_PASSWORD:'senha-teste-somente-ci',N8N_WEBHOOK_URL:'http://127.0.0.1:'+webhook.address().port+'/webhook',N8N_WEBHOOK_TOKEN:testToken},stdio:'ignore'});
let dispatchAuth='';
async function dispatchCall(route,method='GET',body){
 const response=await fetch('http://127.0.0.1:'+dispatchPort+'/api'+route,{method,headers:{'content-type':'application/json',...(dispatchAuth?{authorization:'Bearer '+dispatchAuth}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:response.status,data:await response.json()};
}
try{
 let ready=false;
 for(let i=0;i<35;i++){try{if((await dispatchCall('/health')).data.ok){ready=true;break;}}catch{}await pause(200);}
 assert(ready,'Backend de teste do webhook não iniciou');
 const login=await dispatchCall('/login','POST',{password:'senha-teste-somente-ci'});
 assert.equal(login.status,200);
 dispatchAuth=login.data.token;
 const {agents}= (await dispatchCall('/state')).data;
 assert.equal(new Set(agents.map(agent=>agent.id)).size,24);
 for(const agent of agents){
  const title='QA delegação para '+agent.name;
  const wrongCompany=agents.find(other=>other.company!==agent.company).company;
  assert.equal((await dispatchCall('/tasks','POST',{title,company:wrongCompany,agentId:agent.id})).status,400);
  const task=await dispatchCall('/tasks','POST',{title,company:agent.company,agentId:agent.id});
  assert.equal(task.status,201,agent.name);
  const result=await dispatchCall('/tasks/'+task.data.id+'/dispatch','POST',{});
  assert.equal(result.status,200,agent.name);
  assert.equal(result.data.status,'completed',agent.name);
  assert.match(result.data.result,/Execução n8n qa-/);
  assert.equal(received.at(-1).agent.id,agent.id);
  assert.equal(received.at(-1).company,agent.company);
  assert.equal((await dispatchCall('/tasks/'+task.data.id+'/dispatch','POST',{})).status,409);
 }
 const invalid=await dispatchCall('/tasks','POST',{title:'QA retorno divergente',company:agents[0].company,agentId:agents[0].id});
 assert.equal((await dispatchCall('/tasks/'+invalid.data.id+'/dispatch','POST',{})).data.status,'submitted');
 const snapshot=JSON.parse(fs.readFileSync(path.join(dispatchFolder,'data.json'),'utf8'));
 assert.equal(snapshot.tasks.filter(task=>task.status==='completed').length,24);
 assert.equal(received.length,25);
 console.log('PASS: 24 delegações, setor correto, retorno autenticado, conclusão persistida e rejeição de reenvio e resultado divergente.');
}finally{
 dispatchChild.kill('SIGTERM');
 webhook.close();
 fs.rmSync(dispatchFolder,{recursive:true,force:true});
}

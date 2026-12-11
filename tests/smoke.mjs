import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

const folder=fs.mkdtempSync(path.join(os.tmpdir(),'r2r-3d-test-'));
const port=Number(process.env.TEST_PORT||39127);
const child=spawn(process.execPath,['server/index.js'],{cwd:process.cwd(),env:{...process.env,PORT:String(port),DATA_DIR:folder,APP_PASSWORD:'senha-teste-somente-ci'},stdio:'pipe'});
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
 assert.equal(initial.data.integrations.n8n,false);
 assert.equal((await call('/tasks','POST',{title:'Tarefa válida de teste',company:'R&R Bronzeamento',agentId:2})).status,400,'Isolamento por empresa');
 let created=await call('/tasks','POST',{title:'Preparar roteiro comercial para clientes',company:'R2R Marketing Digital',agentId:2});assert.equal(created.status,201);
 assert.equal(created.data.status,'pending');
 const id=created.data.id;
 assert.equal((await call('/tasks/'+id+'/dispatch','POST',{})).status,503);
 let pending=await call('/state');assert.equal(pending.data.tasks[0].status,'pending','Não pode declarar execução sem webhook');
 assert.equal((await call('/messages','POST',{fromCompany:'R2R Marketing Digital',toCompany:'R&R Bronzeamento',text:'Preparar a campanha de dezembro'})).status,201);
 assert.equal((await call('/messages','POST',{fromCompany:'R&R Bronzeamento',toCompany:'R&R Bronzeamento',text:'Autocomunicação inválida'})).status,400);
 const stored=await call('/state');assert.equal(stored.data.tasks.length,1);assert.equal(stored.data.messages.length,1);assert(stored.data.events.length>=2);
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
 console.log('PASS: troca autenticada, revogação de sessão e gravação da credencial.');
 console.log('PASS: health, autenticação, 24 agentes, isolamento, tarefas, webhook desativado, mensagens, histórico, persistência.');
}finally{child.kill('SIGTERM');fs.rmSync(folder,{recursive:true,force:true});}

import assert from 'node:assert/strict';
const url=new URL('/api/mcp',process.env.R2R_URL);
if(url.protocol!=='https:'&&url.hostname!=='localhost')throw Error('HTTPS obrigatório');
const token=process.env.R2R_MCP_TOKEN;
if(!token||token.length<32) throw Error('Configure R2R_MCP_TOKEN');
async function call(method,params={},key=token){
 return fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
 headers:{'content-type':'application/json',accept:'application/json, text/event-stream',authorization:'Bearer '+key},
 body:JSON.stringify({id:1,jsonrpc:'2.0',method,params})});
}
assert.equal((await call('ping',{},'invalid')).status,401);
const init=await (await call('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'r2r-check',version:'1'}})).json();
assert.equal(init.result.serverInfo.name,'r2r-enterprise');
const list=await (await call('tools/list')).json();
assert.deepEqual(list.result.tools.map(t=>t.name),['instagram_perfil','facebook_pagina','listar_agentes','resumo_tarefas']);
for(const tool of list.result.tools){
 const response=await (await call('tools/call',{name:tool.name,arguments:{}})).json();
 assert.ok(!response.result.isError,tool.name+' não disponível');
 const data=JSON.parse(response.result.content[0].text);
 if(tool.name==='listar_agentes')assert.ok(Array.isArray(data)&&data.length);
 else if(tool.name==='facebook_pagina'||tool.name==='instagram_perfil')assert.ok(Number.isInteger(data.seguidores));
 else assert.ok(Object.values(data).every(Number.isInteger));
}
assert.equal((await (await call('tools/call',{name:'unknown'})).json()).error.code,-32602);
console.log('MCP validado');

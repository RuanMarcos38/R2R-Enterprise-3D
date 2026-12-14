export async function openaiDraft({key,model,instructions,input}, request=fetch){
 const response=await request('https://api.openai.com/v1/responses',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(95000),
  headers:{'content-type':'application/json',authorization:'Bearer '+key},
  body:JSON.stringify({model,instructions,input,max_output_tokens:1200,store:false})
 });
 if(!response.ok)return response;
 const result=await response.json();
 if(result.status!=='completed')throw new Error('A OpenAI não concluiu a resposta.');
 const content=(result.output??[]).filter(item=>item.type==='message'&&item.role==='assistant')
  .flatMap(item=>item.content??[]).filter(item=>item.type==='output_text')
  .map(item=>({type:'text',text:item.text}));
 return Response.json({id:result.id,model:result.model,content});
}

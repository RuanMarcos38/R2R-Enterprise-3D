// Rotinas operacionais internas. Não executam ações externas por si mesmas.
const rows = [
 ['CEO Digital','Revisar desempenho consolidado e prioridades de receita, margem e caixa','Receita, margem, caixa e gargalos'],
 ['Gerente de Marketing','Revisar funil comercial, contratos e prioridades da agência','Receita recorrente e conversão'],
 ['Prospector','Preparar lista de oportunidades B2B qualificadas a partir de fontes autorizadas, sem enviar contatos','Oportunidades qualificadas e custo por lead'],
 ['Consultor Comercial','Revisar oportunidades e preparar propostas e próximos passos, sem enviar','Conversão, ticket médio e receita recorrente'],
 ['Gestor Meta Ads','Analisar campanhas existentes e sugerir otimizações, sem alterar orçamento ou publicar','CPA, ROAS e gasto'],
 ['Gestor Google Ads','Analisar campanhas e termos de pesquisa, sem alterar orçamento ou publicar','CPA, ROAS e conversões'],
 ['Designer','Preparar briefing de criativos priorizados por objetivo e qualidade','Entregas aprovadas e retrabalho'],
 ['Produtor de Conteúdo','Preparar pauta, roteiros e calendário de conteúdo, sem publicar','Entregas, retenção e conversões'],
 ['Especialista SEO','Revisar oportunidades técnicas e de conteúdo, sem alterar sites','Tráfego orgânico e leads'],
 ['Engenheiro de Software','Analisar backlog, incidentes e testes, sem publicar mudanças','Falhas, disponibilidade e tempo de resolução'],
 ['Especialista em IA','Analisar automações, custos, falhas e oportunidades, sem modificar fluxos','Sucesso de execução e custo por tarefa'],
 ['Gerente de Cobrança','Revisar carteira, metas e prioridades de recuperação, sem contactar devedores','Valor recuperado e taxa de recuperação'],
 ['Analista de Carteiras','Analisar carteiras autorizadas e segmentar prioridades, sem exportar dados pessoais','Saldo vencido e cobertura'],
 ['Negociador','Preparar cenários de negociação dentro das regras contratuais, sem formalizar acordos','Conversão em acordo e aderência'],
 ['Especialista em Cobrança','Revisar fila, atrasos e promessas vencidas, sem iniciar contatos','Recuperação e promessas cumpridas'],
 ['Analista Financeiro','Conciliar indicadores de recebimentos e apontar divergências, sem efetuar baixas','Recebimentos, divergências e margem'],
 ['Prospector B2B','Pesquisar oportunidades de empresas credoras em fontes autorizadas, sem enviar contatos','Credores qualificados e contratos'],
 ['Prestação de Contas','Preparar relatório interno por credor, sem transmitir dados','Precisão e prazo de relatórios'],
 ['Gerente de Bronzeamento','Revisar agenda, ocupação, receita e prioridades operacionais','Ocupação, ticket e receita'],
 ['Recepcionista','Revisar solicitações pendentes e preparar respostas, sem enviar mensagens','Tempo de resposta e conversão'],
 ['Agendamento','Analisar horários disponíveis e propor encaixes, sem confirmar reservas','Ocupação e faltas'],
 ['Consultor de Vendas','Analisar oportunidades de pacotes e preparar ofertas, sem efetuar vendas','Conversão e ticket médio'],
 ['Marketing Bronzeamento','Preparar campanha e conteúdo local, sem publicar ou gastar','Leads, CPA e reservas'],
 ['Pós-Venda','Revisar satisfação e oportunidades de retorno, sem contactar clientes','Recompra, retenção e satisfação']
];
export const profiles = Object.freeze(Object.fromEntries(rows.map(([name,mission,kpi])=>[name,Object.freeze({mission,kpi})])));
const dateFormat = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
export function dayKey(now=new Date()){
 const p=Object.fromEntries(dateFormat.formatToParts(now).map(({type,value})=>[type,value]));
 return p.year+'-'+p.month+'-'+p.day;
}
export function planDaily(agents,tasks,now=new Date()){
 const day=dayKey(now), seen=new Set(tasks.map(t=>t.routineKey).filter(Boolean));
 // No máximo uma tarefa automática aberta por agente; não acumula backlog diário.
 const busy=new Set(tasks.filter(t=>t.routineKey && !['completed','failed'].includes(t.status)).map(t=>t.agentId));
 return agents.flatMap(agent=>{
  const profile=profiles[agent.name],routineKey=day+':'+agent.id;
  if(!profile||seen.has(routineKey)||busy.has(agent.id))return [];
  seen.add(routineKey);busy.add(agent.id);
  return [{company:agent.company,agentId:agent.id,title:profile.mission,routineKey,source:'daily_routine',kpi:profile.kpi,scope:'analysis_only'}];
 });
}
export function routineSummary(agents,tasks,now=new Date()){
 const day=dayKey(now);
 const today=tasks.filter(t=>t.routineKey?.startsWith(day+':'));
 return {day,profiles:agents.map(a=>({...a,...profiles[a.name]})),generatedToday:today.length,completedToday:today.filter(t=>t.status==='completed').length,awaitingReview:tasks.filter(t=>t.routineKey&&t.status==='pending').length};
}

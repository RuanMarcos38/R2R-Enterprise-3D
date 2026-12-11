# R2R Enterprise 3D
Centro de comando empresarial 3D, autohospedável no EasyPanel/Hostinger, com **R2R Marketing Digital**, **R&R Estratégia & Performance** e **R&R Bronzeamento**. São **23 profissionais departamentais e um CEO digital** cadastrados.

## Estado real (MVP)
- Escritório 3D com três salas, mesas, computadores, avatares clicáveis e controles de câmera.
- Login administrativo obrigatório, sem senha padrão.
- Cadastro persistente de tarefas por empresa/funcionário, mensagens interdepartamentais e histórico de eventos.
- Integração opcional com n8n por webhook HTTPS, após clicar em **Enviar ao n8n**.
- Estados operacionais vinculados aos eventos reais de backend, sem inventar tarefas concluídas.

**NÃO são 24 agentes autônomos funcionando 24/7.** Os personagens representam funções cadastradas, mas não executam IA sozinhos. Para automações reais é necessário configurar cada fluxo do n8n, credenciais externas, aprovações e rotinas de execução. Também não há integração pronta de WhatsApp/CRM/Meta Ads, nem avatares humanos fotorrealistas.

## Implantação no EasyPanel
1. Selecione o serviço vazio `r2renterprise3d` (visto no screenshot). Vincule o repositório `RuanMarcos38/R2R-Enterprise-3D`, branch `main`, modo **Dockerfile**, caminho `Dockerfile`.
2. Configure a porta interna `3000`. Anexe um **volume persistente** no caminho `/app/state` para não perder tarefas ao atualizar.
3. Em Ambiente defina `APP_PASSWORD` com uma senha exclusiva forte, além de `DATA_DIR=/app/state`, `PORT=3000`. Não publique sem senha. Não use senhas de outros sistemas.
4. Conecte um domínio com HTTPS, preferencialmente restringindo acesso a administradores.
5. Clique **Implantar**, confira logs e teste `https://seu-dominio/api/health`. Deve responder com `ok:true`.
6. Opcional: crie um fluxo exclusivo no n8n, ative-o e configure `N8N_WEBHOOK_URL` e `N8N_WEBHOOK_TOKEN` no EasyPanel. Envio do webhook significa **recebido**, não tarefa concluída. Nunca aponte para um fluxo existente de disparos em massa sem rever as regras.

## Desenvolvimento
```bash
npm install
npm run build
APP_PASSWORD='sua-senha-de-teste' npm start
```
Abra http://localhost:3000. Para Vite em desenvolvimento, rode `npm run dev` em outro terminal.

## Segurança e recursos
O repositório foi encontrado como **público**. Não salve chaves ou dados pessoais nele. A sessão em memória expira após oito horas. Dados são guardados no volume local JSON (MVP para um administrador); substituir por PostgreSQL com autenticação multiusuário/RLS para escala e isolamento por organizações. Nunca exponha o admin EasyPanel HTTP sem proteção. Não instale Ollama pesado na VPS de 4 vCPU/16 GB RAM com disco acima de 80% sem redimensionamento.

## Operações existentes
Este código não altera os outros contêineres do servidor (n8n, Evolution API, CRM, PostgreSQL). Integração acontece somente por webhook configurado manualmente, com aprovação dos serviços externos antes de uso.

## Rotinas operacionais por agente
Em Tarefas e execução, ative **Rotinas diárias**. A configuração é persistida no volume. O servidor verifica a cada minuto, usando o dia de São Paulo, e gera uma tarefa por função por dia, sem acumular tarefas automáticas abertas. Cada função tem missão e KPI; os KPIs são objetivos de medição, não valores financeiros medidos. Pausar impede novas gerações e novos despachos automáticos, mas não cancela um envio já iniciado.

Por padrão, as rotinas ficam na fila para revisão. Para habilitar envio automático de análises, configure **R2R_AUTO_ANALYSIS=true**, **N8N_WEBHOOK_URL** e **N8N_WEBHOOK_TOKEN** no EasyPanel, usando exclusivamente um fluxo dedicado de análise interna, com credenciais de leitura e sem ferramentas de envio, cobrança, publicação, alteração de orçamento, agendamento ou escrita externa. O servidor envia uma rotina por minuto no máximo, com routine.key, scope=analysis_only, kpi e externalWrites=false. O n8n deve validar o token e impor essas restrições independentemente do texto da tarefa, usar o ID como chave de idempotência, isolar dados por empresa e devolver evidência verificável. Um envio aceito não significa conclusão. Erros não são reenviados automaticamente no mesmo dia. Não habilite a variável antes de validar o fluxo real. A IA, os dados de negócio e as integrações externas continuam dependentes do n8n e das respectivas credenciais.

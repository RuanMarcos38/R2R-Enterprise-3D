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

## Recuperação de acesso administrativo

Na tela de login, escolha **Esqueci minha senha** e **Solicitar redefinição**. O painel mostra um identificador para encaminhar ao responsável autorizado pela VPS por um canal privado. O painel não envia e-mails de recuperação.

Depois de verificar a identidade por um canal independente, o responsável abre o console do serviço `r2renterprise3d` e, a partir de `/app`, executa:

```sh
node server/index.js --issue-reset-code IDENTIFICADOR_DA_SOLICITACAO
```

O comando usa o mesmo `DATA_DIR` do servidor, grava apenas o resumo criptográfico do código e mostra o código uma única vez ao responsável. Entregue-o ao solicitante verificado de forma privada. O código expira em 15 minutos, é associado à solicitação e só pode ser usado uma vez. Uma nova emissão invalida a anterior. Uma redefinição bem-sucedida salva a senha no volume e encerra as sessões existentes.

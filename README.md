# R2R Enterprise 3D
Centro de comando empresarial 3D, autohospedável no EasyPanel/Hostinger, com **R2R Marketing Digital**, **R&R Estratégia & Performance** e **R&R Bronzeamento**. O núcleo original possui **23 profissionais departamentais e um CEO digital**, preservados; a extensão Trading adiciona **10**, totalizando **34 agentes cadastrados**.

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


## 5º pavimento: Mesa de Trading B3 & Forex (extensão isolada)

O prédio conserva as três empresas originais e a Presidência Digital e **ganha um quinto piso** (novo núcleo de pesquisa de mercados, não uma quarta empresa jurídica). O cadastro passa de 24 para **34 agentes digitais**. O andar adicional tem dez funções: cinco B3 (2 analistas, 3 operadores de **simulação**) e cinco Forex (2 analistas, 3 operadores de **simulação**). As fichas ficam em `server/agents/25.md` a `34.md`. O seletor de pavimento permite visitar o novo ambiente sem alterar os anteriores.

### Capacidade efetivamente implementada

- Os agentes podem receber tarefas e preparar **rascunhos de análise** com a IA existente, quando configurada; não são operadores autônomos com acesso a bolsa ou corretora.
- A aba Trading permite registrar **cotações manuais**, sempre identificadas como *não verificadas*, com nome de fonte e hora de registro, sem inventar dados nem alegar feed ao vivo.
- Métricas do histórico de observações: bid, ask, spread em bps, SMA5/SMA20 quando há 5/20 amostras, variação percentual e volatilidade por amostras. Não são sinais automáticos de entrada/saída.
- Simulador isolado com estado desligado por padrão, ativação manual, operadores autorizados, cotações dos últimos cinco minutos e valor nocional máximo de 10.000 unidades da moeda de cotação por ordem. Todas as operações contêm `mode:paper`, `sourceType:manual-unverified` e não geram transferência ou envio a corretora.
- `POST /api/trading/orders` rejeita **todas** as ordens com dinheiro real. O envio de tarefas desta mesa pelo webhook n8n existente também é bloqueado para evitar reutilização indevida de fluxos de cobrança, e-mail ou negociação.
- O histórico é persistido no mesmo volume local previsto anteriormente, em um campo independente `store.trading`. Nenhum registro das empresas existentes é migrado ou excluído.

### Sessões e limites

- B3: o painel mostra **janela indicativa** de ações em dias úteis, 10h às 17h55 de Brasília, sujeito a calendário, feriados, segmentos, leilões e mudanças da B3. Verifique o horário oficial antes de qualquer uso.
- Forex: funcionamento normalmente **24 horas em cinco dias da semana (24/5)**, com fechamento no fim de semana, horários e indisponibilidade variando por corretora. O monitoramento da infraestrutura pode operar 24/7, mas **negociação Forex não funciona 24/7**.
- Nenhum dado de cotação em tempo real é buscado pelo aplicativo atualmente. Sem integração aprovada, não há base para declarar que preços, métricas ou ordens foram executados no mercado.
- Para uma eventual integração real, seria necessário outro projeto com autorização de corretora, compliance aplicável, autenticação independente, verificação oficial de preços/sessões, gestão de risco mais robusta, auditoria e autorização explícita. **Não está habilitado neste código**.

### Testes

O teste `node tests/smoke.mjs` confere o cadastro dos 34 agentes, separação das duas equipes, proteção das rotas, ingestão manual, cálculo de métricas, habilitação/desabilitação de simulações, limites, operação por analista bloqueada e proibição de ordens reais.

### Monitor financeiro de leitura
Configure no servidor TRADING_READONLY_SNAPSHOT_URL (HTTPS) e TRADING_READONLY_TOKEN (segredo somente leitura). O adaptador externo deve retornar JSON com asOf (ISO UTC), traders (agentId, currency BRL/USD, broker, turnover, exposure, realized, unrealized). Todos os valores devem estar na moeda da conta, líquidos de custos para P&L, com período diário consistente e atribuição exclusiva por operador, sem duplicar contas. O painel agrega somente registros recebidos, rejeita duplicatas e snapshots com mais de 60 segundos, e consulta a cada cinco segundos enquanto a interface está aberta. Sem adaptador configurado, mostra ausência de dados, não zeros. O adaptador específico da corretora não está incluído; a origem dos dados depende da integração externa. Não envia ordens.

## Arquitetura 3D aprimorada — dezembro de 2026

O menu **Escritório 3D** incorpora decoração tridimensional própria em `src/office/architecture.js`: fachada com montantes metálicos, painéis de vidro, andares completos, mobiliário e plantas, iluminação cenográfica, cobertura, escritório de presidência no **5º piso** e mesa de Trading no **4º piso**. A câmera permite perspectivas frontal, lateral, fundos, superior e interior; os 34 personagens recebem detalhes individuais, permanecendo selecionáveis e sincronizados com as tarefas da API. Toda a alteração é visual, sem migrações de banco, troca de credenciais ou automação de operações.

**Limites atuais:** o módulo utiliza geometria procedural Three.js e materiais físicos estilizados, **não** modelos escaneados de pessoas nem a fotografia 2D convertida em modelo 3D fotorrealista. A imagem aprovada é referência de design, não uma textura panorâmica válida para todos os ângulos. A validação em produção exige redeploy pelo EasyPanel vinculado à `main`, preservação do volume `/app/state` e teste manual de WebGL no navegador real. Os botões de câmera não representam uma fotografia 360° capturada.

Para testar localmente: `npm install && npm run build && node tests/office.mjs && node tests/smoke.mjs`.

## Fotoarquitetura: fachada e interiores (referência do cliente)

O menu **Escritório 3D** oferece, além das perspectivas WebGL já existentes, um **modo de referência fotográfica** para a fachada frontal e cada um dos cinco pavimentos. As seis imagens WebP são produzidas por \`scripts/build_archviz_assets.py\` com a fotografia do projeto autorizada pelo cliente e publicadas por \`.github/workflows/archviz-assets.yml\`. A fotografia de origem contém um indicador operacional da interface, removido na versão publicada. A composição coloca a **Presidência no 5º piso** e o **Trading no 4º piso**, sem alterar a classificação real de nenhum agente.

- A fachada fotográfica permite escolher um pavimento clicando sobre ele.
- Cada ambiente fotográfico mantém seleção dos funcionários reais e acesso ao inspetor operacional, que continua refletindo os dados da API.
- As vistas lateral, traseira e superior permanecem WebGL tridimensional; **não afirmamos** que uma fotografia frontal reproduz precisamente essas faces. As imagens de pessoas nos ambientes são referências fotográficas, não avatares animados ou prova de execução.
- Ao faltar o WebP na implantação, o sistema informa o erro e preserva a operação 3D anterior; a publicação das imagens e a validação de produção devem ser verificadas após o workflow.
- A versão 3D ultrarrealista completa com texturas PBR autênticas em todos os ângulos demanda uma malha GLB validada, e não pode ser alegada como pronta apenas com imagens.
- O código não modifica autenticação, tarefas, integrações, banco, n8n ou operações financeiras.

**Operação:** o workflow GitHub Actions \`Gerar recursos arquitetonicos fotograficos\` é disparado quando a configuração e o script de fotos entram em \`main\`; ele cria e registra as seis imagens públicas em \`public/archviz\` sem copiar senhas. Verifique a etapa de publicação antes de usar.

### Malha tridimensional texturizada (GLB)

O modo *Lateral*, *Fundos* e *Superior* agora tenta carregar \`public/archviz/building.glb\` com \`GLTFLoader\` para exibir uma **malha 3D real** com materiais e texturas geradas a partir da fotografia de referência. O arquivo é validado e publicado no repositório por \`.github/workflows/archviz-glb.yml\`, com limite de 95 MB e verificação da estrutura binária. O modelo não altera os dados de funcionários; seus rostos e telas são apenas elementos visuais.

**Limitações técnicas:** a geração por uma única fotografia não garante fidelidade geométrica das fachadas não vistas e nem os interiores de todos os ambientes. O modelo gerado por IA requer revisão visual humana. Se falhar o download ou parse do GLB, o Escritório 3D preserva automaticamente o renderizador funcional anterior e sinaliza que o modelo não está disponível. A vista frontal/interior fotográfica continua sendo a representação visual de referência.

Todos os serviços operacionais e os comandos de agentes seguem separados do modelo 3D.

## CEO Ruan Marcos e movimentação operacional entre setores

O agente executivo ID 1 passa a se chamar **Ruan Marcos**. O menu **Comunicação** exige agente remetente e destinatário e aplica estas regras **também no backend**:

- Dois funcionários distintos de um mesmo setor podem interagir diretamente.
- Funcionários de setores distintos não podem trocar mensagem direta. O setor de origem deve encaminhar à **Presidência**; o CEO pode responder ou encaminhar a outro setor por uma segunda comunicação.
- Cada interação é registrada com IDs reais de agentes e uma mensagem auditável; não é disparo externo e não executa ação comercial.
- A opção **Operação ao vivo** mostra o 3D interativo. Uma mensagem válida inicia deslocamento visual do funcionário de origem até o destinatário: aproximação do corredor, viagem pelo eixo central entre os pavimentos e retorno. A entrada no 5º piso representa visita à Presidência. Atividades reais continuam dependentes dos eventos registrados na API.
- O modo **Frente** ou **Interior** fotográfico permanece estático, porque fotografias não se transformam em pessoas tridimensionais animadas. Para observar o movimento, use **Operação ao vivo**.
- Prefers-reduced-motion é respeitado; nessas configurações a visita é registrada sem movimento decorativo.
- Os demais agentes ainda não são autônomos e o sistema não afirma reunião concluída ou tarefa executada apenas porque um avatar se movimentou.

Nenhuma migração de dados e nenhum acesso entre bancos de empresas foram introduzidos. O histórico anterior de mensagens permanece legível mesmo sem IDs de remetente/destinatário.


## Modo operacional 3D exclusivo — sem imagens estáticas na interface

A partir desta atualização, o Escritório abre **sempre com Three.js interativo**, em visualização de prédio inteiro. Nenhum dos botões *Frente*, *Interior*, *Lateral*, *Fundos*, *Superior* ou *Operação ao vivo* exibe fotografia 2D ou substitui os funcionários em movimento por uma malha arquitetônica estática. A câmera pode ser girada e aproximada livremente.

- Os 34 avatares têm ciclos de deslocamento local e retorno às mesas, distribuídos por intervalo para reduzir aglomeração.
- Colegas do mesmo setor realizam encontros visuais periódicos, sem registrar mensagem falsa nem marcar tarefa como concluída.
- Agentes de setores diferentes **nunca** iniciam encontros automáticos entre si. Contato entre empresas exige mensagem autorizada para a Presidência; apenas o backend cria esses registros.
- Deslocamentos relacionados a mensagens são visualizados no ambiente e cada visitante retorna ao setor de origem.
- Com configuração de acessibilidade de movimento reduzido, os deslocamentos decorativos são desativados.
- O sistema continua usando modelos geométricos animados de Three.js: **não são personagens fotográficos nem motion capture realista**. Modelos humanos GLB licenciados, rigging e animações de caminhada de alta fidelidade exigem trabalho adicional.

As fotografias e a malha de referência anteriores permanecem como arquivos do repositório apenas para histórico, sem serem carregados nem exibidos pelo Escritório 3D.

### Coletores Windows do Profit e MetaTrader 5

A ponte recebe apenas cotações com o horário original do mercado. O painel mostra a última atualização de cada coletor e indica quando o preço é histórico. As análises da mesa recebem as cotações do mercado correspondente. O resultado financeiro por operador continua dependendo do adaptador financeiro e da atribuição de contas.

Configure no ambiente do backend apenas os tokens das fontes habilitadas. Use um token aleatório e exclusivo de pelo menos 32 caracteres para cada combinação de terminal e mercado. No Windows, configure o mesmo token e `R2R_TRADING_ENDPOINT`, com a URL HTTPS da aplicação terminada em `/api/trading/collector`. Use a instalação Python do Windows com `MetaTrader5` para ler os terminais MT5.

```powershell
python scripts/trading_collector.py --source mt5 --market B3 --probe
python scripts/trading_collector.py --source mt5 --market FOREX --terminal "C:\Program Files\MetaTrader 5\terminal64.exe" --probe
python scripts/trading_collector.py --source profit --market B3 --probe
```

Aponte o teste Forex para o executável da corretora que fornece os pares. Passe os símbolos nativos com `--symbols` quando a corretora usa nomes específicos. Para o Profit, habilite a exportação DDE e confirme que o processo coletor consegue abrir a mesma sessão de dados `profitchart|cot`. Depois de verificar a leitura, execute cada coletor selecionado sem `--probe` na sessão do usuário conectada aos terminais. Confira em **Trading B3 / Forex → Cotações da corretora** se o recebimento avança e se o horário do preço corresponde ao pregão.

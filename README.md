# FocusUp

## Fluxo atual — estudar com simplicidade

Três áreas: **Estudar, Biblioteca e Configurações**. Em Biblioteca, mapeie a pasta raiz do Drive; veja os assuntos e abra Estudar para gerar/retomar o ciclo. Inicie o Pomodoro, abra o material, registre acertos/erros e conclua a atividade ou salve uma parada parcial. Configurações ficam fora da tela de estudo. Sem calendário ou dashboard obrigatório.

**Atualização pendente no mesmo Supabase:** a base009 já foi detectada por consulta somente leitura. Aplique **somente** o arquivo completo [202611290010_simple_study.sql](supabase/migrations/202611290010_simple_study.sql), uma vez, no projeto FocusUp existente. Ele adiciona persistência de atividades/questões e simplifica a gravação; não cria outro banco nem exclui histórico. Não reaplique001–009. O agente não executou alterações remotas.

Depois, atualize a página, entre em Biblioteca → Mapear pasta e continue o pedido já salvo. A leitura dos24 documentos é reaproveitada. Quando salvar, abra Estudar. Se hoje estiver sem disponibilidade, ajuste-a em Configurações.

Ollama e autenticação existentes foram preservados. Classificações locais atuais ajudam a organização; arquivos sem IA usam nomes/pastas/trilhas com aviso. Uma trilha incompleta não trava o ciclo: usa a ordem do curso principal identificada, sem alegar reprodução integral. Detalhes e limites em [SIMPLE_FOCUSUP.md](docs/SIMPLE_FOCUSUP.md). Os registros abaixo são históricos/técnicos e ficam subordinados a esse escopo.

Aplicativo pessoal de preparação para concursos, inicialmente Técnico do Seguro Social (INSS). Web responsiva, gamificada, integrada ao Google Drive. Objetivo: abrir, saber o que estudar e começar.

## Comece aqui
1. Leia `docs/PRD.md` (escopo e critérios de aceite).
2. Leia `docs/STUDY_ENGINE.md` e `docs/GOOGLE_DRIVE.md` antes de construir o planejador.
3. Siga `docs/ARCHITECTURE.md`, `docs/DATABASE.md` e `docs/ROADMAP.md`.
4. Use `AGENTS.md` como instruções para o agente de código.

## Prazo
Meta: MVP utilizável em 29/11/2026, início dos estudos em 30/11/2026. Não é garantia de entrega; integração OAuth é o maior risco. Se travar, use importação manual de links e continue estudando.

## Estado
**Para começar hoje com o circuito:** depois de001–008, aplique o arquivo completo [202611290009_study_circuit.sql](supabase/migrations/202611290009_study_circuit.sql) uma única vez no projeto autorizado. Se houver sessão ativa, finalize-a antes; ela permanece no histórico, mas não recebe vínculo retroativo de circuito. Abra `/drive` e gere o roteiro novamente com a pasta já preenchida para reler documentos antigos sem tarefas; catálogo concluído é reaproveitado. Depois abra `/roteiro` ou `/estudo` e clique em começar. Nenhuma migração/deploy é executada remotamente pelo agente.

Hoje/Roteiro/Estudar usam a mesma próxima atividade; calendário deixou de ser a apresentação principal. Volta, posição e foco restante são persistidos. Duração da sessão (padrão60min) pode ser ajustada nos controles opcionais do circuito, separada do Pomodoro. Disponibilidade semanal foi preservada; se hoje for descanso, informe uma exceção em Configurações antes de iniciar. Ao terminar um bloco, confirme onde parou e se concluiu a tarefa; cronômetro não confirma aprendizado. Uma posição pode exigir vários blocos. Resíduo curto usa mínimo de1min teoria/5min prática, sem creditar excedente à próxima posição.

Se a trilha for parcialmente associada, o plano para na primeira pendência e explica o limite. Ordem de curso inferida continua sinalizada. Para curso/professor, nomes compatíveis com o assunto e referências da trilha têm precedência; nenhuma alegação de currículo oficial/IA infalível. Registro de questões externas, revisões e gamificação continuam nas etapas seguintes; este fluxo já permite estudar com fonte real e timer, mas P0 completo ainda não está concluído.

Realinhamento atual: [auditoria e ordem P0](docs/AUDIT_2026-11-29.md). Classificador Ollama de amostra e núcleo do circuito implementados localmente. Sessões com múltiplas atividades, registro de questões e revisões ainda são próximas etapas. Setup abaixo; registros de entregas anteriores permanecem como histórico.

### IA local — amostra antes da biblioteca inteira

Requer Node 24+ para executar TypeScript nativamente, Ollama rodando somente em `http://localhost:11434` e modelo local instalado. Testado com `qwen3:8b`; `OLLAMA_MODEL=qwen3:4b` permite usar o menor se já instalado. `OLLAMA_URL` aceita somente loopback. Não publique essa porta.

1. Preserve o `.env.local` existente do servidor. Em um novo checkout, execute `npm.cmd run ai:setup` uma vez: ele cria `.env.ai-importer.local` copiando somente URL/chave pública Supabase, APP_URL e opções Ollama. Esse arquivo já foi preparado neste checkout; não o sobrescreva. Alternativamente preencha a partir de `.env.ai-importer.example`. Nenhuma chave de IA é necessária. Nunca inclua segredos OAuth, service role ou TOKEN_ENCRYPTION_KEY no ambiente do worker.
2. Após 001–007, aplique **somente** `supabase/migrations/202611290008_material_classifications.sql` no projeto autorizado. O agente não a aplica remotamente. A ausência desta migração não bloqueia o estudo existente.
3. Deixe o FocusUp rodando e a pasta já catalogada. Execute `npm.cmd run ai:import -- --limit 10`. Entre no terminal com a conta FocusUp; senha oculta, sessão somente em memória. Worker usa chave pública e sessão comum; o endpoint verifica a conta e chama o gateway exclusivo de backend após validar a fonte/resposta. Worker nunca recebe service role ou tokens Google. Não compartilhe senha/token no chat. `APP_URL` no ambiente dedicado aponta ao seu aplicativo local ou hospedado; Ollama sempre permanece local.
4. Confira `/drive` → **Análise inteligente local · amostra**. Avalie tipos, disciplinas, assuntos, evidências e incertezas; correção/aprovação/rejeição são opcionais e persistidas separadamente. Nesta etapa as sugestões **não** substituem o roteiro nem alteram progresso. Botões não prometem gerar o Circuito que ainda será implementado.
5. Ctrl+C interrompe; repetir retoma resultados válidos do cache. Metadados/texto/modelo/digest/prompt alterados invalidam o cache. Erros por arquivo não impedem outros itens. Limite rígido de 20 nesta etapa; não existe comando para processar tudo antes da validação de qualidade.

Cache e relatório em `.focusup-ai/` (ignorado pelo Git, contém dados privados e evidências limitadas). Não enviar essa pasta para repositórios. `--sample-file caminho.json` é modo de validação local de fontes autorizadas, sem gravação no Supabase. Textos autorizados vêm do serviço Drive existente, com limites/permissões; falha de leitura é identificada, sem OCR ou acesso indevido. O computador pode ser desligado após persistir: páginas leem o Supabase sem consultar Ollama.

A base inclui login/logout, cadastro, plano diário e timer persistente. A integração Drive tem autorização Google, catálogo paginado e importação revisada implementados localmente. Aplique as migrações pendentes em ordem (002–007), configure OAuth abaixo e valide o fluxo com sua conta. Questões agregadas, revisões e XP permanecem nas próximas etapas de `docs/ROADMAP.md`.

Nenhum arquivo do Drive foi alterado. Não há conteúdo de demonstração ou deploy. O usuário confirmou autorização Google e descoberta de arquivos. A nova leitura de trilhas e organização automática ainda dependem da migração 006, novo consentimento e validação dos documentos reais. Regras quantitativas, identidade visual e divisão de versões são propostas iniciais, ajustáveis.

## Rodar localmente

Requer Node.js 22 LTS ou superior compatível com Next.js 16 e npm. O desenvolvimento inicial foi validado com Node.js 24.18.0. Dependências resolvidas estão no `package-lock.json`.

### Apenas visualizar a interface

Não é necessário configurar Supabase nem criar `.env.local` para abrir a tela inicial:

```powershell
npm.cmd ci
npm.cmd run dev
```

Abra `http://localhost:3000/preview` para visualizar o painel. Se as dependências já estiverem instaladas, basta o segundo comando. Mantenha esse terminal aberto enquanto usa o aplicativo; `Ctrl+C` encerra o servidor.

A prévia reutiliza o layout real, não cria conta nem salva dados e só existe em `npm.cmd run dev`. Ela é acessada pelo endereço direto, sem botão na tela de login. Em produção, `/preview` responde 404. Para entrar com uma conta e abrir as páginas privadas reais, siga a configuração abaixo.

### Entrar com uma conta real

```powershell
Copy-Item .env.example .env.local
```

Copie o arquivo somente se `.env.local` ainda não existir, preservando sua configuração atual.

Preencha `.env.local` apenas no seu computador:

- `NEXT_PUBLIC_SUPABASE_URL`: URL do projeto Supabase.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: chave pública `anon` ou publishable (`sb_publishable_...`). Nunca use `service_role` ou `sb_secret_...`.

Essas chaves públicas dependem de RLS para proteger os dados. Segredos OAuth e credenciais privilegiadas não são necessários nesta etapa. `.env.local` está ignorado pelo Git. Não cole credenciais em logs ou commits.

```powershell
npm.cmd run dev
```

Abra `http://localhost:3000`. Sem configuração, o login mostra as instruções de preparação e as páginas privadas redirecionam para `/login`. Reinicie o servidor após alterar o ambiente. `npm.cmd` evita o bloqueio de `npm.ps1` em máquinas Windows com política de scripts restrita; em outros sistemas, use `npm`.

## Preparar o Supabase

Use um projeto de desenvolvimento separado. O projeto criado pelo usuário já foi conectado localmente, e o endpoint Auth respondeu com e-mail habilitado. Posteriormente, o usuário confirmou a aplicação/testes da base de login e isolamento. Nenhuma alteração de estrutura ou dados foi executada remotamente pelo agente.

1. Crie/selecione um projeto Supabase autorizado e habilite autenticação por e-mail/senha.
2. Aplique `supabase/migrations/202611280001_profiles.sql` no banco de desenvolvimento, por migrações Supabase ou SQL Editor. A migração cria somente `profiles`, suas políticas e o provisionamento automático. Contas existentes também recebem perfil.
3. Em Authentication → Users, crie sua conta com e-mail confirmado e senha forte. O MVP é pessoal e não tem cadastro público. Criação, confirmação e recuperação de senha ficam sob responsabilidade de quem administra o projeto; nunca compartilhe a senha no chat. Desative novas inscrições públicas se não forem necessárias.
4. Configure as duas variáveis públicas em `.env.local` e reinicie o aplicativo.
5. Entre em `/login`; confira o perfil em `/configuracoes`, recarregue a página e saia. Acesso a `/dashboard` e `/configuracoes` após sair deve voltar ao login.
6. Repita com outra conta e execute o teste SQL de RLS antes de considerar a primeira etapa pronta.

O perfil usa valores iniciais de fuso `America/Sao_Paulo`, foco 25 min e pausa 5 min. Não são regras oficiais nem dados fictícios de estudo. As preferências são editáveis após a migração de cadastro inicial.

## Habilitar o cadastro inicial no projeto existente

1. No SQL Editor do Supabase, execute **todo** o arquivo `supabase/migrations/202611280002_study_setup.sql`, uma vez e depois da migração 001. Ele adiciona somente as tabelas desta etapa, constraints, políticas RLS e funções transacionais. Não refaça a migração 001 já aplicada.
2. Em `/configuracoes`, ajuste nome, fuso, foco, pausa e minutos de cada dia. Zero é descanso. Opcionalmente defina uma exceção para a data local exibida; voltar ao horário semanal remove a exceção de hoje.
3. Em `/ciclo`, crie suas disciplinas, pesos/prioridades manuais e assuntos com ordem editável. Desativar uma disciplina preserva seus cadastros. Nenhuma disciplina ou peso de edital é inserido automaticamente.
4. Em `/biblioteca`, vincule título e link a um assunto. Duração, modalidade, fonte/professor e ordem podem ser informados e editados. Uma fonte principal por assunto; as demais são alternativas. Desativar um material preserva o registro e remove a indicação principal.
5. Para vários links, cole até 20, um por linha, clique em revisar e preencha cada título antes de salvar. O lote é transacional: se um item falhar, nenhum item será salvo. Os UUIDs dos formulários são mantidos em novas tentativas para evitar cadastros duplicados por repetição do envio.
6. Recarregue cada página e teste com outra conta: nenhum registro da primeira deve aparecer. Abra um link para conferir a fonte original. Os materiais não são copiados, reproduzidos automaticamente ou alterados.

Sem a migração nova, essas páginas exibem uma orientação para aplicá-la em vez de fingirem que os dados foram salvos. Autenticação e titularidade são verificadas no servidor; relacionamentos entre tabelas incluem o proprietário.

## Habilitar plano diário e timer

Depois das migrações 001/002 já aplicadas, execute no SQL Editor **os arquivos completos**, nesta ordem, uma única vez:

1. `supabase/migrations/202611280003_daily_plan.sql`
2. `supabase/migrations/202611280004_study_timer.sql`

Os dois arquivos habilitam RLS explicitamente. As novas tabelas de sessão/eventos/progresso não aceitam gravação direta com a chave pública: apenas funções autenticadas podem registrar tempo e concluir transações.

Em `/dashboard`, o plano usa a disponibilidade restante, assuntos elegíveis e links reais cadastrados. Prefere a fonte principal, respeita pré-requisitos quando registrados e não força outra aula equivalente após concluir a principal. Blocos curtos sugerem prática. O plano não confirma déficit por ser visualizado; os créditos do ciclo entram somente na conclusão com foco efetivo. Pesos congelam na primeira sessão da semana e mudam com edição explícita. Não há dados de desempenho ainda: o fator de dificuldade é neutro, sem alegar domínio ou pesos oficiais.

Antes de iniciar, você pode trocar assunto/fonte, atividade e duração. Em `/estudo`:

- Abra o material em nova aba e use Pausar/Retomar. Recarregar recupera a mesma sessão; só pode haver uma ativa por conta.
- O foco para no limite do bloco, mesmo se a aba ficar esquecida. Para continuar, confirme uma extensão. Ultrapassar a disponibilidade exige marcar a autorização explícita; isso é registrado e vale na retomada da mesma sessão.
- Pausas entram no orçamento até a duração configurada no início do bloco e o orçamento restante. Tempo além disso é inatividade: a sessão continua pausada, sem foco nem dívida para o dia seguinte.
- Ao finalizar, informe opcionalmente a posição em segundos e escolha separadamente se concluiu o material e/ou marcou o assunto como estudado. Sem essas confirmações, não há conclusão automática; assunto parcial permanece no cursor do ciclo.
- Se uma ação ficar sem confirmação, reenvie a ação pendente ao reconectar. Não se assume que a pausa foi salva offline. O servidor limita o foco ao bloco; cliques repetidos não duplicam eventos ou créditos.
- Mudança de sessão em outra aba bloqueia os controles antigos até carregar a sessão atual. Navegar/sair da conta com sessão aberta solicita confirmação; o estado permanece no servidor.

O orçamento contabiliza intervalos por data local do perfil, incluindo cruzamento da meia-noite e horário de verão. O timer de prática ainda não registra acertos/erros; isso entra na próxima etapa. O histórico mostra as últimas dez sessões. Edição de pré-requisitos e correção auditável de sessões já concluídas ainda não têm interface; sessões concluídas são imutáveis.

## Conectar o Google Drive localmente

Não precisa publicar na Vercel. O login Supabase e a autorização Google são independentes. Preserve o `.env.local` existente; não compartilhe segredos no chat.

1. No [Google Cloud Console](https://console.cloud.google.com/), crie/selecione um projeto e ative **Google Drive API** em APIs e serviços → Biblioteca.
2. Em **Google Auth Platform**, configure nome do aplicativo, contato e público. Para uma conta pessoal, escolha público externo em teste e adicione seu próprio e-mail Google como usuário de teste. Em acesso a dados, adicione `https://www.googleapis.com/auth/drive.metadata.readonly` e `https://www.googleapis.com/auth/drive.readonly` (somente leitura, necessária aos documentos da trilha).
3. Crie um cliente OAuth do tipo **Aplicativo da Web**. Adicione exatamente `http://localhost:3000/api/drive/callback` aos URIs de redirecionamento autorizados. Não use a URL callback do Supabase para esta integração. Veja o [fluxo OAuth Web oficial](https://developers.google.com/identity/protocols/oauth2/web-server).
4. Preencha no seu `.env.local`:

   ```dotenv
   APP_URL=http://localhost:3000
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/drive/callback
   GOOGLE_CLIENT_ID=seu_cliente.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=seu_segredo_local
   SUPABASE_SERVICE_ROLE_KEY=sua_chave_exclusiva_do_servidor
   TOKEN_ENCRYPTION_KEY=64_caracteres_hexadecimais_aleatorios
   ```

   Obtenha a chave de backend em Project Settings → API Keys do Supabase: secret key `sb_secret_...` ou a antiga `service_role`. Ela é usada somente no servidor e nunca pode receber prefixo `NEXT_PUBLIC_`. A chave pública do login continua nas duas variáveis já existentes. Confira a [documentação de chaves Supabase](https://supabase.com/docs/guides/getting-started/api-keys).

   Neste checkout a chave de cifragem já foi gerada no arquivo local; preserve-a. Em outro ambiente, gere 32 bytes aleatórios codificados em hexadecimal com `node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"` e salve o resultado somente no arquivo de ambiente. Não troque essa chave enquanto houver tokens cifrados; uma troca exige reconexão do Drive.
5. Após 001–004, aplique os arquivos completos 005 (Drive), 006 (organização) e `supabase/migrations/202611290007_automatic_preparation.sql` (preparação automática), nesta ordem, uma única vez no SQL Editor do Supabase. **Se 001–006 já foram aplicadas, execute somente 007.** Tokens e pedidos de preparação ficam no esquema privado, com acesso por funções autorizadas.
6. Reinicie `npm.cmd run dev`, abra **`http://localhost:3000/drive`**, entre no FocusUp e clique em **Autorizar Google Drive**. Use a conta que tem acesso aos materiais.
7. Cole o link da **pasta geral** e clique em **Gerar meu roteiro automaticamente**. Se o Google solicitar autorização, permita a leitura; ao voltar, a preparação retoma sozinha. O FocusUp cataloga, lê a trilha, escolhe os cursos e salva o roteiro sem cliques por etapa. Ao terminar, abre `/roteiro`, com próxima aula e previsão dos próximos 14 dias. Mantenha a página aberta no preparo; recarga ou retorno retoma o pedido salvo.

As escolhas são automáticas e editáveis depois em **Ajustes opcionais e detalhes da importação**. Referências explícitas de professor na trilha têm prioridade; sem elas, usamos cobertura de aulas/formatos e desempate estável, sem alegar uma escolha oficial. Se a trilha não puder ser interpretada integralmente, o roteiro usa a sequência dos cursos com aviso visível. Sem disponibilidade anterior, a proposta inicial é 60 min de segunda a sexta; preferências já cadastradas, inclusive descanso, são preservadas. Durações desconhecidas aparecem como estimativa, sem confirmar conclusão de aula.

Se você já conectou antes com permissão de metadados, use **Reconectar ou trocar conta Google** e permita a leitura para analisar os documentos. O aplicativo percorre a pasta escolhida e lê somente documentos candidatos a trilha; não baixa vídeos, não modifica nem redistribui arquivos. Vídeos e demais materiais abrem na fonte original. A conta precisa ter permissão sobre a pasta original; atalhos não são percorridos. PDFs sem texto ou formatos não reconhecidos ficam pendentes. A ordem alternativa dos cursos é explicitamente inferida pelos nomes. Veja limites e testes em [docs/GOOGLE_DRIVE.md](docs/GOOGLE_DRIVE.md).

## Verificação

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Para o smoke HTTP, deixe `npm.cmd run start -- --hostname 127.0.0.1` rodando após o build e execute, em outro terminal:

```powershell
npm.cmd run test:smoke
```

O smoke usa uma conexão HTTP sem sessão e verifica bloqueio das páginas privadas, login, cache privado, cabeçalhos e 404. Não comprova login real nem RLS.

Para verificar também a prévia durante `npm.cmd run dev`, use `npm.cmd run test:smoke -- --preview`. O smoke de produção verifica que essa rota está bloqueada.

Para testar políticas no PostgreSQL, aplique a migração em um Supabase **local ou descartável de testes**, configure `TEST_DATABASE_URL` no seu terminal e execute com `psql` instalado:

```powershell
psql "$env:TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/profiles_rls.sql
```

O teste usa duas identidades reservadas dentro de uma transação revertida, verifica provisionamento, leitura/escrita própria, bloqueio entre contas, acesso anônimo, titularidade, foco e fuso. Não é seed e não deve rodar em produção. Para a segunda migração, execute também `supabase/tests/study_setup_rls.sql` da mesma forma em banco descartável.

`npm.cmd test` executa os scripts SQL e as sete migrações em PostgreSQL em memória via PGlite (dependência somente de desenvolvimento), com um esquema Auth mínimo de teste. Além do cadastro, `supabase/tests/study_timer.sql` e `study_cycle.sql` verificam tempo do servidor, limites, pausa/extensão, repetição, versões, acesso entre contas, créditos e pesos congelados. Isso não comprova integração com o serviço Auth/PostgREST hospedado; aplicar as migrações e testar o fluxo autenticado no seu projeto continua necessário.

Prévia visual também não foi verificada, pois o serviço de automação do navegador estava indisponível. Conferir manualmente teclado, mobile e reconexão antes de liberar uso real.

## Estrutura e decisões

- `src/app/`: rotas, layouts e Server Actions; `src/components/`: UI acessível e estados de conexão.
- `src/server/`: autenticação, validação, leitura de perfil e clientes Supabase SSR; cliente administrativo restrito aos RPCs exclusivos do servidor para tokens Drive.
- `supabase/migrations/`: esquema versionado; `supabase/tests/`: verificação SQL de isolamento.
- `tests/`: regras puras, reconciliação de formulários, paginação e integração SQL local; `scripts/smoke.mjs`: smoke HTTP anônimo.
- `docs/superpowers/plans/2026-11-28-fundacao.md`: escopo, arquivos afetados e registro desta etapa.

Somente páginas utilizáveis aparecem na navegação: Hoje, Ciclo (cadastro), Estudar, Biblioteca e Configurações. Drive é acessível pela Biblioteca e pelos Ajustes. Revisões e XP permanecem pendentes no roadmap. Cookies de autenticação são HttpOnly; páginas privadas verificam o usuário no servidor e não usam cache compartilhado.

Referências verificadas para esta base: [instalação Next.js](https://nextjs.org/docs/app/getting-started/installation), [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/nextjs) e [shadcn/ui](https://ui.shadcn.com/docs/installation/manual).

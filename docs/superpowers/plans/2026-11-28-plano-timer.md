# Plano diário e timer persistente

> **For agentic workers:** executar diretamente com superpowers:executing-plans e test-driven-development. Usuário autorizou as duas etapas em sequência; decisões de produto estão nos documentos existentes.

**Goal:** abrir Hoje, entender a próxima sugestão e estudar com timer persistente usando os materiais reais cadastrados.
**Architecture:** domínio TypeScript puro para candidatos, déficit e orçamento; leituras SSR autenticadas; transições em RPCs PostgreSQL com timestamps do servidor, RLS e idempotência. Reutilizar cadastros, layout, campos e testes PGlite existentes.
**Tech Stack:** stack existente; nenhuma dependência nova.
**Spec:** STUDY_ENGINE, BUSINESS_RULES, ARCHITECTURE, DATABASE, PRD e ROADMAP.

## Escopo e arquivos

### Etapa vertical A — plano diário
- `src/domain/study-engine.ts`, `tests/study-engine.test.ts`: pesos, seleção, cursor parcial, pré-requisitos, fonte principal, duração e blocos com pausas.
- `supabase/migrations/202611280003_daily_plan.sql`: snapshots semanais de pesos, cursor, pré-requisitos; privilégios e RLS explícitos.
- `src/server/planner.ts`, `src/components/daily-plan.tsx`, Hoje/Ciclo: plano sem crédito por visualização, motivos e seleção manual editável antes de iniciar.
- [x] Testes primeiro: orçamentos 0/5/15/30/90, igualdade/desbalanceamento, cursor, ausência de material, pré-requisito, nenhuma mutação ao gerar.
- [x] Implementar domínio e conferir suíte antes da etapa B (73 testes verdes antes da persistência do timer).

### Etapa vertical B — sessão persistente
- `supabase/migrations/202611280004_study_timer.sql`: sessões, eventos, progresso, RPCs protegidas para iniciar/transicionar e contexto de hoje.
- `src/domain/timer.ts`, `tests/timer.test.ts`, `tests/database.test.ts`, `supabase/tests/study_timer.sql`: tempo líquido limitado ao bloco, pausas e transações, duas contas, repetição e imutabilidade.
- `src/server/study-runtime.ts`, `src/app/(app)/estudo/{page,actions}.tsx/ts`, `src/components/study-session.tsx`: controles, sincronização ao voltar à aba, tentativa idempotente após erro e progresso manual.
- Navegação/proxy/smoke/README/ROADMAP: integração e instruções das migrações 003/004.
- [x] Testar migrações e transições em PostgreSQL local antes da UI.
- [x] UI completa para iniciar/pausar/retomar/concluir parcial, substituir assunto e abrir a fonte.
- [x] Executar lint/typecheck/test/build/smoke e revisão independente; corrigir bloqueadores.

## Restrições e decisões de implementação
- Sem Drive/OAuth, XP, questões agregadas ou revisões nesta execução. Sem dados pedagógicos fictícios. Dificuldade usa fator neutro 1 até existirem resultados suficientes; sem alegar desempenho medido.
- Pesos congelados no primeiro início da semana local, invalidados por edição explícita de prioridade/peso/atividade; sessão guarda suas frações para concluir sem perder histórico.
- Plano é sugestão calculada; apenas conclusão efetiva confirma déficit. Fonte principal preferida; sem fonte válida, mostrar ação para cadastrar.
- Uma sessão running/paused por conta; índices e lock do perfil impedem concorrência. Timestamps e foco não são aceitos do cliente. Sessão concluída não é reaberta; correções auditáveis ficam para etapa específica.
- Pausa entra no orçamento até a duração de pausa configurada no início da sessão. Após isso, permanece pausada e o período extra é inatividade (não foco nem débito de estudo). Isso evita que uma aba esquecida pausada consuma o dia seguinte. Registrar esse limite na UI e arquitetura.
- Foco expira no deadline; não há crédito além dele sem extensão explícita. Extensão fora do orçamento exige opção explícita; registrar a escolha no evento.
- Orçamento usa intervalos reais de foco/pausa limitados aos respectivos deadlines e recortados pela data/fuso local; não depende do número de ticks.
- Progresso do vídeo é sempre manual. Marcar material ou assunto concluído são escolhas separadas; ver aula não comprova domínio.
- Sem alterações remotas: migrações ficam prontas para o SQL Editor. Checkout inicial segue sem HEAD; preservar arquivos do usuário sem commits/deploy.

## Review Focus
- Sessão em duas abas, cliques repetidos e resposta perdida não podem duplicar foco/progresso/déficit.
- Meia-noite, horário de verão, fuso e pausa longa devem respeitar orçamento sem crédito indefinido.
- Material/assunto de outra conta e escrita direta de tempo devem ser negados.
- Editar catálogo ou peso durante sessão não pode alterar a escolha nem as frações já capturadas.
- Fechar aba/recarregar/offline deve mostrar estado do servidor e não inferir conclusão de aula.

## Registro
- Documentos e implementação atual revistos; há somente cadastros e Auth. Sem ferramentas administrativas Supabase conectadas.
- Reutilizados cadastros, campos e clientes existentes. Nenhuma nova dependência.
- Testes de migrações/transições em PostgreSQL local confirmaram autoria, idempotência, versão, limite de foco, cursor e recorte do dia. Uma expressão CASE no IF da migração foi corrigida antes da integração da UI.
- Revisão independente identificou troca de ID de sessão sem atualizar fonte/rascunho. Reproduzido em teste e corrigido: contexto de outra sessão é recusado e controles bloqueados até carregar a sessão atual.
- Regressão de fonte concluída: teste falhou ao selecionar alternativa automaticamente. Corrigido para deixar alternativas como escolha manual; elegibilidade SQL do ciclo alinhada à seleção de fonte.
- Teste de extensão autorizada além do orçamento revelou que pausa/retomada perdia a autorização. Campo overtime_allowed mantém a permissão somente na mesma sessão; novo teste passou.
- Teste de snapshot revelou tratamento de NULL do GREATEST no PostgreSQL, aplicando fator 1 em vez de 1.25 a disciplina nunca estudada. Corrigido com CASE explícito e validado junto aos créditos 10:1, confirmação única e invalidação por edição.
- Decisão quantitativa de pausa limitada foi registrada na arquitetura e UI, com justificativa de evitar débito por aba esquecida. Não altera o foco nem infere progresso do material.
- Verificações finais locais: 86 testes, lint, typecheck e build passaram; smoke de desenvolvimento e produção passou, incluindo /estudo protegida e preview bloqueada em produção. Migrações hospedadas e QA visual autenticado continuam pendentes; nenhuma mudança remota/deploy.

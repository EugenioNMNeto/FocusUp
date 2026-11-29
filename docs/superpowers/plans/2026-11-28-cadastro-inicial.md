# Cadastro inicial — plano de implementação

> **For agentic workers:** Use superpowers:executing-plans. Execução direta já solicitada pelo usuário; brainstorming de produto concluído na documentação.

**Goal:** disponibilidade, disciplinas, assuntos e materiais manuais persistidos para o próximo motor de estudos.

**Architecture:** Server Components leem registros privados; Server Actions validam com Zod e obtêm titular da sessão. Preferências e vínculos de material usam RPCs transacionais SECURITY INVOKER e RLS. Reutilizar UI, layout e clientes SSR existentes.

**Tech Stack:** Next.js/TypeScript/Tailwind/shadcn/Supabase/Zod/Vitest já instalados. PGlite exclusivamente como dependência de desenvolvimento para executar SQL/RLS em PostgreSQL em memória; nenhum novo backend ou armazenamento da aplicação.

**Spec:** AGENTS.md, PRD, DATABASE, BUSINESS_RULES, GOOGLE_DRIVE, STUDY_ENGINE e ROADMAP.

## Restrições e decisões

- Uma etapa vertical; sem ciclo automático, timer, OAuth Drive, XP, seed ou materiais inventados.
- O usuário informou que testou login e isolamento da base. Registrar como confirmação manual do usuário, sem alegar execução própria de SQL.
- Sem HEAD/commits; preservar checkout inicial e arquivos do usuário. Sem deploy ou alterações remotas pela chave pública.
- Páginas: Configurações (perfil, disponibilidade e hoje), Ciclo (disciplinas/assuntos), Biblioteca (links e fonte principal). Editar e desativar registros em vez de excluir histórico.
- Ordem numérica editável; pesos iniciais neutros 1, claramente manuais. Nada tratado como peso oficial.
- Importação manual de vários links tem revisão explícita de títulos antes de salvar e limite de 20 por envio.

## Arquivos afetados

- `src/server/validation/setup.ts`, `src/domain/availability.ts`, `tests/setup.test.ts`: entradas válidas, URLs seguras, minutos e data local.
- `supabase/migrations/202611280002_study_setup.sql`, `supabase/tests/study_setup_rls.sql`: 6 tabelas, índices, FKs compostas, RLS e RPCs.
- `src/server/study-data.ts`, `src/app/(app)/actions.ts`: consultas privadas, mensagens de erro seguras, gravações e revalidação.
- `src/components/{setup-fields,preferences-form,catalog-forms,bulk-material-form}.tsx`: formulários acessíveis com carregamento, erro, sucesso e preservação de entradas.
- `src/app/(app)/{configuracoes,ciclo,biblioteca}/page.tsx`: fluxos completos com vazio e erro de migração.
- `src/components/{app-nav,dashboard-content}.tsx`, dashboard/page, proxy e smoke: navegação funcional e proteção das novas rotas.
- README e ROADMAP: setup, migração e limites reais.

## Review Focus

- Descanso 0, campos vazios e números fracionários/negativos não podem virar disponibilidade involuntária.
- Data de hoje segue fuso do perfil no servidor, inclusive meia-noite UTC.
- UUID de outra conta não pode vincular disciplinas, assuntos ou materiais; nunca confiar em user_id do formulário.
- URL javascript/data/credenciais recusada; título de aula sempre preenchido pelo usuário.
- Troca de fonte principal e envio em lote são atômicos; falha não pode salvar metade nem remover fonte anterior.

## Tarefa 1 — regras e persistência

- [x] Escrever e executar testes de schemas e data local antes da implementação; validar 0/1440, pesos, duração opcional, IDs, URL e limites de lote.
- [x] Implementar schemas e funções puras; executar suíte verde.
- [x] Criar migração com constraints e RPCs transacionais (preferências e material/lote); preparar SQL de duas contas em transação revertida.

**Interfaces:** `preferencesSchema`, `subjectSchema`, `topicSchema`, `materialSchema`, `batchSchema`; `getLocalDay(now, timezone): {date, weekday}`. RPCs `save_study_preferences`, `save_manual_material`, `save_manual_material_batch`, sempre titular via auth.uid().

## Tarefa 2 — fluxos autenticados

- [x] Implementar leituras tipadas e ações savePreferences/saveSubject/saveTopic/saveMaterial/saveMaterialBatch, reutilizando requireUser/createClient.
- [x] Integrar configuração semanal, exceção para hoje e preferências.
- [x] Integrar criação/edição e ativação de disciplinas; criação/edição/ordem de assuntos.
- [x] Integrar links, edição, fonte principal, filtros, abertura segura e revisão de lote.
- [x] Atualizar navegação e dashboard com próxima ação real do cadastro, sem estatísticas de estudo inventadas.

## Tarefa 3 — verificação e entrega

- [x] Lint, typecheck, suíte completa, build e smoke anônimo de todas as rotas privadas.
- [x] Revisão independente de segurança, transações e formulários; corrigir bloqueadores.
- [x] Atualizar README/ROADMAP com resultado local e passos pendentes no Supabase.

## Registro

- Início: documentação e módulos existentes inspecionados; nenhuma ferramenta administrativa Supabase conectada.
- Aplicação remota da nova migração depende do SQL Editor do usuário; a chave pública não concede DDL. Isso não bloqueia implementação e testes locais.
- Decisão de validação: Docker continua inativo e não há psql. Adicionar PGlite apenas aos testes permite executar as migrações e constraints reais, com um esquema auth mínimo simulado. Não comprova a integração OAuth/Auth/PostgREST hospedada. Referência: https://pglite.dev/docs/.
- Testes de SQL executaram as migrações 001/002 e os scripts de duas contas em PostgreSQL em memória: RLS, FKs compostas, troca de principal, duração, descanso/exceção local e rollback de lote passaram.
- Revisão independente: corrigido formulário com principal obsoleto após revalidação. Testes reproduziram o problema antes da correção; reconciliação atualiza campos persistidos não editados, preserva rascunhos e mantém UUID da criação para repetição segura.
- Leituras agora paginam todas as coleções com contagem exata para evitar truncamento no limite REST. Testes cobrem página limitada pelo servidor e falha sem apresentar dados parciais como completos.
- Schema de fuso recusa offsets textuais, que Intl aceita mas a constraint IANA do PostgreSQL rejeita; teste observado falhando antes da correção.
- Resultado final: lint e typecheck verdes; 61 testes passaram, incluindo execução dos scripts SQL. Build de produção passou; smoke em desenvolvimento e produção passou com /ciclo e /biblioteca protegidas e preview bloqueada em produção.
- Após salvar um novo cadastro/lote, a UI mostra confirmação e ação para iniciar outro. Isso evita reenviar um formulário de criação com dados persistidos obsoletos; edição permanece nos cartões da lista.
- Entrega local concluída. Pendentes no ambiente do usuário: aplicar migração 002 e validar criação/edição/recarga e visual/mobile/teclado nas páginas autenticadas. Não houve alteração remota, deploy ou acesso aos dados pessoais do usuário.

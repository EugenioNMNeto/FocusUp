# Modelo de dados (proposta)

**Atualização vigente:** [escopo simples](SIMPLE_FOCUSUP.md). Migração010 no **mesmo Supabase**, após009: `study_activity_completions` e `question_logs` com RLS, FKs por proprietário e escrita via RPC autenticada. Aplicação de organização recebe metadados por assunto e IDs de arquivos, preserva história e transfere somente conclusões antigas correspondentes. Não cria projeto/banco novo nem elimina tabelas existentes.

## Circuito persistente — migração 009

`profiles.loop_minutes` (5–180, padrão configurável60) separa sessão líquida do bloco Pomodoro. `study_circuits` armazena configuração/versão, volta, posição, foco realizado e posições por usuário; `circuit_sessions` vincula sessões reais a essa posição com crédito único. `circuit_skips` audita salto explícito sem contar tempo não realizado. RLS de leitura própria; escrita de circuito/eventos negada diretamente. RPCs autenticadas bloqueiam perfil antes do circuito e extraem auth.uid.

Timer004 foi preservado como `mutate_study_session_core`, inacessível diretamente a anon/authenticated. O wrapper com a assinatura original confirma foco e avanço na mesma transação; reenvio não duplica crédito. `start_circuit_session` valida versão/volta/posição, assunto atual e fontes próprias antes de iniciar/vincular. Sessões manuais sem vínculo preservam histórico/progresso e não consomem posição automática.

`sync_study_circuit` inicializa ou atualiza configuração somente no início não utilizado de uma volta, sem sessão ativa e com versão esperada; não avança posição nem concede foco. Isso mantém a lista mostrada consistente também no salto manual. Duração/frequências atuais permanecem congeladas durante a volta. Caso reste menos que o mínimo legal do timer, permite um bloco mínimo (1min teoria/5min questões): foco real entra no histórico, crédito da posição é limitado ao restante e excedente não conta para a matéria seguinte. Pré-requisitos e orçamento diário continuam no timer.

Fontes automáticas podem ser retomadas por tarefas distintas mesmo com material globalmente concluído. A conclusão da tarefa é independente da conclusão do arquivo; não prova domínio. Migração009 não inclui registro de resultados de questões, revisão adaptativa, currículo gerado pela IA ou XP.

## Classificação local — migração 008

`material_classifications`: PK(user_id,drive_file_id), FK composta ao catálogo, raiz, versão/título/caminho da fonte, hash de contexto/metadados/modelo/prompt, modelo/digest/versão, origem rules/ollama/cache, análise limitada ou erro por arquivo, revisão sugerida/aprovada/rejeitada e correção separada. Sem texto integral, tokens ou binários. RLS de leitura própria; gravação direta negada. `save_material_classification` tem execução exclusiva de backend; recebe titular conferido pelo servidor após Auth e ticket, e bloqueia perfil/conexão/fonte, validando raiz/run na mesma transação. `review_material_classification` é autenticada por auth.uid e confere o hash visto pelo usuário antes de confirmar correção. Ambas usam search_path vazio e recusam fonte indisponível/obsoleta. Revisão humana é preservada ao trocar modelo/prompt quando a fonte permanece igual; mudança de fonte exige nova conferência. O worker usa credenciais comuns, nunca o gateway privilegiado diretamente. Não há aplicação automática ao roteiro nesta migração. Novas entidades do circuito e desempenho entram em migrações separadas na próxima etapa.

Supabase PostgreSQL, UUID PK, timestamps UTC; datas de estudo locais calculadas com timezone do perfil. Todas as entidades privadas têm user_id NOT NULL referenciando auth.users. Migrações versionadas; RLS habilitada em todas as tabelas públicas; políticas SELECT/INSERT/UPDATE/DELETE com auth.uid()=user_id e WITH CHECK. FKs compostas (user_id,id) nas relações privadas impedem cruzamento de contas. Tokens OAuth em esquema privado, acessíveis apenas pelo backend autorizado; nunca usar service role em cliente.

| Tabela | Campos principais / constraints |
|---|---|
| profiles | user_id PK, timezone, display_name, focus_min, break_min |
| availability | user_id, weekday 0–6, minutes 0–1440; unique(user_id,weekday) |
| availability_overrides | user_id, local_date, minutes; unique(user_id,local_date) |
| subjects | id,user_id,name,base_weight >0,manual_multiplier,active,cycle_deficit,last_studied_at |
| topics | id,user_id,subject_id,title,sort_order,state,source_ref,estimated_minutes nullable |
| topic_prerequisites | user_id,topic_id,prerequisite_id; unique pair, no self, prevent cycles in service |
| materials | id,user_id,drive_file_id nullable,title,url,mime_type,folder_path,course_kind,teacher,duration_seconds nullable,modified_at,available |
| topic_materials | user_id,topic_id,material_id,primary flag,sort_order; unique pair; at most one primary per topic |
| material_progress | user_id,material_id,position_seconds,completed_at nullable; unique pair |
| study_sessions | id,user_id,subject_id,topic_id,material_id nullable,kind theory/questions/review,planned_seconds,focused_seconds,status,started_at,ended_at,local_date,last_transition_at |
| session_events | id,user_id,session_id,kind,start/pause/resume/finish,occurred_at,request_id unique per user |
| question_logs | id,user_id,topic_id,session_id nullable,correct,wrong,blank,source,practice_kind,created_at,request_id; checks nonnegative and sum>0 |
| reviews | id,user_id,topic_id,due_date,status,interval_days,last_result; unique active per topic |
| review_attempts | id,user_id,review_id,result,correct,wrong,created_at,request_id |
| xp_events | id,user_id,event_kind,source_id,points,created_at; unique(user_id,event_kind,source_id) |
| drive_connections | private schema: user_id, encrypted_refresh_token, scopes, root_folder_id, sync_status |

Indices: sessions(user_id,local_date), reviews(user_id,status,due_date), topics(user_id,subject_id,sort_order), question_logs(user_id,topic_id,created_at), materials unique(user_id,drive_file_id) where not null. Partial unique index one active or paused session per user. Use transactional RPC or server transaction for finish session + progress + XP + review creation; idempotency key protects retries. Do not trust client-supplied owner, XP or elapsed time without validation. Keep manual correction path with audit event.

## Evoluções
questions, answers, error_entries, mock_exams, mock_exam_items, exam_attempts, achievements, user_achievements; adicionar somente quando necessário. Não armazenar gabaritos de fontes não validadas. Estas entidades são especificações futuras, ainda não criadas no esquema atual.

## Esquema implementado até plano e timer

Migrações 001–004 estão versionadas e foram executadas em PostgreSQL local de teste. Sua aplicação no Supabase hospedado é um passo separado. As entidades futuras acima ainda não foram criadas.

- `study_weight_snapshots`: user_id, week_start, subject_id, effective_weight; congela os pesos da semana e tem FK composta para disciplina.
- `study_cycle_state`: cursor do assunto em andamento por usuário, FK composta para tópico.
- `topic_prerequisites`: relações privadas, sem autorreferência; somente leitura no cliente nesta etapa. Não há UI de cadastro de pré-requisitos ainda.
- `study_sessions`: além dos campos propostos, guarda paused_seconds, break_seconds, segment_until, version, overtime_allowed e weights (frações usadas no crédito). Somente theory/questions neste estágio; revisão entra na etapa correspondente.
- `session_events`: request_id único por usuário, tipo start/pause/resume/finish/extend, timestamp do servidor, intervalo encerrado e payload da ação para auditoria e repetição idempotente.
- `material_progress`: posição e completed_at alterados somente por confirmação manual em RPC autenticada.

Sessões, eventos, progresso, snapshots e cursor possuem RLS de leitura e não aceitam escrita direta com a role authenticated. RPCs `get_study_runtime` e `mutate_study_session` usam SECURITY DEFINER, search_path vazio e auth.uid() obrigatório; cada acesso é filtrado pelo titular. Colunas de estado do tópico e de créditos do ciclo também são protegidas contra atualização direta. Cadastros continuam editáveis pelas colunas autorizadas.

## Drive — migração 005

- `private.drive_connections`: tokens cifrados, identidade Google opaca, geração da conexão, raiz, cursor paginado e lease. Sem acesso de anon/authenticated, inclusive por RPC. `private.drive_oauth_attempts` contém apenas tentativa UUID/validade por usuário; callback consome e desconexão invalida.
- `public.drive_catalog`: PK `(user_id,drive_file_id)`, metadados reais, raiz e última sincronização observada; RLS de leitura própria, sem escrita direta no cliente. Ausências só são aplicadas ao concluir busca completa.
- `drive_backend`: SECURITY DEFINER com search_path vazio, execução somente por service_role. O servidor obtém o titular de `getUser()`. Lock por usuário e conexão, tentativas únicas de OAuth e CAS de conexão/run/lease protegem operações concorrentes.
- `lock_drive_source`: função autenticada que bloqueia para leitura somente um arquivo próprio e disponível. Necessária ao importador SECURITY INVOKER para estabilizar a fonte sem conceder UPDATE no catálogo.
- `import_drive_items`: SECURITY INVOKER transacional, cria disciplina/assuntos explicitamente revisados e materiais por ID Drive, aplica fonte principal e preserva progresso em reimportação. RLS/FKs compostas impedem importar catálogos ou assuntos de outra conta.

Migração executada no PostgreSQL de teste; aplicação remota permanece manual. `supabase/tests/drive.sql` verifica permissões, rollback, preservação de refresh token da mesma identidade, leases, importação repetida, ausências, dupla desconexão e callback atrasado.

## Organização automática — migração 006

`drive_documents` contém somente tarefas extraídas, código de erro, raiz e versão observada do documento. FK composta para o catálogo e RLS de leitura própria; gravação apenas por `save_drive_analysis`, exclusiva do backend. O gateway confere geração da conexão/run e fonte disponível na raiz antes de salvar, impedindo gravação atrasada após troca/desconexão.

`topics.drive_auto_root` e `drive_auto_active` distinguem organização automática de cadastros manuais. As novas colunas não recebem privilégios diretos de escrita da role authenticated. `source_ref` guarda proveniência estruturada, atividade, ordem da trilha e primeira pendência; o planejador valida esse formato antes de usá-lo.

`apply_drive_organization` é transacional, SECURITY DEFINER/search_path vazio, auth.uid obrigatório e locks de perfil/conexão. Exige catálogo concluído da raiz/run atuais e valida cada fonte pelo titular. Cria/reutiliza disciplina, atualiza tópicos automáticos da mesma raiz e materiais próprios por ID Drive; preserva estado estudado e material_progress. Organizações anteriores ficam inativas sem apagar histórico nem alterar tópicos manuais. Testes locais cobrem acesso entre contas, RPC de backend negada, análise atrasada, rollback e reaplicação.

## Preparação de link único — migração 007

`private.drive_preparations` armazena um pedido atual por usuário, sem tokens: ID, raiz, status, geração esperada da conexão/run, autorização tentada, inicialização e lease com expiração. RLS habilitada e sem acesso direto das roles públicas. `drive_preparation` tem SECURITY DEFINER/search_path vazio, execução somente autenticada e titular de auth.uid().

Operações start/read/consent/bind/pause/resume/lease/begin/apply/release usam ordem de locks consistente (usuário/perfil/pedido/conexão). begin chama o gateway de scan somente após confirmar pedido e geração; apply chama importação com raiz/run do pedido e marca ready na mesma transação. Pedido substituído, pausado, conexão/run alterados ou lease vencida não podem aplicar. Testes PostgreSQL locais verificam duas contas, anônimo, acesso direto negado, concorrência, pausa, troca de raiz e conclusão atômica. Aplicação remota permanece um passo de configuração separado.

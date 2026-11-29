# Arquitetura

**Decisão vigente:** [SIMPLE_FOCUSUP.md](SIMPLE_FOCUSUP.md). Reutilizar os módulos atuais; três áreas de navegação. Next.js/Supabase/Drive/Ollama preservados, sem backend adicional. Migração010 atualiza o mesmo banco. IA apenas no processamento local; sessão, tempo, questões e ciclo são determinísticos e persistentes.

Next.js App Router + TypeScript, Tailwind CSS, shadcn/ui, Supabase Auth/PostgreSQL, Vercel, Google Drive API. PWA básica permanece pendente. Sem IA paga e sem backend Python. Decisão atual: processador Node/TypeScript independente em `scripts/ai-importer`, executado localmente com Ollama; não é serviço necessário ao uso diário.

Contratos conceituais: importador → classificador → roteiro pedagógico → circuito → sessão → desempenho → revisão/adaptação. Roteiro determina sequência interna por disciplina; circuito determina alternância/frequência/tempo; planejador de sessão determina atividades. Estes contratos não devem ser confundidos com ordenação global de arquivos.

Ollama aceita apenas loopback, modelo local configurável e JSON Schema validado com Zod. Worker usa a conta comum Supabase com sessão apenas em memória. O endpoint `/api/ai-importer` valida Bearer com Auth; nenhum token Google ou service role vai ao worker. Textos transitórios são limitados e autenticados por ticket HMAC vinculado à conta/raiz/conexão/run/fonte/validade antes do commit. Persistem sugestões, erros e evidências limitadas; aprovação é separada. Next/Vercel não chama localhost do usuário; lê sugestões já salvas. O estudo continua disponível sem Ollama.

```
app/ (rotas e layouts)
  (auth)/login
  (app)/dashboard, estudo, ciclo, biblioteca, questoes, revisoes, desempenho, configuracoes
  api/drive/connect, callback, sync, disconnect
src/ (ou lib/ e components/ conforme scaffold)
  domain/study-engine, review-engine, gamification, timer
  server/ auth, repositories, drive, validation
  components/ ui, study, dashboard
supabase/migrations/
tests/
docs/
```

Usar Server Components para leitura quando útil, Client Components para timer e edição; server actions ou route handlers com validação de entrada (Zod ou equivalente), autorização por sessão e RLS. Não confiar em user_id enviado do cliente. Repositórios e domínio separados. RLS testada com dois usuários. Supabase Auth por email ou Google conforme configuração disponível; OAuth Drive independente.

Timer: persistir eventos de transição com timestamp de servidor, estado running/paused/completed; renderizar contagem a partir de timestamps, não de número de ticks. Recarregar estado ao voltar à aba. Pausa excluída do foco; foco após timer zerar só mediante extensão explícita; não contar indefinidamente aba esquecida. Se servidor indisponível, mostrar estado não sincronizado e permitir recuperação sem duplicar eventos. Navegadores podem suspender notificações/timers em background.

Implementação inicial do timer: RPCs `SECURITY DEFINER` com `search_path` vazio, titular extraído de `auth.uid()`, lock do perfil, RLS de leitura e gravação direta de tempo/progresso negada ao cliente. `request_id` vinculado ao payload torna a repetição idempotente; versão impede ação desatualizada entre abas. Ao mudar o ID da sessão durante sincronização, os controles antigos são bloqueados até recarregar o contexto. Intervalos de foco/pausa são recortados pela data local para o orçamento, inclusive dias de horário de verão.

Limite de pausa adotado para esta implementação: contar no orçamento até a pausa configurada no início da sessão (e até o orçamento restante). Depois desse deadline a sessão permanece pausada e o intervalo adicional é inatividade, sem foco nem dívida diária. Justificativa: evitar que uma aba pausada esquecida consuma o dia seguinte. A regra aparece na tela e é coberta por testes. Extensão além da disponibilidade exige autorização explícita registrada no evento e permanece válida ao pausar/retomar a mesma sessão.

Variáveis exemplo (nomes devem coincidir com código): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, TOKEN_ENCRYPTION_KEY, APP_URL. Service role apenas se indispensável em função server-only; preferir acesso usuário/RPC. .env.local fora do Git; .env.example sem valores. Separar ambientes e callback. Logs sem dados sensíveis. Não colocar cache compartilhado em rotas privadas.

Testes: Vitest para domínio, integração SQL/RLS, Playwright smoke se possível. Scripts lint/typecheck/test/build. Deploy após migrações, configuração auth e OAuth, teste de login e isolamento. Backup/export de progresso futuro. Não armazenar vídeos; limites gratuitos e condições de hospedagem devem ser verificados antes de publicar.

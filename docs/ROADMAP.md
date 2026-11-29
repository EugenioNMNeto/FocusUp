# Roadmap de implementação

## Etapa vigente — simplificação urgente

Pedido mais recente do usuário substitui a ordem e os extras históricos abaixo. [Escopo atual](SIMPLE_FOCUSUP.md) e [plano/arquivos](superpowers/plans/2026-11-29-simplificacao.md).

- [x] Auditar e reutilizar Auth, OAuth, importador, Ollama, timer e circuito existentes. Nenhum novo banco, backend ou dependência.
- [x] Navegação Estudar/Biblioteca/Configurações. Home/login abrem Estudar; dashboards/roteiro antigos redirecionam sem apagar dados.
- [x] Retirar seletores gigantes e configurações da tela principal; mover duração/prioridades/disponibilidade para Configurações. Mostrar atividade, material, timer de foco/pausa, sequência curta e atividades do assunto.
- [x] Agrupar continuações dentro do mesmo curso/tarefa/aula. Aplicar rótulos locais válidos e atuais; alternativas mantidas na Biblioteca paginada por assuntos. Parser usa disciplina do cabeçalho sem confundir matéria citada na explicação.
- [x] Fallback automático de trilha parcial para ordem identificada no curso, com aviso e sem exigir administração manual para continuar. Não marcar tarefas ambíguas como aprendidas.
- [x] Migração010 preparada e testada: salvar por assuntos em conjuntos; conclusões por atividade, reaproveitamento explícito de progresso antigo, questões idempotentes/RLS, disciplina esgotada libera tempo restante sem créditos fictícios.
- [x] Registro simples de acertos/erros, concluir/avançar e parar parcial integrados ao timer existente. Formulário de material não promete trocar a ordem de uma sequência automática pelo marcador de fonte principal.
- [x] Reprodução local com catálogo real:150 assuntos,1912 vínculos,~0,9s para gravar. Consulta remota somente leitura confirmou009 presente e010 ausente.
- [x] Verificação final:212 testes, lint/typecheck/build e smoke dev/produção passaram. Revisão independente concluída; regressão de tarefas distintas com classificação igual corrigida por teste RED/GREEN. Sem alegar validação visual ou gravação remota.
- [ ] Aplicar **somente010** no mesmo Supabase; continuar preparação salva e validar sessão/questões/recarga com a conta real. Nenhum DDL remoto executado pelo agente.
- [ ] QA visual/teclado/mobile: navegador não expôs controle de abas; tentativa nativa falhou com `coordinate input geometry is unavailable`. Não alegar validação visual concluída.

Gamificação, novos dashboards, revisões adaptativas, calendário e análises avançadas foram retirados da prioridade imediata. A amostra Ollama não comprova classificação semântica de toda a biblioteca.

## P0 vigente — realinhamento de 29/11/2026

Ordem atual substitui as estimativas/escopos históricos abaixo. Ver [auditoria](AUDIT_2026-11-29.md) e [plano P0.1](superpowers/plans/2026-11-29-ia-local.md). Não considerar P0 concluído porque existe catálogo ou timer.

- [x] Auditoria de arquitetura/fluxos/tabelas e regras; documentação atualizada. Baseline inicial: 162 testes verdes.
- [x] P0.1 implementada localmente: worker Node/TypeScript com Ollama loopback, modelo configurável, regras + JSON Schema/Zod/evidências, contexto limitado, hash/cache, retries e retomada. Endpoint autenticado comum reaproveita leitura Drive e não expõe tokens ao worker.
- [x] Migração 008 versionada para sugestões/erros/revisão separada, RLS/FKs e testes PostgreSQL locais; interface paginada de análise/correção no Drive, sem substituir progresso/roteiro.
- [x] Validação local de amostra com textos reais e correções da revisão independente: 10 resultados válidos, oito assuntos, três professores distintos, ~78,6 s; repetição com dez cache hits. Lint/typecheck, 185 testes, build e smoke dev/produção passaram. Ver limites em [VALIDACAO_IA_LOCAL.md](VALIDACAO_IA_LOCAL.md); isso não aprova currículo nem biblioteca completa.
- [x] Usuário confirmou aplicação da migração008; consulta remota somente leitura respondeu200 para tabela/colunas esperadas (source_title/source_path/review_status). Nenhum DDL ou commit remoto realizado pelo agente.
- [x] Worker autenticado com conta real: usuário executou a amostra; relatório local conferido com10/10 resultados, zero erros, todas as etapas complete (endpoint confirmou gravação), sem interrupção, ~200,9 s incluindo leituras. Não houve leitura administrativa independente dos registros nesta conferência.
- [ ] Conferir interface/revisão/correção/recarga com a conta real; RLS remoto e QA visual continuam pendentes. Isso não bloqueia o uso dos resultados já persistidos nem exige organização manual para estudar.
- [x] Diagnóstico do primeiro login integrado: o worker autenticou, mas o servidor iniciado pelo agente não tinha acesso à rede (AuthRetryableFetchError/status0). Reiniciado com rede autorizada; falha Auth agora retorna503 distinto de sessão inválida401. 186 testes, lint/typecheck/build e smoke dev passaram. Usuário ainda precisa repetir o worker para validar gravação real.
- [ ] P0.2 roteiro pedagógico por assunto e circuito com versão/volta/posição/tempo restante. Remover calendário da apresentação principal e usar uma próxima sessão consistente em Hoje/Roteiro/Estudar. Curso principal estável e progresso independente por tarefa da mesma fonte.

### P0.2 — núcleo para estudar hoje

- [ ] Gravação real da preparação: leitura24/24 concluída, aplicação remota falhou. Reprodução local aceitou7.284 vínculos em~6,3s; timeout ainda não confirmado. Mensagem de apply agora distingue SQLSTATE seguro, sem sugerir troca de chave por qualquer erro. Aguardar código da próxima tentativa autenticada no mesmo pedido; nenhuma migração especulativa ou alteração remota realizada.

- [x] Feedback da preparação: etapa atual1/3, documentos X/Y e percentual apenas da leitura com total conhecido, tarefas/pendências, espera da resposta atual e pausa/retomada do mesmo pedido. Textos de “organizar dias” substituídos por roteiro sem datas. Conferência remota somente leitura encontrou24 documentos,23 com321 tarefas e1 sem tarefas; isso não confirma associação integral ao roteiro. Sem nova migração ou reinício do pedido.
- [x] Snapshot autenticado somente leitura antes do processamento e ao abrir pedido pausado: mostra contadores recuperados/salvamento mesmo quando todos os PDFs já foram lidos. Pausa confirmada não é sobrescrita por resposta tardia. Revisão independente concluída com correções; 202 testes, lint/typecheck/build passaram. Prazo total permanece desconhecido; não exibir estimativa fictícia.

- [x] Circuito determinístico com frequência por peso/prioridade manual, mínimo uma posição por matéria, até50 elegíveis explicitamente informado. Padrão60min líquidos editável, separado do Pomodoro. Sem peso oficial ou desempenho inventado.
- [x] Migração009 versionada, RLS e RPCs de início/crédito transacionais. Posição/volta/versão/foco restante, sessão parcial, reenvio e fonte própria testados. Sessões manuais não avançam circuito; salto explícito audita tempo não contado.
- [x] Hoje/Roteiro/Estudar compartilham próxima tarefa e início direto; calendário removido da apresentação principal, cinco próximas etapas por matéria expansível, instrução de tarefa no ambiente de estudo. Descanso preserva próxima tarefa e permite exceção diária já existente.
- [x] Tarefas da mesma fonte independentes; reanálise de documentos antigos com erro uma vez por novo pedido. Referência de professor e correspondência nominal de assunto precedem cobertura na escolha de curso. Prefixo verificável de trilha parcial preservado com barreira/aviso; não declarar interpretação integral.
- [x] Revisão independente encontrou e motivou correções de resíduos curtos, matéria desativada em outra posição, cursor de sessão manual, salto no início da volta e descarte de documento parcial. Limite de matérias explícito e aviso de pendência mantido mesmo sem próxima tarefa.
- [x] Verificação local: 197 testes, lint/typecheck e build passaram; smoke dev/produção passou. Teste SQL cobre30/60min, reenvio único, mesma fonte concluída em tarefa diferente, resíduo1s, matéria inativa em outra posição, troca de configuração no início da volta, salto antigo e isolamento. Revisão independente concluída com correções.
- [x] Ajuste rápido do tempo de hoje em Hoje/Roteiro/Estudar, sem alterar semana nem circuito; teste do fuso/data local e recusa de campo vazio como descanso. UI preserva sessão em andamento.
- [ ] Usuário aplicar somente009 após001–008 e validar sessão real, recarga, parcial e próxima matéria. Nenhum DDL remoto ou deploy executado pelo agente. QA visual/teclado/mobile continua pendente.

P0.2 permanece parcial no escopo pedagógico ampliado: a amostra de IA ainda não gera currículo completo, equivalências semânticas/pré-requisitos não são confirmados automaticamente. O fluxo atual usa trilha associada ou curso inferido com aviso e permite iniciar estudo sem esperar a biblioteca inteira. Questões externas e revisões são P0.3.
- [ ] P0.3 sessões com atividades/objetivos, resultados externos de questões e revisões básicas; reutilizar timer, eventos e disponibilidade existentes.
- [ ] P0.4 QA integrado de retomada, dias perdidos, reimportação, duas contas, desktop/mobile/teclado e deploy autorizado.
- [ ] P1: biblioteca completa após qualidade aprovada, equivalências refinadas/caderno/XP/analytics. P2: simulados/flashcards/tutor e outros concursos.

IA local é P0 desde este realinhamento, não V4. A amostra não comprova currículo oficial ou equivalência pedagógica integral. Registros anteriores permanecem como histórico de implementação.

Meta de trabalho (estimativa, não garantia): sábado 28/11 e domingo 29/11/2026. Considerando um desenvolvedor com assistência de IA, 8–12 horas concentradas podem permitir um núcleo simples; OAuth e testes podem aumentar substancialmente o tempo. Não sacrificar sono ou estudo para concluir extras.

## Sábado — núcleo (4–6 h estimadas)
- [x] Scaffold Next.js, UI, Supabase projeto/migração/RLS, login e navegação. Login/persistência e isolamento confirmados manualmente pelo usuário; SQL/RLS da base também executados em PostgreSQL local de teste.
- [ ] Cadastro de disponibilidade, disciplinas, tópicos e links manuais. **Implementado localmente e testado:** nova migração 002 ainda precisa ser aplicada e o fluxo validado no projeto Supabase do usuário.
- [ ] Motor de ciclo com testes, plano diário e próxima sessão. **Implementado e testado localmente:** habilitação no Supabase depende das migrações 003/004 e validação autenticada.
- [ ] Timer persistente com pausas, conclusão e progresso manual. **Implementado e testado localmente:** migração 004 e sessão real ainda precisam ser validadas no projeto remoto.

## Domingo — uso real (4–6 h estimadas, possivelmente mais)
- [ ] Questões agregadas, revisões básicas e XP/metas (1–2h).
- [ ] Google OAuth e importação de uma pasta. **Implementado e testado localmente a pedido do usuário:** falta configurar credenciais, aplicar migração 005 e validar autorização/importação real. Etapa antecipada para disponibilizar materiais antes de questões/XP.
- [ ] Home gamificada, mobile, validações, deploy e smoke test (1–2h).
- [ ] Inserir material da primeira semana, executar sessão real e corrigir bloqueadores.

## Gate segunda-feira
Login ou ambiente pessoal seguro, plano com material real, iniciar/pausar/retomar/concluir, persistir após recarga, registrar questões e revisão, abrir links. Sem perda de dados ou vazamento entre contas. Se não houver OAuth, links manuais aceitos. Se deploy não estiver pronto, rodar localmente. Se app ainda não estiver utilizável, estudar diretamente com Drive e registrar em planilha/papel; não adiar início.

## Primeira etapa — registro de 28/11/2026

- [x] Scaffold Next.js 16 / React 19, TypeScript estrito, Tailwind 4 e componentes shadcn/ui locais.
- [x] Login e logout por e-mail/senha implementados com Server Actions, validação no servidor e cookies HttpOnly.
- [x] Navegação autenticada desktop/mobile para Hoje e Configurações; estado vazio sem dados inventados.
- [x] Estados de carregamento, erro, ambiente não configurado, desconexão e reconexão.
- [x] Migração versionada de perfil, provisionamento e políticas RLS de leitura/escrita; teste SQL transacional preparado.
- [x] Lint, typecheck, 16 testes unitários e build executados com sucesso.
- [x] Smoke HTTP de acesso anônimo, redirecionamentos antes da renderização, cache privado, cabeçalhos e 404.
- [x] Prévia visual local em `/preview` durante desenvolvimento, sem conta/dados persistidos, reutilizando a UI existente; rota indisponível em produção. Botão da tela de login removido a pedido do usuário.
- [x] Projeto Supabase criado pelo usuário; variáveis públicas configuradas em `.env.local` ignorado pelo Git e conexão Auth verificada (e-mail habilitado).
- [x] Migração inicial/login/persistência e isolamento: usuário informou que já testou a base antes de solicitar a etapa seguinte. Scripts de perfil/RLS também passaram no PostgreSQL local de teste.
- [ ] Conferir visual, teclado e mobile no navegador (automação indisponível nesta execução).

## Cadastro inicial — implementação de 28/11/2026

- [x] Preferências editáveis, sete dias de disponibilidade, descanso e exceção para hoje pela data local do perfil.
- [x] Disciplinas com pesos/prioridades manuais e ativação; assuntos com disciplina e ordem editáveis.
- [x] Biblioteca com links individuais, duração opcional, modalidade, fonte/professor, ordem e indicação de fonte principal.
- [x] Colagem de até 20 links com revisão obrigatória dos títulos; salvamento transacional do lote.
- [x] Filtros, abertura segura da fonte, edição e desativação de materiais sem apagar histórico.
- [x] Server Actions autenticadas, validação Zod, UUID estável para repetir envios e reconciliação de formulários sem perder rascunhos.
- [x] Migração 002 com seis tabelas, RLS, FKs compostas e RPCs SECURITY INVOKER; testes SQL locais para duas contas, principal único e rollback.
- [x] Navegação Hoje/Ciclo/Biblioteca/Ajustes, dashboard com próxima ação real e estados de vazio/erro/conexão.
- [x] Lint, typecheck, 61 testes (incluindo PostgreSQL em memória) e build passaram; smoke de desenvolvimento e produção passou para todas as rotas privadas.
- [ ] Aplicar `202611280002_study_setup.sql` no Supabase e validar cadastro/edição/recarga com conta real.
- [ ] Conferir visual, teclado e mobile das novas telas no navegador.

## Plano diário e timer — implementação de 28/11/2026

- [x] Motor puro ponderado por déficit, prioridade e atraso; cursor de assunto parcial e desempate estável.
- [x] Plano diário com blocos de teoria/prática, pausas e orçamento restante; motivo e substituição manual antes de iniciar.
- [x] Fonte principal, duração/posição informadas, assuntos ativos e pré-requisitos respeitados quando cadastrados; nenhuma aula inventada ou duplicação obrigatória por fonte alternativa.
- [x] Snapshots semanais, invalidação por edição explícita e frações capturadas por sessão. Créditos somente em conclusão efetiva, sem alteração ao visualizar plano.
- [x] Timer com iniciar/pausar/retomar/finalizar parcial/estender; timestamps do servidor e limite de foco.
- [x] Posição manual, conclusão de material e marcação de assunto independentes; histórico das últimas dez sessões.
- [x] Uma sessão ativa por conta, locks, versões, idempotência por payload e sessões concluídas imutáveis; escrita direta de tempo/progresso negada.
- [x] Sincronização ao voltar à aba, projeção limitada durante falha de rede, reenvio de ação pendente e bloqueio de controles quando muda a sessão em outra aba.
- [x] Pausa contabilizada até o limite configurado; inatividade posterior não consome orçamento. Recorte por dia local e horário de verão testados.
- [x] 86 testes passaram, incluindo SQL/RLS em PostgreSQL local, foco expirado, crédito ponderado único, edição de pesos, extensão autorizada e regressões de duas abas/fontes alternativas.
- [x] Lint, typecheck, build e smoke anônimo em desenvolvimento e produção passaram, incluindo bloqueio de `/estudo` sem sessão.
- [ ] Aplicar migrações 003 e 004 após 001/002, sem repetir arquivos já aplicados.
- [ ] Validar sessão com material real, recarga, pausa/retomada, finalizar parcial e isolamento no Supabase hospedado; conferir visual/mobile/teclado.

Nenhum deploy ou alteração externa foi executado pelo agente. Por solicitação explícita, Drive foi antecipado; resultados de questões, revisões básicas e XP/metas seguem pendentes.

## Google Drive — implementação de 28/11/2026

### Fluxo de link único — 29/11/2026

Esclarecimento do usuário: a única tarefa de organização deve ser colar a pasta; escolhas de curso, leitura e aplicação manual deixam de ser obrigatórias. Consentimento Google continua necessário. Esta instrução substitui os gates manuais descritos nos registros históricos abaixo.

- [x] Formulário único, sequência automática de scan/leitura/escolha/aplicação e retomada após OAuth/recarga. Controles anteriores como ajustes opcionais.
- [x] Seleção automática por referências da trilha/cobertura, preservando alternativas; fallback de sequência dos cursos explicitamente avisado quando não há interpretação completa.
- [x] Pedido durável privado por usuário, lease e geração; aplicação/conclusão transacionais e pedidos antigos invalidados. Migração 007 e testes locais de segurança preparados.
- [x] `/roteiro` com próxima aula, iniciar estudo e previsão de 14 dias por disponibilidade/pausas/progresso; durações desconhecidas estimadas. Proposta inicial de tempo somente se não há cadastro anterior.
- [x] Navegação Roteiro e entrada do dashboard pelo Drive; lint/typecheck, 160 testes, build e smoke em desenvolvimento/produção passaram. Revisão independente concluída após correções de concorrência e retorno OAuth.
- [ ] Aplicar migração 007 após 001–006 no Supabase; autorizar leitura Google e validar o fluxo completo/visual real. Última auditoria ainda tinha apenas metadados e 0 documentos lidos; não declarar sequência pedagógica validada.

**Correção de escopo após uso real:** usuário confirmou conexão e descoberta de arquivos, mas esclareceu que o objetivo é importar a pasta geral e obter organização automática por disciplina/aula, orientada pela Trilha Estratégica. A catalogação com importação manual é uma entrega parcial e não atende esse objetivo por si só.

- [x] Classificação automática local por nomes/caminhos, disciplinas/cursos/aulas, escolha por matéria em cursos concorrentes e nomes completos. Exceções desconhecidas visíveis, sem conteúdo inventado.
- [x] Leitor local de PDF textual/Google Docs/TXT e parser conservador de tarefas/disciplinas/aulas; famílias de trilhas em subpastas, nova permissão somente leitura, referências e pendências explícitas.
- [x] Organização transacional e vínculo ao plano com ordem da trilha, atividade e barreira de pendências; confirmação pontual e alternativa explicitamente inferida dos cursos. Progresso e cadastros manuais preservados.
- [x] Organização automática: lint/typecheck, 134 testes, build e smoke HTTP em desenvolvimento/produção passaram. Revisão independente concluída; corrigidas listas de aulas, fronteiras de curso, identidade de tarefas e preservação de formatos/recursos.
- [x] Feedback da catalogação: estados persistentes de pasta confirmada/leitura/conclusão/erro/parcial e atualização de contadores sem reter snapshot antigo. Lint/typecheck, 136 testes, build e smoke local passaram. Estado da sessão real ainda depende da confirmação do usuário, pois CUA estava indisponível.
- [x] Pasta geral com árvore larga: removida pausa a cada 100 páginas, mantendo requisições seriais/cursor salvo/parada voluntária/limite extremo. UI mostra pastas concluídas e caminho atual, inclusive antes de encontrar arquivos. Regressão de 151 páginas, cancelamento e troca de conexão testados; lint/typecheck, 140 testes, build e smoke local passaram. Usuário relatou 0 arquivos/505 pastas pendentes; conclusão do acervo real ainda não confirmada.
- [x] Prioridade da busca em árvore larga: pasta mais profunda primeiro após concluir a paginação corrente, inclusive em filas antigas. Testes reproduziram atraso até alcançar aulas e verificaram retomada sem perder pastas/páginas; lint/typecheck, 142 testes, build e smoke local passaram. Identificado comportamento do algoritmo, mas causa/resultado no acervo real ainda dependem do caminho atual e contadores informados pelo usuário.
- [x] Catalogação real conferida por consulta somente leitura: 3274 arquivos (2351 vídeos/923 PDFs), 1177 pastas descobertas, status ready, fila vazia, sem partial e todos os arquivos disponíveis pertencentes ao run atual da raiz informada.
- [x] Classificador ajustado contra os nomes reais: Videoaula, barras em nomes de leis/pastas, professor citado no nome da aula, cursos de última jornada/TOP/provas separados dos regulares; família principal de trilhas reunida com seus guias. Detectadas Trilhas 00–22 e um guia; permanecem escolhas reais entre cursos de Constitucional e Previdenciário e 147 arquivos sem disciplina identificável. Lint/typecheck, 147 testes, build e smoke local passaram.
- [ ] Auditoria real confirmou grant ainda sem leitura de conteúdo, 0 documentos analisados e 0 tópicos aplicados. Requer novo consentimento Google e leitura das trilhas antes de verificar a sequência pedagógica/plano real; não repetir catalogação já concluída.
- [ ] Habilitar a nova etapa com migração 006, reconectar com leitura de documentos e validar tarefas/materiais reais. Interpretação de todos os formatos não é garantida; PDFs sem texto ou tarefas não reconhecidas ficam pendentes.

- [x] OAuth separado do login, state/PKCE e cookie cifrado; tentativa privada consumível e invalidada ao desconectar.
- [x] Tokens cifrados em esquema privado, cliente privilegiado somente no servidor, catálogo com RLS por usuário.
- [x] Seleção de raiz real, leitura somente de metadados, fila paginada retomável, timeout/backoff e tratamento de reconexão/erros.
- [x] Limites e atalhos informados; ausências apenas após busca completa, preservando materiais e progresso.
- [x] Revisão de até 20 arquivos, disciplina/assunto explícitos e importação transacional sem duplicar material pelo ID Drive.
- [x] Biblioteca/Ajustes ligados a `/drive`, estados vazio/configuração/erro e guia de ambiente no README.
- [x] Lint, typecheck, 108 testes e build passaram. Smoke de produção passou, incluindo bloqueio de `/drive`, autorização anônima negada e callback inválido sem efeito/cookie apagado/no-referrer. Revisão independente concluída; corrigidas dupla revogação e recriação por callback atrasado.
- [x] Cliente OAuth/conexão básica: usuário confirmou autorização e descoberta de arquivos; tabela/função da migração 005 foram detectadas remotamente por leitura sem privilégios.
- [ ] Validar autorização/recusa/reconexão, pasta compartilhada e primeira importação com dados reais no Supabase hospedado; conferir visual/mobile/teclado.

## Depois
V2: importação de questões autorizadas, resolução e caderno de erros detalhado, revisão adaptativa refinada. V3: simulados diagnósticos/personalizados, análise avançada, previsão de cobertura e indicador transparente. V4: IA opcional, sob orçamento e revisão de direitos/privacidade. Todas as funcionalidades aprovadas permanecem no roadmap; escopo de prazo é reduzido.

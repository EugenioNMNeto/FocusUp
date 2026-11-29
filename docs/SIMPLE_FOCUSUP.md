# FocusUp — escopo simplificado vigente

Decisão do usuário em29/11/2026. Prevalece sobre escopos antigos de dashboards, calendários, gamificação, revisão adaptativa e administração manual obrigatória.

## Fluxo único

1. **Biblioteca → Mapear pasta:** colar a raiz do Drive, autorizar leitura, acompanhar descoberta/leitura/salvamento. O importador existente percorre as subpastas, preserva IDs, URLs, caminhos, permissões e arquivos originais.
2. **Resultado por disciplina e assunto:** curso principal estável; partes/continuações de uma mesma aula/tarefa agrupadas. O nome do assunto vem da pasta ou da classificação local válida; arquivos equivalentes permanecem alternativas. Não exigir escolher milhares de arquivos.
3. **Gerar ciclo e estudar:** iniciar o circuito determinístico, independente de datas, com duração/prioridades configuradas. A primeira visita a Estudar prepara o circuito persistente usando somente materiais próprios elegíveis.
4. **Estudar:** assunto/material/link, Pomodoro iniciar/pausar/retomar, tempo líquido e pausa separados, atividades do assunto e próximas cinco posições. Questões externas: acertos e erros agregados, sem enunciados/gabaritos inventados. “Concluir atividade e avançar” confirma conclusão explícita; “Parar e salvar onde estou” preserva atividade pendente. Fechar/recarregar recupera a sessão do servidor.
5. **Configurações:** disponibilidade, exceção de hoje, sessão, Pomodoro e prioridades. Nenhum seletor gigante ou formulário de configuração na página principal. Navegação principal contém somente Estudar, Biblioteca e Configurações; URLs antigas continuam válidas.

## Organização e IA

Ollama continua local e gratuito. Sugestões persistidas e atuais, validadas pelo endpoint, ajudam a nomear/relacionar assuntos sem revisão manual obrigatória. Fonte alterada, rejeição, erro ou confiança baixa impedem uso automático. Pastas e numeração são fallback determinístico. A amostra de dez arquivos não significa que toda a biblioteca foi analisada por IA.

A trilha orienta escolha de curso/professor e, quando integralmente associável, a sequência de tarefas. Se houver tarefa não interpretada, o modo automático usa a ordem identificada no curso com aviso explícito. Não travar o estudo para exigir administração da ambiguidade nem alegar reprodução integral da trilha. O modo manual de conferência preserva regras conservadoras. Sem transcrição de vídeos, OCR, scraping ou API paga.

## Persistência — mesmo Supabase

Não há outro banco, projeto ou backend. A migração010 é uma atualização do projeto existente após001–009: conclui atividades individualmente, registra questões e substitui a gravação repetitiva por operação em conjuntos. Payload contém metadados do assunto uma vez, seguido dos IDs de seus arquivos. Funções antigas são preservadas por compatibilidade; tabelas e histórico existentes não são excluídos.

`study_activity_completions` distingue partes obrigatórias de fontes alternativas e separa tarefas que reutilizam um PDF. Ao agrupar, somente conclusão explícita da tarefa antiga correspondente é transferida; completar outro trecho do mesmo arquivo não conclui o novo assunto. Reimportar mantém progresso; nova continuação reabre assunto antes concluído se necessário.

`question_logs` registra resultados ligados à sessão/assunto reais. RPC autenticada, inteiros não negativos, soma positiva, request_id com payload estável e RLS. Escrita direta de conclusões/questões negada; FKs incluem proprietário. A conclusão não concede XP fictício. Disciplina explicitamente esgotada libera a posição restante sem creditar tempo não estudado.

## Validação e limites reais

Consulta remota somente leitura confirmou009 presente (profiles.loop_minutes/study_circuits) e ausência das novas tabelas010. Nenhum DDL remoto foi executado pelo agente. A atualização010 precisa ser aplicada uma vez no SQL Editor **do mesmo projeto**; não reaplicar001–009.

Catálogo real:3274 arquivos,24 documentos lidos/321 tarefas identificadas. Reprodução local com proprietário sintético:150 assuntos e1912 vínculos; gravação~0,9s. Isso não confirma qualidade semântica de toda a biblioteca ou sucesso remoto. Não prometer currículo oficial nem aprovação.

Testes cobrem agrupamento/continuação, cabeçalho de disciplina com referência a outra matéria, fallback de trilha, idempotência, reimportação, conclusão antiga, partes pendentes, questões, duas contas, RLS, cronômetro e circuito. Gravação/uso com a conta real e QA visual/mobile permanecem separados da validação local.

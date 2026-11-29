# FocusUp simples — plano de implementação

**Objetivo:** uma etapa vertical utilizável: Biblioteca/Drive → assuntos/atividades → ciclo → Pomodoro → questões → concluir/retomar. Pedido de simplificação do usuário prevalece sobre calendários, dashboards e gamificação anteriores.

**Arquitetura:** reaproveitar Auth, importador somente leitura, sugestões Ollama, organizador e timer transacional. Três destinos de navegação. Fontes principais podem ter continuações ordenadas; alternativas não são obrigatórias. Nenhuma exclusão de histórico ou dependência nova.

## Auditoria

Auth/OAuth, catálogo recursivo, leitura de trilhas, cache/classificador local e timer/circuito já existem. Reutilizar. Problemas confirmados: navegação com cinco destinos; configurações e seletor manual na página principal; biblioteca renderiza cada vínculo sem paginação; partes do mesmo assunto viram tópicos; resultados de questões ausentes; sugestões locais não participam da organização. Gravação local real de7.284 vínculos em6,3s indica custo redundante, mas não confirma a causa da falha remota.

## Execução e arquivos

- [ ] `drive-organization.ts`, `organization.ts`, `study-engine.ts`, testes: agrupar continuações por assunto/aula dentro do mesmo curso e tarefa; identificar assunto pelo caminho ou classificação válida e atual. Ordenar atividades, uma fonte principal e alternativas. Preservar referências e identidade da primeira etapa existente; não alegar equivalência exata sem evidência.
- [ ] Migração010 versionada: aplicação de catálogo em conjuntos com validação de titularidade, proveniência, conflitos e rollback; conclusões por assunto/material e resultados agregados de questões autenticados/idempotentes/RLS. Testes PostgreSQL para duas contas, repetição, sequência, pausa, progresso antigo e lote grande. Não aplicar DDL remoto sem autorização.
- [ ] Navegação/rotas, `DailyPlan`, `StudySession`, páginas Biblioteca/Configurações: três áreas; aliases antigos preservados; início direto, lista curta ordenada e atividades do assunto; finalizar parcial ou concluir/avançar; questões simples com confirmação; configurações fora do estudo. Biblioteca agrupada e paginada, integração/mapeamento acessível dentro dela.
- [ ] Conectar classificações persistidas atuais ao organizador sem exigir revisão manual; incertezas usam regras conservadoras. Ollama somente local, nunca necessário durante estudo.
- [ ] Atualizar README e documentos de escopo/roadmap. Executar lint, typecheck, testes, build e smoke. Revisão independente final de persistência/isoloamento/retomada antes de concluir.

## Limites de aceitação

Não prometer biblioteca inteira analisada por IA quando apenas amostra foi processada. Sem IA, nomes/caminhos/trilhas sustentam estudo com aviso. Tarefa ambígua não pode ser considerada aprendida automaticamente. Configuração remota, sessão real e QA visual precisam de confirmação própria; testes locais não substituem esses passos.

## Resultado implementado e verificado

Todos os itens de implementação acima executados; configuração remota/QA real continuam pendentes. Identidade do grupo é nova e estável; referências de atividades antigas permitem transferir somente conclusão explícita correspondente, mantendo tópicos antigos e histórico. Grupos separam curso, aula, tipo e tarefa, inclusive sem número de aula.

Revisão independente apontou atividade indisponível sem recuperação específica e fusão de tarefas da trilha com classificação igual. Aviso com reconexão foi adicionado; teste de teoria/questões em tarefas distintas falhou antes e passou após preservar identidade/tipo. Não houveram outros achados importantes confirmados na revisão complementar.

Validação final:212 testes em27 arquivos, lint, typecheck e build passaram. Smoke HTTP dev e produção passaram (rotas privadas, Auth, cache/headers, callback inválido, preview restrito e404). Servidor temporário3101 encerrado; dev3000 preservado. Automação visual não conseguiu controlar a janela (`coordinate input geometry is unavailable`), portanto não declarar QA visual ou uso autenticado remoto concluído.

Consulta somente leitura:009 presente; novas tabelas010 ainda ausentes. **Próximo passo externo único:** aplicar010 no mesmo Supabase, continuar pedido já salvo e validar estudo/questões/recarga. Não reaplicar001–009, não criar outro banco, não repetir leitura24docs ou worker sem causa. Nenhum DDL/deploy remoto realizado.

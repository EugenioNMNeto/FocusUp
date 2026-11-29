# Fila contínua e ordem verificável da trilha

Usuário esclareceu que não quer aulas vinculadas a datas. Próxima atividade permanece até progresso/conclusão; dia perdido não altera a posição. Referência Circuito Loop: centro oficial Brabo descreve alternância por estudo/cronômetro, sem dar autoridade para inventar regras proprietárias. Implementar a necessidade explícita, não alegar cópia integral do método.

Auditoria real autorizada de leitura: 24 PDFs salvos com no_tasks, 0 tarefas e 1457 tópicos por ordem inferida. Permissão de conteúdo agora concedida. PDF Trilha 00 possui 39 páginas/14 cabeçalhos `T AREFA`, não reconhecidos pela regex atual. Documento também recomenda concluir tarefa anterior e prioriza PDF; vídeos são alternativa, não equivalência automática de trechos.

## Implementação e arquivos
- `src/domain/drive-organization.ts`: cabeçalhos com espaçamento tipográfico; referência a disciplina/aula/atividade somente do resumo antes de Link:, não de dicas genéricas do corpo. PDF primário para tarefa da trilha, preservar instrução/trechos e vídeo como alternativa. Uma tarefa é unidade de conclusão, independente de conclusão global do mesmo material usado em outras tarefas.
- `src/server/drive/organization.ts`, `preparation.ts`: carregar analyzed_at e reanalisar no máximo uma vez por novo pedido os documentos antigos/sem tarefas, sem loop. Reusar catálogo existente; não mutar dados remotos neste diagnóstico.
- `src/domain/study-loop.ts`, `study-engine.ts`, `planner.ts`: fila persistente derivada de progresso/cursor/ordem da trilha. Curso inferido usa pesos do cadastro/estado comprometido, sem relógio mudar sozinho a próxima aula. Mostrar sequência futura projetada, sem confirmar progresso.
- `/roteiro/page.tsx`: remover calendário como apresentação principal; próxima atividade + fila, origem da ordem e fonte PDF visíveis. Limite diário pausa a execução de hoje, mas não apaga o próximo item. Ajustes de tempo opcionais, sem inventar datas vinculadas.
- Testes: dia perdido/recarga não avançam, tarefa parcial permanece, mesma fonte em tarefas diferentes, sequência de trilha supera agrupamento por disciplina, parser tipográfico/resumo e PDF prioritário.
- Atualizar docs/roadmap; lint/typecheck/test/build/smoke e revisão independente.

## Limites e evidência
- Ler arquivos somente com escopo já concedido/canDownload; dados de diagnóstico privados, sem tokens/identificadores pessoais nos relatórios. Não usar scraping de plataformas.
- Não afirmar ordem confirmada por quantidade de resultados. O roteiro antigo era inferido; correção exige nova leitura/interpretação e aplicação pelo fluxo autenticado.
- Calendarização não modifica progresso; UI nova não mostrará compromissos por dia. Não criar nova migração para parser: analyzed_at existente permite invalidar erros anteriores por pedido.

# Validação P0.1 — processamento local de amostra

Estado: implementação local verificada; usuário confirmou aplicação da migração008 e consulta remota somente leitura respondeu200 para as colunas esperadas. Validação autenticada de processamento/gravação/revisão no Supabase hospedado ainda pendente. Não equivale a P0 completo ou roteiro pedagógico aprovado.

Atualização integrada: usuário executou worker autenticado depois da correção de rede. Relatório da conta real conferido:10 arquivos planejados/concluídos,10 sucessos,0 erros, todas as etapas complete, sem interrupção, ~200,9 s incluindo leitura e gravação. Isso confirma que o endpoint aceitou os dez commits; não foi feita leitura administrativa independente nesta conferência. Revisão/correção/recarga visual e teste remoto de isolamento permanecem pendentes.

## Amostra real, sem mutação remota

- 10 arquivos autorizados: quatro vídeos (Previdenciário/Português, cursos distintos), apostila, apostila grifada, questões comentadas, resumo, mapa mental e Trilha00.
- Seis trechos textuais de PDFs, limitados, sem transcrição de vídeos. Nenhum arquivo original foi alterado; os textos/relatórios privados ficam nas pastas ignoradas pelo Git.
- Modelo local qwen3:8b; versão `focusup-classifier-4/focusup-local-2`.
- Execução final: 78.579 ms, 10 resultados estruturalmente válidos, zero erros, oito assuntos identificados, três professores distintos e nove cursos identificados. Trilha não recebeu disciplina/curso inventados.
- Repetição: dez cache hits, sem novas inferências. Mudança de fonte/modelo/digest/prompt invalida o cache.
- Medição anterior pontual de VRAM: ~7457 MiB usados no sistema, ~6194766806 bytes do modelo com contexto8192; não é medição de pico isolado. Modelo4B configurável, não instalado/testado nesta execução.

Os nomes e evidências foram conferidos contra as entradas reais. Validade estrutural e identificação de oito assuntos não comprovam equivalência pedagógica integral, cobertura do edital, classificação de toda a biblioteca ou indicação correta de material para todas as tarefas. Não iniciado processamento massivo. Trilha00 foi reconhecida por regras; parser encontrou 14 tarefas. Sua interpretação pelo modelo e geração de currículo ainda não foram implementadas.

## Verificação técnica

- Lint e typecheck passaram; suíte completa: 185 testes, incluindo oito migrações em PostgreSQL de teste e cenários RLS/CAS/idempotência.
- Build de produção passou. Smoke HTTP de produção e desenvolvimento passou, incluindo recusa401/cache privado no endpoint do processador e proteção das rotas privadas.
- Revisão independente de P0.1 concluída anteriormente. Corrigidos: gateway de escrita exclusivo backend com CAS de geração no banco; preservação de revisão humana ao trocar modelo/prompt; revisão com hash esperado; erros de leitura contabilizados e commit incerto sem sobrescrever acerto; evidência composta de pontuação recusada; ambiente público dedicado; conferência de versão/ancestralidade no Google.
- Retomada: testes reproduziram aliases Profª/Profa., curso longo descartado e ticket emitido após mudança de fonte durante leitura; correções passaram. Allowlist do ambiente foi testada. Esta rodada verifica as correções da revisão, sem alegar nova auditoria independente.

## Pendente

1. Aplicar **somente 008**, após 001–007, no projeto autorizado e validar `npm.cmd run ai:import -- --limit 10` com a conta FocusUp no terminal. Conferir `/drive`, correção, recarga e outra conta. Nenhuma gravação remota de análise ou DDL foi realizada pelo agente.
2. QA visual/teclado/mobile autenticado. HTTP/unitários não substituem essa conferência.
3. Achado menor adiado: erro transitório em `/drive` ainda pode mostrar instrução genérica da migração008. Não reaplicar DDL por falha de rede; recarregar e conferir conexão antes.
4. P0.2: roteiro por objetivo e Circuito Loop com versão/volta/posição/tempo restante. P0.3: sessões com atividades, questões externas e revisões. O calendário antigo continua no roteiro até P0.2; não apresentar a etapa de classificação como correção completa da experiência de aprendizagem.

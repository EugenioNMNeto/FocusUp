# Feedback da preparação em andamento

Usuário iniciou criação do roteiro e não entende o que está acontecendo, quanto falta ou se está parado. Corrigir o fluxo existente, sem reiniciar pedido, migração, IA massiva ou alterar dados remotos.

Arquivos: novo domínio `preparation-progress.ts` e testes; `server/drive/preparation.ts` fornece contadores reais da família selecionada; `components/drive-automatic.tsx` mostra fase, leitura X/Y, porcentagem somente quando há denominador conhecido, espera da requisição e próxima ação. Revisar textos antigos de “organizar dias” para roteiro/circuito sem datas. README/ROADMAP registram comportamento e limites.

Não usar porcentagem global ponderada fictícia. Catalogação descobre total dinamicamente; mostrar contadores/indeterminado. Leitura tem total de documentos selecionados e percentual próprio, não progresso de aprendizado. “Processado” não significa interpretado integralmente; mostrar documentos sem tarefas/pendências separadamente. Aguardar resposta lenta não significa erro; não prometer prazo não medido. Recarregar/voltar retoma pedido e atualiza contadores, sem novo envio da pasta. Ollama do terminal é etapa distinta da preparação web por regras/trilha.

Testar documentos reaproveitados, stale por pedido/versão, erro transitório, guia sem tarefa, outra família, denominador zero, conclusão e retomada. Executar lint/typecheck/suíte/build/smoke. Nenhuma alteração no circuito/timer.

## Resultado

- Contadores reais e percentual específico da leitura implementados, com total desconhecido indeterminado na descoberta. Documentos processados/sem tarefas distinguidos de tarefas integralmente associadas.
- Revisão independente identificou ausência de feedback antes de apply/reanálise e resposta tardia apagando pausa. Corrigidos por snapshot autenticado de leitura antes do loop e ao abrir pausado, e merge que preserva pausa confirmada exceto após ready durável. Testes falharam antes e passaram depois. Fase applying só mostra preparação/gravação; conclusão depende do commit.
- Labels pausado/interrompido/aguardando autorização corretos; sem estado inicial fictício de catalogação enquanto recupera snapshot. Não reiniciar o servidor/pedido, não apagar análises.
- 202 testes, lint/typecheck/build verdes; smoke dev/produção executado ao finalizar. Leitura remota confirmou24 documentos,23 com321 tarefas,1 no_tasks,0 outros avisos. Simulação local confirmou associação parcial, sem salvar dados remotamente. Não afirmar roteiro final aplicado por esse diagnóstico.

Ruling: percentual somente de documentos da família selecionada, sem percentual global/ETA. Custo: durante descoberta e gravação o progresso é indeterminado; evita alegar precisão inexistente.

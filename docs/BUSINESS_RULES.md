# Regras de negócio

**Prioridade vigente:** [escopo simplificado](SIMPLE_FOCUSUP.md). Concluir atividade é confirmação explícita separada do tempo. Partes pendentes impedem concluir todo o assunto; fontes alternativas não são exigidas. Parada parcial preserva sessão/progresso. Questões agregadas são idempotentes e isoladas por conta. Gamificação/revisão adaptativa descritas abaixo não são requisito desta entrega.

- Usuário pode ajustar minutos de disponibilidade por dia e excepcionalmente hoje. Zero significa descanso, sem gerar dívida diária. Usar fuso IANA configurável, não UTC para dia local.
- Plano é sugestão editável. Alterações não apagam histórico. Sessões concluídas imutáveis salvo correção explícita auditável; uma sessão ativa por usuário.
- Tempo disponível significa tempo de relógio, incluindo pausas; métricas de estudo contam apenas foco. Blocos curtos de revisão/questões são válidos a partir de 5 minutos. Não ultrapassar orçamento diário restante; usuário pode optar por estender manualmente.
- Aulas e assuntos são distintos; uma aula pode cobrir vários assuntos e um assunto pode ter alternativas. Escolher fonte principal, não obrigar duplicatas. Pré-requisitos devem ser respeitados quando cadastrados.
- Estado do tópico: não iniciado, em andamento, estudado, reforço necessário. Assistir aula não comprova domínio. Progresso de vídeo manual no MVP; nunca inferir conclusão a partir do timer.
- Sessão parcial permanece no tópico/ciclo; usuário pode explicitamente pular ou trocar. Dia perdido não reinicia ciclo. Mudanças de prioridade preservam histórico e sessão em curso.
- Questões: inteiros não negativos; pelo menos uma registrada; acurácia = acertos/(acertos+erros), em branco separado; pontuação líquida somente com regra configurada. Não misturar resultados de questões inéditas e repetidas sem indicar.
- Revisão tem data de vencimento e estado; concluir gera próxima data. Revisões atrasadas são priorizadas com limite diário, nunca duplicadas por reagendamento.
- Caderno de erros futuro: motivo opcional (conhecimento, atenção, interpretação, esquecimento, chute, desconhecido), anotação, fonte, estado pendente/superado. Acerto com dúvida pode entrar. No MVP, erros agregados geram reforço por assunto, não questão individual inventada.
- Simulados futuros: diagnóstico, mini, completo, reforço; configuração de banca, duração, pesos, pontuação e questões em branco; não afirmar regras oficiais sem edital verificado.
- Dashboard futuro: previsão por ritmo observado, com incerteza; índice de preparação explicável, sem chance de aprovação. Se amostra insuficiente, ocultar estimativa.
- Segurança: usuário não pode editar arquivos originais do Drive via FocusUp; apenas catálogo local. Não redistribuir materiais.

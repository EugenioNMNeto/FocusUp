# PRD — FocusUp

**Decisão vigente:** [simplificação para três áreas e fluxo único](SIMPLE_FOCUSUP.md). Estudar, Biblioteca e Configurações; Drive → assuntos → ciclo → Pomodoro → acertos/erros → próxima atividade. Dashboards, calendário, gamificação e revisão adaptativa descritos abaixo são secundários e não bloqueiam este escopo.

## Visão e decisões aprovadas
Uso pessoal, PT-BR, preparação inicial para INSS; planejamento híbrido, disponibilidade semanal adaptativa, ciclo inteligente, seleção inteligente de materiais, sessão de estudo inteligente, questões híbridas, caderno de erros inteligente, revisões adaptativas, simulados inteligentes, dashboard inteligente, visual gamificado e aplicação web full-stack. PWA desejável. Nome FocusUp aprovado; marca comercial não verificada.

## MVP (fim de semana)
Realinhamento de 29/11/2026: entrar → colar pasta raiz → importação → classificação por regras e Ollama local → roteiro por assuntos/objetivos → circuito persistente → sessão com atividades → avaliação/revisão/adaptação. O roteiro não vincula aulas a datas: não estudar não avança a posição. Cadastro/correção são opcionais, nunca o trabalho principal do usuário. O objetivo é aprender, não assistir a todos os arquivos. Ver [auditoria e decisões](AUDIT_2026-11-29.md) para a distância entre implementação e aceites.

P0 inclui classificação de amostra real, roteiro pedagógico, circuito com versão/volta/posição/tempo restante, sessão orientada, timer, progresso, questões externas e revisões básicas. P1 amplia biblioteca, redundâncias, caderno de erros, XP e análises. P2 inclui tutor/flashcards/simulados e outros concursos. Não apresentar módulos futuros como prontos.

| Requisito | Aceite |
|---|---|
| Login | usuário consegue entrar, sair, acessar apenas seus dados |
| Configuração | minutos por dia da semana, exceção para hoje, descanso, prioridades e duração de foco |
| Biblioteca | importar catálogo somente leitura ou inserir link manual; classificar e ordenar; abrir fonte |
| Planejamento | gerar blocos que caibam no tempo disponível, mostrar motivo e permitir substituição |
| Sessão | iniciar, pausar, retomar, concluir parcialmente; registrar segundos líquidos e posição manual |
| Questões | lançar certos/errados/em branco, assunto e origem; calcular acertos com denominador explícito |
| Revisão | criar após primeiro estudo, exibir vencidas e permitir registrar resultado |
| Dashboard | próxima sessão, tempo líquido, questões, progresso de assuntos, XP e metas |
| Gamificação | XP idempotente, nível, metas diárias e sequência sem penalizar descanso |

## Fora do MVP imediato
Importação automática de enunciados/gabaritos, player embutido, OCR, transcrição, simulados personalizados, caderno avançado, previsão sofisticada, tutor IA, notificações push, offline completo, múltiplos concursos na UI, pagamentos. Modelagem pode deixar extensões simples, sem implementar agora.

## Navegação
Hoje, Estudar, Ciclo, Biblioteca, Questões, Revisões, Desempenho, Configurações; erros e simulados avançados depois. Mobile: Hoje, Ciclo, Estudar, Questões, Mais. Home deve ter ação principal única: continuar/iniciar.

## Indicadores
Horas líquidas, sessões, questões respondidas, acertos/total respondido, cobertura de tópicos iniciados/concluídos (se total conhecido), revisões, XP. Sem dados suficientes mostrar “ainda sem dados”. Nunca confundir cobertura, domínio estimado e probabilidade de aprovação.

# Design system — FocusUp

**Layout vigente:** três destinos — Estudar, Biblioteca e Configurações. Página principal limpa: assunto/material, Pomodoro, acertos/erros e listas curtas. Sem formulário de configuração, seletor gigante, calendário ou dashboard obrigatório. Paleta e componentes existentes preservados. Ver [SIMPLE_FOCUSUP.md](SIMPLE_FOCUSUP.md).

Estilo aprovado: gamificado e motivacional, inspirado na simplicidade de apps educacionais, não cópia de marca. Proposta de paleta: primária #7954D1, destaque #D9F77A, texto #252139, fundo #F5F3FF; branco em cartões. Verificar contraste WCAG AA, especialmente verde claro: usar texto escuro sobre ele. Tema escuro posterior se faltar tempo. Tipografia sans legível, escala 12/14/16/20/28, espaçamento múltiplo de 4, raio 12–16, sombras discretas. Logo e slogan provisórios: FocusUp, “Seu próximo nível começa agora.”

## Layout
Desktop: sidebar enxuta, conteúdo central, ação principal visível. Mobile: navegação inferior, cards empilhados, alvos de toque >=44px. Home: saudação, nível/XP, meta de hoje, próxima sessão com motivo, revisão pendente, resumo semanal. Estudar: material/link, timer grande, pausa/retomar/finalizar, progresso manual; modo foco. Ciclo: ordem, pesos, disponibilidade, editar/reordenar. Biblioteca: filtros por disciplina/modalidade, fonte principal, link, importação. Questões: formulário rápido de resultados. Revisões: lista de vencidas e avaliação. Desempenho: métricas básicas e amostras explícitas. Configurações: conexão Drive, timezone e tempos.

Estados obrigatórios: vazio com próxima ação, erro com tentar novamente, loading, indisponível, confirmação ao abandonar sessão, modo sem conexão para informar que sincronização não ocorreu. Evitar gráficos fictícios em produção. Acessibilidade: teclado, foco visível, labels, texto além de cores, movimento reduzido, alerta sonoro opt-in.

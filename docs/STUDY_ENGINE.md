# Motor de estudos — especificação inicial

**Decisão vigente:** [SIMPLE_FOCUSUP.md](SIMPLE_FOCUSUP.md). Continuações são atividades do mesmo assunto; alternativas não são obrigatórias. Conclusão explícita por assunto/material persiste separadamente. Circuito sem datas; descanso não avança. Trilha incompleta usa ordem do curso com aviso no modo automático, sem bloquear o estudo. Ajustes ficam em Configurações.

## Realinhamento vigente — 29/11/2026

Implementação P0.2: circuito de até50 matérias elegíveis, posições por frequência ponderada usando peso manual×prioridade, ao menos uma por volta e desempate estável. Sem pesos oficiais ou dificuldade inventada. Configuração é persistida no início da volta e não depende de data. O cursor global de sessões manuais não altera a sequência interna das tarefas. Cada posição padrão tem60min líquidos editáveis; Pomodoro segue a preferência de foco/pausa. Sessão parcial retém o foco restante da posição e próxima tarefa elegível. Dia sem estudo não altera tempo/posição/volta. Saltos manuais são explícitos e auditados sem conceder estudo.

Sequência pedagógica atual vem das tarefas extraídas da trilha, quando associáveis, ou da ordem inferida do curso com aviso. Correspondência nominal do assunto e referência explícita de professor precedem cobertura de arquivos na escolha automática; não representam confirmação semântica integral. Documento parcial mantém apenas prefixo verificável, com barreira antes de numeração ambígua/trecho não interpretado. A amostra do Ollama não é transformada em currículo completo automaticamente nesta entrega.

Esta seção substitui calendário principal e prioridade global rígida de tarefas da proposta histórica abaixo. Roteiro pedagógico guarda ordem/objetivo por disciplina; circuito determinístico alterna disciplinas preservando curso, assunto, posição e tempo restante. IA atua na importação e oferece sugestões com evidências, sem decidir tempo, progresso, XP ou estatísticas. Circuito deve ter versão/volta/posição persistidas, estáveis dentro da volta; ajustes graduais entram preferencialmente na seguinte. Semana e exceção diária limitam execução, sem redistribuir a ordem nem avançar por ausência. Sessão tem objetivo e atividades, que podem atravessar vários Pomodoros. PDF pode substituir vídeo; alternativos não são estudo duplicado obrigatório.

Não há fonte de edital validada no banco. Pesos/exemplos são propostas FocusUp, não oficiais. Fórmulas abaixo são adaptações próprias: a referência oficial Brabo confirma alternância com cronômetro, sem detalhar estes cálculos. Circuito versionado, questões e revisões ainda não estão implementados. Estado por etapa em ROADMAP e auditoria.

## Objetivo
Fila rotativa de disciplinas ponderada, com seleção de tópico e material, orçamento diário, teoria + questões + revisão, ajustes suaves por desempenho. Implementar funções puras TypeScript e testes antes de integrar UI. Valores abaixo são parâmetros propostos, não metodologia oficial do Estratégia nem pesos de edital.

## Cadastro inicial
O caminho principal agora é automático a partir da pasta geral: curso por disciplina e ordem de tarefas são escolhidos pelo sistema, sem formulário obrigatório por matéria/arquivo. Referências explícitas da trilha têm prioridade; se não forem interpretáveis, a ordem dos cursos é uma inferência identificada como tal. O usuário pode corrigir escolhas depois, mas isso não é condição para gerar um roteiro. Calendário de 14 dias respeita disponibilidade, pausas e progresso; estimativas de duração permanecem explícitas.
Disciplinas observadas no Drive: conhecimentos específicos (Direito Previdenciário/Seguridade Social e itens complementares), Português, Raciocínio Lógico-Matemático, Informática, Direito Constitucional, Administrativo, Ética. Confirmar lista e tópicos com edital de referência e trilhas; não inferir que todo curso extra é obrigatório. Peso inicial sugerido editável: Previdenciário 45, Português 15, Administrativo 10, Constitucional 10, RLM 10, Informática 5, Ética 5. Não usar como distribuição oficial; conteúdos complementares precisam ser classificados antes de fechar cobertura.

## Prioridade e ciclo
Para cada disciplina ativa, peso base b > 0. Obter acertos/erros recentes (últimas 50 respostas inéditas quando disponíveis, sem brancos). Se n < 20, multiplicador de dificuldade = 1. Caso contrário a = (acertos+5)/(n+10); multiplicador = clamp(1 + (0.75-a), 0.75, 1.35). Fator de atraso = 1 + min(dias desde último estudo / 14, 0.25), ou 1.25 se nunca estudou. Peso efetivo = b × dificuldade × atraso × prioridade manual (0.5 a 2). Normalizar pesos. Congelar pesos por semana, salvo edição explícita; manter ao menos uma sessão por disciplina por ciclo quando houver tempo. Se semana curta, continuar fila nas semanas seguintes.

Implementar weighted fair scheduling usando déficit persistido: ao criar próximo bloco de foco de q minutos, somar q × fração de cada disciplina ao déficit; escolher maior déficit (desempate por último estudo e ID estável), descontar q da escolhida. Aplicar guarda contra inanição: disciplina sem sessão há mais de 14 dias ganha preferência, desempate por maior atraso. Déficits só são confirmados quando bloco for concluído; sessão parcial desconta minutos efetivos e mantém cursor. Para evitar inconsistência, MVP pode contabilizar créditos somente em conclusão efetiva com q=tempo efetivo e escolha baseada em q planejado. Não acumular créditos por gerar/visualizar plano. Sessões de revisão separadas não alteram déficit de conteúdo. Evitar corrida com transação no commit.

## Escolha de assunto e material
1. Encontrar tópico não concluído com pré-requisitos satisfeitos, ordenado por trilha validada manualmente, depois ordem cadastrada. Se reforço pendente, considerar um bloco de reforço sem bloquear indefinidamente avanço.
2. Selecionar material primário marcado pelo usuário, de preferência curso regular ou introdutório se necessário. Alternativas para revisão, não duplicar por professor.
3. Se duração/posição conhecida, planejar apenas trecho que cabe; caso contrário usar bloco padrão com confirmação manual. Exibir origem, motivo, e opção de trocar. Se nenhum material mapeado, oferecer link manual; não inventar aula.
4. Na conclusão de teoria, sugerir prática no mesmo tópico; não marcar domínio automaticamente.

## Orçamento diário
remaining = max(0, disponibilidadeHoje - tempoDecorridoEmSessõesDoDia incluindo pausas efetivas). Planejar no máximo remaining. Para dia típico de 90 min: 25 teoria + 5 pausa + 20 questões + 5 pausa + 15 revisão + 5 pausa + 15 teoria (75 foco + 15 descanso). Se não houver revisão vencida, realocar para teoria/questões. Reservar até 30% do orçamento para revisões, com possibilidade de bloco único em dias curtos. Para 5–14 min, recomendar revisão rápida ou questões; abaixo de 5 min, sem sessão planejada. Não exigir completar todas as atividades no mesmo dia. Registrar ajustes.

## Revisões (MVP)
Criar primeira revisão no dia seguinte ao primeiro estudo de tópico. Após revisão: se acurácia < 50% ou autoavaliação difícil, próximo dia; 50–69% em 3 dias; 70–84% em 7 dias; >=85% em 14 dias. Sem questões suficientes (menos de 5), usar autoavaliação explícita difícil/razoável/fácil (1/3/7 dias). Após dois bons resultados consecutivos, multiplicar intervalo anterior por 1.5 limitado a 30 dias. Datas locais; um agendamento ativo por tópico. Ordenar vencidas por atraso e prioridade, limitar orçamento. Estes parâmetros serão calibrados; não afirmar retenção medida.

## Testes essenciais
- Orçamento 0, 5, 15, 30, 90; pausas não ultrapassam disponibilidade.
- Pesos iguais, desbalanceados, amostra insuficiente, disciplina nova e ausência de material.
- Plano gerado duas vezes não altera déficit; conclusão repetida não duplica progresso.
- Dia perdido, mudança de fuso, sessão atravessando meia-noite, pausa/retomada após refresh.
- Revisão vencida e concluída duas vezes; questão sem resposta; acertos e erros agregados.
- Manual override não corrompe fila; tópico com alternativa e pré-requisito.

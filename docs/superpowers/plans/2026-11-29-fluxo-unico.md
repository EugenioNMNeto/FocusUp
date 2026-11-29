# Link único → roteiro automático

> Execução inline, TDD e revisão independente final. Usuário esclareceu explicitamente que não quer escolher cursos, ler trilhas por botões separados ou aplicar organização manual. Esta instrução substitui os gates manuais anteriores. Não reabrir brainstorming/solicitar aprovação repetida. Sem commits/deploy/migrações externas.

**Goal:** usuário cola a pasta geral; aplicação encadeia autorização, catalogação, leitura, escolha de cursos, salvamento e calendário/roteiro automaticamente.
**Architecture:** reutilizar scan/documentos/importação existentes. Pedido durável no esquema privado, isolado por auth.uid, com geração/raiz/run/status/lease para retomar após OAuth/recarga. Server Action processa um passo por requisição; RPC autenticada valida geração e aplica a organização/conclusão atomicamente. Coordenador cliente avança sem cliques por etapa e redireciona para `/roteiro`. Sem credenciais no cliente, sem worker externo ou dependência nova.
**Spec:** esclarecimento atual do usuário, GOOGLE_DRIVE, STUDY_ENGINE e stack aprovada.

## Arquivos/interfaces
- `src/domain/drive-automatic.ts`: seleção determinística de um curso por disciplina e família da trilha; referências de professor quando explícitas, cobertura de aulas/formatos e desempate estável. Resultado inclui motivos para inspeção opcional. Coordenador de passos até consentimento/erro/conclusão.
- `src/server/drive/preparation.ts`, `preparation-model.ts`, migração `202611290007_automatic_preparation.sql`: pedido privado por usuário, passos start/scan/analyze/apply/ready, lease e vínculo com conexão/raiz/run; reaproveitar raiz pronta. Estado de autorização tentada impede loop de consentimento. Ler somente documentos autorizados. Defaults de 60 min seg–sex apenas se usuário nunca cadastrou disponibilidade, identificados como proposta inicial editável; descanso já configurado é preservado.
- `src/components/drive-automatic.tsx`, ações/página Drive e rotas OAuth: único formulário de link, progresso por etapa, retomar/erro; retorno OAuth retoma automaticamente a preparação. Controles antigos ficam como ajustes opcionais.
- `src/domain/study-schedule.ts`, `/roteiro/page.tsx`, navegação/proxy/smoke: previsão de 14 dias pelo calendário local, disponibilidade, pausas, duração/progresso e ordem da trilha/ciclo. Sem inventar hora do relógio. Durações desconhecidas usam estimativa explícita do bloco de foco. Sequência de materiais e links reais sempre disponíveis.
- README/ROADMAP/GOOGLE_DRIVE: estado e operação atualizados, sem orientar novo usuário a organizar manualmente.

## Regras
- Único input organizacional obrigatório: pasta. Consentimento Google permanece humano/incontornável; criar pedido antes e retomar ao voltar.
- Estado privado vinculado à conta; ID do pedido deve coincidir em toda ação. Nunca executar pedido de outra conta ou reconstruir após desconexão/troca de raiz sem novo pedido. Tokens OAuth continuam cifrados no armazenamento existente; não há cookie adicional de preparação.
- Não reiniciar catálogo já concluído. Não reaplicar automaticamente após job ready. IDs existentes preservam progresso. Pausa/erro não vira sucesso.
- Curso principal por referência explícita de professor na trilha, depois cobertura de aulas, formatos e desempate estável; nenhuma alegação de professor/metodologia oficial. Extras permanecem disponíveis sem duplicação obrigatória.
- Se a trilha não for interpretável/mapeável, gerar automaticamente sequência inferida pelos cursos com aviso claro; não fingir leitura bem-sucedida ou travar exigindo organização por arquivo.
- Datas são previsão recalculável; não confirmar estudos por visualização. Sem reserva de horários não informados; apenas carga diária em minutos.

## Execução
- [x] Seleção automática/alternativas e sequência de passos sem gates manuais; pedidos entre contas/gerações/pausa testados em PostgreSQL. Calendário, orçamento, descanso, mudança de mês, pausas e estimativas testados.
- [x] Server pipeline + OAuth/resume + UI única; leitura/aplicação encadeadas, sem consentimento em loop, gerações antigas negadas e aplicação transacional.
- [x] Roteiro/calendário e início da próxima sessão; navegação/estados e disponibilidade inicial apenas quando não há cadastro prévio.
- [x] Lint/typecheck/160 testes/build passaram. Revisão independente concluiu correções dos achados; smoke executado após build conforme ROADMAP.

## Rulings e limites
- Cookie não consegue invalidar uma requisição antiga já em andamento. A revisão encontrou risco de restaurar raiz antiga/aplicar em outro run. Substituído por `private.drive_preparations` e RPC `drive_preparation`; start/lease/begin/apply validam o pedido, conexão e run, e a conclusão é atômica com a organização. Requer migração 007; nenhuma migração remota executada.
- Falha OAuth antiga na URL bloqueava novo início; guard só é liberado após receber novo pedido e URL é normalizada em tentativa explícita. Submissões duplicadas bloqueadas; execução concorrente aguarda a lease, sem pedir nova organização.
- Controles manuais opcionais pausam a preparação ativa antes de alterar raiz ou cursos. Token Google nunca entra no coordenador cliente.
- Forecast é previsão de 14 dias recalculada, não conclusão presumida nem reserva de horários exatos. Duração desconhecida usa o bloco de foco, explicitamente estimado.
- Quando a trilha inteira não é interpretável/mapeável, a alternativa automática é a ordem dos cursos, com aviso persistido e visível. Não afirmar reprodução integral da metodologia sem validar os documentos reais.
- Validação real e visual continuam pendentes: projeto precisa de 007 e do consentimento de conteúdo Google (última auditoria ainda sem drive.readonly). Sem automação nativa de navegador disponível. A página deve ficar aberta durante preparação; recarga/retorno retoma estado durável.

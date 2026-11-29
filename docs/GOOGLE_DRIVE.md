# Integração Google Drive

**Decisão vigente:** [SIMPLE_FOCUSUP.md](SIMPLE_FOCUSUP.md). Mapeamento pertence à Biblioteca. Agrupar assunto/aula, escolher curso principal e preservar alternativas. Classificações Ollama atuais e válidas participam da organização; não alegar análise completa pela amostra. Trilha parcialmente interpretada orienta escolha, mas não bloqueia: ordem do curso com aviso. Originais permanecem intactos e leitura já salva é reaproveitada.

## Decisão vigente — 29/11/2026

Preparação web mostra três etapas reais: encontrar materiais, ler orientações e salvar roteiro. Catalogação não apresenta porcentagem porque o total cresce ao descobrir subpastas. Leitura mostra X/Y da família selecionada, percentual só dessa leitura, tarefas extraídas e documentos sem tarefas/pendências. Não equivale a aprendizado ou associação integral. Em espera, informa segundos aguardando a resposta atual, sem prazo inventado; pausa/erro preservam contadores e o mesmo pedido é retomado sem novo envio. A análise Ollama executada no terminal é distinta desse fluxo web por regras/trilhas. Ao concluir a gravação, abre o roteiro.

O catálogo é entrada, não o objetivo final. Após importar, o processador local classifica uma amostra antes de processar a biblioteca. Regras por nomes/caminhos e texto autorizado precedem Ollama. Sugestões guardam ID real, versão do arquivo/modelo/prompt, evidências, confiança declarada e revisão separada. Não tratar nomes iguais como duplicata exata; checksum não é coletado atualmente. Organização principal por professor/curso não pode mudar silenciosamente com uma nova inferência.

Endpoint de amostra acessível ao worker autenticado comum reaproveita OAuth no servidor; não retorna tokens. Leitura transitória de PDF limitada a 10 MiB, até seis páginas/6000 caracteres por arquivo (máximo estrutural 2000 páginas), 15 s; documentos bloqueados/incompatíveis usam somente metadados com aviso. Leitura integral das trilhas mantém os limites anteriores de 100 páginas/500 mil caracteres. Não há OCR, download de vídeos ou busca nas plataformas citadas pelos PDFs.

Parser corrigido para espaçamento tipográfico `T AREFA` e classificação da tarefa pelo resumo anterior a Link:, evitando dicas genéricas do corpo. Tarefas teóricas da trilha preferem PDF quando disponível; vídeo fica como alternativa, sem expandir automaticamente um trecho em toda a playlist. Trilha 00 real apresentou 14 tarefas; isso não valida automaticamente os outros documentos nem o roteiro já salvo. Registros históricos abaixo descrevem etapas anteriores; estado atual na auditoria/roadmap.

## Objetivo confirmado pelo usuário

O usuário informou que a organização manual implementada não resolve o problema original: a pasta geral contém muitos cursos/subpastas e nomes extensos, e ele precisa que o aplicativo organize esse acervo para indicar o que estudar. Entrada esperada: uma única pasta geral. Saída esperada: disciplinas, cursos, aulas e sequência de estudo estruturados automaticamente, usando a Trilha Estratégica como referência quando ela estiver disponível e puder ser interpretada.

A classificação por nomes/caminhos deve preencher a organização automaticamente. Conforme esclarecimento final do usuário, até as escolhas entre cursos devem ser automáticas; revisão é opcional depois de receber o roteiro. Não exigir seleção de professor, leitura por botões separados ou aplicação manual da organização. Distinguir curso regular, introdutório, Passo Estratégico, trilha, revisão, simulado e mentoria; não transformar todas as versões do mesmo conteúdo em estudo obrigatório. Exibir nomes completos e origem das decisões. Uma ordenação por nome/número não pode ser apresentada como sequência extraída da trilha.

**Estado:** organização automática e leitor de trilhas implementados e testados localmente, conforme seção abaixo. Ainda é necessário aplicar a migração 006, reconectar com leitura de documentos e validar os PDFs reais. A autorização anterior `drive.metadata.readonly` continua permitindo catalogar; sozinha não permite ler documentos. A restrição anterior de não ler binários no MVP foi revista especificamente para documentos de orientação, conforme necessidade confirmada; vídeos continuam apenas vinculados na fonte original.

## Fonte observada
Pasta compartilhada: `(E) 2026|1| PRÉ - INSS (Técnico do Seguro Social) + PASSO`, ID `1lAjRqtzbwWqxa1CvYHgUdmFONtDLQOLa`. A listagem anterior confirmou subpastas de cursos regulares, Começando do Zero, Passo Estratégico, Hora da Verdade, simulados e mentorias. Trilha Estratégica Regular ID `1Fxb44eM5GPCEI5deFvf-DNAcgydMPXTt`, com Trilhas 00–22 e instruções. Conteúdo das trilhas e duração dos vídeos não foram integralmente inspecionados; ordem pedagógica precisa de validação. Não presumir que todo vídeo é MP4 nem que a reprodução incorporada é permitida.

## Estratégia
OAuth Google separado da autenticação Supabase, com autorização explícita. Preferir escopo mínimo que permita listar a pasta compartilhada e metadados (validar escopo com documentação Google; `drive.metadata.readonly` para catalogação quando suficiente; acesso a conteúdo exigiria autorização adicional). Não usar conta de serviço sem compartilhamento autorizado. Conector ChatGPT não transfere autorização ao app.

Configurar projeto Google Cloud, ativar Drive API, tela consentimento e usuário de teste se aplicável, cliente OAuth web e callbacks local/produção. Usar state aleatório vinculado à sessão, PKCE se suportado pela biblioteca, validar redirect e sessão. Solicitar acesso offline apenas se necessário. Armazenar refresh token cifrado no servidor, não no localStorage; não sobrescrever token existente com nulo; revogar/desconectar e apagar tokens. Nunca registrar segredos.

## Catalogação
Receber ID/link de pasta, validar formato e acesso. Listar filhos paginados com `q = '<id>' in parents and trashed = false`, recursão limitada e fila de trabalho; campos id,name,mimeType,parents,webViewLink,modifiedTime,videoMediaMetadata(durationMillis),shortcutDetails quando disponível. Tratar shared drives com parâmetros apropriados quando necessário. Deduplicar por ID, proteger contra atalhos cíclicos, limitar concorrência e retentar 429/5xx com backoff. Não atravessar atalhos fora da raiz sem consentimento. Atualizar catálogo por upsert e marcar ausências para revisão, não apagar progresso. Não armazenar vídeos nem acervo binário. A leitura transitória dos documentos de orientação foi acrescentada na etapa 006, por solicitação do usuário.

Classificar inicialmente por caminho/nome com sugestões revisáveis: disciplina, curso, modalidade (base/regular/trilha/revisão/simulado/mentoria), tópico, professor, ordem. Não mapear automaticamente com certeza falsa. Salvar duração quando informada; permitir correção manual. URLs de abertura obtidas da API ou cadastradas pelo usuário; não contornar restrições. Importar um curso primeiro, depois ampliar.

## Fallback obrigatório
Cadastro manual de disciplina, tópico, título, URL, duração opcional e ordem. Permitir colar vários links com revisão manual. Se OAuth falhar, usuário consegue estudar imediatamente. Não exigir sincronização para uso diário.

## Organização automática — migração 006

O fluxo principal de `/drive` agora recebe a pasta geral e agrupa arquivos por disciplina e curso usando nomes/caminhos completos. O nome da raiz não determina a modalidade de todos os filhos. Cursos regulares/introdutórios são candidatos a fonte principal; Passo, revisão, simulados e mentorias ficam separados. Se há mais de um curso principal plausível, pede uma escolha por disciplina, não por arquivo. Nomes desconhecidos ficam nas exceções; nenhuma matéria ou aula é inserida sem evidência no acervo.

PDF textual, Google Docs e TXT de trilhas podem ser lidos com novo consentimento somente leitura (`drive.readonly`, além do escopo de metadados). A aplicação verifica `canDownload`, não segue links de plataformas e não lê vídeos. Limites: 10 MiB, 100 páginas, 500 mil caracteres e 200 tarefas por documento. PDF.js é executado apenas no servidor; não há OCR nem IA paga. Texto integral não é armazenado: persistem instruções limitadas das tarefas e suas referências, isoladas por usuário.

O parser reconhece cabeçalhos TAREFA numerados, disciplina e referências explícitas a aulas, incluindo listas/intervalos; identifica estudo/prática/revisão. A sequência reúne a mesma família de trilhas, inclusive quando cada Trilha 00/01/etc. está em subpasta. Guias explicitamente nomeados como instruções/orientações, sem tarefas, permanecem para consulta. Documento inacessível, sem tarefas reconhecíveis, parcial ou com numeração repetida gera pendência; não equivale a sequência validada.

Correspondências usam apenas aulas do curso escolhido, com prioridade de formato por aula e PDF como alternativa quando há vídeos equivalentes. Prática mantém links de todas as aulas referenciadas. Referências de leitura/PDF exigem documento correspondente. Quando não há associação segura, a tarefa aparece com a instrução original e permite confirmar uma aula/atividade pontualmente. O modo alternativo “ordem dos cursos” explicita que sua sequência é inferida dos nomes, não extraída da trilha.

Aplicar a organização cria disciplinas/tópicos/vínculos em uma transação. IDs são estáveis por usuário, documento/tarefa e arquivo; alterar a posição de uma tarefa não reinicia seu progresso. Reaplicar preserva materiais, tempo/posição/conclusão e tópicos manuais; tópicos automáticos antigos ficam inativos no plano, sem excluir histórico. O planejador prioriza a ordem da trilha e mostra a instrução como justificativa; para antes da primeira tarefa não resolvida. Prática/revisão usa o timer de questões existente, sem inventar resultados ou alegar que a etapa futura de revisões adaptativas foi concluída.

**Habilitação no projeto existente:** aplicar `supabase/migrations/202611280006_drive_organization.sql` após 001–005; adicionar `drive.readonly` aos escopos Google configurados; reiniciar e reconectar pelo FocusUp. Concluir a catalogação, escolher a família da trilha se necessário, clicar em “Ler trilha”, conferir apenas ambiguidades e “Aplicar organização e montar meu plano”. Aumento do catálogo para 50 mil nós/12 níveis; limite atingido permanece parcial e não marca ausências.

**Pendente de validação real:** executar 006 no projeto hospedado, novo consentimento, ler os documentos reais e conferir as primeiras tarefas/material no navegador. Testes locais usam fixtures sintéticas separadas, incluindo PDF textual real de teste, respostas Google controladas e PostgreSQL/RLS; não garantem interpretação de todos os formatos de trilha.

## Testes
Pasta compartilhada acessível/inacessível, paginação, arquivos sem duração, duplicatas, atalhos, revogação, token expirado, erro de quota, sincronização parcial. Verificar acesso real antes de declarar integração pronta. Nenhuma alteração nos arquivos originais.

## Auditoria do catálogo real

Após o usuário concluir a busca da pasta geral, consulta somente leitura confirmou 3274 arquivos disponíveis (2351 vídeos e 923 PDFs), 1177 pastas descobertas, estado ready, fila vazia e ausência de resultado parcial. Todos os arquivos consultados pertenciam ao run atual da raiz informada. Nenhum token, ID de usuário ou credencial foi incluído no relatório; nenhuma alteração foi feita no banco remoto.

A estrutura real usa `Videoaula`, nomes de leis com `/`, professor no título da aula e PDFs chamados apenas `Apostila.pdf`. Foram corrigidas fronteiras de curso/identificação de aula, preservados nomes completos na identificação das trilhas e separados cursos extras de provas/TOP/última jornada. As Trilhas 00–22 e o guia introdutório agora compõem uma família de referência. Restam alternativas legítimas de curso em Constitucional e Previdenciário. 147 arquivos sem disciplina reconhecível ficam nas exceções, sem atribuição inventada.

No momento da auditoria a conexão ainda não tinha `drive.readonly`, não havia documentos analisados e nenhum tópico havia sido aplicado. Portanto a coleta foi confirmada, mas a sequência de instruções reais ainda depende do novo consentimento e da análise no aplicativo. O catálogo já salvo é reutilizado; não é necessário repetir a varredura para obter essa permissão.

## Fluxo de link único — migração 007

O caminho principal usa somente a pasta e o botão **Gerar meu roteiro automaticamente**. Autorização Google, quando necessária, é solicitada no meio do fluxo e o retorno retoma automaticamente. Catálogo pronto é reaproveitado; leitura de documentos, escolha de curso principal, aplicação e abertura de `/roteiro` são encadeadas sem organização manual. Preparação requer a página aberta; quando o usuário retorna, o pedido durável é retomado.

`private.drive_preparations` e RPC autenticada por `auth.uid()` guardam geração, conexão, raiz/run, consentimento e lease. Troca de pasta, pausa ou novo pedido invalidam trabalhadores antigos. Inicialização da raiz e aplicação/conclusão são transacionais. Nenhum token Google ou credencial de backend vai para o coordenador do navegador. Controles antigos ficam em ajustes opcionais e pausam um pedido automático antes de mudar sua organização.

Escolha de cursos considera professor explicitamente citado na trilha, cobertura de aulas, presença de formatos e desempate estável. Escolha da família considera trilhas numeradas e identificação de regular. Alternativas/extras ficam preservados. Quando há falha permanente de interpretação ou correspondência, gerar roteiro inferido do curso com aviso persistido; não chamar esse resultado de reprodução integral da trilha.

O calendário mostra a previsão dos próximos 14 dias, próxima aula e links reais. Usa disponibilidade/progresso atuais e inclui pausas; não inventa horários do relógio. Sem disponibilidade anterior, propõe 60 minutos seg–sex, editáveis; descanso cadastrado não é substituído. Materiais sem duração usam o bloco de foco como estimativa explícita. Nenhuma previsão altera o progresso ou conclui aula.

Aplicar **somente** `202611290007_automatic_preparation.sql` se 001–006 já estiverem presentes. Validação local: 160 testes, lint/typecheck/build, smoke de desenvolvimento/produção incluindo proteção de `/roteiro` e revisão independente. Continua pendente aplicar 007 no projeto e conceder leitura Google para testar os documentos reais e o visual autenticado.

## Implementação local — 28/11/2026

Fluxo disponível em `/drive`, com acesso pela Biblioteca e pelos Ajustes. Setup completo no [README](../README.md#conectar-o-google-drive-localmente). O usuário pediu antecipar esta etapa; questões, revisões e XP seguem pendentes.

- OAuth Web separado do Supabase, escopo `drive.metadata.readonly`, state/PKCE e cookie HttpOnly cifrado vinculado à conta FocusUp. Uma tentativa privada com validade de dez minutos é consumida pelo callback e invalidada na desconexão. Callbacks antigos não podem recriar uma conexão apagada. Logs de requisições/argumentos do Next estão desabilitados para evitar códigos OAuth e dados de formulários em logs de desenvolvimento.
- Tokens AES-256-GCM no esquema `private`, com contexto por usuário/tipo; somente RPC exclusiva da role de backend pode acessá-los. O navegador recebe apenas estado da conexão e metadados necessários à revisão. Não há cópia de binários ou leitura de conteúdo pedagógico.
- Pasta validada no Google e novamente antes de listar cada página. Fila e paginação persistidas, 100 entradas por página, limites de 5.000 nós e 12 níveis. Atalhos são contados e ignorados. Timeout e retentativas limitadas para falhas transitórias; erros preservam cursor e catálogo.
- Lease de 90 segundos e IDs de conexão/sincronização impedem concorrência entre abas e gravações antigas. Apenas uma busca completa marca ausências; limite, quota, falta de acesso ou resposta incompleta não removem materiais. Material ausente fica indisponível sem apagar progresso.
- Importação transacional de até 20 arquivos disponíveis do próprio catálogo. Disciplina e assunto são escolhidos explicitamente; sugestões de títulos vêm apenas dos nomes reais dos arquivos e exigem revisão. Reimportar atualiza o material por ID Drive sem apagar posição/conclusão.
- Desconectar invalida tentativas pendentes, bloqueia trabalho antigo, tenta revogar no Google e apaga os tokens locais. Se a revogação falhar, a interface orienta removê-la nas conexões da Conta Google. Se o servidor cair durante a desconexão, aguarde 90 segundos e tente novamente para concluir somente a limpeza local, sem iniciar outra revogação.

Validação automatizada usa HTTP controlado e PostgreSQL local, sem credenciais reais. **Pendente:** configurar cliente OAuth/chave de backend, aplicar migração 005 no projeto e validar autorização, uma pasta compartilhada e a primeira importação com a conta real. Também falta conferir visual, teclado e mobile. Não declarar acesso real pronto só pelos testes locais.

Referências: [OAuth Web](https://developers.google.com/identity/protocols/oauth2/web-server), [escopos Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [files.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list).

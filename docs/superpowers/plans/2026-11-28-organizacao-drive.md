# Organização automática da pasta geral — plano

> Execução inline com superpowers:executing-plans e test-driven-development. Usuário aprovou expressamente o fluxo corrigido e pediu implementação; não reabrir brainstorming nem solicitar aprovação repetida. Preservar checkout sem HEAD/sem commits.

**Goal:** uma pasta geral produz disciplinas, cursos e aulas automaticamente; documentos reais da Trilha Estratégica fornecem tarefas e sequência, com decisões ambíguas visíveis.
**Architecture:** classificador determinístico puro de nomes/caminhos, parser de tarefas com evidência e correspondência conservadora de aula/disciplina. PDF.js somente servidor lê PDF textual, Google Docs exportado como texto e TXT. Documentos analisados persistem por usuário; importação atômica com fonte do catálogo e metadados de proveniência no source_ref do tópico; planejador respeita sequência da trilha e tarefas não resolvidas.
**Tech Stack:** stack atual; pdfjs-dist como única dependência nova necessária à extração de texto PDF. Sem IA paga, OCR ou backend adicional.
**Spec:** docs/GOOGLE_DRIVE.md (objetivo confirmado), STUDY_ENGINE/PRD/BUSINESS_RULES e esclarecimentos explícitos do usuário.

## Arquivos e interfaces
- `src/domain/drive-organization.ts`: classifyCatalog(files), parseTrail(text), organizeCatalog(files,documents,choices), tipos de cursos, documentos, tarefas e itens automáticos. Identificação por evidência real; não criar aulas/conteúdo.
- `src/server/drive/documents.ts`: extração limitada e análise de documento próprio do catálogo, fetch autenticado somente Google, canDownload, timeout/tamanho/páginas limitados.
- `src/server/drive/organization.ts`: leitura RLS paginada, proposta automática, UUIDs estáveis por usuário e aplicação via RPC. Servidor recompõe proposta, não aceita classificação arbitrária do navegador.
- `src/server/drive/{crypto,google,service}.ts`: OAuth solicita também drive.readonly; conexões antigas continuam listando mas precisam reconectar para ler documentos. DTO público somente indicador de escopo, sem tokens.
- `supabase/migrations/202611280006_drive_organization.sql`: documentos analisados com RLS; gateway de gravação backend com CAS de conexão/run; importador autenticado atômico, idempotente e preservando progresso/cadastros manuais.
- `src/components/drive-organization.tsx`, ações/página Drive: escolha única de curso por disciplina quando ambíguo; nomes completos; análise retomável de documentos; aplicar organização com um envio, sem formulário por arquivo.
- `src/domain/study-engine.ts`, `src/server/{study-data,planner}.ts`: proveniência source_ref e prioridade das tarefas mapeadas; barreira para instrução de trilha não resolvida, sem afirmar sequência oficial por ordenação natural.
- Tests e docs/README/ROADMAP: segurança/regressões, setup de novo escopo e migração manual.

## Restrições
- Apenas leitura Google; sem download de vídeos, sem scraping ou contornar restrições.
- Ler somente documentos candidatos à trilha da raiz escolhida; Google nega acesso → informar erro, sem marcar como lido.
- PDF/TXT/Google Docs, até 10 MiB, 100 páginas/500 mil caracteres e 200 tarefas por documento. Sem OCR; documentos incompatíveis ficam pendentes.
- Classificar disciplina por pasta mais específica, ignorando nome da pasta geral para não espalhar +PASSO/INSS sobre todos os cursos. Extras separados, ordem natural apenas como inferência explicitada.
- Persistência e RPC filtradas por auth.uid(); backend só com usuário autenticado e CAS. Source URLs vêm do catálogo, nunca de links arbitrários presentes no PDF.
- Sem migração externa/deploy automático; usuário aplica 006. Progresso e tópicos manuais preservados; reaplicar retoma mesmos IDs.

## Tarefas
- [x] 1. Testes red→green de classificação: nomes longos, acentos/aliases, vários cursos, PDFs/vídeos, desconhecidos e ordem natural. Parser de tarefas: referências reais, aulas numéricas, atividades, ambiguidade e barreira.
- [x] 2. OAuth/leitura de documentos: HTTP controlado para permissão/limite/reconexão, extração PDF real de fixture local, sem logs de texto/token. Testes SQL red→green de persistência/CAS/RLS/importação/reaplicação.
- [x] 3. Fluxo completo UI e planejador: análise incremental, escolhas por disciplina, aplicação automática e tarefas com evidência/pendências. Ordem da trilha, atividade de prática após vídeo concluído e compatibilidade com cadastros manuais testadas.
- [x] 4. Lint/typecheck/134 testes/build/smoke HTTP de desenvolvimento e produção passaram; revisão independente concluída sem bloqueadores remanescentes. Migração remota, consentimento e leitura de documentos reais continuam manuais/pendentes.

## Review focus
- Pasta raiz contém INSS/+PASSO mas filhos regulares não podem virar revisão por isso.
- Aulas iguais em cursos/professores diferentes não podem ser cruzadas silenciosamente.
- PDF cita várias aulas ou não possui texto: não inventar correspondência nem declarar trilha completa.
- Dois usuários, troca de pasta/desconexão e reaplicação não podem vazar dados, ressuscitar conexão ou apagar progresso.
- Tarefa sem aula mapeada deve ser exibida como pendência e impedir alegação de sequência verificada além dela.

## Registro de decisões
- Auditoria real somente leitura solicitada pelo usuário: 3274 arquivos (2351 vídeos/923 PDFs), 1177 pastas, sync ready, fila vazia, partial=false e todos os arquivos do run atual. Único titular encontrado na raiz informada; diagnóstico local não imprime IDs de usuário/tokens. Nenhum documento analisado, nenhum tópico aplicado e grant ainda apenas de metadados. Classificação revelou Videoaula como curso, nomes de aula com barra/Prof confundindo fronteira e orientação/monitoria misturadas com família da trilha. Corrigir `src/domain/drive-organization.ts` + testes antes de considerar organização pronta; não alterar banco remoto ou reiniciar scan.
- Correções da auditoria concluídas com testes que falharam antes e passaram depois. Snapshot local ignorado pelo Git contém somente metadados da raiz, sem titular/tokens; reprodução confirmou uma família com 24 documentos (23 trilhas/guia), duas escolhas legítimas de curso e 147 exceções. Lint/typecheck/147 testes/build/smoke local passaram. Verificação pedagógica real continua bloqueada pelo consentimento de conteúdo ainda ausente; nenhum documento foi baixado nem analisado sem esse escopo.
- Acompanhamento: usuário informou pasta geral mas não consegue reconhecer o estado da importação. Leitura do componente confirmou ausência de status persistente de conclusão/espera (a mensagem existia apenas durante o clique). CUA indisponível; solicitada linha de contadores/erro, sem assumir estado remoto. Ajustar apenas feedback em `src/components/drive-controls.tsx`, com regra pura `src/domain/drive-status.ts` e teste de não declarar conclusão enquanto houver etapas pendentes. Sem iniciar/mutar catalogação remotamente nesta verificação.
- Encontrada também retenção de estado antigo no botão Atualizar: o cliente inicializava useState(initial), mas sua key não mudava quando novas contagens/status chegavam na mesma sincronização. Key agora inclui o snapshot público de progresso/status para remontar com dados atualizados; nenhuma mudança no cursor ou nos arquivos remotos.
- Acompanhamento de 0 arquivos/505 pastas: leitura em largura pode visitar apenas pastas no início. Identificado corte silencioso a cada 100 passos no controlador, incompatível com a pasta geral. Extrair controlador testável em `src/domain/drive-sync.ts`: continuar serialmente até concluir/parar/erro/mudança, com guarda extrema de 50000 requisições por execução. Teste deve chegar a arquivos após o passo 100. Expor pastas concluídas/caminho atual no DTO público, sem tokens nem percentual inventado. Migrações/cursor existentes preservados; não iniciar busca remota automaticamente durante diagnóstico.
- Investigação seguinte: usuário continua sem arquivos. Consulta Google confirmada sem filtro mimeType; scanner atual visita em largura, potencialmente centenas de diretórios intermediários antes de uma aula. Ajustar `advanceScan` em `src/domain/drive.ts` para priorizar a pasta pendente mais profunda após concluir cada pasta, preservando primeiro o nextPageToken da pasta corrente e reaproveitando fila antiga. Testes em `tests/drive.test.ts`: árvore larga chega a arquivo em três passos; paginação corrente não é perdida; nenhuma mudança nos limites, RLS, geração ou marcação de ausências. Contagem/caminho atuais solicitados ao usuário para validar o caso real; não afirmar resultado real sem confirmação.
- A nova leitura de documentos substitui especificamente a restrição anterior de catálogo apenas de metadados, conforme necessidade confirmada. A permissão continua somente leitura e requer consentimento Google no aplicativo.
- Classificação local determinística e vínculos verificáveis, sem serviço de IA. Caso o formato real não seja interpretável, mostrar o documento/pendência em vez de fingir compreensão.
- Ruling: ampliar de 5 mil para 50 mil nós mantendo 12 níveis — suportar a pasta geral solicitada, sem obrigar divisão por curso. Paginação/cursor persistidos, limites ainda geram status parcial sem aplicar ausências.
- Ruling: confirmações pontuais em taskFiles/taskKinds resolvem exceções sem exigir cadastro de cada arquivo; servidor recompõe e valida os IDs contra cursos selecionados do próprio catálogo.
- Revisão independente encontrou listas de aulas incompletas, aula confundida com curso, IDs dependentes da posição e recursos de prática/formatos mistos descartados. Cada cenário ganhou teste que falhou antes da correção e passou depois. Nova revisão confirmou encerramento dos achados.
- Ordem por tarefa usa stride 100000, para não intercalar partes de tarefas extensas com a tarefa seguinte. Teste com 101 partes confirmou a regressão e a correção.
- Não houve deploy/migração remota, nem acesso a tokens ou texto real dos materiais nos logs. Verificação visual/teclado/mobile e correspondência das trilhas reais dependem de 006 e novo consentimento no aplicativo.

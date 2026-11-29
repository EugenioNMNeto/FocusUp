# Prévia local — plano

**Objetivo:** permitir visualizar o painel existente sem configurar Supabase, conforme pedido para ver o aplicativo localmente.

**Decisão:** rota `/preview` exclusiva de `next dev`, identificada como prévia sem conta/persistência. Reutilizar layout e conteúdo vazio existentes. As páginas privadas continuam exigindo autenticação. Nenhum dado de aula, perfil, métrica ou progresso fictício será criado.

**Arquivos afetados:** extrair layout para `src/components/workspace-shell.tsx` e conteúdo do painel para `src/components/dashboard-content.tsx`; adaptar os consumidores originais sem mudar sua autorização. Adicionar `src/app/preview/page.tsx`, link no login em desenvolvimento, variação de navegação em `app-nav.tsx` e bloqueio de produção no proxy. Atualizar smoke, README e ROADMAP.

- [x] Smoke antes da implementação: `/preview` em desenvolvimento deve responder 200 e indicar ausência de persistência; observada falha 404 antes de implementar.
- [x] Extrair os componentes existentes, adicionar rota e link local, sem autenticação falsa.
- [x] Bloquear rota em produção e verificar 404 via smoke no build.
- [x] Rodar lint/typecheck/test/build e smoke de desenvolvimento e produção. Manter servidor de desenvolvimento disponível para o usuário.

Esta é uma correção de acesso à visualização da primeira etapa, não avanço nas funcionalidades posteriores do roadmap. Decisões de produto e visual já documentadas permanecem válidas. Login/persistência reais seguem dependentes de Supabase.

Ajuste solicitado após configurar o acesso: remover somente o botão e a legenda de prévia da tela de login, incluindo imports sem uso. Arquivos afetados: `src/app/(auth)/login/page.tsx`, README e registro do roadmap. A rota local de prévia permanece disponível pelo endereço direto durante desenvolvimento.

Verificação: lint, typecheck, 16 testes e build passaram. Smoke de desenvolvimento confirmou prévia 200 sem afirmação de conta conectada; smoke de produção na porta 3001 confirmou prévia 404. Ambos confirmaram que `/dashboard` e `/configuracoes` seguem redirecionando usuários anônimos ao login. Servidor de desenvolvimento já existente na porta 3000 preservado. Ajuste do smoke: o redirect público da raiz pode vir como meta refresh em next dev; as rotas privadas continuam exigindo HTTP 307.

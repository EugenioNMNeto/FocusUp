# Instruções de implementação — FocusUp

- Leia README e docs/PRD.md, STUDY_ENGINE.md, DATABASE.md, GOOGLE_DRIVE.md, ARCHITECTURE.md, BUSINESS_RULES.md, DESIGN_SYSTEM.md, GAMIFICATION.md, ROADMAP.md.
- Implemente apenas uma etapa vertical do roadmap por vez. Antes de editar, examine o repositório, registre plano e arquivos afetados. Não recrie módulos existentes.
- Stack aprovada: Next.js App Router, TypeScript estrito, Tailwind, shadcn/ui, Supabase PostgreSQL/Auth, Vercel, Google Drive API. Não adicionar backend Python, IA paga ou dependências sem necessidade.
- Nunca exponha tokens, service role, segredos OAuth ou dados pessoais ao navegador/logs. RLS e isolamento por usuário obrigatórios. Use migrações versionadas, validação no servidor e testes de regras puras.
- Não invente dados de aulas, edital, pesos oficiais, gabaritos ou conteúdo das trilhas. Dados de demonstração só em seed separado e claramente sinalizado. Não copie ou redistribua conteúdo protegido.
- Não use scraping de plataformas, contorno de permissões ou download indevido. Google Drive somente leitura; links manuais como fallback.
- Entregue fluxos completos e acessíveis, sem botões fictícios. Trate estados vazio, carregando, erro e reconexão.
- Não considere uma fase pronta sem executar lint, typecheck, testes relevantes e build; declare falhas e passos manuais. Não execute deploy, mudanças externas ou ações destrutivas sem autorização.
- Atualize ROADMAP com status real. Preserve decisões aprovadas; alterações significativas exigem registro e justificativa.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

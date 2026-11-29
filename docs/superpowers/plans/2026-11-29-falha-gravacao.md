# Diagnóstico da gravação do roteiro

Leitura concluída (24 documentos); aplicação transacional retornou erro genérico. Não reiniciar importação nem alterar dados remotos durante o diagnóstico.

1. Reproduzir a proposta real em PostgreSQL local, com proprietário sintético e catálogo autorizado já consultado, sem imprimir conteúdo dos documentos.
2. Identificar constraint/SQLSTATE antes de corrigir. Arquivos previstos: organização/preparação, testes SQL/domínio e migração corretiva somente se necessária.
3. Preservar análises e progresso, tornar o erro seguro e acionável, executar lint/typecheck/testes/build; atualizar documentação com resultado real.

## Diagnóstico realizado

- Consulta remota somente leitura confirmou 24 documentos, 321 tarefas e roteiro antigo sem referência de ordem da trilha. Nenhum dado remoto foi alterado.
- Proposta real reproduzida em PostgreSQL local com proprietário sintético: 283 etapas, 7.284 vínculos, aplicação aceita em aproximadamente 6,3 s. Isso não reproduz estado anterior, limites ou configuração do Supabase remoto; timeout é hipótese, não causa confirmada.
- A camada de preparação descartava SQLSTATE e substituía toda falha de apply por instrução genérica sobre chave/migração. Agora mostra somente código seguro e motivo correspondente; mensagens/detalhes/payloads do banco nunca são enviados ao navegador. Conflito de geração e lease mantêm tratamento anterior.
- Próximo diagnóstico exige uma tentativa autenticada pelo botão Continuar no mesmo pedido para obter o código real. Não recomendar DDL ou troca de chave sem essa evidência. Nenhuma migração criada para uma hipótese.
- Teste novo falhou antes da implementação. Depois: 205 testes, lint, typecheck e build passaram. Gravação autenticada remota ainda não confirmada.

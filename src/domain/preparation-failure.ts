/** Return only safe SQLSTATE diagnostics; never reflect database message/details. */
export function preparationSaveFailure(code: string | undefined): string {
  const safeCode = code && /^(?:[0-9A-Z]{5}|PGRST\d{3})$/.test(code) ? code : null;
  const reason = code === "57014" ? "O banco interrompeu a gravação por tempo limite."
    : code === "23514" || code === "22001" ? "O banco recusou a validação de um item do roteiro."
    : code === "23505" ? "O banco encontrou um conflito entre registros do roteiro."
    : code === "42501" ? "O banco recusou a permissão para gravar um item do roteiro."
    : code === "42P01" || code === "42883" || code === "PGRST202" ? "Uma tabela ou função de gravação está ausente; confira as migrações do projeto."
    : "O banco não confirmou a gravação do roteiro.";
  return `${reason} Código: ${safeCode ?? "indisponível"}. A leitura salva permanece disponível. Continue o mesmo pedido para tentar novamente; se falhar, informe este código. O roteiro anterior e seu progresso foram preservados.`;
}

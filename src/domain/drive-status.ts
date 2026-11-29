export function describeDriveSync(status: string, running: boolean): { title: string; detail: string } {
  if (status === "ready") return { title: "Catalogação concluída", detail: "Confira a seção Organização automática abaixo para separar os cursos, ler a trilha e montar seu plano. Catalogar os arquivos ainda não os adiciona ao plano." };
  if (status === "needs_reconnect") return { title: "Acesso Google precisa de autorização", detail: "Reconecte sua conta Google para continuar. O catálogo já recebido foi preservado." };
  if (status === "disconnecting") return { title: "Desconexão em andamento", detail: "Aguarde a operação de desconexão antes de iniciar outra catalogação." };
  if (status === "partial") return { title: "Catálogo parcial", detail: "A busca atingiu um limite ou foi informada como incompleta pelo Google. Ainda não é uma catalogação completa da pasta geral." };
  if (status === "error") return { title: "Catalogação interrompida", detail: "Os arquivos já recebidos estão salvos. Confira o erro abaixo e clique em Iniciar / retomar catalogação quando puder continuar." };
  if (running) return { title: "Lendo arquivos e subpastas do Drive", detail: "Mantenha esta página aberta. Os contadores são atualizados a cada página confirmada; a quantidade total ainda está sendo descoberta." };
  return { title: "Pasta confirmada · catalogação pendente", detail: "O link foi aceito. Clique em Iniciar / retomar catalogação para ler os arquivos. Confirmar a pasta sozinho não inicia a busca; se você já começou, retome do ponto salvo." };
}

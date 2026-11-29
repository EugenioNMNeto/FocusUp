import Link from "next/link";
import type { DriveOverview } from "@/server/drive/service";
import { Button } from "./ui/button";
import { DriveDisconnect, DriveFolderForm, DriveSyncControls } from "./drive-controls";

export function DriveConnection({ overview }: { overview: DriveOverview }) {
  const connection = overview.connection;
  if (!overview.configured) return <section className="mt-8 space-y-4 rounded-2xl border border-border bg-card p-6" aria-labelledby="drive-setup-title">
    <h2 id="drive-setup-title" className="text-xl font-semibold">Prepare a autorização Google</h2>
    <p className="leading-relaxed text-muted-foreground">O aplicativo precisa de um cliente OAuth próprio. Entrar na conta Google pelo navegador ou pelo ChatGPT não autoriza automaticamente o FocusUp.</p>
    <ol className="list-inside list-decimal space-y-3 leading-relaxed">
      <li>No Google Cloud, ative a Google Drive API e crie um cliente OAuth do tipo Aplicativo da Web.</li>
      <li>Cadastre o retorno local: <code className="break-all text-sm">http://localhost:3000/api/drive/callback</code>.</li>
      <li>Preencha <code>GOOGLE_CLIENT_ID</code> e <code>GOOGLE_CLIENT_SECRET</code> no arquivo <code>.env.local</code>. Adicione sua conta como usuário de teste no consentimento Google.</li>
      <li>Preencha <code>SUPABASE_SERVICE_ROLE_KEY</code> com a chave exclusiva do servidor (secret key ou service_role). Configure também <code>TOKEN_ENCRYPTION_KEY</code>, <code>APP_URL</code> e o retorno conforme o README.</li>
      <li>Aplique a migração 005 do Drive no Supabase e reinicie o aplicativo. Não envie esses segredos no chat.</li>
    </ol>
    <div className="flex flex-wrap gap-3"><Button asChild variant="outline"><a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noopener noreferrer">Abrir Google Cloud (nova aba)</a></Button><Button asChild variant="ghost"><a href="/drive">Conferir configuração novamente</a></Button></div>
    <p className="text-sm text-muted-foreground">O passo a passo completo está no README. Os links manuais continuam disponíveis na Biblioteca.</p>
  </section>;
  if (!overview.databaseReady) return <section role="alert" className="mt-8 rounded-2xl border border-border bg-card p-6"><h2 className="text-xl font-semibold">Confira a configuração do banco</h2><p className="my-4 leading-relaxed text-muted-foreground">{overview.error}</p><Button asChild variant="outline"><a href="/drive">Tentar novamente</a></Button></section>;
  return <section className="mt-8 space-y-6 rounded-2xl border border-border bg-card p-6" aria-labelledby="drive-connect-title">
    <div><h2 id="drive-connect-title" className="text-xl font-semibold">{connection?.status === "disconnecting" ? "Desconexão pendente" : connection ? "Google Drive autorizado" : "Conectar sua conta Google"}</h2><p className="mt-3 leading-relaxed text-muted-foreground">O Google pedirá acesso somente leitura para listar arquivos e ler os documentos da trilha. O FocusUp percorre a pasta escolhida, sem baixar vídeos ou alterar arquivos originais.</p></div>
    {connection?.status !== "disconnecting" && <form method="post" action="/api/drive/connect"><Button type="submit" variant={connection ? "outline" : "default"}>{connection ? "Reconectar ou trocar conta Google" : "Autorizar Google Drive"}</Button></form>}
    {connection?.status === "needs_reconnect" && <p role="alert" className="text-sm text-muted-foreground">O acesso expirou ou foi revogado. Reconecte a conta para retomar o catálogo salvo.</p>}
    {connection?.status === "disconnecting" && <p role="status" className="text-sm text-muted-foreground">Aguarde a operação em andamento. Se ela foi interrompida, após 90 segundos tente desconectar novamente para concluir a limpeza local.</p>}
    {connection && connection.status !== "needs_reconnect" && connection.status !== "disconnecting" && <>
      <div className="border-t border-border pt-6"><h3 className="mb-5 text-lg font-semibold">Pasta geral do seu acervo</h3><DriveFolderForm rootId={connection.rootId} /></div>
      {connection.rootName && <div className="border-t border-border pt-6"><h3 className="mb-4 break-words text-lg font-semibold">Pasta: {connection.rootName}</h3><DriveSyncControls key={JSON.stringify([connection.id, connection.runId, connection.status, connection.seen, connection.pendingFolders, connection.skippedShortcuts, connection.error])} initial={connection} /></div>}
    </>}
    {connection && <details className="border-t border-border pt-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Desconectar e apagar autorização do FocusUp</summary><div className="mt-4"><DriveDisconnect /></div></details>}
    <Link href="/biblioteca" className="inline-flex min-h-11 items-center text-sm text-primary underline">Voltar à Biblioteca</Link>
  </section>;
}

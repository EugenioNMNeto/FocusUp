"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { startDriveScan, synchronizeDrive, disconnectGoogleDrive } from "@/app/(app)/drive/actions";
import type { PublicDriveConnection } from "@/server/drive/service";
import { Field, SaveButton, useFields } from "./setup-fields";
import { Button } from "./ui/button";
import { describeDriveSync } from "@/domain/drive-status";
import { continueDriveScan } from "@/domain/drive-sync";

export function DriveFolderForm({ rootId }: { rootId: string | null }) {
  const [state, action, pending] = useActionState(startDriveScan, {});
  const f = useFields({ folder: rootId ?? "" });
  return <form action={action} aria-busy={pending} className="space-y-4">
    <Field label="Link ou ID da pasta geral dos materiais" required maxLength={4096} disabled={pending} {...f.input("folder")} />
    <p className="text-sm leading-relaxed text-muted-foreground">Use a pasta geral do pacote: as subpastas serão percorridas para identificar matérias, cursos e trilhas. O acesso será conferido com a conta Google que você autorizou. Atalhos não são percorridos nesta versão; use o link da pasta original.</p>
    <SaveButton state={state} pending={pending} label="Confirmar pasta para catalogação" />
  </form>;
}
export function DriveDisconnect() {
  const [state, action, pending] = useActionState(disconnectGoogleDrive, {});
  return <form action={action} className="space-y-3" onSubmit={(event) => { if (!window.confirm("Desconectar o Google Drive e apagar os tokens do FocusUp? Seus materiais e progresso serão preservados.")) event.preventDefault(); }}>
    <SaveButton state={state} pending={pending} label="Desconectar Google Drive" />
  </form>;
}
export function DriveSyncControls({ initial }: { initial: PublicDriveConnection }) {
  const router = useRouter();
  const [connection, setConnection] = useState(initial);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const stop = useRef(false);
  const busy = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);
  async function synchronize() {
    if (busy.current || !connection.runId) return;
    busy.current = true; stop.current = false; setRunning(true); setMessage("");
    const expectedId = connection.id, expectedRun = connection.runId;
    try {
      const result = await continueDriveScan({ connectionId: expectedId, runId: expectedRun, shouldStop: () => stop.current,
        step: () => synchronizeDrive(expectedId, expectedRun), onProgress: setConnection });
      if (result.kind === "error") setMessage(result.message ?? "A catalogação foi interrompida. Confira o erro e retome.");
      else if (result.kind === "changed") setMessage("A conexão ou pasta mudou. Recarregue a página para continuar.");
      else if (result.kind === "paused") setMessage("Catalogação pausada. O progresso foi salvo; você pode retomar deste ponto.");
      else if (result.kind === "limit") setMessage("O limite desta execução foi atingido. O progresso está salvo; clique em retomar para continuar.");
      else setMessage(result.status === "ready" ? "Catalogação concluída. Continue na seção Organização automática abaixo para ler a trilha e montar seu plano." : "Catálogo parcial preservado. Confira o estado e os limites antes de continuar.");
    } catch { setMessage("A resposta não chegou. O progresso confirmado está salvo; tente retomar quando a conexão voltar."); }
    finally { busy.current = false; setRunning(false); router.refresh(); }
  }
  const resumable = !!connection.runId && connection.pendingFolders > 0 && ["syncing", "error"].includes(connection.status);
  const status = describeDriveSync(connection.status, running);
  return <div className="space-y-4" aria-busy={running}>
    <div role="status" aria-live="polite" className="space-y-3 rounded-xl bg-muted p-4"><h4 className="font-semibold">{status.title}</h4><p className="text-sm leading-relaxed">{status.detail}</p><p className="text-sm leading-relaxed text-muted-foreground">{connection.seen} arquivos encontrados · {connection.pendingFolders} pastas pendentes · {connection.skippedShortcuts} atalhos ignorados.</p>{connection.completedFolders !== null && <p className="text-sm">{connection.completedFolders} pastas já percorridas.</p>}{running && connection.currentPath && <p className="break-words text-sm text-muted-foreground">Lendo: {connection.currentPath}</p>}{connection.seen === 0 && connection.pendingFolders > 0 && <p className="text-sm">A busca ainda está percorrendo a estrutura de pastas. Os arquivos serão contabilizados conforme forem encontrados nas subpastas.</p>}{connection.status === "ready" && connection.seen === 0 && <p className="text-sm">Nenhum arquivo elegível foi encontrado. Confira se a pasta contém arquivos originais acessíveis, em vez de apenas atalhos.</p>}</div>
    {connection.status === "partial" && <p role="status" className="rounded-xl bg-muted p-4 text-sm">A catalogação atingiu um limite ou o Google informou busca incompleta. Os arquivos recebidos podem ser revisados; ausências não foram aplicadas. Para ampliar, escolha uma subpasta menor.</p>}
    {connection.error && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">{connection.error}</p>}
    {message && <p role="status" className="rounded-xl bg-muted p-4 text-sm">{message}</p>}
    {resumable && <div className="flex flex-wrap gap-3"><Button disabled={running} onClick={() => { void synchronize(); }}>{running ? "Catalogando metadados…" : "Iniciar / retomar catalogação"}</Button>{running && <Button variant="outline" onClick={() => { stop.current = true; setMessage("Parando após confirmar a página atual. Você poderá retomar do ponto salvo."); }}>Parar após esta página</Button>}</div>}
    {!running && <Button variant="ghost" onClick={() => router.refresh()}>Atualizar estado e catálogo</Button>}
  </div>;
}

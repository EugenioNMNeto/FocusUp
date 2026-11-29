"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startAutomaticPreparation, advanceAutomaticPreparation, readAutomaticPreparationProgress, setAutomaticPreparationStatus } from "@/app/(app)/drive/actions";
import type { getPreparationView, PreparationProgress } from "@/server/drive/preparation";
import { Button } from "./ui/button";
import { readingPercent, mergePreparationProgress } from "@/domain/preparation-progress";
type Job = NonNullable<Awaited<ReturnType<typeof getPreparationView>>>;
export function DriveAutomatic({ initial, rootId, disabled, oauthFailed }: { initial: Job | null; rootId: string | null; disabled: boolean; oauthFailed: boolean }) {
  const router = useRouter();
  const [job, setJob] = useState(initial), [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [clock, setClock] = useState(0), [requestStarted, setRequestStarted] = useState(0);
  const [authorizationBlocked, setAuthorizationBlocked] = useState(oauthFailed);
  const [progress, setProgress] = useState<PreparationProgress | null>(oauthFailed ? { stage: "consent", message: "A autorização não foi concluída. Autorize a leitura no Google para continuar automaticamente." } : null);
  const authForm = useRef<HTMLFormElement>(null), busy = useRef(false), stop = useRef(false), alive = useRef(true);
  const starting = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop.current = true; }; }, []);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const run = useCallback(async (id: string) => {
    if (busy.current) return;
    busy.current = true; stop.current = false; setRunning(true);
    try {
      setRequestStarted(Date.now()); setClock(Date.now());
      const snapshot = await readAutomaticPreparationProgress(id);
      if (!alive.current) return;
      setRequestStarted(0); setProgress((current) => mergePreparationProgress<PreparationProgress>(current, snapshot, stop.current));
      if (snapshot.stage === "ready") { setJob((current) => current ? { ...current, status: "ready" } : current); router.replace("/biblioteca"); return; }
      if (stop.current || ["error", "paused"].includes(snapshot.stage)) return;
      if (snapshot.stage === "consent") { if (snapshot.autoConsent) authForm.current?.requestSubmit(); return; }
      for (let step = 0; step < 100000 && !stop.current; step++) {
        setRequestStarted(Date.now()); setClock(Date.now());
        const next = await advanceAutomaticPreparation(id);
        if (!alive.current) return;
        setRequestStarted(0);
        setProgress((current) => mergePreparationProgress(current, next, stop.current));
        const retryDelay = next.retryAfterMs ?? 0;
        if (retryDelay) await new Promise((resolve) => setTimeout(resolve, Math.min(5000, retryDelay)));
        if (next.stage === "consent") { if (next.autoConsent) authForm.current?.requestSubmit(); break; }
        if (next.stage === "ready") { setJob((current) => current ? { ...current, status: "ready" } : current); router.replace("/biblioteca"); break; }
        if (["error", "paused"].includes(next.stage)) break;
      }
    } catch { if (alive.current) setProgress((current) => mergePreparationProgress<PreparationProgress>(current, { stage: "error", message: "A conexão foi interrompida. O progresso confirmado está salvo; clique em continuar." }, stop.current)); }
    finally { busy.current = false; if (alive.current) { setRunning(false); setRequestStarted(0); } }
  }, [router]);
  useEffect(() => {
    if (!job || job.status !== "active" || authorizationBlocked) return;
    const timer = setTimeout(() => { void run(job.id); }, 0);
    return () => { clearTimeout(timer); stop.current = true; };
  }, [job?.id, job?.status, authorizationBlocked, run, job]);
  useEffect(() => {
    if (job?.status !== "paused") return;
    let current = true;
    void readAutomaticPreparationProgress(job.id).then((result) => { if (current) setProgress((previous) => mergePreparationProgress<PreparationProgress>(previous, result, true)); }).catch(() => {});
    return () => { current = false; };
  }, [job?.id, job?.status]);
  async function start(form: FormData) {
    if (starting.current) return;
    starting.current = true; setSubmitting(true);
    setProgress({ stage: "catalog", message: "Recebendo sua pasta…" });
    try {
      const result = await startAutomaticPreparation(form);
      if (result.error) setProgress({ stage: "error", message: result.error });
      else if (result.job) { setJob(result.job); setAuthorizationBlocked(false); if (oauthFailed) router.replace("/drive"); }
    } catch { setProgress({ stage: "error", message: "Não foi possível receber a pasta. Confira a conexão e tente novamente." }); }
    finally { starting.current = false; setSubmitting(false); }
  }
  async function change(paused: boolean) {
    if (!job) return;
    if (paused) stop.current = true;
    const result = await setAutomaticPreparationStatus(job.id, paused ? "paused" : "active");
    if (result.error) { setProgress((current) => ({ ...current, stage: "error", message: result.error })); return; }
    setJob({ ...job, status: paused ? "paused" : "active" });
    if (paused) setProgress((current) => ({ ...current, stage: "paused", message: "A preparação vai parar após o passo atual. Você poderá continuar do ponto salvo." }));
    else { setAuthorizationBlocked(false); setProgress((current) => current ? { ...current, stage: "waiting", message: "Retomando o pedido e atualizando os contadores…" } : null); if (oauthFailed) router.replace("/drive"); }
  }
  const done = progress?.stage === "ready" || (job?.status === "ready" && !submitting && !progress);
  const percent = readingPercent(progress?.documentsCompleted ?? 0, progress?.documentsTotal ?? 0);
  const phase = done || progress?.stage === "applying" || progress?.documentsTotal === 0 || percent === 100 ? 3 : progress?.documentsTotal !== undefined ? 2 : 1;
  const phaseStatus = progress?.stage === "error" ? "Interrompido" : job?.status === "paused" || progress?.stage === "paused" ? "Pausado" : progress?.stage === "consent" ? "Aguardando autorização" : running ? "Em andamento" : "Aguardando";
  const requestSeconds = requestStarted ? Math.floor(Math.max(0, clock - requestStarted) / 1000) : 0;
  return <section className="mt-7 space-y-5 rounded-2xl border border-primary/25 bg-card p-6" aria-labelledby="automatic-setup-title">
    <h2 id="automatic-setup-title" className="text-2xl font-semibold">Cole a pasta. Receba seu roteiro.</h2>
    <p className="leading-relaxed text-muted-foreground">O FocusUp encontra seus materiais, lê as orientações da trilha e salva as próximas tarefas por matéria. Depois você informa seu tempo disponível e começa a estudar, sem aulas presas a datas.</p>
    <form action={start} className="space-y-4"><label htmlFor="automatic-folder" className="block text-sm font-semibold">Link da pasta geral do Google Drive</label><input id="automatic-folder" name="folder" required maxLength={4096} defaultValue={rootId ? `https://drive.google.com/drive/folders/${rootId}` : ""} disabled={disabled || running || submitting} className="min-h-12 w-full rounded-xl border border-border bg-background p-3" /><Button type="submit" disabled={disabled || running || submitting}>{submitting ? "Recebendo pasta…" : running ? "Preparando seu roteiro…" : "Gerar meu roteiro automaticamente"}</Button></form>
    {disabled && <p role="alert" className="text-sm">Confira a configuração de acesso nos detalhes abaixo para iniciar.</p>}
    {(job || progress) && <div className="space-y-4 rounded-xl bg-muted p-4">
      <h3 className="text-lg font-semibold">{done ? "Roteiro salvo. Agora você pode estudar." : !progress ? "Recuperando o andamento salvo…" : phase === 1 ? "Etapa 1 de 3: encontrar os materiais" : phase === 2 ? "Etapa 2 de 3: ler as orientações da trilha" : "Etapa 3 de 3: organizar e salvar seu roteiro"}</h3>
      <ol className="grid gap-2 text-sm sm:grid-cols-3">{["Encontrar materiais", "Verificar trilhas", "Salvar roteiro"].map((label, i) => <li key={label} aria-current={progress && !done && i + 1 === phase ? "step" : undefined} className="rounded-lg border border-border bg-card p-3">{i === 1 && progress?.documentsTotal === 0 ? "Sem trilha identificada" : !progress && !done ? "Atualizando" : done || i + 1 < phase ? "Concluído" : i + 1 === phase ? phaseStatus : "A seguir"}: {label}</li>)}</ol>
      {percent !== null && !done && <div><p className="mb-2 text-sm font-semibold">Leitura: {progress?.documentsCompleted} de {progress?.documentsTotal} documentos processados · {percent}%</p><progress className="h-3 w-full accent-primary" max={100} value={percent} aria-label="Porcentagem de documentos da trilha processados" /><p className="mt-2 text-sm text-muted-foreground">Esta porcentagem é só da leitura. Depois dela, o aplicativo ainda precisa salvar o roteiro.</p></div>}
      {percent === null && running && <><progress className="h-3 w-full accent-primary" aria-label="Preparação em andamento, total ainda não conhecido" /><p className="text-sm text-muted-foreground">{phase === 3 ? "Preparando os vínculos dos materiais. O roteiro só fica pronto depois da confirmação de gravação." : progress && phase === 1 ? "Enquanto descobre as pastas, o total ainda pode crescer. Por isso não há uma porcentagem confiável nesta etapa." : "Atualizando os contadores do pedido salvo…"}</p></>}
      <p role={progress?.stage === "error" ? "alert" : "status"} aria-live="polite" className="break-words text-sm leading-relaxed">{progress?.message ?? (done ? "Seu roteiro está pronto. Abra o estudo para ver a próxima tarefa." : job?.status === "paused" ? "Preparação pausada. O que já foi confirmado está salvo." : "Retomando a preparação e atualizando os contadores…")}</p>
      {progress?.files !== undefined && <p className="text-sm">{progress.files} arquivos encontrados{progress.folders !== undefined ? " · " + progress.folders + " pastas/páginas pendentes" : ""}{progress.completedFolders != null ? " · " + progress.completedFolders + " pastas concluídas" : ""}</p>}
      {progress?.tasksFound !== undefined && <p className="text-sm">{progress.tasksFound} tarefas identificadas{progress.documentsWithWarnings ? " · " + progress.documentsWithWarnings + " documento(s) sem tarefas reconhecidas ou com pendências" : ""}. Processar um documento não garante que todas as suas tarefas foram associadas.</p>}
      {running && requestStarted > 0 && <p className="text-sm text-muted-foreground">Aguardando a resposta desta etapa há {requestSeconds}s.{requestSeconds >= 20 ? " Está levando mais tempo; ainda não houve confirmação de erro. Você pode aguardar ou pausar, sem apagar o que já foi salvo." : ""}</p>}
      {!done && <p className="text-sm text-muted-foreground">Mantenha esta página aberta. Não precisa clicar em Gerar novamente. Se sair ou pausar, volte e continue o mesmo pedido. Ainda não há uma previsão confiável de término.</p>}
      <p className="text-sm text-muted-foreground">A organização combina nomes, pastas, orientações das trilhas e classificações locais já salvas. Arquivos sem análise usam regras; não há análise de vídeos nem de toda a biblioteca por IA a cada acesso.</p>
      {running ? <Button variant="outline" onClick={() => { void change(true); }}>Pausar preparação</Button> : done ? <Button asChild><Link href="/estudo">Gerar ciclo e estudar</Link></Button> : job && progress?.stage !== "consent" ? <Button onClick={() => { void change(false); }}>Continuar preparação automática</Button> : null}
    </div>}
    <form ref={authForm} method="post" action="/api/drive/connect">{progress?.stage === "consent" && <><p className="mb-3 text-sm">Permita a leitura dos arquivos na tela do Google. O FocusUp precisa dessa autorização para ler os PDFs da trilha.</p><Button type="submit">Autorizar leitura e continuar</Button></>}</form>
    <p className="text-sm text-muted-foreground">O roteiro usa sua disponibilidade cadastrada. No primeiro uso, sem disponibilidade, a proposta inicial é de 60 min de segunda a sexta, editável nos Ajustes. Tempos sem duração informada aparecem como estimativas.</p>
  </section>;
}

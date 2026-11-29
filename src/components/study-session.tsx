"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { readSessionRuntime, transitionSession } from "@/app/(app)/estudo/actions";
import type { StudyRuntime } from "@/server/study-runtime";
import type { SessionCommand } from "@/server/validation/session";
import { getTimerView, formatDuration, runtimeForSession } from "@/domain/timer";
import { Field, Toggle } from "./setup-fields";
import { Button } from "./ui/button";
import { QuestionResults } from "./question-results";
import { useRouter } from "next/navigation";

export function StudySession({ initial, source, questions }: { initial: StudyRuntime; source: { subject: string; topic: string; title: string; url: string | null; durationSeconds: number | null; instruction?: string | null; lastActivity?: boolean }; questions?: { requestId: string; correct: number; wrong: number } }) {
  const router = useRouter();
  const [runtime, setRuntime] = useState(initial);
  const originalSession = useRef(initial.session?.id ?? "");
  const differentRef = useRef(false);
  const [differentSession, setDifferentSession] = useState(false);
  const [now, setNow] = useState(initial.server_now);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [queued, setQueued] = useState<SessionCommand | null>(null);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [position, setPosition] = useState(String(initial.progress.find((item) => item.material_id === initial.session?.material_id)?.position_seconds ?? ""));
  const [extraMinutes, setExtraMinutes] = useState("5");
  const [overtime, setOvertime] = useState(false);
  const anchor = useRef({ server: Date.parse(initial.server_now), browser: 0 });
  const latestServer = useRef(Date.parse(initial.server_now));

  const apply = useCallback((next: StudyRuntime) => {
    const stamp = Date.parse(next.server_now);
    if (stamp < latestServer.current) return;
    if (!runtimeForSession(originalSession.current, next)) {
      differentRef.current = true; setDifferentSession(true); return;
    }
    latestServer.current = stamp;
    anchor.current = { server: stamp, browser: performance.now() };
    setRuntime(next); setNow(next.server_now); setSyncError("");
  }, []);
  const sync = useCallback(async () => {
    try {
      const result = await readSessionRuntime();
      if (result.runtime) apply(result.runtime); else setSyncError(result.error ?? "Não foi possível sincronizar.");
    } catch { setSyncError("Sem confirmação do servidor. O tempo mostrado é a projeção do último estado salvo."); }
  }, [apply]);
  useEffect(() => {
    anchor.current.browser = performance.now();
    const tick = setInterval(() => setNow(new Date(anchor.current.server + performance.now() - anchor.current.browser).toISOString()), 500);
    const poll = setInterval(() => { void sync(); }, 15000);
    const visible = () => { if (document.visibilityState === "visible") void sync(); };
    const online = () => { void sync(); };
    document.addEventListener("visibilitychange", visible); window.addEventListener("focus", online); window.addEventListener("online", online);
    return () => { clearInterval(tick); clearInterval(poll); document.removeEventListener("visibilitychange", visible); window.removeEventListener("focus", online); window.removeEventListener("online", online); };
  }, [sync]);
  useEffect(() => {
    if (!runtime.session) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const navigate = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || !(event.target instanceof Element)) return;
      const link = event.target.closest("a");
      if (!link || link.target === "_blank") return;
      const url = new URL(link.href, location.href);
      if (url.origin === location.origin && url.pathname !== "/estudo" && !window.confirm("Sua sessão continuará salva. Deseja sair desta tela sem finalizá-la?")) { event.preventDefault(); event.stopPropagation(); }
    };
    const logout = (event: SubmitEvent) => {
      if (event.target instanceof HTMLFormElement && event.target.hasAttribute("data-study-exit") && !window.confirm("Sua sessão de estudo continuará salva. Deseja sair da conta sem finalizá-la?")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", unload); document.addEventListener("click", navigate, true); document.addEventListener("submit", logout, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", navigate, true); document.removeEventListener("submit", logout, true); };
  }, [runtime.session?.id, runtime.session]);

  async function execute(command: SessionCommand) {
    if (busyRef.current || differentRef.current) return;
    busyRef.current = true; setBusy(true); setQueued(command); setError("");
    try {
      const result = await transitionSession(command);
      if (result.runtime) apply(result.runtime);
      setQueued(null);
      if (result.error) setError(result.error);
      else { setConfirmFinish(false); if (command.command === "finish") router.refresh(); }
    } catch {
      setError("A ação não foi confirmada. O servidor pode ainda estar contando foco até o fim do bloco. Reenvie a mesma ação ao reconectar.");
    } finally { busyRef.current = false; setBusy(false); }
  }
  function send(command: SessionCommand["command"], fields: Partial<SessionCommand> = {}) {
    if (!runtime.session || queued || differentRef.current) return;
    void execute({ session_id: runtime.session.id, request_id: crypto.randomUUID(), version: runtime.session.version, command, ...fields });
  }

  const session = runtime.session;
  if (differentSession) return <section role="alert" className="mt-8 rounded-2xl border border-border bg-card p-6"><h2 className="text-xl font-semibold">Outra sessão foi iniciada.</h2><p className="my-4 text-muted-foreground">Os controles desta tela foram bloqueados para não enviar progresso para o assunto errado. Carregue a sessão atual para continuar.</p><Button asChild><a href="/estudo">Carregar sessão atual</a></Button></section>;
  if (!session) return <section className="mt-8 rounded-2xl border border-border bg-card p-6"><h2 className="text-2xl font-semibold">Sessão salva.</h2><p className="my-4 text-muted-foreground">{runtime.history[0] ? `${formatDuration(runtime.history[0].focused_seconds)} de foco líquido na última sessão. Aulas e assuntos só foram marcados conforme sua confirmação.` : "Não há sessão ativa no servidor."}</p><Button asChild><a href="/estudo">Preparar próxima sessão</a></Button>{error && <p role="alert" className="mt-4 text-destructive">{error}</p>}</section>;
  const view = getTimerView(session, now);
  const displaySeconds = session.status === "paused" ? Math.max(0, Math.ceil((Date.parse(session.segment_until) - Date.parse(now)) / 1000)) : view.remainingSeconds;
  const disabled = busy || !!queued;
  return <section aria-labelledby="session-title" className="mt-8 space-y-6">
    <div className="rounded-2xl border border-primary/20 bg-card p-6 sm:p-8">
      <p className="text-sm font-semibold text-primary">{session.kind === "theory" ? "TEORIA" : "PRÁTICA DE QUESTÕES"} · {session.status === "paused" ? "PAUSADA" : view.expired ? "BLOCO ENCERRADO" : "EM FOCO"}</p>
      <h2 id="session-title" className="mt-3 break-words text-2xl font-semibold">{source.subject} · {source.topic}</h2>
      <p className="mt-2 break-words text-muted-foreground">{source.title}</p>
      <p className="mt-3 text-sm text-muted-foreground">Tempo deste Pomodoro: {Math.round(session.planned_seconds / 60)} minutos de foco.</p>
      {source.instruction && <div className="mt-5 rounded-xl bg-background p-4"><h3 className="font-semibold">O que fazer neste estudo</h3><p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{source.instruction.split(/\bLink\s*:/i)[0]?.trim()}</p><details className="mt-3"><summary className="min-h-11 cursor-pointer py-3 text-sm">Orientação completa da tarefa</summary><p className="whitespace-pre-line text-sm">{source.instruction}</p></details></div>}
      <p aria-label={`${displaySeconds} segundos de ${session.status === "paused" ? "pausa" : "foco"} restantes`} className="my-8 text-center font-mono text-6xl font-bold tracking-tight sm:text-7xl">{formatDuration(displaySeconds)}</p>
      <p className="mb-6 text-center text-sm text-muted-foreground">Foco líquido: {formatDuration(view.focusedSeconds)} · Pausas contabilizadas: {formatDuration(view.pausedSeconds)}</p>
      {source.url && <Button asChild variant="outline"><a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Abrir material (nova aba)</a></Button>}
      {view.expired && <p role="status" className="mt-5 rounded-xl bg-muted p-4 text-sm">O foco parou no limite do bloco. Confirme o progresso para finalizar ou estenda explicitamente.</p>}
      {session.status === "paused" && <p role="status" className="mt-5 rounded-xl bg-muted p-4 text-sm">A pausa entra no orçamento por até {session.break_seconds / 60} minutos; depois disso, a sessão permanece pausada sem acrescentar tempo. Retome quando estiver pronto.</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        {session.status === "running" && !view.expired && <Button disabled={disabled} onClick={() => send("pause")}>Pausar</Button>}
        {session.status === "paused" && view.remainingSeconds > 0 && <Button disabled={disabled} onClick={() => send("resume")}>Retomar</Button>}
        <Button disabled={disabled} onClick={() => send("finish", { material_completed: true, topic_studied: source.lastActivity ?? true })}>Concluir atividade e avançar</Button>
        <Button disabled={disabled} variant="outline" onClick={() => setConfirmFinish(true)}>Parar e salvar onde estou</Button>
      </div>
      {busy && <p role="status" className="mt-4 text-sm">Salvando ação no servidor…</p>}
      {(error || syncError || queued) && <div className="mt-5 space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><p role="alert">{error || syncError || "Aguardando confirmação da ação."}</p>{queued && !busy && <Button onClick={() => { void execute(queued); }} variant="outline">Reenviar ação pendente</Button>}</div>}
    </div>

    {questions && <QuestionResults sessionId={session.id} requestId={questions.requestId} savedCorrect={questions.correct} savedWrong={questions.wrong} />}

    {confirmFinish && <form onSubmit={(event) => { event.preventDefault(); send("finish", { position_seconds: position === "" ? null : Number(position), material_completed: false, topic_studied: false }); }} className="space-y-5 rounded-2xl border border-border bg-card p-6" aria-label="Salvar estudo parcial">
      <h3 className="text-xl font-semibold">Como você parou?</h3><p className="text-sm leading-relaxed text-muted-foreground">O timer continua até você confirmar, limitado ao fim do bloco. Você pode concluir parcialmente: a posição é manual e não depende dos minutos de foco.</p>
      <fieldset disabled={disabled} className="space-y-4">
        <Field label="Posição no vídeo em segundos (opcional; 12 min = 720 s)" type="number" min={0} max={source.durationSeconds ?? 864000} step={1} value={position} onChange={(event) => setPosition(event.target.value)} />
      </fieldset>
      <div className="flex flex-wrap gap-3"><Button type="submit" disabled={disabled}>Confirmar e salvar sessão</Button><Button type="button" variant="ghost" disabled={disabled} onClick={() => setConfirmFinish(false)}>Voltar ao timer</Button></div>
    </form>}

    <details className="rounded-2xl border border-border bg-card p-6"><summary className="min-h-11 cursor-pointer py-2 font-semibold">Estender o foco explicitamente</summary><form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); send("extend", { extra_seconds: Number(extraMinutes) * 60, allow_overtime: overtime }); }}>
      <Field label="Minutos extras (1 a 180)" type="number" required min={1} max={180} step={1} value={extraMinutes} disabled={disabled} onChange={(event) => setExtraMinutes(event.target.value)} />
      <Toggle label="Autorizar esta extensão além da minha disponibilidade de hoje" checked={overtime} disabled={disabled} onChange={(event) => setOvertime(event.target.checked)} />
      <p className="text-sm text-muted-foreground">Estender retoma o foco. Esta escolha será registrada no histórico de eventos e não marca a aula como concluída.</p><Button type="submit" disabled={disabled}>Confirmar extensão</Button>
    </form></details>
    <p className="text-sm leading-relaxed text-muted-foreground">Seu progresso é salvo no servidor. Você pode fechar e retomar esta sessão. <Link href="/configuracoes" className="text-primary underline">Ajustar meu tempo</Link></p>
  </section>;
}

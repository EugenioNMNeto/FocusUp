"use client";
import { useActionState } from "react";
import { saveCircuitMinutes, skipCircuitPosition } from "@/app/(app)/estudo/circuit-actions";
import type { CircuitState } from "@/domain/study-loop";
import { SaveButton, Field } from "./setup-fields";
export function CircuitControls({ minutes, state }: { minutes: number; state: CircuitState }) {
  const [saved, save, saving] = useActionState(saveCircuitMinutes, {});
  const [skipped, skip, skipping] = useActionState(skipCircuitPosition, {});
  return <details className="rounded-2xl border border-border bg-card p-5"><summary className="min-h-11 cursor-pointer py-3 font-semibold">Ajustar sessão ou pular posição (opcional)</summary><p className="mb-4 text-sm text-muted-foreground">Duração líquida da sessão é diferente do Pomodoro. Alterações entram no início da próxima volta; pausas continuam nas Configurações.</p><form action={save} className="space-y-4"><Field label="Minutos de foco por posição (5 a 180)" name="minutes" type="number" min={5} max={180} required defaultValue={minutes} /><SaveButton label="Salvar duração" state={saved} pending={saving} /></form>{state.version > 0 && <form action={skip} className="mt-7 space-y-4 border-t border-border pt-5"><input type="hidden" name="version" value={state.version} /><input type="hidden" name="round" value={state.round} /><input type="hidden" name="position" value={state.position} /><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="confirm" required />Quero pular esta posição. O tempo restante não será contado e nenhum assunto será concluído.</label><SaveButton label="Pular posição" state={skipped} pending={skipping} /></form>}</details>;
}

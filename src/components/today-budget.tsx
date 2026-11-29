"use client";
import { useActionState } from "react";
import { saveTodayBudget } from "@/app/(app)/estudo/today-actions";
import { Field, SaveButton } from "./setup-fields";
export function TodayBudget({ minutes }: { minutes: number }) {
  const [state, action, pending] = useActionState(saveTodayBudget, {});
  return <details open={minutes === 0} className="rounded-2xl border border-border bg-card p-5"><summary className="min-h-11 cursor-pointer py-3 font-semibold">Quanto tempo tenho hoje?</summary><form action={action} className="mt-3 space-y-4"><Field label="Tempo total disponível hoje, incluindo pausas (minutos)" name="minutes" type="number" min={0} max={1440} step={1} required defaultValue={minutes || 60} /><p className="text-sm text-muted-foreground">Vale só para hoje. A semana continua igual; 0 é descanso. O tempo já realizado é descontado desse total.</p><SaveButton label="Usar este tempo hoje" state={state} pending={pending} /></form></details>;
}

"use client";

import { useActionState } from "react";
import { savePreferences } from "@/app/(app)/actions";
import { getLocalDay, weekdays } from "@/domain/availability";
import { Field, SelectField, SaveButton, useFields } from "./setup-fields";

type Preferences = { display_name: string; timezone: string; focus_min: number; break_min: number };
export function PreferencesForm({ profile, weekly, override, nowIso }: { profile: Preferences; weekly: number[]; override: number | null; nowIso: string }) {
  const [state, action, pending] = useActionState(savePreferences, {});
  const f = useFields({ ...profile, ...Object.fromEntries(weekly.map((minutes, index) => [`day_${index}`, minutes])), today_mode: override === null ? "weekly" : "custom", today_minutes: override ?? "" });
  let date = "";
  try { date = getLocalDay(new Date(nowIso), String(f.values.timezone)).date; } catch { /* Server validation reports invalid timezone. */ }
  return <form action={action} aria-busy={pending} className="space-y-8">
    <input type="hidden" name="today_date" value={date} />
    <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
      <legend className="mb-5 text-xl font-semibold">Preferências</legend>
      <Field label="Nome (opcional)" maxLength={80} autoComplete="nickname" {...f.input("display_name")} />
      <Field label="Fuso horário IANA" required maxLength={100} placeholder="America/Sao_Paulo" {...f.input("timezone")} />
      <Field label="Foco por bloco (minutos)" type="number" required min={5} max={180} step={1} {...f.input("focus_min")} />
      <Field label="Pausa por bloco (minutos)" type="number" required min={0} max={60} step={1} {...f.input("break_min")} />
    </fieldset>
    <fieldset disabled={pending}>
      <legend className="text-xl font-semibold">Sua semana</legend>
      <p className="mb-5 mt-2 text-sm leading-relaxed text-muted-foreground">Informe o tempo de relógio disponível, incluindo pausas. Zero significa descanso e não gera dívida de estudo.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{weekdays.map((day, index) => <Field key={day} label={`${day} (minutos)`} type="number" required min={0} max={1440} step={1} {...f.input(`day_${index}`)} />)}</div>
    </fieldset>
    <fieldset disabled={pending} className="space-y-4">
      <legend className="mb-2 text-xl font-semibold">Só por hoje{date ? ` · ${date.split("-").reverse().join("/")}` : ""}</legend>
      <p className="text-sm leading-relaxed text-muted-foreground">Esta exceção não altera sua semana. Confira a data ao mudar de fuso.</p>
      <SelectField label="Disponibilidade de hoje" {...f.input("today_mode")}><option value="weekly">Usar a disponibilidade semanal</option><option value="custom">Definir uma exceção para hoje</option></SelectField>
      {f.values.today_mode === "custom" && <Field label="Minutos disponíveis hoje (0 = descanso)" type="number" required min={0} max={1440} step={1} {...f.input("today_minutes")} />}
    </fieldset>
    <SaveButton state={state} pending={pending} label="Salvar preferências e disponibilidade" />
  </form>;
}

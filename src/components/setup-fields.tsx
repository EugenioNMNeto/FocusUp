"use client";

import { useId, useState, useSyncExternalStore, type ChangeEvent, type ComponentProps } from "react";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import type { SaveState } from "@/app/(app)/actions";
import { reconcileFields, type FormValues } from "@/lib/form-fields";

export function useFields(initial: Record<string, string | number | boolean | null>) {
  const normalized: FormValues = Object.fromEntries(Object.entries(initial).map(([name, value]) => [name, typeof value === "boolean" ? value : String(value ?? "")]));
  const [form, setForm] = useState({ baseline: normalized, values: normalized });
  if (JSON.stringify(form.baseline) !== JSON.stringify(normalized)) {
    setForm({ baseline: normalized, values: reconcileFields(form.values, form.baseline, normalized) });
  }
  function setValue(name: string, value: string | boolean) {
    setForm((previous) => ({ ...previous, values: { ...previous.values, [name]: value } }));
  }
  function change(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = event.currentTarget;
    const next = event.currentTarget instanceof HTMLInputElement && event.currentTarget.type === "checkbox" ? event.currentTarget.checked : value;
    setValue(name, next);
  }
  return {
    values: form.values, setValue,
    input: (name: string) => ({ name, value: String(form.values[name] ?? ""), onChange: change }),
    toggle: (name: string) => ({ name, checked: form.values[name] === true, onChange: change }),
  };
}
export function Field({ label, ...props }: ComponentProps<typeof Input> & { label: string }) {
  const id = useId();
  return <div className="space-y-2"><label htmlFor={id} className="block text-sm font-semibold">{label}</label><Input id={id} {...props} /></div>;
}
export function SelectField({ label, children, ...props }: ComponentProps<"select"> & { label: string }) {
  const id = useId();
  return <div className="space-y-2"><label htmlFor={id} className="block text-sm font-semibold">{label}</label><select id={id} className="min-h-12 w-full rounded-xl border border-border bg-card px-3 py-3 text-base" {...props}>{children}</select></div>;
}
export function Toggle({ label, ...props }: ComponentProps<"input"> & { label: string }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-primary" {...props} /><span>{label}</span></label>;
}
function subscribe(listener: () => void) {
  window.addEventListener("online", listener); window.addEventListener("offline", listener);
  return () => { window.removeEventListener("online", listener); window.removeEventListener("offline", listener); };
}
export function SaveButton({ state, pending, label = "Salvar" }: { state: SaveState; pending: boolean; label?: string }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return <div className="space-y-3">
    {state.error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-destructive">{state.error}</p>}
    {state.success && <p role="status" className="rounded-xl bg-muted p-4 text-sm">{state.success}</p>}
    <Button type="submit" disabled={pending || !online}>{pending ? "Salvando…" : !online ? "Aguarde a conexão" : label}</Button>
  </div>;
}

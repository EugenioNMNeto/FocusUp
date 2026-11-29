"use client";

import { useActionState } from "react";
import { LoaderCircle, LogOut } from "lucide-react";
import { signIn, signOut } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, {});
  return <form action={action} className="space-y-5" aria-busy={pending}>
    <div className="space-y-2">
      <label htmlFor="email" className="block text-sm font-semibold">E-mail</label>
      <Input id="email" name="email" type="email" autoComplete="username" placeholder="voce@exemplo.com" required maxLength={254} aria-describedby={state.error ? "login-error" : undefined} />
    </div>
    <div className="space-y-2">
      <label htmlFor="password" className="block text-sm font-semibold">Senha</label>
      <Input id="password" name="password" type="password" autoComplete="current-password" placeholder="Sua senha" required maxLength={4096} aria-describedby={state.error ? "login-error" : undefined} />
    </div>
    {state.error && <p id="login-error" role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-destructive">{state.error}</p>}
    <Button type="submit" className="w-full" disabled={pending}>
      {pending && <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />}
      {pending ? "Entrando…" : "Entrar no FocusUp"}
    </Button>
  </form>;
}

export function LogoutForm() {
  const [state, action, pending] = useActionState(signOut, {});
  return <form action={action} aria-busy={pending} data-study-exit>
    <Button type="submit" variant="ghost" disabled={pending}><LogOut size={18} aria-hidden="true" />{pending ? "Saindo…" : "Sair da conta"}</Button>
    {state.error && <p role="alert" className="mt-2 max-w-64 text-sm text-destructive">{state.error}</p>}
  </form>;
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Settings2, Library, Timer } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/estudo", label: "Estudar", icon: Timer },
  { href: "/biblioteca", label: "Biblioteca", icon: Library },
  { href: "/configuracoes", label: "Configurações", icon: Settings2 },
];

export function AppNav({ mobile = false, preview = false }: { mobile?: boolean; preview?: boolean }) {
  const pathname = usePathname();
  const links = preview ? [
    { href: "/preview", label: "Hoje", icon: House },
    { href: "/login", label: "Acesso", icon: Settings2 },
  ] : items;
  return <nav aria-label={mobile ? "Navegação móvel" : "Navegação principal"} className={cn(mobile ? preview ? "grid grid-cols-2" : "grid grid-cols-3" : "space-y-2")}>
    {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href}
      aria-current={pathname === href || href === "/biblioteca" && pathname === "/drive" ? "page" : undefined}
      className={cn("flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors", mobile && "flex-col gap-1 px-1", (pathname === href || href === "/biblioteca" && (pathname === "/drive" || pathname.startsWith("/biblioteca/"))) ? "bg-background text-primary" : "text-muted-foreground hover:bg-muted")}>
      <Icon size={21} aria-hidden="true" />{mobile && label === "Configurações" ? "Ajustes" : label}
    </Link>)}
  </nav>;
}

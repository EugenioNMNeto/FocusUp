import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input data-slot="input" className={cn("min-h-12 w-full rounded-xl border border-border bg-card px-4 py-3 text-base placeholder:text-muted-foreground disabled:opacity-50", className)} {...props} />;
}

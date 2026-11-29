import { Layers3 } from "lucide-react";

export function Brand() {
  return <span className="inline-flex items-center gap-3 font-bold tracking-tight">
    <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-white"><Layers3 size={23} aria-hidden="true" /></span>
    <span className="text-2xl">Focus<span className="text-primary">Up</span></span>
  </span>;
}

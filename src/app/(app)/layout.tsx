import { WorkspaceShell } from "@/components/workspace-shell";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <WorkspaceShell>{children}</WorkspaceShell>;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { DashboardContent } from "@/components/dashboard-content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Prévia local" };

export default function PreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <WorkspaceShell preview><DashboardContent preview /></WorkspaceShell>;
}

import type { Metadata } from "next";
import { getStudyData } from "@/server/study-data";
import { PreferencesForm } from "@/components/preferences-form";
import { SetupUnavailable } from "@/components/setup-unavailable";
import { getDriveOverview } from "@/server/drive/service";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getPlannerData } from "@/server/planner";
import { CircuitControls } from "@/components/circuit-controls";
import { SubjectForm } from "@/components/catalog-forms";

export const metadata: Metadata = { title: "Configurações" };

export default async function SettingsPage() {
  const data = await getStudyData();
  const drive = await getDriveOverview();
  const planner = await getPlannerData();
  return <>
    <p className="mb-3 text-sm font-semibold text-primary">SEU RITMO</p>
    <h1 className="text-3xl font-bold tracking-tight">Configurações</h1>
    <p className="mt-3 text-muted-foreground">Organize sua semana, incluindo os dias de descanso.</p>
    {!data.ready ? <SetupUnavailable href="/configuracoes" /> : <section className="mt-8 rounded-2xl border border-border bg-card p-6 sm:p-8">
      {!data.availabilityConfigured && <p className="mb-6 rounded-xl bg-muted p-4 text-sm">Sua disponibilidade ainda não foi cadastrada. Preencha os dias e salve para começar.</p>}
      <PreferencesForm profile={data.profile} weekly={data.weekly} override={data.override} nowIso={new Date().toISOString()} />
    </section>}
    {planner.ready && planner.circuit.ready && <section className="mt-6"><h2 className="mb-4 text-xl font-semibold">Duração das sessões</h2><CircuitControls minutes={planner.circuit.minutes} state={planner.circuit.state} /></section>}
    {data.ready && !!data.subjects.length && <section className="mt-8 rounded-2xl border border-border bg-card p-6"><h2 className="text-xl font-semibold">Prioridade das disciplinas</h2><p className="mt-2 text-sm text-muted-foreground">As mudanças de frequência entram na próxima volta, preservando o estudo atual.</p><div className="mt-5 space-y-3">{data.subjects.map((subject) => <details key={subject.id} className="rounded-xl border border-border p-4"><summary className="min-h-11 cursor-pointer py-2 font-semibold">{subject.name} · prioridade {subject.manual_multiplier}</summary><div className="mt-4"><SubjectForm newId={subject.id} initial={subject} /></div></details>)}</div></section>}
    <section className="mt-8 rounded-2xl border border-border bg-card p-6"><h2 className="text-xl font-semibold">Google Drive</h2><p className="my-4 leading-relaxed text-muted-foreground">{drive.connection ? drive.connection.status === "needs_reconnect" ? "Sua conta precisa de uma nova autorização Google para retomar a catalogação." : "Há uma conta Google autorizada. Você pode escolher a pasta, sincronizar metadados e revisar os materiais." : "Conecte sua conta Google para importar o catálogo de uma pasta. Seus arquivos originais não serão alterados."}</p><Button asChild variant="outline"><Link href="/drive">{drive.connection ? "Gerenciar Google Drive" : "Configurar Google Drive"}</Link></Button></section>
  </>;
}

import type { Metadata } from "next";
import Link from "next/link";
import { getDriveOverview } from "@/server/drive/service";
import { DriveConnection } from "@/components/drive-connection";
import { DriveAutomatic } from "@/components/drive-automatic";
import { getPreparationView } from "@/server/drive/preparation";
import { getOrganizationData } from "@/server/drive/organization";
import { automaticOrganization } from "@/domain/drive-automatic";
import { groupStudyTopics } from "@/domain/study-topics";
import { getClassifications } from "@/server/classifications";
import { ClassificationReview } from "@/components/classification-review";
import { Button } from "@/components/ui/button";
export const metadata: Metadata = { title: "Mapear materiais" };
export default async function DrivePage({ searchParams }: { searchParams: Promise<{ oauth?: string; analysisPage?: string }> }) {
  const params = await searchParams, overview = await getDriveOverview();
  const preparation = overview.configured && overview.databaseReady ? await getPreparationView() : null;
  const organization = overview.connection?.rootId ? await getOrganizationData() : null;
  const proposal = organization?.ready && organization.complete ? automaticOrganization(organization.files, organization.documents) : null;
  const grouped = proposal ? groupStudyTopics(proposal.proposal.topics) : [];
  const classifications = await getClassifications(Number(params.analysisPage ?? 0)).catch(() => ({ ready: false as const }));
  return <>
    <Link href="/biblioteca" className="mb-4 inline-flex min-h-11 items-center text-sm text-primary underline">Voltar à Biblioteca</Link>
    <h1 className="text-3xl font-bold">Mapear meus materiais</h1><p className="mt-3 text-muted-foreground">Informe a pasta raiz. Seus arquivos permanecem no Drive, sem alterações.</p>
    {params.oauth && <p role="status" className="mt-5 rounded-xl bg-muted p-4 text-sm">{params.oauth === "connected" ? "Drive autorizado. Retomando seu mapeamento." : "A autorização não foi concluída. Seus dados foram preservados; tente conectar novamente abaixo."}</p>}
    {!overview.connection && <DriveConnection overview={overview} />}
    <DriveAutomatic key={preparation?.id ?? "new"} initial={preparation} rootId={overview.connection?.rootId ?? null} disabled={!overview.configured || !overview.databaseReady} oauthFailed={!!params.oauth && params.oauth !== "connected"} />
    {!!grouped.length && <section className="mt-7 rounded-2xl border border-border bg-card p-6"><h2 className="text-xl font-semibold">Disciplinas encontradas</h2><p className="mt-2 text-sm text-muted-foreground">Prévia da organização; o roteiro só fica disponível após salvar.</p><ul className="mt-4 divide-y divide-border">{[...new Set(grouped.map((t) => t.subject))].map((subject) => <li key={subject} className="flex justify-between gap-3 py-4 text-sm"><span className="font-semibold">{subject}</span><span>{grouped.filter((t) => t.subject === subject).length} assuntos / etapas</span></li>)}</ul>{preparation?.status === "ready" && <Button asChild className="mt-4"><Link href="/estudo">Gerar ciclo e estudar</Link></Button>}</section>}
    <details className="mt-7 rounded-2xl border border-border bg-card p-6"><summary className="min-h-11 cursor-pointer py-2 font-semibold">Análise local e ajustes da conexão</summary>
      <p className="my-4 text-sm text-muted-foreground">O Ollama auxilia a classificação no computador. As análises salvas e atuais ajudam a nomear os assuntos. O estudo funciona mesmo com ele desligado. Materiais sem análise usam nomes, pastas e trilhas com indicação de incerteza.</p>
      <p className="my-4 text-sm">Para analisar uma amostra local: <code>npm.cmd run ai:import -- --limit 10</code>. Não há API paga.</p>
      {classifications.ready && <><p className="my-4 text-sm">{classifications.total} análises ou erros registrados.</p>{classifications.rows.map((row) => <ClassificationReview key={row.fileId} row={row} />)}<nav aria-label="Páginas de análises" className="my-4 flex gap-4">{classifications.page > 0 && <Link href={`/drive?analysisPage=${classifications.page - 1}`} className="text-primary underline">Anteriores</Link>}{(classifications.page + 1) * 20 < classifications.total && <Link href={`/drive?analysisPage=${classifications.page + 1}`} className="text-primary underline">Próximas análises</Link>}</nav></>}
      <DriveConnection key={overview.connection?.id ?? "disconnected"} overview={overview} />
    </details>
  </>;
}

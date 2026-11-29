import type { Metadata } from "next";
import { getPlannerData } from "@/server/planner";
import { DailyPlan } from "@/components/daily-plan";
import { StudySession } from "@/components/study-session";
import { PlannerUnavailable } from "@/components/planner-unavailable";
import { materialUrlSchema } from "@/server/validation/setup";
import { parseAutoSource } from "@/domain/drive-organization";
import { StudyAgenda } from "@/components/study-agenda";
import { createClient } from "@/server/supabase/server";
import { requireUser } from "@/server/auth";
import { randomUUID } from "node:crypto";

export const metadata: Metadata = { title: "Estudar" };
export default async function StudyPage() {
  const planner = await getPlannerData();
  if (!planner.ready) return <><h1 className="text-3xl font-bold">Estudar</h1><PlannerUnavailable /></>;
  const { runtime, data } = planner;
  const session = runtime.session;
  const material = data.materials.find((item) => item.id === session?.material_id);
  const topic = data.topics.find((t) => t.id === session?.topic_id);
  const sequence = parseAutoSource(topic?.source_ref)?.activityFileIds ?? [];
  const activityIndex = sequence.indexOf(material?.drive_file_id ?? "");
  let correct = 0, wrong = 0;
  if (session) {
    const user = await requireUser(), client = await createClient();
    const logs = await client.from("question_logs").select("correct,wrong").eq("user_id", user.id).eq("session_id", session.id);
    for (const row of logs.data ?? []) { correct += row.correct; wrong += row.wrong; }
  }
  return <>
    <p className="mb-3 text-sm font-semibold text-primary">UM BLOCO DE CADA VEZ</p><h1 className="text-3xl font-bold">Estudar</h1>
    {session ? <StudySession key={session.id} initial={runtime} questions={{ requestId: randomUUID(), correct, wrong }} source={{ lastActivity: !sequence.length || activityIndex === sequence.length - 1, instruction: parseAutoSource(topic?.source_ref)?.instruction, subject: data.subjects.find((item) => item.id === session.subject_id)?.name ?? "Disciplina indisponível", topic: topic?.title ?? "Assunto indisponível", title: material?.title ?? "Material indisponível", url: material && materialUrlSchema.safeParse(material.url).success ? material.url : null, durationSeconds: material?.duration_seconds ?? null }} /> : <>
      <DailyPlan planner={planner} />
    </>}
    <StudyAgenda planner={planner} />
  </>;
}

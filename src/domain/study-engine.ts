import { parseAutoSource } from "./drive-organization";
export type Candidate = {
  subjectId: string; subjectName: string; topicId: string; topicTitle: string;
  materialId: string; materialTitle: string; url: string;
  weight: number; deficit: number; lastStudiedAt: string | null;
  remainingSeconds: number | null; positionSeconds: number;
  theoryEligible?: boolean;
  preferredKind?: "theory" | "questions"; trailOrder?: number; trailInstruction?: string; trailSourceTitle?: string;
  activityIndex?: number; activityCount?: number;
};
export type PlanningCatalog = {
  subjects: { id: string; name: string; active: boolean; base_weight: number; manual_multiplier: number; cycle_deficit?: number; last_studied_at?: string | null }[];
  topics: { id: string; subject_id: string; title: string; state: string; sort_order: number; source_ref?: string | null }[];
  materials: { id: string; title: string; url: string; available: boolean; duration_seconds: number | null; course_kind: string; drive_file_id?: string | null }[];
  completions?: { topic_id: string; material_id: string }[];
  links: { topic_id: string; material_id: string; is_primary: boolean; sort_order: number }[];
  progress: { material_id: string; position_seconds: number; completed_at: string | null }[];
  prerequisites: { topic_id: string; prerequisite_id: string }[];
  snapshots: { subject_id: string; weight: number }[];
};
export function buildCandidates(catalog: PlanningCatalog, now: string, manual = false): Candidate[] {
  const candidates: Candidate[] = [];
  for (const subject of catalog.subjects.filter((item) => item.active)) {
    for (const topic of catalog.topics.filter((item) => item.subject_id === subject.id).sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))) {
      const source = parseAutoSource(topic.source_ref);
      const sequence = source?.activityFileIds;
      if (source && (!source.active || (!manual && source.barrier !== null && source.trailOrder !== null && source.trailOrder >= source.barrier))) continue;
      if (catalog.prerequisites.some((link) => link.topic_id === topic.id && catalog.topics.find((parent) => parent.id === link.prerequisite_id)?.state !== "studied")) continue;
      const sources = catalog.links.filter((link) => link.topic_id === topic.id).map((link) => ({ link, material: catalog.materials.find((item) => item.id === link.material_id) }))
        .filter((entry) => entry.material?.available).sort((a, b) => Number(b.link.is_primary) - Number(a.link.is_primary) || Number(!["base", "regular"].includes(a.material!.course_kind)) - Number(!["base", "regular"].includes(b.material!.course_kind)) || a.link.sort_order - b.link.sort_order || a.link.material_id.localeCompare(b.link.material_id));
      for (const { material } of sources) {
        if (!material) continue;
        const completed = catalog.completions?.some((c) => c.topic_id === topic.id && c.material_id === material.id);
        const pendingId = sequence?.find((id) => {
          const m = catalog.materials.find((m) => m.drive_file_id === id);
          return !m || !catalog.completions?.some((c) => c.topic_id === topic.id && c.material_id === m.id);
        });
        if (!manual && sequence && (completed || material.drive_file_id !== pendingId)) continue;
        try { const url = new URL(material.url); if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) continue; } catch { continue; }
        const progress = catalog.progress.find((entry) => entry.material_id === material.id);
        const trailTask = source?.trailOrder !== null && source?.trailOrder !== undefined;
        const remaining = trailTask || sequence || material.duration_seconds === null ? null : Math.max(0, material.duration_seconds - (progress?.position_seconds ?? 0));
        const practice = source?.kind === "questions";
        const eligible = topic.state !== "studied" && (sequence ? !completed : trailTask || practice || (!progress?.completed_at && (remaining === null || remaining >= 60)));
        if (!manual && !eligible) break;
        candidates.push({ subjectId: subject.id, subjectName: subject.name, topicId: topic.id, topicTitle: topic.title,
          materialId: material.id, materialTitle: material.title, url: material.url, weight: Number(catalog.snapshots.find((entry) => entry.subject_id === subject.id)?.weight ?? effectiveWeight(subject.base_weight, subject.manual_multiplier, subject.last_studied_at ?? null, now)),
          deficit: Number(subject.cycle_deficit ?? 0), lastStudiedAt: subject.last_studied_at ?? null, remainingSeconds: practice ? null : remaining, positionSeconds: progress?.position_seconds ?? 0, theoryEligible: eligible && !practice,
          preferredKind: source?.kind, activityIndex: sequence ? sequence.indexOf(material.drive_file_id ?? "") : undefined, activityCount: sequence?.length, trailOrder: source?.trailOrder ?? undefined, trailInstruction: source?.instruction ?? undefined, trailSourceTitle: source?.sourceTitle ?? undefined });
        if (!manual) break;
      }
    }
  }
  return candidates;
}
export type PlanBlock = { candidate: Candidate; kind: "theory" | "questions"; seconds: number; breakSeconds: number; reason: string };
const daysSince = (last: string | null, now: string) => last === null ? Infinity : Math.max(0, (Date.parse(now) - Date.parse(last)) / 86400000);

export function effectiveWeight(base: number, manual: number, last: string | null, now: string): number {
  return base * manual * (1 + Math.min(daysSince(last, now) / 14, 0.25));
}
function subjectsOnce(candidates: Candidate[]): Candidate[] {
  const seen = new Set<string>();
  return candidates.filter((candidate) => !seen.has(candidate.subjectId) && !!seen.add(candidate.subjectId));
}
export function selectCandidate(candidates: Candidate[], quantumMinutes: number, now: string, cursorTopicId?: string | null): Candidate | undefined {
  const cursor = candidates.find((candidate) => candidate.topicId === cursorTopicId);
  if (cursor) return cursor;
  const trail = candidates.filter((candidate) => candidate.trailOrder !== undefined).sort((a, b) => a.trailOrder! - b.trailOrder! || a.topicId.localeCompare(b.topicId));
  if (trail.length) return trail[0];
  const subjects = subjectsOnce(candidates);
  const totalWeight = subjects.reduce((sum, candidate) => sum + candidate.weight, 0);
  const score = (candidate: Candidate) => candidate.deficit + quantumMinutes * candidate.weight / totalWeight;
  return [...subjects].sort((a, b) => {
    const aDays = daysSince(a.lastStudiedAt, now), bDays = daysSince(b.lastStudiedAt, now);
    if (aDays > 14 || bDays > 14) {
      if (aDays !== bDays) return bDays > aDays ? 1 : -1;
    }
    return score(b) - score(a) || (bDays > aDays ? 1 : bDays < aDays ? -1 : 0) || a.subjectId.localeCompare(b.subjectId);
  })[0];
}

export function buildDailyPlan(input: Candidate[], remainingSeconds: number, focusSeconds: number, breakSeconds: number, now: string, cursorTopicId?: string | null): PlanBlock[] {
  let remaining = Math.max(0, Math.floor(remainingSeconds));
  const candidates = input.map((candidate) => ({ ...candidate }));
  const blocks: PlanBlock[] = [];
  let practice: Candidate | undefined;
  while (remaining >= 300 && blocks.length < 300) {
    const candidate = practice ?? selectCandidate(candidates.filter((item) => item.remainingSeconds === null || item.remainingSeconds >= 60), Math.min(focusSeconds, remaining) / 60, now, blocks.length ? null : cursorTopicId);
    if (!candidate) break;
    const kind = candidate.preferredKind ?? (practice || remaining < 900 ? "questions" : "theory");
    const seconds = Math.min(remaining, focusSeconds, kind === "questions" ? 1200 : candidate.remainingSeconds ?? focusSeconds);
    if (seconds < (kind === "questions" ? 300 : 60)) break;
    remaining -= seconds;
    const pause = remaining >= breakSeconds + 300 ? breakSeconds : 0;
    remaining -= pause;
    blocks.push({ candidate: { ...candidate }, kind, seconds, breakSeconds: pause,
      reason: candidate.trailInstruction ? `${candidate.trailSourceTitle ?? "Trilha"}: ${candidate.trailInstruction}` : kind === "questions" ? "Prática no assunto, sem inferir acertos ou domínio." : candidate.topicId === cursorTopicId && blocks.length === 0 ? "Continuação do assunto que ficou em andamento." : "Ciclo ponderado por prioridade, déficit e tempo desde o último estudo." });
    const unique = subjectsOnce(candidates);
    const total = unique.reduce((sum, item) => sum + item.weight, 0);
    for (const item of candidates) {
      item.deficit += seconds / 60 * item.weight / total - (item.subjectId === candidate.subjectId ? seconds / 60 : 0);
      if (item.subjectId === candidate.subjectId) item.lastStudiedAt = now;
      if (kind === "theory" && item.materialId === candidate.materialId && item.remainingSeconds !== null) item.remainingSeconds = Math.max(0, item.remainingSeconds - seconds);
    }
    practice = kind === "theory" && candidate.trailOrder === undefined ? candidate : undefined;
  }
  return blocks;
}

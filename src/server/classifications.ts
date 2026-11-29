import "server-only";
import { requireUser } from "./auth";
import { createClient } from "./supabase/server";
import { classificationSchema, type Classification } from "@/domain/material-classification";
import { readAllPages } from "./pagination";

export async function getCurrentTopicLabels(rootId: string) {
  const user = await requireUser(), client = await createClient();
  type Row = { drive_file_id: string; source_modified_at: string | null; source_title: string; source_path: string; analysis: unknown; reviewed: unknown; review_status: string; error_code: string | null };
  const result = await readAllPages<Row>((from, to) => client.from("material_classifications").select("drive_file_id,source_modified_at,source_title,source_path,analysis,reviewed,review_status,error_code", { count: "exact" }).eq("user_id", user.id).eq("root_folder_id", rootId).order("drive_file_id").range(from, to).returns<Row[]>());
  const labels = new Map<string, string>();
  if (result.error) return labels;
  const files = await readAllPages<{ drive_file_id: string; title: string; folder_path: string; modified_at: string | null }>((from, to) => client.from("drive_catalog").select("drive_file_id,title,folder_path,modified_at", { count: "exact" }).eq("user_id", user.id).eq("root_folder_id", rootId).eq("available", true).order("drive_file_id").range(from, to));
  if (files.error) return labels;
  for (const row of result.data ?? []) {
    if (row.error_code || row.review_status === "rejected") continue;
    const file = files.data?.find((f) => f.drive_file_id === row.drive_file_id);
    if (!file || file.title !== row.source_title || file.folder_path !== row.source_path || file.modified_at !== row.source_modified_at) continue;
    const parsed = classificationSchema.safeParse(row.review_status === "approved" ? row.reviewed ?? row.analysis : row.analysis);
    if (parsed.success && parsed.data.fileId === file.drive_file_id && parsed.data.topic && parsed.data.confidence !== "low") labels.set(file.drive_file_id, parsed.data.topic);
  }
  return labels;
}
export type ClassificationRow = { fileId: string; hash: string; title: string; path: string; url: string; available: boolean; stale: boolean; analysis: Classification | null; reviewed: Classification | null; status: string; model: string; error: string | null };
export async function getClassifications(page = 0) {
  const user = await requireUser(), client = await createClient();
  const safePage = Math.min(2500, Math.max(0, Math.floor(page) || 0));
  const { data, error, count } = await client.from("material_classifications").select("drive_file_id,input_hash,root_folder_id,source_modified_at,source_title,source_path,analysis,reviewed,review_status,model,error_code", { count: "exact" }).eq("user_id", user.id).order("drive_file_id").range(safePage * 20, safePage * 20 + 19);
  if (error) return { ready: false as const };
  if (!data?.length) return { ready: true as const, rows: [] as ClassificationRow[], total: count ?? 0, page: safePage };
  const files = await client.from("drive_catalog").select("drive_file_id,title,folder_path,url,available,modified_at,root_folder_id").eq("user_id", user.id).in("drive_file_id", data.map((r) => r.drive_file_id));
  if (files.error) return { ready: false as const };
  const rows: ClassificationRow[] = data.flatMap((row) => {
    const file = files.data.find((f) => f.drive_file_id === row.drive_file_id);
    if (!file) return [];
    const analysis = classificationSchema.safeParse(row.analysis), reviewed = classificationSchema.safeParse(row.reviewed);
    return [{ fileId: file.drive_file_id, hash: row.input_hash, title: file.title, path: file.folder_path, url: file.url, available: file.available, stale: Date.parse(file.modified_at ?? "") !== Date.parse(row.source_modified_at ?? "") && file.modified_at !== row.source_modified_at || file.root_folder_id !== row.root_folder_id || file.title !== row.source_title || file.folder_path !== row.source_path, analysis: analysis.success ? analysis.data : null, reviewed: reviewed.success ? reviewed.data : null, status: row.review_status, model: row.model, error: row.error_code }];
  });
  return { ready: true as const, rows, total: count ?? 0, page: safePage };
}

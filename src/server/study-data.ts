import "server-only";
import { cache } from "react";
import { requireUser } from "./auth";
import { getProfile } from "./profiles";
import { createClient } from "./supabase/server";
import { getLocalDay } from "@/domain/availability";
import { readAllPages } from "./pagination";

export type Subject = { id: string; name: string; base_weight: number; manual_multiplier: number; active: boolean; cycle_deficit: number; last_studied_at: string | null };
export type Topic = { id: string; subject_id: string; title: string; sort_order: number; state: string; source_ref?: string | null };
export type Material = { id: string; title: string; url: string; duration_seconds: number | null; available: boolean; course_kind: string; teacher: string; drive_file_id?: string | null };
export type MaterialLink = { topic_id: string; material_id: string; is_primary: boolean; sort_order: number };

export const getStudyData = cache(async () => {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const today = getLocalDay(new Date(), profile.timezone);
  const supabase = await createClient();
  try {
    const [availability, override, subjects, topics, materials, links, completions] = await Promise.all([
      supabase.from("availability").select("weekday, minutes").eq("user_id", user.id).returns<{ weekday: number; minutes: number }[]>(),
      supabase.from("availability_overrides").select("minutes").eq("user_id", user.id).eq("local_date", today.date).maybeSingle<{ minutes: number }>(),
      readAllPages<Subject>((from, to) => supabase.from("subjects").select("id, name, base_weight, manual_multiplier, active, cycle_deficit, last_studied_at", { count: "exact" }).eq("user_id", user.id).order("name").order("id").range(from, to).returns<Subject[]>()),
      readAllPages<Topic>((from, to) => supabase.from("topics").select("id, subject_id, title, sort_order, state, source_ref", { count: "exact" }).eq("user_id", user.id).order("sort_order").order("id").range(from, to).returns<Topic[]>()),
      readAllPages<Material>((from, to) => supabase.from("materials").select("id, title, url, duration_seconds, available, course_kind, teacher, drive_file_id", { count: "exact" }).eq("user_id", user.id).order("created_at").order("id").range(from, to).returns<Material[]>()),
      readAllPages<MaterialLink>((from, to) => supabase.from("topic_materials").select("topic_id, material_id, is_primary, sort_order", { count: "exact" }).eq("user_id", user.id).order("sort_order").order("topic_id").order("material_id").range(from, to).returns<MaterialLink[]>()),
      readAllPages<{ topic_id: string; material_id: string }>((from, to) => supabase.from("study_activity_completions").select("topic_id,material_id", { count: "exact" }).eq("user_id", user.id).order("topic_id").order("material_id").range(from, to)),
    ]);
    if ([availability, override, subjects, topics, materials, links].some((result) => result.error)) return { ready: false as const };
    return {
      ready: true as const, profile, today,
      weekly: Array.from({ length: 7 }, (_, day) => availability.data?.find((entry) => entry.weekday === day)?.minutes ?? 0),
      availabilityConfigured: availability.data?.length === 7,
      override: override.data?.minutes ?? null,
      subjects: subjects.data ?? [], topics: topics.data ?? [], materials: materials.data ?? [], links: links.data ?? [],
      completions: completions.data ?? [], simpleStudyReady: !completions.error,
    };
  } catch { return { ready: false as const }; }
});

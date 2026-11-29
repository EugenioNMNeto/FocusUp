import { lessonNumber, normalizeName, type OrganizedTopic } from "./drive-organization";

/** Combine continuations within the same course/task, never different teachers. */
export function groupStudyTopics(topics: OrganizedTopic[], labels = new Map<string, string>()) {
  const groups = new Map<string, OrganizedTopic & { activityFileIds: string[]; previousActivities: { key: string; fileId: string }[] }>();
  for (const topic of topics) {
    const main = topic.files.find((f) => f.primary)?.file;
    if (!main) continue;
    const lesson = lessonNumber(main);
    const label = labels.get(main.drive_file_id);
    const prefix = lesson === null && label && topic.key.startsWith("course:") ? topic.key.replace(/:[^:]+:[^:]+$/, "") : topic.key.slice(0, topic.key.lastIndexOf(":"));
    const key = `${topic.subject}|${topic.kind}|${prefix}|${lesson ?? (label ? normalizeName(label) : main.drive_file_id)}`;
    const folder = main.folder_path.split("/").find((part) => /\b(?:video\s*aula|aula)\s*\d+\s*[-–:]/i.test(part));
    const named = folder?.replace(/^.*?\b(?:video\s*aula|aula)\s*\d+\s*[-–:]\s*/i, "").trim();
    const title = named || label || topic.title;
    const group = groups.get(key) ?? { ...topic, key: `${prefix}:group:${topic.kind}:${lesson ?? (label ? normalizeName(label) : main.drive_file_id)}`, title: title.slice(0, 240), files: [], activityFileIds: [], previousActivities: [] };
    group.previousActivities.push({ key: topic.key, fileId: main.drive_file_id });
    if (!group.activityFileIds.includes(main.drive_file_id)) group.activityFileIds.push(main.drive_file_id);
    for (const entry of topic.files) if (!group.files.some((f) => f.file.drive_file_id === entry.file.drive_file_id)) group.files.push({ file: entry.file, primary: group.files.length === 0 });
    groups.set(key, group);
  }
  return [...groups.values()].map((topic, sortOrder) => ({ ...topic, sortOrder }));
}

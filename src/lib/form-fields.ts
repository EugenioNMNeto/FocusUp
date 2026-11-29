export type FormValues = Record<string, string | boolean>;

export function reconcileFields(previous: FormValues, baseline: FormValues, next: FormValues): FormValues {
  const values = { ...previous };
  for (const [name, value] of Object.entries(next)) {
    if (name !== "id" && previous[name] === baseline[name]) values[name] = value;
  }
  return values;
}

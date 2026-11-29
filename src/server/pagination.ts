type Page<T> = { data: T[] | null; count: number | null; error: { code: string } | null };

export async function readAllPages<T>(fetchPage: (from: number, to: number) => PromiseLike<Page<T>>): Promise<{ data: T[] | null; error: { code: string } | null }> {
  const data: T[] = [];
  for (;;) {
    const page = await fetchPage(data.length, data.length + 499);
    if (page.error) return { data: null, error: page.error };
    const rows = page.data ?? [];
    data.push(...rows);
    if (page.count !== null ? data.length >= page.count : rows.length < 500) return { data, error: null };
    if (!rows.length) return { data: null, error: { code: "incomplete_page" } };
  }
}

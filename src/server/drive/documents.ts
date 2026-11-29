import "server-only";
import { DriveError } from "./google";

export async function extractDocumentText(document: { mimeType: string; bytes: Uint8Array }, options: { excerpt?: boolean } = {}): Promise<string> {
  if (document.bytes.length > 10 * 1024 * 1024) throw new DriveError("invalid_metadata");
  if (document.mimeType === "text/plain") {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(document.bytes);
    if (!options.excerpt && text.length > 500000) throw new DriveError("invalid_metadata");
    return options.excerpt ? text.slice(0, 6000) : text;
  }
  if (document.mimeType !== "application/pdf") throw new DriveError("invalid_metadata");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // PDF.js 6 removed the eval option; only its text API is used, never document actions.
  const task = getDocument({ data: document.bytes.slice(), useSystemFonts: true, disableFontFace: true, verbosity: 0 });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([(async () => {
      const pdf = await task.promise;
      if (pdf.numPages > (options.excerpt ? 2000 : 100)) throw new DriveError("invalid_metadata");
      const pages: string[] = []; let size = 0;
      for (let number = 1; number <= (options.excerpt ? Math.min(6, pdf.numPages) : pdf.numPages); number++) {
        const page = await pdf.getPage(number), content = await page.getTextContent();
        let lineY: number | null = null, text = "";
        for (const item of content.items) if ("str" in item) {
          const y = item.transform[5] as number;
          if (lineY !== null && Math.abs(y - lineY) > 3) text += "\n";
          text += item.str + (item.hasEOL ? "\n" : " "); lineY = y;
        }
        size += text.length; if (!options.excerpt && size > 500000) throw new DriveError("invalid_metadata");
        pages.push(text); page.cleanup();
        if (options.excerpt && size >= 6000) break;
      }
      return options.excerpt ? pages.join("\n\n").slice(0, 6000) : pages.join("\n\n");
    })(), new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new DriveError("invalid_metadata")), 15000); })]);
  } catch { throw new DriveError("invalid_metadata"); }
  finally { clearTimeout(timeout); await task.destroy(); }
}

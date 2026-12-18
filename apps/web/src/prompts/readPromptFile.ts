import { t } from '../i18n/strings';
import { strFromU8, unzipSync } from 'fflate';

export const acceptedPromptFiles = '.md,.markdown,.txt,.docx';
export const maxPromptBytes = 2_000_000;

const decodeXml = (text: string) =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Extracts a Word file's text; heading styles become Markdown headings (#). */
export function docxToText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, { filter: (file) => file.name === 'word/document.xml' });
  const xml = files['word/document.xml'];
  if (!xml) throw new Error(t().notDocx);
  const body = strFromU8(xml);
  const paragraphs = body.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [];
  return paragraphs
    .map((paragraph) => {
      const text = decodeXml(
        (paragraph.match(/<w:t[^>]*>[\s\S]*?<\/w:t>|<w:tab\/>|<w:br\/>/g) ?? [])
          .map((run) => (run === '<w:tab/>' ? '\t' : run === '<w:br/>' ? '\n' : run.replace(/<[^>]+>/g, '')))
          .join(''),
      );
      const level = paragraph.match(/<w:pStyle w:val="(?:Heading|Balk|Başlık)(\d)"/i)?.[1] ?? (/<w:pStyle w:val="Title"/.test(paragraph) ? '1' : null);
      const bullet = /<w:numPr>/.test(paragraph);
      if (!text.trim()) return '';
      if (level) return `${'#'.repeat(Number(level))} ${text.trim()}`;
      return bullet ? `- ${text.trim()}` : text;
    })
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function readPromptFile(file: File): Promise<string> {
  if (file.size > maxPromptBytes) throw new Error(t().tooBig);
  const name = file.name.toLowerCase();
  if (name.endsWith('.doc')) throw new Error(t().oldDoc);
  if (name.endsWith('.docx')) return docxToText(new Uint8Array(await file.arrayBuffer()));
  if (!/\.(md|markdown|txt)$/.test(name)) throw new Error(t().unsupported);
  return (await file.text()).replace(/\r\n/g, '\n').trim();
}

/** Returns the prompt's headings in order, to show which sections the work plan covers. */
export function promptSections(text: string, limit = 30): string[] {
  const headings = text.split('\n').flatMap((line) => {
    const match = line.match(/^(#{1,2})\s+(.+?)\s*#*$/);
    const title = match?.[2]?.replace(/\*\*/g, '').trim();
    return match && title && !/^untitled$/i.test(title) ? [{ level: match[1]!.length, title }] : [];
  });
  // With enough top-level headings, leave sub-headings out of the list.
  const top = headings.filter((heading) => heading.level === 1);
  return (top.length >= 3 ? top : headings).map((heading) => heading.title).slice(0, limit);
}

export const wordCount = (text: string) => (text.match(/\S+/g) ?? []).length;

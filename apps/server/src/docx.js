import { strFromU8, unzipSync } from 'fflate';

const decodeXml = (text) =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Extracts the text of a Word (.docx) file; headings get #, list items get -. */
export function docxToMarkdown(bytes) {
  const files = unzipSync(bytes, { filter: (file) => file.name === 'word/document.xml' });
  const xml = files['word/document.xml'];
  if (!xml) throw new Error('This does not look like a Word (.docx) file.');
  const paragraphs = strFromU8(xml).match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [];
  return paragraphs.map((paragraph) => {
    const text = decodeXml((paragraph.match(/<w:t[^>]*>[\s\S]*?<\/w:t>|<w:tab\/>|<w:br\/>/g) ?? [])
      .map((run) => (run === '<w:tab/>' ? '\t' : run === '<w:br/>' ? '\n' : run.replace(/<[^>]+>/g, ''))).join(''));
    if (!text.trim()) return '';
    const level = paragraph.match(/<w:pStyle w:val="(?:Heading|Balk|Başlık)(\d)"/i)?.[1] ?? (/<w:pStyle w:val="Title"/.test(paragraph) ? '1' : null);
    if (level) return `${'#'.repeat(Number(level))} ${text.trim()}`;
    return /<w:numPr>/.test(paragraph) ? `- ${text.trim()}` : text;
  }).join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

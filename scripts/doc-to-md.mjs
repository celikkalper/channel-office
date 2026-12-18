// Usage: npm run doc -- <file.docx|file.md|file.txt> <target.md>
// Turns a Word document into Markdown Claude can read; copies .md and .txt files as they are.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { docxToMarkdown } from '../apps/server/src/docx.js';

const [source, target] = process.argv.slice(2);
if (!source || !target) {
  console.error('Usage: npm run doc -- <source> <target.md>');
  process.exit(1);
}
mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
const extension = path.extname(source).toLowerCase();
if (extension === '.docx') {
  writeFileSync(target, docxToMarkdown(new Uint8Array(readFileSync(source))));
} else if (['.md', '.markdown', '.txt'].includes(extension)) {
  copyFileSync(source, target);
} else {
  console.error(extension === '.doc' ? 'Old .doc files cannot be read; save it as .docx in Word.' : `Unsupported file type: ${extension}`);
  process.exit(1);
}
console.log(`Done: ${target}`);

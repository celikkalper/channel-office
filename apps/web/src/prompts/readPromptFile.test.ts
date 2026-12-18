import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { docxToText, promptSections } from './readPromptFile';

const docx = (body: string) => zipSync({ 'word/document.xml': strToU8(`<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`) });
const p = (text: string, style = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

describe('prompt dosyaları', () => {
  it('Word dosyasından başlıkları ve metni okur', () => {
    const text = docxToText(docx(p('MASTER PROMPT', 'Heading1') + p('Rol &amp; görev') + p('Pazar analizi', 'Heading2')));
    expect(text).toBe('# MASTER PROMPT\n\nRol & görev\n\n## Pazar analizi');
  });

  it('Word olmayan zip dosyasını reddeder', () => {
    expect(() => docxToText(zipSync({ 'a.txt': strToU8('x') }))).toThrow();
  });

  it('prompt başlıklarını sırayla bulur', () => {
    expect(promptSections('# Untitled\n# YOUTUBE MASTER PROMPT v3\ntext\n## 1. ROLE & MISSION\n### alt\n# 2. PROJECT INPUTS')).toEqual(['YOUTUBE MASTER PROMPT v3', '1. ROLE & MISSION', '2. PROJECT INPUTS']);
  });
});

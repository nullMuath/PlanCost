/** Read the text of a requirements document. Everything happens in the browser; readers are loaded only when needed. */
import { say } from '../i18n';
const MAX_BYTES = 20 * 1024 * 1024;
export const DOCUMENT_TYPES = '.pdf,.docx,.txt,.md,.csv,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function readPdf(file: File): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      pages.push(items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join(''));
    }
    return pages.join('\n');
  } finally {
    await task.destroy();
  }
}

async function readWord(file: File): Promise<string> {
  const { default: mammoth } = await import('mammoth');
  return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value.replace(/\n\n/g, '\n');
}

/** Throws an error whose message says what to do instead. */
export async function readDocument(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_BYTES) throw new Error(say('This file is larger than 20 MB. Paste the requirements section instead.'));
  if (name.endsWith('.doc')) throw new Error(say('This is an old Word format. Save it as .docx or PDF and try again.'));
  const read = name.endsWith('.pdf') ? readPdf : name.endsWith('.docx') ? readWord : /\.(txt|md|csv)$/.test(name) || file.type.startsWith('text/') ? (f: File) => f.text() : null;
  if (!read) throw new Error(say('Choose a PDF, Word (.docx) or text file.'));
  let text: string;
  try {
    text = await read(file);
  } catch {
    throw new Error(say('This file could not be read. It may be damaged or protected. Paste the text instead.'));
  }
  text = text
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text.length < 10) throw new Error(say('No text was found. A scanned document has only pictures of text, so paste the text instead.'));
  return text;
}

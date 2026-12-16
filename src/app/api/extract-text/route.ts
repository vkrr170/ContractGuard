import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { inspectDocumentCompleteness } from '@/lib/document-inspector';

if (typeof global !== 'undefined' && !(global as Record<string, unknown>).DOMMatrix) {
  (global as Record<string, unknown>).DOMMatrix = class DOMMatrix {
    constructor() {}
  };
}

interface ExtractedDocMeta {
  fileName: string;
  fileType: 'pdf' | 'docx' | 'text';
  pages: number;
  wordCount: number;
  unreadablePages: number[];
}

async function extractPdfWithPageMarkers(buffer: Buffer): Promise<{
  text: string;
  numPages: number;
  perPageChars: number[];
}> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pdfParse = require('pdf-parse/lib/pdf-parse.js');
  const perPageChars: number[] = [];
  let pageCounter = 0;

  const pagerender = async (pageData: {
    getTextContent: (opts: {
      normalizeWhitespace: boolean;
      disableCombineTextItems: boolean;
    }) => Promise<{ items: Array<{ str: string; transform: number[] }> }>;
  }) => {
    pageCounter += 1;
    const currentPage = pageCounter;
    const textContent = await pageData.getTextContent({
      normalizeWhitespace: false,
      disableCombineTextItems: false,
    });

    let lastY: number | undefined;
    let pageText = '';
    for (const item of textContent.items) {
      if (lastY === item.transform[5] || lastY === undefined) {
        pageText += item.str;
      } else {
        pageText += '\n' + item.str;
      }
      lastY = item.transform[5];
    }

    const clean = pageText.trim();
    perPageChars.push(clean.replace(/\s+/g, '').length);
    return `\n[Page ${currentPage}]\n${clean}`;
  };

  const data = await pdfParse(buffer, { pagerender });
  return {
    text: (data.text || '').trim(),
    numPages: data.numpages || perPageChars.length || 1,
    perPageChars,
  };
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const formData = await req.formData();
  const multiFiles = formData.getAll('files').filter((f): f is File => f instanceof File);
  const singleFile = formData.get('file');
  const files: File[] =
    multiFiles.length > 0
      ? multiFiles
      : singleFile instanceof File
        ? [singleFile]
        : [];

  if (files.length === 0) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  const combinedSections: string[] = [];
  const documents: ExtractedDocMeta[] = [];
  let totalNumPages = 0;
  const combinedPerPageChars: number[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const buffer = Buffer.from(await file.arrayBuffer());
    const mime = (file.type || '').toLowerCase();
    const lowerName = file.name.toLowerCase();

    try {
      if (mime === 'application/pdf' || lowerName.endsWith('.pdf')) {
        let extracted;
        try {
          extracted = await extractPdfWithPageMarkers(buffer);
        } catch (pdfErr: unknown) {
          const msg = pdfErr instanceof Error ? pdfErr.message : String(pdfErr);
          const name = pdfErr instanceof Error ? pdfErr.name : '';
          if (/password|encrypted/i.test(msg) || /password/i.test(name)) {
            return NextResponse.json(
              {
                error: `"${file.name}" is password-protected or encrypted. Please remove the password and upload an unlocked PDF.`,
                code: 'PASSWORD_PROTECTED',
              },
              { status: 422 }
            );
          }
          throw pdfErr;
        }

        totalNumPages += extracted.numPages;
        combinedPerPageChars.push(...extracted.perPageChars);

        const unreadablePages = extracted.perPageChars
          .map((chars, idx) => (chars < 30 ? idx + 1 : -1))
          .filter(n => n > 0);

        documents.push({
          fileName: file.name,
          fileType: 'pdf',
          pages: extracted.numPages,
          wordCount: extracted.text.split(/\s+/).filter(Boolean).length,
          unreadablePages,
        });

        combinedSections.push(
          files.length > 1
            ? `=== [Document ${i + 1}: ${file.name}] ===\n${extracted.text}`
            : extracted.text
        );
      } else if (
        mime ===
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        lowerName.endsWith('.docx')
      ) {
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ buffer });
        const docText = (result.value || '').trim();
        totalNumPages += Math.max(1, Math.ceil(docText.split(/\s+/).length / 380));
        documents.push({
          fileName: file.name,
          fileType: 'docx',
          pages: Math.max(1, Math.ceil(docText.split(/\s+/).length / 380)),
          wordCount: docText.split(/\s+/).filter(Boolean).length,
          unreadablePages: [],
        });
        combinedSections.push(
          files.length > 1
            ? `=== [Document ${i + 1}: ${file.name}] ===\n${docText}`
            : docText
        );
      } else if (mime === 'application/msword' || lowerName.endsWith('.doc')) {
        // Check if it's actually a ZIP-based DOCX renamed .doc; binary OLE .doc is unsupported by mammoth
        const isZip = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
        if (!isZip) {
          return NextResponse.json(
            {
              error: `"${file.name}" is a legacy binary .doc file. Please convert it to .docx or PDF before uploading.`,
              code: 'UNSUPPORTED_LEGACY_DOC',
            },
            { status: 400 }
          );
        }
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ buffer });
        const docText = (result.value || '').trim();
        documents.push({
          fileName: file.name,
          fileType: 'docx',
          pages: Math.max(1, Math.ceil(docText.split(/\s+/).length / 380)),
          wordCount: docText.split(/\s+/).filter(Boolean).length,
          unreadablePages: [],
        });
        combinedSections.push(
          files.length > 1
            ? `=== [Document ${i + 1}: ${file.name}] ===\n${docText}`
            : docText
        );
      } else if (
        mime.startsWith('text/') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md')
      ) {
        const docText = buffer.toString('utf8').trim();
        documents.push({
          fileName: file.name,
          fileType: 'text',
          pages: 1,
          wordCount: docText.split(/\s+/).filter(Boolean).length,
          unreadablePages: [],
        });
        combinedSections.push(
          files.length > 1
            ? `=== [Document ${i + 1}: ${file.name}] ===\n${docText}`
            : docText
        );
      } else {
        return NextResponse.json(
          { error: `Unsupported file type for "${file.name}". Upload PDF, DOCX, or TXT.` },
          { status: 400 }
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      return NextResponse.json(
        { error: `Failed to parse "${file.name}": ${msg}` },
        { status: 500 }
      );
    }
  }

  const combinedText = combinedSections.join('\n\n').trim();
  const completeness = inspectDocumentCompleteness(combinedText, {
    numPages: totalNumPages || undefined,
    perPageChars: combinedPerPageChars.length > 0 ? combinedPerPageChars : undefined,
    fileNames: files.map(f => f.name),
  });

  return NextResponse.json({
    text: combinedText,
    documents,
    completeness,
  });
}

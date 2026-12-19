import zlib from "node:zlib";

export const MAX_RESUME_BYTES = 2 * 1024 * 1024; // 2 MB strict cap
const MAX_UNCOMPRESSED_BYTES = 4 * 1024 * 1024; // ZIP bomb guard

export interface ExtractedResumeTextResult {
  ok: boolean;
  text: string;
  fileType: "txt" | "md" | "docx" | "pdf";
  warning: string | null;
  error: string | null;
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const n = Number.parseInt(hex, 16);
      return Number.isFinite(n) && n >= 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : " ";
    })
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : " ";
    });
}

/**
 * Pure-Node in-memory DOCX text extractor (never writes any temp file to disk).
 * Reads ZIP local/central directory entries and inflates `word/document.xml`
 * with strict size bounds to guard against zip bombs.
 */
function extractDocxText(buffer: Buffer): ExtractedResumeTextResult {
  // Locate End of Central Directory (EOCD) signature: 0x06054b50
  let eocdOffset = -1;
  const searchStart = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= searchStart; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return {
      ok: false,
      text: "",
      fileType: "docx",
      warning: null,
      error: "Invalid DOCX archive structure. Try pasting your resume text directly.",
    };
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  let ptr = cdOffset;

  for (let e = 0; e < totalEntries && ptr + 46 <= buffer.length; e += 1) {
    if (buffer.readUInt32LE(ptr) !== 0x02014b50) break;
    const compressionMethod = buffer.readUInt16LE(ptr + 10);
    const compressedSize = buffer.readUInt32LE(ptr + 20);
    const uncompressedSize = buffer.readUInt32LE(ptr + 24);
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42);
    if (ptr + 46 + nameLen > buffer.length) break;
    const name = buffer.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8");
    const nextPtr = ptr + 46 + nameLen + extraLen + commentLen;
    if (nextPtr <= ptr) break;
    ptr = nextPtr;

    if (name !== "word/document.xml") continue;

    if (
      uncompressedSize === 0xffffffff ||
      compressedSize === 0xffffffff ||
      uncompressedSize > MAX_UNCOMPRESSED_BYTES ||
      compressedSize > MAX_RESUME_BYTES
    ) {
      return {
        ok: false,
        text: "",
        fileType: "docx",
        warning: null,
        error: "DOCX document XML exceeds safe processing limits.",
      };
    }

    if (localHeaderOffset + 30 > buffer.length) break;
    const lhNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    if (dataStart < 0 || dataStart + compressedSize > buffer.length) {
      return {
        ok: false,
        text: "",
        fileType: "docx",
        warning: null,
        error: "Invalid or truncated DOCX archive. Try pasting your resume text directly.",
      };
    }
    const slice = buffer.subarray(dataStart, dataStart + compressedSize);

    let xmlBuffer: Buffer;
    if (compressionMethod === 0) {
      xmlBuffer = slice;
    } else if (compressionMethod === 8) {
      try {
        xmlBuffer = zlib.inflateRawSync(slice, { maxOutputLength: MAX_UNCOMPRESSED_BYTES });
      } catch {
        return {
          ok: false,
          text: "",
          fileType: "docx",
          warning: null,
          error: "Could not decompress this DOCX file. It may be corrupted or exceed safe size limits.",
        };
      }
    } else {
      return {
        ok: false,
        text: "",
        fileType: "docx",
        warning: null,
        error: "Unsupported DOCX compression method. Paste your resume text instead.",
      };
    }

    const xml = xmlBuffer.toString("utf8");
    const text = decodeXmlEntities(
      xml
        .replace(/<w:tab\/>/g, " ")
        .replace(/<w:br[^>]*\/>/g, "\n")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
    )
      .replace(/[ \t]+/g, " ")
      .replace(/\n\s*\n+/g, "\n\n")
      .trim();

    return {
      ok: true,
      text: text.slice(0, 30000),
      fileType: "docx",
      warning:
        text.length < 40
          ? "Very little text could be extracted from this DOCX file. Review or paste missing content manually."
          : null,
      error: null,
    };
  }

  return {
    ok: false,
    text: "",
    fileType: "docx",
    warning: null,
    error: "No readable word/document.xml found inside DOCX archive.",
  };
}

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function extractTextFromPdfStream(streamText: string): string[] {
  const chunks: string[] = [];
  // Simple literal strings inside Tj / TJ operators
  const tjMatches = streamText.match(/\((?:\\.|[^\\()])*\)\s*Tj/g) ?? [];
  for (const m of tjMatches) {
    const inner = m.slice(1, m.lastIndexOf(")"));
    const clean = unescapePdfLiteral(inner).trim();
    if (clean) chunks.push(clean);
  }
  const arrayMatches = streamText.match(/\[(?:[\s\S]*?)\]\s*TJ/g) ?? [];
  for (const arr of arrayMatches) {
    const parts = arr.match(/\((?:\\.|[^\\()])*\)/g) ?? [];
    const joined = parts
      .map((p) => unescapePdfLiteral(p.slice(1, -1)))
      .join("")
      .trim();
    if (joined) chunks.push(joined);
  }
  return chunks;
}

/**
 * Pure-Node best-effort in-memory PDF text extractor (zero disk writes).
 * Inflates FlateDecode streams safely; clearly advises pasting text when a PDF
 * is scanned/image-only or uses compressed font CMaps.
 */
function extractPdfText(buffer: Buffer): ExtractedResumeTextResult {
  const header = buffer.subarray(0, 5).toString("latin1");
  if (header !== "%PDF-") {
    return {
      ok: false,
      text: "",
      fileType: "pdf",
      warning: null,
      error: "File does not appear to be a valid PDF document.",
    };
  }

  const rawLatin = buffer.toString("latin1");
  const pieces: string[] = [];
  let cursor = 0;

  while (cursor < rawLatin.length && pieces.length < 4000) {
    const streamIdx = rawLatin.indexOf("stream", cursor);
    if (streamIdx === -1) break;
    const dictStart = Math.max(0, streamIdx - 240);
    const dictHeader = rawLatin.slice(dictStart, streamIdx);
    let dataStart = streamIdx + 6;
    if (rawLatin[dataStart] === "\r" && rawLatin[dataStart + 1] === "\n") dataStart += 2;
    else if (rawLatin[dataStart] === "\n" || rawLatin[dataStart] === "\r") dataStart += 1;

    const endIdx = rawLatin.indexOf("endstream", dataStart);
    if (endIdx === -1) break;

    const streamBuf = buffer.subarray(dataStart, endIdx);
    cursor = endIdx + 9;

    let decoded: string | null = null;
    if (/\/FlateDecode/i.test(dictHeader)) {
      try {
        const inflated = zlib.inflateSync(streamBuf, {
          maxOutputLength: MAX_UNCOMPRESSED_BYTES,
        });
        decoded = inflated.toString("latin1");
      } catch {
        decoded = null;
      }
    } else if (!/\/Image|\/DCTDecode|\/JPXDecode/i.test(dictHeader)) {
      decoded = streamBuf.toString("latin1");
    }

    if (decoded && /BT\b/.test(decoded)) {
      pieces.push(...extractTextFromPdfStream(decoded));
    }
  }

  const text = pieces
    .join(" ")
    .replace(/[^\x09\x0A\x20-\x7E₹]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length < 30) {
    return {
      ok: false,
      text: "",
      fileType: "pdf",
      warning: null,
      error:
        "Could not extract readable text from this PDF (it may be scanned or use custom font encoding). Please copy and paste your resume text directly.",
    };
  }

  return {
    ok: true,
    text: text.slice(0, 30000),
    fileType: "pdf",
    warning:
      "PDF extraction is best-effort and processed strictly in memory. Review the extracted text before relying on the heuristic checks.",
    error: null,
  };
}

/**
 * Extracts plain text from an uploaded resume buffer strictly in memory.
 * Zero temporary files written to disk; caller discards buffer immediately.
 */
export function extractResumeBufferText(
  fileName: string,
  buffer: Buffer
): ExtractedResumeTextResult {
  if (buffer.length === 0) {
    return {
      ok: false,
      text: "",
      fileType: "txt",
      warning: null,
      error: "Selected file is empty.",
    };
  }
  if (buffer.length > MAX_RESUME_BYTES) {
    return {
      ok: false,
      text: "",
      fileType: "txt",
      warning: null,
      error: "File exceeds the 2 MB limit.",
    };
  }

  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith(".txt") || lowerName.endsWith(".md")) {
    return {
      ok: true,
      text: buffer.toString("utf8").slice(0, 30000),
      fileType: lowerName.endsWith(".md") ? "md" : "txt",
      warning: null,
      error: null,
    };
  }

  if (lowerName.endsWith(".docx")) {
    return extractDocxText(buffer);
  }

  if (lowerName.endsWith(".pdf")) {
    return extractPdfText(buffer);
  }

  return {
    ok: false,
    text: "",
    fileType: "txt",
    warning: null,
    error: "Supported formats: .txt, .md, .docx, or .pdf.",
  };
}

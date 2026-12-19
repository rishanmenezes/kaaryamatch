import { NextResponse } from "next/server";
import {
  extractResumeBufferText,
  MAX_RESUME_BYTES,
} from "@/lib/candidate/document-text-extractor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ephemeral, zero-storage resume text extraction endpoint for .docx / .pdf files.
 * - Requires explicit candidate consent flag (`consent === "true"`).
 * - Processes strictly in memory (zero disk writes, zero DB inserts, zero logs).
 * - Returns `Cache-Control: no-store`.
 * - Never sends uploaded text to any external AI service.
 */
export async function POST(req: Request) {
  try {
    const contentLengthHeader = req.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      // Reject obviously oversized multipart bodies before buffering into memory.
      if (Number.isFinite(contentLength) && contentLength > MAX_RESUME_BYTES + 256 * 1024) {
        return NextResponse.json(
          { error: "File must be non-empty and under 2 MB." },
          { status: 413, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    const formData = await req.formData();
    const consent = formData.get("consent");
    if (consent !== "true") {
      return NextResponse.json(
        { error: "Explicit processing consent is required before uploading a resume file." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Select a .docx, .pdf, .txt, or .md file." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (file.size === 0 || file.size > MAX_RESUME_BYTES) {
      return NextResponse.json(
        { error: "File must be non-empty and under 2 MB." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    let buffer: Buffer | null = Buffer.from(await file.arrayBuffer());
    try {
      const result = extractResumeBufferText(file.name, buffer);
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error ?? "Unable to extract text from file." },
          { status: 422, headers: { "Cache-Control": "no-store" } }
        );
      }

      return NextResponse.json(
        {
          text: result.text,
          fileType: result.fileType,
          warning: result.warning,
          ephemeralNote:
            "Processed strictly in memory and discarded immediately. Nothing was saved to disk, database, or external AI services.",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    } finally {
      // Zero sensitive bytes explicitly before releasing reference
      if (buffer) {
        buffer.fill(0);
        buffer = null;
      }
    }
  } catch {
    return NextResponse.json(
      { error: "Failed to process resume file." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

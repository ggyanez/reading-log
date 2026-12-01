import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { isValidExportToken } from "@/lib/auth";
import { TRACKS, type Library } from "@/lib/books";
import { APP_TIME_ZONE, dayKey } from "@/lib/time";

// Full read-only JSON dump for scripts and scheduled LLM summaries, which
// can only do a plain GET. The one route that doesn't call requireSession():
// it's authorized by ?token= (EXPORT_TOKEN) and the proxy lets it through.
// Keys are in Spanish because the consumers are Spanish prompts (like gym-log).
type Row = Record<string, unknown>;

export async function GET(request: NextRequest) {
  if (!isValidExportToken(request.nextUrl.searchParams.get("token"))) {
    return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  const db = getDb();
  const [sessions, books] = await Promise.all([
    db.execute(
      `SELECT s.read_at, s.minutes, b.title, b.author, b.library, b.category
       FROM sessions s JOIN books b ON b.id = s.book_id
       ORDER BY s.read_at`,
    ),
    db.execute(
      `SELECT title, author, library, category, status, rating
       FROM books WHERE removed_at IS NULL
       ORDER BY library, title`,
    ),
  ]);

  return NextResponse.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    zonaHoraria: APP_TIME_ZONE,
    sesiones: sessions.rows.map((row) => {
      const r = row as Row;
      const readAt = String(r.read_at);
      return {
        fecha: readAt,
        dia: dayKey(readAt),
        minutos: Number(r.minutes),
        libro: String(r.title),
        autor: optional(r.author),
        track: TRACKS[String(r.library) as Library].label,
        categoria: optional(r.category),
      };
    }),
    libros: books.rows.map((row) => {
      const r = row as Row;
      return {
        titulo: String(r.title),
        autor: optional(r.author),
        track: TRACKS[String(r.library) as Library].label,
        categoria: optional(r.category),
        estado: optional(r.status),
        rating: optional(r.rating),
      };
    }),
  });
}

function optional(value: unknown): string | null {
  return value === null || value === undefined || value === "" ? null : String(value);
}

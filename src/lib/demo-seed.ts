import "server-only";
import type { InStatement } from "@libsql/client";
import { addDays, dayKey } from "./time";

// Sample library and reading history for the demo deployment. Dates are
// generated relative to the moment of the reset, so the demo always shows
// "this week" activity. A fixed PRNG seed keeps every reset identical.

type DemoBook = {
  id: string;
  library: "informatica" | "general";
  title: string;
  author: string;
  category: string;
  status: string;
  rating: string | null;
};

const BOOKS: DemoBook[] = [
  { id: "demo-ddia", library: "informatica", title: "Designing Data-Intensive Applications", author: "Martin Kleppmann", category: "Ingeniería de Software", status: "Leyendo", rating: null },
  { id: "demo-pragmatic", library: "informatica", title: "The Pragmatic Programmer", author: "David Thomas, Andrew Hunt", category: "Ingeniería de Software", status: "Leído", rating: "🔥 Imprescindible" },
  { id: "demo-refactoring", library: "informatica", title: "Refactoring", author: "Martin Fowler", category: "Ingeniería de Software", status: "Leído", rating: "✅ Útil" },
  { id: "demo-clean-arch", library: "informatica", title: "Clean Architecture", author: "Robert C. Martin", category: "Arquitectura", status: "En Cola", rating: null },
  { id: "demo-ai-eng", library: "informatica", title: "AI Engineering", author: "Chip Huyen", category: "Inteligencia Artificial", status: "Listo para empezar", rating: null },
  { id: "demo-grokking", library: "informatica", title: "Grokking Algorithms", author: "Aditya Bhargava", category: "Algoritmos", status: "Listo para empezar", rating: null },
  { id: "demo-staff", library: "informatica", title: "Staff Engineer", author: "Will Larson", category: "Liderazgo técnico", status: "Lista de deseos", rating: null },
  { id: "demo-carnegie", library: "general", title: "Cómo ganar amigos e influir sobre las personas", author: "Dale Carnegie", category: "Relaciones y Habilidades Interpersonales", status: "Leyendo", rating: null },
  { id: "demo-habitos", library: "general", title: "Hábitos atómicos", author: "James Clear", category: "Productividad", status: "Leído", rating: "✅ Útil" },
  { id: "demo-frankl", library: "general", title: "El hombre en busca de sentido", author: "Viktor Frankl", category: "Mentalidad", status: "Leído", rating: "🔥 Imprescindible" },
  { id: "demo-padre-rico", library: "general", title: "Padre rico, padre pobre", author: "Robert Kiyosaki", category: "Finanzas y Negocios", status: "En Cola", rating: null },
  { id: "demo-deep-work", library: "general", title: "Deep Work", author: "Cal Newport", category: "Productividad", status: "Listo para empezar", rating: null },
  { id: "demo-voss", library: "general", title: "Rompe la barrera del no", author: "Chris Voss", category: "Influencia / Persuasión / Negociación", status: "Lista de deseos", rating: null },
  { id: "demo-ficciones", library: "general", title: "Ficciones", author: "Jorge Luis Borges", category: "Literatura", status: "Encargado", rating: null },
  { id: "demo-sapiens", library: "general", title: "Sapiens", author: "Yuval Noah Harari", category: "Historia", status: "Pospuesto/Descartado", rating: null },
];

// Which book each track was on, by how many days ago (first match wins).
const CAREER_PLAN = [
  { fromDaysAgo: 32, bookId: "demo-ddia" },
  { fromDaysAgo: 56, bookId: "demo-refactoring" },
  { fromDaysAgo: 83, bookId: "demo-pragmatic" },
];
const PERSONAL_PLAN = [
  { fromDaysAgo: 37, bookId: "demo-carnegie" },
  { fromDaysAgo: 59, bookId: "demo-frankl" },
  { fromDaysAgo: 83, bookId: "demo-habitos" },
];
const HISTORY_DAYS = 84;
// A quieter stretch, so the weekly chart isn't a flat line.
const SLOW_WEEK = { fromDaysAgo: 27, toDaysAgo: 21 };

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bookFor(plan: { fromDaysAgo: number; bookId: string }[], daysAgo: number): string {
  return plan.find((p) => daysAgo <= p.fromDaysAgo)?.bookId ?? plan[plan.length - 1].bookId;
}

// Argentina has no DST, so a fixed offset is exact.
function atLocal(key: string, hour: number, minute: number): Date {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return new Date(`${key}T${hh}:${mm}:00-03:00`);
}

type DemoSession = { bookId: string; minutes: number; readAt: string };

function buildSessions(now: Date): DemoSession[] {
  const random = mulberry32(20260929);
  const pick = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const today = dayKey(now);
  const sessions: DemoSession[] = [];

  for (let daysAgo = HISTORY_DAYS - 1; daysAgo >= 0; daysAgo--) {
    const key = addDays(today, -daysAgo);
    const weekend = [0, 6].includes(new Date(`${key}T12:00:00Z`).getUTCDay());
    const slow = daysAgo >= SLOW_WEEK.toDaysAgo && daysAgo <= SLOW_WEEK.fromDaysAgo;
    const factor = slow ? 0.35 : 1;

    // Career reading: weekday mornings, less on weekends.
    if (random() < (weekend ? 0.35 : 0.75) * factor) {
      sessions.push({
        bookId: bookFor(CAREER_PLAN, daysAgo),
        minutes: pick(4, 12) * 5,
        readAt: atLocal(key, pick(7, 9), pick(0, 11) * 5).toISOString(),
      });
    }
    // Personal reading: at night, sometimes past 21:00 (next day in UTC).
    if (random() < (weekend ? 0.8 : 0.6) * factor) {
      sessions.push({
        bookId: bookFor(PERSONAL_PLAN, daysAgo),
        minutes: pick(2, 9) * 5,
        readAt: atLocal(key, pick(21, 23), pick(0, 11) * 5).toISOString(),
      });
    }
  }

  return sessions.filter((s) => new Date(s.readAt) <= now);
}

/** Statements that wipe the database and load the sample data. Run as one write batch. */
export function demoResetStatements(now = new Date()): InStatement[] {
  const nowIso = now.toISOString();
  return [
    "DELETE FROM sessions",
    "DELETE FROM books",
    "DELETE FROM settings",
    ...BOOKS.map((b) => ({
      sql: `INSERT INTO books (id, library, title, author, category, status, rating,
                               notion_url, notion_edited_at, removed_at, synced_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      args: [b.id, b.library, b.title, b.author, b.category, b.status, b.rating,
        "https://www.notion.so", nowIso, nowIso],
    })),
    ...buildSessions(now).map((s) => ({
      sql: `INSERT INTO sessions (book_id, minutes, read_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)`,
      args: [s.bookId, s.minutes, s.readAt, s.readAt, s.readAt],
    })),
  ];
}

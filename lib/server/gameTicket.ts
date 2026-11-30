import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

// Signed, stateless chess game tickets. The server hands one out when a game
// starts; the result endpoint only accepts a game that carries a valid ticket,
// and records the ticket's game id in chess_games so each ticket counts once.

export type Difficulty = "easy" | "medium" | "hard";
export type Ticket = { gameId: string; startedAt: number; difficulty: Difficulty };

const TICKET_VERSION = "samjoor/chess-ticket/v1";
const MAX_TICKET_AGE_MS = 12 * 60 * 60 * 1000;

function signingKey(): Buffer | null {
  // Prefer a dedicated secret; otherwise derive one from the service role key so
  // no new environment variable is needed to deploy.
  const base = process.env.CHESS_TICKET_SECRET || process.env.SUPABASE_SERVICE_ROLE;
  if (!base) return null;
  return createHmac("sha256", base).update(TICKET_VERSION).digest();
}

const b64url = (buf: Buffer) => buf.toString("base64url");

function mac(key: Buffer, payload: string) {
  return createHmac("sha256", key).update(payload).digest();
}

export function issueTicket(difficulty: Difficulty, now = Date.now()): string | null {
  const key = signingKey();
  if (!key) return null;
  const payload = b64url(Buffer.from(JSON.stringify({ g: randomUUID(), t: now, d: difficulty })));
  return `${payload}.${b64url(mac(key, payload))}`;
}

export function verifyTicket(token: unknown, now = Date.now()): Ticket | null {
  const key = signingKey();
  if (!key || typeof token !== "string" || token.length > 400) return null;

  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;

  const expected = mac(key, payload);
  let given: Buffer;
  try {
    given = Buffer.from(sig, "base64url");
  } catch {
    return null;
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let data: { g?: unknown; t?: unknown; d?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const { g, t, d } = data;
  if (typeof g !== "string" || typeof t !== "number" || !["easy", "medium", "hard"].includes(String(d))) return null;
  if (t > now + 60_000 || now - t > MAX_TICKET_AGE_MS) return null;

  return { gameId: g, startedAt: t, difficulty: d as Difficulty };
}

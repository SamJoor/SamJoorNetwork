import { NextResponse } from "next/server";
import { rateLimit, readJson } from "@/lib/server/apiGuards";
import { issueTicket, type Difficulty } from "@/lib/server/gameTicket";

export const dynamic = "force-dynamic";

// Issues a signed ticket at the start of each game. /api/chess/result only
// accepts finished games that carry one, and each ticket counts once.
export async function POST(req: Request) {
  const limited = rateLimit(req, "chess-start", 20, 60_000);
  if (limited) return limited;

  const body = await readJson<{ difficulty?: unknown }>(req, 512);
  const difficulty = body?.difficulty;
  if (!["easy", "medium", "hard"].includes(String(difficulty))) {
    return NextResponse.json({ error: "Invalid difficulty" }, { status: 400 });
  }

  const ticket = issueTicket(difficulty as Difficulty);
  if (!ticket) return NextResponse.json({ error: "Game tickets unavailable" }, { status: 503 });

  return NextResponse.json({ ticket }, { headers: { "Cache-Control": "no-store" } });
}

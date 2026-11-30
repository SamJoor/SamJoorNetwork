import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/server/supabase";
import { isFen, rateLimit } from "@/lib/server/apiGuards";

const MIN_PLAYS = 3;

function positionKey(fen: string) {
  return fen.split(" ").slice(0, 4).join(" ");
}

export async function GET(req: Request) {
  const limited = rateLimit(req, "chess-learned", 120, 60_000);
  if (limited) return limited;

  const fen = new URL(req.url).searchParams.get("fen");
  if (!fen || !isFen(fen)) return NextResponse.json({ move: null });

  const key = positionKey(fen);

  const { data, error } = await supabaseAdmin
    .from("chess_learned_moves")
    .select("uci, plays, wins, draws, losses")
    .eq("position_key", key);

  // A move needs a few verified games behind it before the bot trusts it, so a
  // single game can't set the book move for everyone.
  const trusted = (data ?? []).filter((r) => (r.plays ?? 0) >= MIN_PLAYS);
  if (error || trusted.length === 0) {
    return NextResponse.json({ move: null });
  }

  const totalPlays = trusted.reduce((a, r) => a + (r.plays ?? 0), 0) || 1;
  const C = 0.9; // exploration

  let bestUci: string | null = null;
  let bestScore = -Infinity;

  for (const r of trusted) {
    const plays = Math.max(1, r.plays ?? 0);
    const wins = r.wins ?? 0;
    const draws = r.draws ?? 0;
    const losses = r.losses ?? 0;

    // AI reward (AI is black in your setup): win=1, draw=0.25, loss=0
    const avg = (wins + 0.25 * draws + 0 * losses) / plays;

    // UCB score = avg + exploration bonus
    const ucb = avg + C * Math.sqrt(Math.log(totalPlays + 1) / plays);

    if (ucb > bestScore) {
      bestScore = ucb;
      bestUci = r.uci;
    }
  }

  return NextResponse.json({ move: bestUci });
}

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/server/supabase";
import { cleanDisplayName, rateLimit, readJson } from "@/lib/server/apiGuards";
import { verifyTicket, type Difficulty } from "@/lib/server/gameTicket";
import { replayGame, type ReplayedGame } from "@/lib/server/chessReplay";

export const dynamic = "force-dynamic";

type Body = {
  ticket: string;
  moves: string[];
  username?: string;
};

type PlayerRow = { elo: number; wins: number; losses: number; draws: number } | null;

const BOT_STATE_ID = "default";
// Bot plays far more games than any single human, so its rating moves slowly
// and stays stable rather than swinging on one player's streak.
const BOT_K = 10;
// Every bot move waits 250ms plus engine time in the browser, so a real game
// can't finish faster than this per bot move.
const MIN_MS_PER_BOT_MOVE = 300;

function clampElo(v: number) {
  return Math.max(100, Math.round(v));
}

function kFactor(difficulty: Difficulty) {
  if (difficulty === "easy") return 16;
  if (difficulty === "hard") return 40;
  return 32;
}

export async function POST(req: Request) {
  const limited = rateLimit(req, "chess-result", 10, 60_000);
  if (limited) return limited;

  const body = await readJson<Partial<Body>>(req, 16_384);
  if (!body) return NextResponse.json({ error: "Invalid payload" }, { status: 400 });

  // 1. The game must have started on this server (signed ticket).
  const ticket = verifyTicket(body.ticket);
  if (!ticket) return NextResponse.json({ error: "Game ticket missing or expired" }, { status: 400 });

  // 2. The result comes from replaying the moves, never from the client's claim.
  const game = replayGame(body.moves);
  if ("error" in game) return NextResponse.json({ error: game.error }, { status: 400 });

  if (Date.now() - ticket.startedAt < game.botMoves.length * MIN_MS_PER_BOT_MOVE) {
    return NextResponse.json({ error: "Game finished faster than the bot can play" }, { status: 400 });
  }

  const hasName = body.username !== undefined && body.username !== "";
  const username = hasName ? cleanDisplayName(body.username, 40) : null;
  if (hasName && !username) {
    return NextResponse.json(
      { error: "Username required (letters, numbers, spaces, - _ . ' only, 2-40 chars)" },
      { status: 400 },
    );
  }

  // 3. Record the game. Its id is the ticket's id, so a ticket can count only once.
  const outcome = game.winner === "draw" ? "draw" : game.winner === "w" ? "win" : "loss";
  const { error: gameErr } = await supabaseAdmin.from("chess_games").insert({
    id: ticket.gameId,
    player_id: username ?? "anonymous",
    player_color: "w",
    ai_level: ticket.difficulty,
    moves_count: game.plies,
    result: outcome,
    reason: game.reason,
    pgn: game.pgn,
    final_fen: game.finalFen,
    duration_ms: Math.min(Date.now() - ticket.startedAt, 2_147_483_647),
  });
  if (gameErr) {
    if (gameErr.code === "23505") {
      return NextResponse.json({ error: "This game was already recorded" }, { status: 409 });
    }
    console.error("insert chess_games error:", gameErr);
    return NextResponse.json({ error: "Failed to save game" }, { status: 500 });
  }

  // 4. Update ratings, then teach the bot from this verified game.
  const score = outcome === "win" ? 1 : outcome === "draw" ? 0.5 : 0;
  const botElo = await currentBotElo();
  let nextElo: number | null = null;
  let playerElo = 800;

  if (username) {
    const saved = await updatePlayer(username, botElo, score, ticket.difficulty);
    if (!saved) return NextResponse.json({ error: "Failed to save result" }, { status: 500 });
    nextElo = saved.next;
    playerElo = saved.before;
  }
  await updateBot(botElo, playerElo, score);
  await learnFromGame(game, outcome);

  return NextResponse.json({ ok: true, elo: nextElo, result: outcome });
}

async function currentBotElo() {
  const { data } = await supabaseAdmin.from("chess_bot_state").select("elo").eq("id", BOT_STATE_ID).maybeSingle();
  return data?.elo ?? 900;
}

async function loadPlayer(username: string): Promise<{ row: PlayerRow } | null> {
  const { data, error } = await supabaseAdmin
    .from("chess_players")
    .select("elo, wins, losses, draws")
    .eq("username", username)
    .maybeSingle();
  if (error) {
    console.error("select chess_players error:", error);
    return null;
  }
  return { row: data };
}

// Compare-and-swap update so two results saved at once can't overwrite each other.
async function updatePlayer(
  username: string,
  botElo: number,
  score: number,
  difficulty: Difficulty,
): Promise<{ before: number; next: number } | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const loaded = await loadPlayer(username);
    if (!loaded) return null;
    const row = loaded.row;

    const currentElo = row?.elo ?? 800;
    const expected = 1 / (1 + Math.pow(10, (botElo - currentElo) / 400));
    const next = {
      elo: clampElo(currentElo + kFactor(difficulty) * (score - expected)),
      wins: (row?.wins ?? 0) + (score === 1 ? 1 : 0),
      losses: (row?.losses ?? 0) + (score === 0 ? 1 : 0),
      draws: (row?.draws ?? 0) + (score === 0.5 ? 1 : 0),
      updated_at: new Date().toISOString(),
    };

    if (!row) {
      const { error } = await supabaseAdmin.from("chess_players").insert({ username, ...next });
      if (!error) return { before: currentElo, next: next.elo };
      if (error.code !== "23505") {
        console.error("insert chess_players error:", error);
        return null;
      }
      continue; // someone created the row first; retry as an update
    }

    const { data, error } = await supabaseAdmin
      .from("chess_players")
      .update(next)
      .eq("username", username)
      .eq("elo", row.elo)
      .eq("wins", row.wins)
      .eq("losses", row.losses)
      .eq("draws", row.draws)
      .select("username");
    if (error) {
      console.error("update chess_players error:", error);
      return null;
    }
    if (data && data.length === 1) return { before: currentElo, next: next.elo };
    // Row changed underneath us: loop reloads and retries.
  }
  return null;
}

async function updateBot(botEloAtStart: number, playerElo: number, score: number) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: bot } = await supabaseAdmin
      .from("chess_bot_state")
      .select("elo, wins, losses, draws, games_played")
      .eq("id", BOT_STATE_ID)
      .maybeSingle();
    if (!bot) return; // table or row missing; see supabase/schema.sql

    const botElo = attempt === 0 ? botEloAtStart : bot.elo;
    const expectedPlayer = 1 / (1 + Math.pow(10, (botElo - playerElo) / 400));
    const { data } = await supabaseAdmin
      .from("chess_bot_state")
      .update({
        elo: clampElo(bot.elo - BOT_K * (score - expectedPlayer)),
        wins: bot.wins + (score === 0 ? 1 : 0),
        losses: bot.losses + (score === 1 ? 1 : 0),
        draws: bot.draws + (score === 0.5 ? 1 : 0),
        games_played: bot.games_played + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", BOT_STATE_ID)
      .eq("games_played", bot.games_played)
      .select("id");
    if (data && data.length === 1) return;
  }
}

function positionKey(fen: string) {
  return fen.split(" ").slice(0, 4).join(" ");
}

// The bot only learns from replayed, ticketed games (this used to be the open
// /api/chess/log endpoint). One read and one upsert per game.
async function learnFromGame(game: ReplayedGame, outcome: "win" | "loss" | "draw") {
  if (!game.botMoves.length) return;
  const aiResult = outcome === "win" ? "loss" : outcome === "loss" ? "win" : "draw";

  const tally = new Map<string, { position_key: string; uci: string; n: number }>();
  for (const m of game.botMoves) {
    const position_key = positionKey(m.positionFen);
    const k = `${position_key}|${m.uci}`;
    const t = tally.get(k) ?? { position_key, uci: m.uci, n: 0 };
    t.n += 1;
    tally.set(k, t);
  }

  const keys = [...new Set([...tally.values()].map((t) => t.position_key))];
  const { data: rows, error } = await supabaseAdmin
    .from("chess_learned_moves")
    .select("position_key, uci, plays, wins, draws, losses")
    .in("position_key", keys);
  if (error) {
    console.error("learned select error:", error);
    return;
  }

  const have = new Map((rows ?? []).map((r) => [`${r.position_key}|${r.uci}`, r]));
  const upserts = [...tally.entries()].map(([k, t]) => {
    const r = have.get(k);
    return {
      position_key: t.position_key,
      uci: t.uci,
      plays: (r?.plays ?? 0) + t.n,
      wins: (r?.wins ?? 0) + (aiResult === "win" ? t.n : 0),
      draws: (r?.draws ?? 0) + (aiResult === "draw" ? t.n : 0),
      losses: (r?.losses ?? 0) + (aiResult === "loss" ? t.n : 0),
    };
  });

  const { error: upErr } = await supabaseAdmin
    .from("chess_learned_moves")
    .upsert(upserts, { onConflict: "position_key,uci" });
  if (upErr) console.error("learned upsert error:", upErr);
}

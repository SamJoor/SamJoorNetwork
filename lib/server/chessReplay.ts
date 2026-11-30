import { Chess } from "chess.js";

// Replays a full game server-side so the result comes from the moves, not from
// what the browser claims. The visitor always plays white; the bot plays black.

export type ReplayedGame = {
  winner: "w" | "b" | "draw";
  reason: "checkmate" | "stalemate" | "threefold" | "insufficient" | "fifty-move" | "draw";
  pgn: string;
  finalFen: string;
  plies: number;
  /** Bot (black) moves with the position they were played from, for the learned book. */
  botMoves: { positionFen: string; uci: string }[];
};

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
export const MAX_PLIES = 600;

export function replayGame(moves: unknown): ReplayedGame | { error: string } {
  if (!Array.isArray(moves) || moves.length === 0 || moves.length > MAX_PLIES) {
    return { error: "Game moves missing or too long" };
  }

  const game = new Chess();
  const botMoves: ReplayedGame["botMoves"] = [];

  for (let i = 0; i < moves.length; i++) {
    const uci = moves[i];
    if (typeof uci !== "string" || !UCI_RE.test(uci)) return { error: `Bad move at ply ${i + 1}` };
    if (game.isGameOver()) return { error: "Moves continue after the game ended" };

    const positionFen = game.fen();
    try {
      game.move(
        uci.length === 5
          ? { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }
          : { from: uci.slice(0, 2), to: uci.slice(2, 4) },
      );
    } catch {
      return { error: `Illegal move at ply ${i + 1}` };
    }
    if (i % 2 === 1) botMoves.push({ positionFen, uci });
  }

  if (!game.isGameOver()) return { error: "Game is not finished" };

  let winner: ReplayedGame["winner"] = "draw";
  let reason: ReplayedGame["reason"] = "draw";
  if (game.isCheckmate()) {
    winner = game.turn() === "w" ? "b" : "w";
    reason = "checkmate";
  } else if (game.isStalemate()) reason = "stalemate";
  else if (game.isThreefoldRepetition()) reason = "threefold";
  else if (game.isInsufficientMaterial()) reason = "insufficient";
  else if (game.isDrawByFiftyMoves()) reason = "fifty-move";

  return { winner, reason, pgn: game.pgn(), finalFen: game.fen(), plies: moves.length, botMoves };
}

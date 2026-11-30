import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/server/supabase";
import { cleanDisplayName, cleanText, rateLimit, readJson } from "@/lib/server/apiGuards";

const allowedEggIds = new Set(["Null", "Seal", "pentagon", "Code", "Teapot"]);
const MAX_ROWS = 500;

// Escape LIKE wildcards so a name containing "_" matches only itself.
const likeExact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function GET(req: Request) {
  const limited = rateLimit(req, "eggs-leaderboard-get", 60, 60_000);
  if (limited) return limited;

  const { searchParams } = new URL(req.url);
  const egg = cleanText(searchParams.get("egg"), 40); // optional filter per-egg

  let q = supabaseAdmin
    .from("egg_events")
    .select("egg_id,name,created_at")
    .order("created_at", { ascending: true })
    .limit(MAX_ROWS);
  if (egg && allowedEggIds.has(egg)) q = q.eq("egg_id", egg);

  const { data, error } = await q;
  if (error) {
    console.error("egg_events fetch error:", error);
    return NextResponse.json({ error: "Failed to load leaderboard" }, { status: 500 });
  }
  return NextResponse.json({ leaderboard: data });
}

export async function POST(req: Request) {
  const limited = rateLimit(req, "eggs-leaderboard", 10, 60_000);
  if (limited) return limited;

  const body = await readJson(req, 2_048) ?? {};
  const { egg_id, name } = body as { egg_id?: string; name?: string };
  const cleanedName = cleanDisplayName(name, 40);

  if (!egg_id || !allowedEggIds.has(egg_id) || !cleanedName) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  // One entry per name per egg (case-insensitive). Repeats are a no-op, so
  // nobody can flood an egg's board with the same name.
  const { data: existing, error: findErr } = await supabaseAdmin
    .from("egg_events")
    .select("id")
    .eq("egg_id", egg_id)
    .ilike("name", likeExact(cleanedName))
    .limit(1);
  if (findErr) {
    console.error("egg_events lookup error:", findErr);
    return NextResponse.json({ error: "Failed to save entry" }, { status: 500 });
  }
  if (existing && existing.length > 0) return NextResponse.json({ ok: true, duplicate: true });

  const { error } = await supabaseAdmin.from("egg_events").insert({ egg_id, name: cleanedName });
  if (error) {
    // The unique index (see supabase/migrations) catches a race between two saves.
    if (error.code === "23505") return NextResponse.json({ ok: true, duplicate: true });
    console.error("egg_events insert error:", error);
    return NextResponse.json({ error: "Failed to save entry" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

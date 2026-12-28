// GET /api/widget -> { tasks: [{ id, text, who, due }], total, pink, blue }
// The open tasks for the Claude Home Screen widget, read through supabase/widget.sql.
// Read-only. Uses the same public Supabase URL and publishable key as the web app.
import { readFileSync } from "node:fs";
import { join } from "node:path";

function settings() {
  let url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_ANON_KEY;
  if (url && key) return { url, key };
  // Fall back to .env.production, bundled with the function by netlify.toml (included_files).
  for (const dir of [process.env.LAMBDA_TASK_ROOT, process.cwd()].filter(Boolean)) {
    try {
      for (const line of readFileSync(join(dir, ".env.production"), "utf8").split("\n")) {
        const [name, ...rest] = line.split("=");
        if (name.trim() === "VITE_SUPABASE_URL") url ||= rest.join("=").trim();
        if (name.trim() === "VITE_SUPABASE_ANON_KEY") key ||= rest.join("=").trim();
      }
      if (url && key) return { url, key };
    } catch { /* try the next place */ }
  }
  return null;
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async () => {
  const s = settings();
  // 5xx, never 4xx: the iPhone refuses to install a widget whose address gives a 4xx.
  if (!s) return json({ error: "Supabase settings not found" }, 503);
  const r = await fetch(`${s.url}/rest/v1/rpc/widget_tasks`, {
    method: "POST",
    headers: { apikey: s.key, "content-type": "application/json" },
    body: "{}",
  });
  if (!r.ok) return json({ error: `Supabase answered ${r.status}. Has supabase/widget.sql been run?` }, 503);
  const rows = await r.json();
  // total, pink and blue count all open tasks, not just the first 30 sent here.
  const first = rows[0] ?? { total: 0, pink: 0, blue: 0 }
  return json({
    tasks: rows.map(({ id, text, who, due }) => ({ id, text, who, due })),
    total: Number(first.total ?? rows.length), pink: Number(first.pink ?? 0), blue: Number(first.blue ?? 0),
  });
};

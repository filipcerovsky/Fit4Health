const URL_ENV = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN_ENV = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

function getPragueDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

async function redisPipeline(commands) {
  const res = await fetch(`${URL_ENV}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN_ENV}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(commands)
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  return res.json();
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (!URL_ENV || !TOKEN_ENV) {
    return res.status(503).json({
      error: "Chybí propojení s Upstash Redis (nastav Storage ve Vercelu)."
    });
  }

  try {
    // Započítání návštěvy z hlavního webu
    if (req.method === "POST") {
      const ua = String(req.headers["user-agent"] || "");
      if (/bot|crawl|spider|slurp|lighthouse|pingdom/i.test(ua)) {
        return res.status(200).json({ ok: true, ignored: true });
      }
      const todayKey = `f4h:visits:day:${getPragueDate(0)}`;
      await redisPipeline([
        ["INCR", "f4h:visits:total"],
        ["INCR", todayKey],
        ["EXPIRE", todayKey, 60 * 60 * 24 * 120]
      ]);
      return res.status(200).json({ ok: true });
    }

    // Načtení statistik pro admin
    if (req.method === "GET") {
      const dates = [];
      for (let i = 6; i >= 0; i--) dates.push(getPragueDate(-i));

      const cmds = [["GET", "f4h:visits:total"], ...dates.map((d) => ["GET", `f4h:visits:day:${d}`])];
      const data = await redisPipeline(cmds);

      const total = Number(data[0]?.result || 0);
      const days = dates.map((date, idx) => ({
        date,
        count: Number(data[idx + 1]?.result || 0)
      }));
      const today = days[days.length - 1]?.count || 0;
      const weekTotal = days.reduce((sum, d) => sum + d.count, 0);

      return res.status(200).json({ total, today, weekTotal, days });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Chyba serveru" });
  }
}
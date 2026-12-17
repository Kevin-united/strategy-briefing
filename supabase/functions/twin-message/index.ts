// Sends the "your Energy Twin" e-mail through Resend, from the marketing address to the twin's own address.
// Secrets (set in Supabase > Edge Functions > Secrets, never in the app or the repo):
//   RESEND_API_KEY  the Resend API key (starts with re_)
//   MAIL_FROM       e.g.  Be-One <marketing@yourdomain.be>   (the domain must be verified in Resend)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase to Edge Functions automatically.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const MAX_PER_PARTNER = 3;          // messages one person may send to one twin
const MAX_TEXT = 280;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  let body: { token?: string; pid?: string; text?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const token = String(body.token || "").trim().toLowerCase();
  const pid = String(body.pid || "");
  const extra = String(body.text || "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
  if (!/^[a-z0-9-]{3,64}$/.test(token) || !/^[0-9a-f-]{36}$/.test(pid)) return json({ error: "bad_request" }, 400);

  const key = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("MAIL_FROM");
  if (!key || !from) return json({ error: "not_configured" }, 500);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // 1. who is sending, and is the recipient really their Energy Twin?
  const { data: me } = await db.from("employees").select("id,name,first_name").eq("token", token).maybeSingle();
  if (!me) return json({ error: "invalid" }, 403);
  const { data: st } = await db.from("settings").select("features").eq("id", 1).maybeSingle();
  if (!st?.features?.match_result) return json({ error: "closed" }, 403);
  const { data: link } = await db.from("matches").select("partner_id").eq("employee_id", me.id).eq("partner_id", pid).maybeSingle();
  if (!link) return json({ error: "not_your_twin" }, 403);
  const { data: partner } = await db.from("employees").select("first_name,name,email").eq("id", pid).maybeSingle();
  if (!partner?.email) return json({ error: "no_email" }, 422);

  // 2. a small limit, so nobody can spam their twin
  const { count } = await db.from("speakap_log").select("id", { count: "exact", head: true }).eq("employee_id", me.id).eq("partner_id", pid);
  if ((count ?? 0) >= MAX_PER_PARTNER) return json({ error: "limit" }, 429);

  // 3. the e-mail
  const who = me.first_name ? me.first_name + " (" + me.name + ")" : (me.name || "Je Energy Twin");
  const hi = partner.first_name || (partner.name || "").split(" ")[0] || "";
  const intro = who + " is jouw Energy Twin voor Be-One: Feel the Energy!";
  const text = "Hoi " + hi + ",\n\n" + intro + (extra ? "\n\n" + extra : "") + "\n\nTot op het event!\nHet Be-One team";
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#222">' +
    "<p>Hoi " + esc(hi) + ",</p><p><b>" + esc(who) + "</b> is jouw Energy Twin voor Be-One: Feel the Energy!</p>" +
    (extra ? '<p style="padding:12px 16px;background:#fff3e6;border-left:4px solid #ff7a14">' + esc(extra) + "</p>" : "") +
    "<p>Tot op het event!<br>Het Be-One team</p></div>";

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [partner.email], subject: "Je Energy Twin voor Be-One", text, html }),
  });
  if (!r.ok) {
    console.error("resend", r.status, (await r.text()).slice(0, 500));
    return json({ error: "resend_" + r.status }, 502);
  }
  await db.from("speakap_log").insert({ employee_id: me.id, partner_id: pid });
  return json({ ok: true });
});

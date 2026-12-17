// Admin-only: sends a push notification to employees (everyone, one group or one time slot).
// Deploy with Verify JWT ON. Secrets (Supabase > Edge Functions > Secrets, never in the app or the repo):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (for example mailto:marcomhq@unitedconsulting.be)
// Create the key pair once with:  npx web-push generate-vapid-keys
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  // 1. only admins
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } }, auth: { persistSession: false },
  });
  const { data: isAdmin } = await caller.rpc("is_admin");
  if (isAdmin !== true) return json({ error: "not_admin" }, 403);

  let b: { target?: { type?: string; id?: number }; title?: string; body?: string; dry?: boolean };
  try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const title = String(b.title || "Be-One").slice(0, 60), text = String(b.body || "").trim().slice(0, 140);
  const tt = b.target?.type || "all", tid = Number(b.target?.id);
  if (!b.dry && !text) return json({ error: "empty_message" }, 400);
  if (tt !== "all" && !Number.isInteger(tid)) return json({ error: "bad_target" }, 400);

  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // 2. who gets it
  let ids: string[] | null = null;
  if (tt === "group") {
    const { data } = await db.from("employees").select("id").eq("group_id", tid).limit(5000);
    ids = (data || []).map((x: { id: string }) => x.id);
  } else if (tt === "slot") {
    const { data } = await db.from("visit_assignments").select("employee_id").eq("slot_id", tid).limit(5000);
    ids = (data || []).map((x: { employee_id: string }) => x.employee_id);
  } else if (tt !== "all") return json({ error: "bad_target" }, 400);

  const subs: { id: number; employee_id: string; endpoint: string; p256dh: string; auth: string }[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from("push_subs").select("id,employee_id,endpoint,p256dh,auth").order("id").range(from, from + 999);
    if (ids) { if (!ids.length) break; q = q.in("employee_id", ids.slice(0, 1000)); }
    const { data, error } = await q;
    if (error) return json({ error: "db", hint: error.message }, 500);
    subs.push(...(data || []));
    if ((data || []).length < 1000) break;
  }
  const people = new Set(subs.map((s) => s.employee_id)).size;
  if (b.dry) return json({ ok: true, dry: true, devices: subs.length, people, targeted: ids ? ids.length : null });

  // 3. send
  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY"), sub = Deno.env.get("VAPID_SUBJECT");
  if (!pub || !priv || !sub) return json({ error: "not_configured" }, 500);
  webpush.setVapidDetails(sub, pub, priv);
  const payload = JSON.stringify({ title, body: text });
  let sent = 0, failed = 0; const gone: number[] = [];
  for (let i = 0; i < subs.length; i += 25) {
    await Promise.all(subs.slice(i, i + 25).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: "high" });
        sent++;
      } catch (e) {
        failed++;
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.id);
        else console.error("push", code, String((e as Error).message || e).slice(0, 200));
      }
    }));
  }
  if (gone.length) await db.from("push_subs").delete().in("id", gone);
  return json({ ok: true, devices: subs.length, people, sent, failed, removed: gone.length });
});

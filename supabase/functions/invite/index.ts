// Hoopticket College · "invite" Edge Function
// Sends the sign-in invitation email. Called by the dashboard:
//   { kind: "coach", treinadorId }          → staff (admin or intern), coach must have an email AND portal consent
//   { kind: "staff", email, nome, papel }   → admins only, papel = "intern" | "admin"
//   { kind: "coach-revoke", treinadorId }   → staff: removes the coach's portal access (consent withdrawn)
// New people get an invitation; people who already have a login get a "set a new password" email,
// so a resend always works. Both are sent by this function through Gmail SMTP (secrets GMAIL_USER,
// GMAIL_APP_PASSWORD) with a link to set-password.html?token_hash=…, which only uses the token when
// the person presses Continue: school email scanners open links automatically and would use it up.
// Without the Gmail secrets it falls back to Supabase's own emails.
// Coach emails carry the one-page Coach Portal guide (site/guides/Coach-Portal-Guide.pdf) as an attachment.
//   { kind: "forgot", email }               → anyone (no sign-in): the "Forgot password" email, sent through Gmail
//
// Deploy:  supabase functions deploy invite
// Secrets: supabase secrets set SITE_URL=https://your-site.example   (folder that holds index.html)
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";
import { inviteHtml, resetHtml } from "./emails.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// The site address is not secret: a SITE_URL secret, if set, overrides it.
const SITE = (Deno.env.get("SITE_URL") || "https://startling-belekoy-a5c847.netlify.app").replace(/\/+$/, "");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GMAIL_USER = (Deno.env.get("GMAIL_USER") || "").trim();
const GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");

// The one-page Coach Portal guide goes with every coach invitation. It is a public file on the site.
async function coachGuide() {
  try {
    const r = await fetch(SITE + "/guides/Coach-Portal-Guide.pdf");
    if (r.ok) return [{ filename: "Hoopticket-College-Coach-Portal-Guide.pdf", content: new Uint8Array(await r.arrayBuffer()), contentType: "application/pdf" }];
  } catch { /* the email still goes without it */ }
  return [];
}

async function mail(to: string, subject: string, html: string, text: string, attachments: unknown[] = []) {
  const client = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
  try { await client.sendMail({ from: { name: "Hoopticket College", address: GMAIL_USER }, to, replyTo: GMAIL_USER, subject, text, html, attachments } as never); }
  finally { client.close(); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return out(405, { error: "Method not allowed" });
  if (!SITE) return out(500, { error: "SITE_URL secret is not set on the function." });
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return out(400, { error: "Bad request" }); }
  const redirectTo = SITE + "/set-password.html";

  // "Forgot password" on the sign-in page: open to anyone. It always answers ok, so it never tells
  // whether an email has a login, and sends at most one email a minute to the same address.
  if (body.kind === "forgot") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL.test(email)) return out(400, { error: "Enter a valid email." });
    const uid: string | null = (await admin.rpc("user_id_by_email", { p_email: email })).data ?? null;
    if (!uid) return out(200, { ok: true });
    const { data: u } = await admin.auth.admin.getUserById(uid);
    const last = Date.parse(String(u?.user?.recovery_sent_at || ""));
    if (last && Date.now() - last < 60_000) return out(200, { ok: true });
    if (!GMAIL_USER || !GMAIL_PASS) {
      const pub = createClient(URL_, ANON, { auth: { persistSession: false } });
      await pub.auth.resetPasswordForEmail(email, { redirectTo });
      return out(200, { ok: true });
    }
    const { data: gl, error: ge } = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo } });
    if (ge || !gl?.properties?.hashed_token) return out(502, { error: "The email could not be sent. Please try again in a minute." });
    const link = redirectTo + "?token_hash=" + encodeURIComponent(gl.properties.hashed_token) + "&type=recovery";
    try {
      await mail(email, "Reset your Hoopticket College password", resetHtml({ email, link, site: SITE }),
        "Open this link and press Continue to choose a new password: " + link);
    } catch { return out(502, { error: "The email could not be sent. Please try again in a minute." }); }
    return out(200, { ok: true });
  }

  // Who is calling?
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: who } = await admin.auth.getUser(jwt);
  if (!who?.user) return out(401, { error: "Please sign in again." });
  const { data: caller } = await admin.from("profiles").select("id, papel").eq("id", who.user.id).maybeSingle();
  if (!caller || !["admin", "intern"].includes(caller.papel)) return out(403, { error: "Only the Hoopticket team can send invitations." });

  if (body.kind === "coach-revoke") {
    const tid = String(body.treinadorId || "");
    await admin.from("profiles").delete().eq("papel", "coach").eq("treinador_id", tid);
    await admin.rpc("doc_update", { p_path: "treinadores/" + tid,
      p_patch: { portalAutorizado: false, convite: { estado: "revoked", em: new Date().toISOString(), por: caller.id } } });
    return out(200, { ok: true });
  }

  let email = "", nome = "", papel = "", treinadorId: string | null = null, docData: Record<string, unknown> | null = null;

  if (body.kind === "coach") {
    treinadorId = String(body.treinadorId || "");
    const { data: doc } = await admin.from("docs").select("data").eq("path", "treinadores/" + treinadorId).maybeSingle();
    if (!doc) return out(404, { error: "Coach not found." });
    docData = doc.data as Record<string, unknown>;
    email = String(docData.email || "").trim().toLowerCase();
    nome = String(docData.nome || "");
    papel = "coach";
    if (docData.portalAutorizado !== true) return out(400, { error: "Tick the coach's consent to portal access first." });
  } else if (body.kind === "staff") {
    if (caller.papel !== "admin") return out(403, { error: "Only admins can invite team members." });
    email = String(body.email || "").trim().toLowerCase();
    nome = String(body.nome || "").trim();
    papel = String(body.papel || "");
    if (!["intern", "admin"].includes(papel)) return out(400, { error: "Choose Intern or Admin." });
  } else return out(400, { error: "Bad request" });

  if (!EMAIL.test(email)) return out(400, { error: "Add a valid email first." });

  // Never turn a staff login into a coach login (or the other way round) by accident.
  const { data: existing } = await admin.from("profiles").select("id, papel, nome, treinador_id").ilike("email", email).maybeSingle();
  if (existing && existing.papel !== papel && (existing.papel === "coach" || papel === "coach"))
    return out(409, { error: existing.papel === "coach" ? "This email already belongs to a coach login." : "This email belongs to a Hoopticket team member." });

  // Send the email.
  let uid: string | null = (await admin.rpc("user_id_by_email", { p_email: email })).data ?? null;
  let modo = uid ? "reset" : "invite";
  if (GMAIL_USER && GMAIL_PASS) {
    const { data: gl, error: ge } = await admin.auth.admin.generateLink(uid
      ? { type: "recovery", email, options: { redirectTo } }
      : { type: "invite", email, options: { redirectTo, data: { nome, papel } } });
    if (ge || !gl?.properties?.hashed_token) return out(502, { error: "Email could not be sent: " + (ge?.message || "no link") });
    if (!uid) uid = gl.user.id;
    const link = redirectTo + "?token_hash=" + encodeURIComponent(gl.properties.hashed_token) + "&type=" + (modo === "invite" ? "invite" : "recovery");
    const anexos = papel === "coach" ? await coachGuide() : [];
    try {
      if (modo === "invite") await mail(email, "Your invitation to Hoopticket College", inviteHtml({ papel, nome, email, link, site: SITE }),
        "You have been invited to Hoopticket College. Open this link and press Continue to create your password: " + link, anexos);
      else await mail(email, papel === "coach" ? "Your access to the Hoopticket College Coach Portal" : "Set your Hoopticket College password", resetHtml({ email, link, site: SITE }),
        "Open this link and press Continue to choose your password: " + link, anexos);
    } catch (e) { return out(502, { error: "Email could not be sent: " + (e instanceof Error ? e.message : String(e)) }); }
  } else if (!uid) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo, data: { nome, papel } });   // papel picks the coach or team version of the email
    if (error) return out(502, { error: "Email could not be sent: " + error.message });
    uid = data.user.id;
  } else {
    const pub = createClient(URL_, ANON, { auth: { persistSession: false } });
    const { error } = await pub.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) return out(502, { error: "Email could not be sent: " + error.message });
  }

  // Give the login its role.
  const { error: pe } = await admin.from("profiles").upsert({ id: uid, email, nome: nome || existing?.nome || "", papel, treinador_id: treinadorId });
  if (pe) return out(500, { error: "Invitation sent, but the access could not be saved: " + pe.message });

  // Record it on the coach (shown in the dashboard).
  const em = new Date().toISOString();
  if (treinadorId) {
    await admin.rpc("doc_update", { p_path: "treinadores/" + treinadorId,
      p_patch: { convite: { estado: "sent", email, em, por: caller.id, modo } } });
  }
  return out(200, { ok: true, email, modo, em });
});

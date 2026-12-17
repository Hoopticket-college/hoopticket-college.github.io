// Hoopticket College · "send-profiles" Edge Function
// Emails coaches one PDF profile per player they asked for in the Coach Portal (no downloads in the portal).
//   { ids: [...] }                           → coach: emails the players they just requested to their own login email
//   { kind: "resend", treinadorId, ids? }    → staff: (re)sends a coach's requested players (default: those not emailed yet) to the coach's portal login (else the email on file)
//   { kind: "preview", jogadorId, treinadorId? } → staff: returns the PDF itself, to check it before it goes out
//   { kind: "draft", treinadorId, plan:true } → admin: the ids of the Final-OK players whose PDFs the draft needs
//   { kind: "draft", treinadorId, pdfs:{id:base64} } → admin (after Final OK): puts a Gmail draft with those PDFs in the Drafts folder (IMAP), nothing is sent
// Email goes through Gmail SMTP. Secrets (Edge Functions → Secrets): GMAIL_USER, GMAIL_APP_PASSWORD.
// Until they are set, coach requests still reach the dashboard and the function answers { ok:false, reason:"not_configured" }.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import * as lib from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";
import nodemailer from "npm:nodemailer@6.9.16";
import MailComposer from "npm:nodemailer@6.9.16/lib/mail-composer/index.js";
import { Buffer } from "node:buffer";
import { buildProfilePdf } from "./pdf.js";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GMAIL_USER = (Deno.env.get("GMAIL_USER") || "").trim();
const GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const MAX = 10;
const SITE = (Deno.env.get("SITE_URL") || "https://startling-belekoy-a5c847.netlify.app").replace(/\/+$/, "");
// Brand fonts (Hanken Grotesk, Space Grotesk · SIL Open Font License) and the logo for dark backgrounds, loaded once per worker.
const FONT = "https://cdn.jsdelivr.net/npm/@fontsource/";
let assetsP: Promise<Doc> | null = null;
const grab = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error("fetch " + u); return new Uint8Array(await r.arrayBuffer()); };
const loadAssets = () => assetsP ??= (async () => {
  const [hg300, hg400, hg600, sg500] = await Promise.all([
    grab(FONT + "hanken-grotesk@5.2.8/files/hanken-grotesk-latin-300-normal.woff"),
    grab(FONT + "hanken-grotesk@5.2.8/files/hanken-grotesk-latin-400-normal.woff"),
    grab(FONT + "hanken-grotesk@5.2.8/files/hanken-grotesk-latin-600-normal.woff"),
    grab(FONT + "space-grotesk@5.2.8/files/space-grotesk-latin-500-normal.woff")]);
  const logo = await grab(SITE + "/logo-dark.png").catch(() => null);
  return { hg300, hg400, hg600, sg500, logo };
})().catch(e => { assetsP = null; throw e; });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const fileName = (n: unknown) => "Hoopticket-College_" + (String(n || "Player").normalize("NFKD").replace(/[^\x00-\x7F]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "Player") + ".pdf";
const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
type Doc = Record<string, any>;

async function photoOf(j: Doc): Promise<{ bytes: Uint8Array } | null> {
  const u = String(j.foto || "");
  if (!/^https:\/\//i.test(u) || !u.startsWith(URL_ + "/storage/v1/object/public/")) return null;   // only our own Storage
  try { const r = await fetch(u); if (!r.ok) return null; return { bytes: new Uint8Array(await r.arrayBuffer()) }; } catch { return null; }
}
// Our contact details for the PDF footer: Team → Settings in the dashboard (definicoes/contacto), else the sending address.
let contactOf: () => Promise<Doc> = async () => ({ email: GMAIL_USER });
const pdfFor = async (j: Doc, coach: Doc) =>
  await buildProfilePdf(lib, fontkit, { player: j, coach, date: today(), assets: await loadAssets(), photo: await photoOf(j), contact: await contactOf() });

function emailHtml(coach: Doc, players: Doc[]) {
  const name = String(coach.nome || "").replace(/^TEMPLATE\s*/i, "").replace(/^Coach\s*/i, "").trim();
  const list = players.map(j => `<li style="margin:0 0 6px">${esc(j.nome)}${j.posicao ? ` <span style="color:#5d6272">· ${esc(j.posicao)}</span>` : ""}</li>`).join("");
  return `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Arial,Helvetica,sans-serif;color:#0d0d10">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fb;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;overflow:hidden">
<tr><td style="background:#05060d;padding:24px 28px;border-bottom:3px solid #5070f0">
<div style="font:12px Arial;letter-spacing:2px;color:#c9cede;border-top:1px solid #2a2e3a;padding-top:10px">HOOPTICKET COLLEGE</div>
<div style="font:300 26px Arial;color:#ffffff;margin-top:8px">Your player profiles</div></td></tr>
<tr><td style="padding:26px 28px;font-size:15px;line-height:1.55">
<p style="margin:0 0 14px">Hi${name ? " Coach " + esc(name) : " Coach"},</p>
<p style="margin:0 0 14px">Thank you for your interest. Attached you'll find one PDF profile for each player you asked about:</p>
<ul style="margin:0 0 16px;padding-left:20px">${list}</ul>
<p style="margin:0 0 14px">A Hoopticket agent will call you within 1–2 business days to talk about them and answer any questions.</p>
<p style="margin:0">Best regards,<br><b>Hoopticket College</b></p></td></tr>
<tr><td style="background:#eaeefd;padding:14px 28px;font-size:12px;color:#5d6272">These profiles are confidential and prepared for you only. Player contacts and documents are shared by our team after the call.</td></tr>
</table></td></tr></table></body></html>`;
}

// Draft for the coach after Final OK: players grouped by need, signed with our contact.
function draftHtml(coach: Doc, groups: { label: string; players: Doc[] }[], contact: Doc) {
  const name = String(coach.nome || "").replace(/^TEMPLATE\s*/i, "").replace(/^Coach\s*/i, "").trim();
  const last = name.split(/\s+/).slice(-1)[0] || "";
  const sign = [contact.nome, contact.cargo].filter(Boolean).map(esc).join(", ");
  const blocks = groups.map(g => `<p style="margin:0 0 6px"><b>${esc(g.label)}</b></p><ul style="margin:0 0 14px;padding-left:20px">${g.players.map(j => `<li style="margin:0 0 4px">${esc(j.nome)}${j.posicao ? ` · ${esc(j.posicao)}` : ""}</li>`).join("")}</ul>`).join("");
  return `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#0d0d10">
<p>Hi Coach${last ? " " + esc(last) : ""},</p>
<p>Thank you for sharing what you are looking for. Here are the players we think fit your needs. Attached you'll find one PDF profile for each, with stats, measurements and video links:</p>
${blocks}
<p>Let me know which ones you would like to talk about and I will set up a call, share more video or put you in touch.</p>
<p>Best regards,<br>${sign ? sign + "<br>" : ""}<b>Hoopticket College</b>${contact.telefone ? "<br>" + esc(contact.telefone) : ""}${contact.site ? "<br>" + esc(contact.site) : ""}</p>
</body></html>`;
}

// Minimal IMAP client (TLS, LOGIN, LIST, APPEND): Gmail SMTP cannot make drafts, IMAP APPEND with the \Draft flag can.
async function imapAppendDraft(raw: Uint8Array) {
  const conn = await Deno.connectTls({ hostname: "imap.gmail.com", port: 993 });
  const enc = new TextEncoder(), dec = new TextDecoder();
  let buf = "";
  const readUntil = async (test: (b: string) => boolean) => {
    const chunk = new Uint8Array(16384);
    const t0 = Date.now();
    while (!test(buf)) {
      if (Date.now() - t0 > 30000) throw new Error("IMAP timeout");
      const n = await conn.read(chunk); if (n === null) throw new Error("IMAP closed");
      buf += dec.decode(chunk.subarray(0, n), { stream: true });
    }
  };
  let n = 0;
  const cmd = async (line: string) => {
    const tag = "A" + (++n); buf = "";
    await conn.write(enc.encode(`${tag} ${line}\r\n`));
    await readUntil(b => new RegExp(`(^|\\r\\n)${tag} (OK|NO|BAD)`).test(b));
    const m = buf.match(new RegExp(`(?:^|\\r\\n)${tag} (OK|NO|BAD)([^\\r\\n]*)`))!;
    if (m[1] !== "OK") throw new Error(`IMAP ${line.split(" ")[0]} ${m[1]}${m[2]}`);
    return buf;
  };
  const q = (s: string) => '"' + s.replace(/(["\\])/g, "\\$1") + '"';
  try {
    await readUntil(b => b.includes("\r\n"));
    await cmd(`LOGIN ${q(GMAIL_USER)} ${q(GMAIL_PASS)}`);
    const list = await cmd(`LIST "" "*"`);
    const line = list.split("\r\n").find(l => /^\* LIST \([^)]*\\Drafts/i.test(l));
    const box = line ? (line.match(/"((?:[^"\\]|\\.)*)"\s*$/)?.[1] ?? "[Gmail]/Drafts") : "[Gmail]/Drafts";
    const tag = "A" + (++n); buf = "";
    await conn.write(enc.encode(`${tag} APPEND ${q(box.replace(/\\(.)/g, "$1"))} (\\Draft \\Seen) {${raw.length}}\r\n`));
    await readUntil(b => /(^|\r\n)\+/.test(b) || new RegExp(`${tag} (NO|BAD)`).test(b));
    if (!/(^|\r\n)\+/.test(buf)) throw new Error("IMAP APPEND refused: " + buf.trim());
    buf = "";
    await conn.write(raw); await conn.write(enc.encode("\r\n"));
    await readUntil(b => new RegExp(`(^|\\r\\n)${tag} (OK|NO|BAD)`).test(b));
    if (!new RegExp(`${tag} OK`).test(buf)) throw new Error("IMAP APPEND failed: " + buf.trim());
    try { await cmd("LOGOUT"); } catch { /* ignore */ }
  } finally { try { conn.close(); } catch { /* already closed */ } }
}

async function send(to: string, coach: Doc, players: Doc[]) {
  const files = [];
  for (const j of players) files.push({ filename: fileName(j.nome), content: Buffer.from(await pdfFor(j, coach)), contentType: "application/pdf" });
  const client = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
  try {
    await client.sendMail({
      from: { name: "Hoopticket College", address: GMAIL_USER }, to, replyTo: GMAIL_USER,
      subject: players.length === 1 ? `Player profile: ${players[0].nome} · Hoopticket College` : `${players.length} player profiles · Hoopticket College`,
      text: "Your player profiles from Hoopticket College are attached. A Hoopticket agent will call you within 1-2 business days.",
      html: emailHtml(coach, players), attachments: files,
    });
  } finally { client.close(); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return out(405, { error: "Method not allowed" });

  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const { data: who } = await admin.auth.getUser(jwt);
  if (!who?.user) return out(401, { error: "Please sign in again." });
  const { data: me } = await admin.from("profiles").select("id, papel, treinador_id, email").eq("id", who.user.id).maybeSingle();
  if (!me) return out(403, { error: "No access." });
  const staff = me.papel === "admin" || me.papel === "intern";

  let body: Doc = {};
  try { body = await req.json(); } catch { return out(400, { error: "Bad request" }); }
  const getDoc = async (path: string) => (await admin.from("docs").select("data").eq("path", path).maybeSingle()).data?.data as Doc | undefined;
  contactOf = async () => { const c = (await getDoc("definicoes/contacto")) || {}; return { ...c, email: c.email || GMAIL_USER }; };

  // Staff: look at the PDF before it goes out.
  if (body.kind === "preview") {
    if (!staff) return out(403, { error: "No access." });
    const j = await getDoc("jogadores/" + String(body.jogadorId || ""));
    if (!j) return out(404, { error: "Player not found." });
    const coach = body.treinadorId ? (await getDoc("treinadores/" + String(body.treinadorId))) || {} : { nome: "Coach name", universidade: "University" };
    const pdf = await pdfFor(j, coach);
    return new Response(pdf, { headers: { ...CORS, "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${fileName(j.nome)}"` } });
  }

  // Admin, after Final OK: Gmail draft to the coach with the Final-OK players' PDFs. Nothing is sent.
  if (body.kind === "draft") {
    if (me.papel !== "admin") return out(403, { error: "Only an admin can make the draft." });
    const tidD = String(body.treinadorId || "");
    const coachD = await getDoc("treinadores/" + tidD);
    if (!coachD) return out(404, { error: "Coach not found." });
    const ok = coachD.okFinal;
    if (!ok || !Array.isArray(ok.needs)) return out(400, { error: "This coach has no Final OK." });
    const allIds = [...new Set(ok.needs.flatMap((x: Doc) => (x.players || []).map(String)))] as string[];
    if (!allIds.length) return out(400, { error: "No players in the Final OK." });
    // Step 1: say which PDFs are needed. The browser gets each one with kind "preview" (one PDF per call keeps
    // every call under the Edge Function CPU limit), then sends them back here in step 2.
    if (body.plan) return out(200, { ok: true, ids: allIds });
    const given: Doc = body.pdfs && typeof body.pdfs === "object" ? body.pdfs : {};
    const { data: rowsD } = await admin.from("docs").select("id, data").in("path", allIds.map(id => "jogadores/" + id));
    const byId = new Map((rowsD || []).map(r => [r.id, r.data as Doc]));
    const groups = ok.needs.map((x: Doc) => ({ label: String(x.label || "Players"), players: (x.players || []).map((id: string) => byId.get(String(id))).filter(Boolean) as Doc[] })).filter((g: Doc) => g.players.length);
    const okIds = allIds.filter(id => byId.has(id));
    const uniq = okIds.map(id => byId.get(id)) as Doc[];
    if (!uniq.length) return out(404, { error: "Players not found." });
    if (!GMAIL_USER || !GMAIL_PASS) return out(200, { ok: false, reason: "not_configured" });
    const contact = await contactOf();
    const attachments = [];
    for (const id of okIds) {
      const b64 = String(given[id] || "");
      if (!/^[A-Za-z0-9+/=]+$/.test(b64)) return out(400, { error: "A player's PDF is missing. Try again." });
      const pdf = Buffer.from(b64, "base64");
      if (pdf.subarray(0, 5).toString() !== "%PDF-") return out(400, { error: "A player's PDF is not valid. Try again." });
      attachments.push({ filename: fileName(byId.get(id)!.nome), content: pdf, contentType: "application/pdf" });
    }
    const toD = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(coachD.email || "").trim()) ? String(coachD.email).trim() : undefined;
    const labels = groups.map((g: Doc) => g.label).join(", ");
    const raw: Buffer = await new MailComposer({
      from: { name: contact.nome ? `${contact.nome} · Hoopticket College` : "Hoopticket College", address: GMAIL_USER }, to: toD, replyTo: GMAIL_USER,
      subject: `${uniq.length === 1 ? uniq[0].nome : uniq.length + " players"} for your ${labels} · Hoopticket College`,
      text: "Hi Coach,\n\nHere are the players that fit your needs. One PDF profile per player is attached.\n\n" + groups.map((g: Doc) => g.label + ":\n" + g.players.map((j: Doc) => "- " + j.nome).join("\n")).join("\n\n") + "\n\nBest regards,\nHoopticket College",
      html: draftHtml(coachD, groups, contact), attachments,
    }).compile().build();
    try { await imapAppendDraft(new Uint8Array(raw)); }
    catch (e) { console.error("draft failed", e); return out(502, { ok: false, reason: "draft_failed", error: "The Gmail draft could not be made: " + String((e as Error).message || e).replace(GMAIL_PASS, "***") }); }
    const at = new Date().toISOString();
    const freshD = (await getDoc("treinadores/" + tidD)) || coachD;
    if (freshD.okFinal) await admin.rpc("doc_update", { p_path: "treinadores/" + tidD, p_patch: { okFinal: { ...freshD.okFinal, status: "drafted", draftedAt: at, draftTo: toD || "" } } });
    return out(200, { ok: true, to: toD || "", players: uniq.length, at });
  }

  // Which coach, which players, which address.
  let tid = "", to = "";
  if (body.kind === "resend") { if (!staff) return out(403, { error: "No access." }); tid = String(body.treinadorId || ""); }
  else { if (me.papel !== "coach" || !me.treinador_id) return out(403, { error: "No access." }); tid = me.treinador_id; to = who.user.email || me.email || ""; }
  const coach = await getDoc("treinadores/" + tid);
  if (!coach) return out(404, { error: "Coach not found." });
  if (body.kind === "resend") {   // same address the coach gets when they ask themselves: their portal login, else the email on file
    const { data: login } = await admin.from("profiles").select("email").eq("treinador_id", tid).eq("papel", "coach").limit(1).maybeSingle();
    to = String(login?.email || coach.email || "").trim();
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return out(400, { error: "This coach has no valid email." });

  const reqs: Doc[] = Array.isArray(coach.pedidosPortal) ? coach.pedidosPortal : [];
  const asked = new Set(reqs.map(r => String(r.j)));
  let ids: string[] = Array.isArray(body.ids) ? body.ids.map(String) : [];
  if (!ids.length && body.kind === "resend") ids = reqs.filter(r => !r.emailEm).map(r => String(r.j));
  ids = [...new Set(ids)].filter(id => asked.has(id)).slice(0, MAX);      // only players this coach actually requested
  if (!ids.length) return out(400, { error: "No requested players to send." });

  const { data: rows } = await admin.from("docs").select("id, data").in("path", ids.map(id => "jogadores/" + id));
  const players = ids.map(id => (rows || []).find(r => r.id === id)?.data as Doc).filter(Boolean);
  if (!players.length) return out(404, { error: "Players not found." });

  // A failed send is written on the requests, so the dashboard can warn staff.
  const markFail = async (motivo: string) => {
    try {
      const f = (await getDoc("treinadores/" + tid)) || coach;
      const l = (Array.isArray(f.pedidosPortal) ? f.pedidosPortal : []).map((r: Doc) => ids.includes(String(r.j)) && !r.emailEm ? { ...r, emailFalhou: { em: new Date().toISOString(), motivo } } : r);
      await admin.rpc("doc_update", { p_path: "treinadores/" + tid, p_patch: { pedidosPortal: l } });
    } catch (e) { console.error("markFail", e); }
  };
  if (!GMAIL_USER || !GMAIL_PASS) { await markFail("Email is not set up (Gmail in Supabase)."); return out(200, { ok: false, reason: "not_configured" }); }
  try { await send(to, coach, players); }
  catch (e) { console.error("send failed", e); await markFail("Gmail refused the email: " + String((e as Error)?.message || e).slice(0, 140)); return out(502, { ok: false, reason: "send_failed", error: "The email could not be sent." }); }

  // Mark the requests as emailed (shown in the dashboard).
  const em = new Date().toISOString();
  const fresh = (await getDoc("treinadores/" + tid)) || coach;
  const list = (Array.isArray(fresh.pedidosPortal) ? fresh.pedidosPortal : []).map((r: Doc) => ids.includes(String(r.j)) ? { ...r, emailEm: em, emailPara: to, emailFalhou: null } : r);
  await admin.rpc("doc_update", { p_path: "treinadores/" + tid, p_patch: { pedidosPortal: list } });
  return out(200, { ok: true, to, sent: players.length, em });
});

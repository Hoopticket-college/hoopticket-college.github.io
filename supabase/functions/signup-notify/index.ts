// Hoopticket College · "signup-notify" Edge Function
// Called by the public front page right after a sign-up is saved (public_signup returns its id): { id }
//   1. emails the person a "we received it" message (players: parent/guardian in copy when given)
//   2. emails the admins an alert with the details and a link to the dashboard
// Each sign-up is emailed once (data.mailEm) and only within 15 minutes of being created, so the endpoint
// cannot be used to send email to arbitrary addresses or to repeat messages.
// Email goes through Gmail SMTP (nodemailer: it encodes long subjects with accents correctly). Secrets: GMAIL_USER, GMAIL_APP_PASSWORD (same as send-profiles).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GMAIL_USER = (Deno.env.get("GMAIL_USER") || "").trim();
const GMAIL_PASS = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const SITE = (Deno.env.get("SITE_URL") || "https://hoopticket-college.github.io").replace(/\/+$/, "");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Doc = Record<string, any>;

const shell = (title: string, body: string, foot: string) => `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Arial,Helvetica,sans-serif;color:#0d0d10">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fb;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0d0d10;padding:22px 28px;border-bottom:4px solid #5070f0">
<div style="font:bold 12px Arial;letter-spacing:2px;color:#a0b2ff">HOOPTICKET COLLEGE</div>
<div style="font:bold 22px Arial;color:#ffffff;margin-top:6px">${esc(title)}</div></td></tr>
<tr><td style="padding:26px 28px;font-size:15px;line-height:1.55">${body}</td></tr>
<tr><td style="background:#eaeefd;padding:14px 28px;font-size:12px;color:#5d6272">${foot}</td></tr>
</table></td></tr></table></body></html>`;
const p = (s: string) => `<p style="margin:0 0 14px">${s}</p>`;
const first = (n: unknown) => String(n || "").trim().split(/\s+/)[0] || "";
const last = (n: unknown) => { const a = String(n || "").trim().split(/\s+/); return a.length > 1 ? a[a.length - 1] : a[0] || ""; };

function confirmation(d: Doc) {
  if (d.tipo === "coach") {
    const text = `Hi Coach ${last(d.nome)},\n\nThank you for your interest in Hoopticket College. We received your request for Coach Portal access.\n\nWe're confirming your details now. You'll get your login within 1 business day, in a separate email with a link to create your password.\n\nIf you have any questions, just reply to this email.\n\nBest regards,\nHoopticket College`;
    return { subject: "We received your Coach Portal request · Hoopticket College", text,
      html: shell("Request received",
        p(`Hi Coach ${esc(last(d.nome))},`) +
        p("Thank you for your interest in Hoopticket College. We received your request for <b>Coach Portal access</b>.") +
        p("We're confirming your details now. You'll get your login <b>within 1 business day</b>, in a separate email with a link to create your password.") +
        p("If you have any questions, just reply to this email.") +
        `<p style="margin:0">Best regards,<br><b>Hoopticket College</b></p>`,
        "You're receiving this because you asked for Coach Portal access on the Hoopticket College website.") };
  }
  const text = `Hi ${first(d.nome)},\n\nThank you for applying to Hoopticket College. We received your application.\n\nOur team will look at your profile, your highlights and your academics, and we'll get back to you.\n\nIf you have any questions, just reply to this email.\n\nBest regards,\nHoopticket College`;
  return { subject: "We received your application · Hoopticket College", text,
    html: shell("Application received",
      p(`Hi ${esc(first(d.nome))},`) +
      p("Thank you for applying to Hoopticket College. We received your application.") +
      p("Our team will look at your profile, your highlights and your academics, and we'll get back to you.") +
      p("If you have any questions, just reply to this email.") +
      `<p style="margin:0">Best regards,<br><b>Hoopticket College</b></p>`,
      "You're receiving this because you applied on the Hoopticket College website. A parent or guardian is in copy when one was given.") };
}

function alert(d: Doc) {
  const coach = d.tipo === "coach";
  const rows: [string, unknown][] = coach
    ? [["Name", d.nome], ["Role", d.cargo], ["College", d.universidade], ["Division", d.divisao], ["Team", d.genero === "F" ? "Women's" : "Men's"], ["Email", d.email], ["Phone", d.telefone]]
    : [["Name", d.nome], ["Date of birth", d.nascimento], ["Position", d.posicao], ["Height", d.altura ? d.altura + " cm" : ""], ["Team", d.genero === "F" ? "Women's" : "Men's"],
       ["Nationality", d.nacionalidade], ["Current club", d.clube], ["Highlights", d.video], ["Email", d.email], ["Phone", d.telefone], ["Parent / guardian", d.emailPais]];
  const list = rows.filter(r => r[1]).map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#5d6272;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`).join("");
  const subject = coach ? `New coach sign-up: ${d.nome}${d.universidade ? " · " + d.universidade : ""}` : `New player application: ${d.nome}${d.posicao ? " · " + d.posicao : ""}`;
  const text = subject + "\n\n" + rows.filter(r => r[1]).map(([k, v]) => `${k}: ${v}`).join("\n") + `\n\nReview it in the dashboard (Overview → Website sign-ups): ${SITE}/dashboard.html`;
  return { subject, text,
    html: shell(coach ? "New coach sign-up" : "New player application",
      `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;margin:0 0 18px">${list}</table>` +
      `<p style="margin:0"><a href="${SITE}/dashboard.html" style="display:inline-block;background:#5070f0;color:#ffffff;text-decoration:none;font-weight:bold;padding:11px 18px;border-radius:8px">Open the dashboard</a></p>`,
      "Overview → Website sign-ups: add it as a " + (coach ? "coach (with portal access)" : "player") + ", or dismiss it.") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return out(405, { error: "Method not allowed" });
  let body: Doc = {};
  try { body = await req.json(); } catch { return out(400, { error: "Bad request" }); }
  const id = String(body.id || "");
  if (!/^i[0-9a-f]{6,40}$|^i\d{10,16}[0-9a-f]{6}$/.test(id)) return out(400, { error: "Bad request" });
  if (!GMAIL_USER || !GMAIL_PASS) return out(200, { ok: false, reason: "not_configured" });

  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  // Claim the sign-up atomically, so two calls can never both send.
  const { data: claimed } = await admin.rpc("signup_claim_mail", { p_id: id });
  const d = claimed as Doc | null;
  if (!d) return out(200, { ok: false, reason: "already_sent_or_unknown" });

  const { data: admins } = await admin.from("profiles").select("email").eq("papel", "admin");
  const staff = [...new Set((admins || []).map(a => String(a.email || "").trim().toLowerCase()).filter(e => EMAIL.test(e)))];

  const client = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
  const sent: string[] = [];
  try {
    if (EMAIL.test(String(d.email || ""))) {
      const m = confirmation(d);
      const cc = d.tipo === "player" && EMAIL.test(String(d.emailPais || "")) ? [String(d.emailPais)] : undefined;
      await client.sendMail({ from: { name: "Hoopticket College", address: GMAIL_USER }, to: String(d.email), cc, replyTo: GMAIL_USER, subject: m.subject, text: m.text, html: m.html });
      sent.push("confirmation");
    }
    if (staff.length) {
      const m = alert(d);
      await client.sendMail({ from: { name: "Hoopticket College", address: GMAIL_USER }, to: staff, replyTo: String(d.email || GMAIL_USER), subject: m.subject, text: m.text, html: m.html });
      sent.push("alert");
    }
  } catch (e) {
    console.error("signup-notify", e);
    return out(200, { ok: false, reason: "send_failed", sent });
  } finally { client.close(); }
  return out(200, { ok: true, sent });
});

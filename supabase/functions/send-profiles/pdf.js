// Hoopticket College · one-page player profile for coaches (A4), drawn with pdf-lib.
// Shared by the "send-profiles" Edge Function (Deno) and the local test (Node).
// buildProfilePdf(lib, fontkit, { player, coach, date, assets, photo, contact }) → Uint8Array
//   contact = our details for the footer { nome, cargo, email, telefone, site } (optional)
//   lib = the pdf-lib module, assets = { hg300, hg400, hg600, sg500, logo } as Uint8Array (logo may be null),
//   photo = { bytes: Uint8Array } or null.

const POS_EN = { PG: "Point Guard", SG: "Shooting Guard", SF: "Small Forward", PF: "Power Forward", C: "Center" };
const num = v => (v === "" || v == null || isNaN(+v)) ? null : +v;
const f1 = v => { const n = num(v); return n == null ? null : n.toFixed(1); };
const feet = cm => { const n = num(cm); if (!n) return ""; const i = Math.round(n / 2.54); return `${Math.floor(i / 12)}'${i % 12}"`; };
const age = dob => { const b = new Date(dob); if (!dob || isNaN(b)) return null; const t = new Date();
  return t.getFullYear() - b.getFullYear() - ((t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) ? 1 : 0); };
const isYT = u => /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(u || "");
const bytes = v => v instanceof Uint8Array ? v : b64(v);
const b64 = s => { if (typeof atob === "function") { const r = atob(s); const u = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u; } return new Uint8Array(Buffer.from(s, "base64")); };
// Keep text inside the fonts' Latin set (accents are fine); anything else is dropped.
const KEEP = new RegExp("[^\\x20-\\x7E" + String.fromCharCode(0xA0) + "-" + String.fromCharCode(0x17F) + String.fromCharCode(0x2013, 0x2014, 0x2022, 0xB7, 0x2026) + "]", "g");
const SQ = new RegExp("[" + String.fromCharCode(0x2018, 0x2019) + "]", "g"), DQ = new RegExp("[" + String.fromCharCode(0x201C, 0x201D) + "]", "g");
const LETTER = new RegExp("^[A-Za-z" + String.fromCharCode(0xC0) + "-" + String.fromCharCode(0xFF) + "]");
const ELL = String.fromCharCode(0x2026);
const EXT = new RegExp("[" + String.fromCharCode(0x100) + "-" + String.fromCharCode(0x17F) + "]", "g");
const EXTMAP = { [String.fromCharCode(0x110)]: "D", [String.fromCharCode(0x111)]: "d", [String.fromCharCode(0x141)]: "L", [String.fromCharCode(0x142)]: "l", [String.fromCharCode(0x131)]: "i" };
const plain = c => EXTMAP[c] || c.normalize("NFD").replace(/[\u0300-\u036f]/g, "") || "";
const clean = s => String(s ?? "").replace(SQ, "'").replace(DQ, '"').replace(EXT, plain).replace(KEEP, "").trim();

export async function buildProfilePdf(lib, fontkit, { player: j, coach, date, assets, photo, contact }) {
  const { PDFDocument, rgb, PDFName, PDFString, pushGraphicsState, popGraphicsState, moveTo, appendBezierCurve, closePath, clip, endPath, setCharacterSpacing } = lib;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const DSP = await doc.embedFont(bytes(assets.hg300), { subset: true });   // Hanken Grotesk Light: name, big numbers
  const ARC = await doc.embedFont(bytes(assets.hg400), { subset: true });
  const ARCB = await doc.embedFont(bytes(assets.hg600), { subset: true });
  const LAB = await doc.embedFont(bytes(assets.sg500), { subset: true });   // Space Grotesk: small caps labels
  const W = 595.28, H = 841.89, M = 44, CW = W - 2 * M;
  let page = doc.addPage([W, H]);                              // the helpers below draw on the current page
  const C = { night: rgb(5/255, 6/255, 13/255), ink: rgb(13/255, 13/255, 16/255), blue: rgb(80/255, 112/255, 240/255), blueL: rgb(160/255, 178/255, 255/255),
    soft: rgb(234/255, 238/255, 253/255), tile: rgb(244/255, 246/255, 252/255), line: rgb(225/255, 229/255, 239/255),
    muted: rgb(96/255, 101/255, 118/255), white: rgb(1, 1, 1), onInk: rgb(206/255, 214/255, 240/255) };
  const Y = top => H - top;                                   // measure from the top of the page
  const text = (s, x, top, o) => { s = clean(s); if (!s) return 0;
    const f = o.font, size = o.size, sp = o.track || 0, w = f.widthOfTextAtSize(s, size) + sp * (s.length - 1);
    const xx = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
    if (sp) page.pushOperators(setCharacterSpacing(sp));
    page.drawText(s, { x: xx, y: Y(top), size, font: f, color: o.color });
    if (sp) page.pushOperators(setCharacterSpacing(0));
    return w; };
  const wrap = (s, f, size, max) => { const out = []; let cur = "";
    for (const w of clean(s).split(/\s+/).filter(Boolean)) { const t = cur ? cur + " " + w : w;
      if (f.widthOfTextAtSize(t, size) <= max || !cur) cur = t; else { out.push(cur); cur = w; } }
    if (cur) out.push(cur); return out; };
  const fit = (s, f, size, max) => { s = clean(s); while (s.length > 1 && f.widthOfTextAtSize(s, size) > max) s = s.slice(0, -2) + ELL; return s; };
  const round = (x, top, w, h, r, color) => {                  // rounded rectangle (fill)
    const y = Y(top + h), k = 0.5523 * r;
    const p = `M ${x + r} 0 L ${x + w - r} 0 C ${x + w - r + k} 0 ${x + w} ${r - k} ${x + w} ${r} L ${x + w} ${h - r} C ${x + w} ${h - r + k} ${x + w - r + k} ${h} ${x + w - r} ${h} L ${x + r} ${h} C ${x + r - k} ${h} ${x} ${h - r + k} ${x} ${h - r} L ${x} ${r} C ${x} ${r - k} ${x + r - k} 0 ${x + r} 0 Z`;
    page.drawSvgPath(p, { x: 0, y: y + h, color, borderWidth: 0 }); };
  const link = (x, top, w, h, url) => {
    const a = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, Y(top + h), x + w, Y(top)], Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: PDFString.of(url) } });
    const ref = doc.context.register(a); const k = PDFName.of("Annots");
    const cur = page.node.lookup(k); if (cur) cur.push(ref); else page.node.set(k, doc.context.obj([ref])); };

  // ── Header band ───────────────────────────────────────────────
  const HB = 214;
  page.drawRectangle({ x: 0, y: Y(HB), width: W, height: HB, color: C.night });
  page.drawRectangle({ x: 0, y: Y(HB + 3), width: W, height: 3, color: C.blue });
  try { const logo = await doc.embedPng(bytes(assets.logo)); const s = Math.min(110 / logo.width, 44 / logo.height);
    page.drawImage(logo, { x: M, y: Y(55) - logo.height * s / 2, width: logo.width * s, height: logo.height * s }); } catch (_) {}
  page.drawRectangle({ x: W - M - 150, y: Y(36), width: 150, height: 0.6, color: rgb(1, 1, 1), opacity: 0.18 });
  page.drawRectangle({ x: W - M - 150, y: Y(36), width: 26, height: 1, color: C.white });
  text("PLAYER PROFILE", W - M, 50, { font: LAB, size: 9.5, color: C.onInk, align: "right", track: 1.2 });
  text(date, W - M, 64, { font: ARC, size: 9, color: C.onInk, align: "right" });

  // Photo in a circle (same crop as the portal), initials if there is none.
  const R = 54, cx = M + R, cy = Y(92 + R);
  page.drawCircle({ x: cx, y: cy, size: R + 4, color: C.blue });
  let drew = false;
  if (photo && photo.bytes && photo.bytes.length > 8) {
    try {
      const b = photo.bytes, img = (b[0] === 0x89 && b[1] === 0x50) ? await doc.embedPng(b) : (b[0] === 0xFF && b[1] === 0xD8) ? await doc.embedJpg(b) : null;
      if (img) {
        const k = 0.5523 * R, s = Math.max(2 * R / img.width, 2 * R / img.height);
        page.pushOperators(pushGraphicsState(), moveTo(cx + R, cy),
          appendBezierCurve(cx + R, cy + k, cx + k, cy + R, cx, cy + R), appendBezierCurve(cx - k, cy + R, cx - R, cy + k, cx - R, cy),
          appendBezierCurve(cx - R, cy - k, cx - k, cy - R, cx, cy - R), appendBezierCurve(cx + k, cy - R, cx + R, cy - k, cx + R, cy),
          closePath(), clip(), endPath());
        page.drawImage(img, { x: cx - img.width * s / 2, y: cy - img.height * s / 2, width: img.width * s, height: img.height * s });
        page.pushOperators(popGraphicsState()); drew = true;
      }
    } catch (_) {}
  }
  if (!drew) { page.drawCircle({ x: cx, y: cy, size: R, color: rgb(30/255, 34/255, 48/255) });
    const ini = clean(j.nome).split(/\s+/).filter(w => LETTER.test(w)).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";
    text(ini, cx, Y(cy) + 13, { font: DSP, size: 38, color: C.blueL, align: "center" }); }

  // Name (shrinks to fit two lines), then position line and availability.
  const NX = M + 2 * R + 30, NW = W - M - NX;
  let size = 34, lines = wrap(String(j.nome || ""), DSP, size, NW);
  while ((lines.length > 2 || lines.some(l => DSP.widthOfTextAtSize(l, size) > NW)) && size > 20) { size -= 1; lines = wrap(String(j.nome || ""), DSP, size, NW); }
  lines = lines.slice(0, 2);
  const lh = size * 1.08, blockH = lines.length * lh + 22 + 26;
  let t = 92 + R - blockH / 2 + size * 0.85;
  lines.forEach((l, i) => text(fit(l, DSP, size, NW), NX, t + i * lh, { font: DSP, size, color: C.white }));
  t += (lines.length - 1) * lh + 22;
  const a = age(j.nascimento);
  text([POS_EN[j.posicao] || j.posicao, j.nacionalidade, a != null ? a + " years old" : ""].filter(Boolean).join("  ·  "), NX, t, { font: ARC, size: 11.5, color: C.onInk });
  if (j.anoEntrada) { const s = "AVAILABLE " + String(j.semestre || "Fall").toUpperCase() + " " + j.anoEntrada, w = LAB.widthOfTextAtSize(s, 9) + 1 * (s.length - 1) + 22;
    round(NX, t + 10, w, 20, 10, C.blue); text(s, NX + 11, t + 23.5, { font: LAB, size: 9, color: C.white, track: 1 }); }

  // ── Prepared for ──────────────────────────────────────────────
  let top = HB + 26;
  const coachName = clean(coach && coach.nome).replace(/^TEMPLATE\s*/i, "");
  text("Prepared for " + [coachName ? "Coach " + coachName.replace(/^Coach\s*/i, "") : "", coach && coach.universidade].filter(Boolean).join(", "), M, top, { font: ARC, size: 9.5, color: C.muted });

  // ── Bio ────────────────────────────────────────────────────────
  const bio = wrap(String(j.bio || "").replace(/\s+/g, " "), ARC, 10.5, CW);
  if (bio.length) {
    top += 22; text("ABOUT", M, top, { font: LAB, size: 9.5, color: C.muted, track: 1.2 });
    const bl = bio.slice(0, 6); if (bio.length > 6) bl[5] = fit(bl[5] + " " + ELL, ARC, 10.5, CW);
    bl.forEach((l, i) => text(l, M, top + 18 + i * 14.5, { font: ARC, size: 10.5, color: C.ink }));
    top += 18 + (bl.length - 1) * 14.5;
  }

  // ── Stats (only the ones we have) ─────────────────────────────
  const st = [["PPG", f1(j.pts)], ["RPG", f1(j.reb)], ["APG", f1(j.ast)], ["GAMES", num(j.jogos)], ["FG%", num(j.fgp) != null ? num(j.fgp) + "%" : null], ["3PT%", num(j.tpp) != null ? num(j.tpp) + "%" : null]].filter(s => s[1] != null);
  top += 18;
  if (st.length) {
    const g = 10, tw = (CW - g * (st.length - 1)) / st.length, th = 52;
    st.forEach(([l, v], i) => { const x = M + i * (tw + g); round(x, top, tw, th, 0, i ? C.tile : C.blue);
      text(String(v), x + tw / 2, top + 29, { font: DSP, size: 22, color: i ? C.ink : C.white, align: "center" });
      text(l, x + tw / 2, top + 43, { font: LAB, size: 7.5, color: i ? C.muted : C.white, align: "center", track: 0.8 }); });
    top += th + 26;
  } else top += 12;

  // ── Two columns of facts ─────────────────────────────────────
  const colW = (CW - 30) / 2, colX = [M, M + colW + 30];
  const rule = (x, y0, w) => { page.drawRectangle({ x, y: Y(y0 + 7), width: w, height: 0.6, color: C.line });
    page.drawRectangle({ x, y: Y(y0 + 7), width: 24, height: 1.2, color: C.ink }); };
  const LIM = H - 58 - 70 - 16;                               // nothing goes below the call-out
  const section = (col, y0, title, rows) => {
    rows = rows.filter(r => r[1] != null && String(r[1]).trim() !== "");
    rows = rows.slice(0, Math.max(0, Math.floor((LIM - y0 - 26) / 20) + 1));
    if (!rows.length) return y0;
    const x = colX[col];
    text(title.toUpperCase(), x, y0, { font: LAB, size: 9.5, color: C.muted, track: 1.2 });
    rule(x, y0, colW);
    let y = y0 + 26;
    rows.forEach(([k, v]) => {
      text(k, x, y, { font: ARC, size: 9.5, color: C.muted });
      const vw = colW - 100, ls = wrap(String(v), ARCB, 10, vw).slice(0, 2);
      ls.forEach((l, i) => text(l, x + colW, y + i * 13, { font: ARCB, size: 10, color: C.ink, align: "right" }));
      y += 13 * (ls.length - 1);
      page.drawRectangle({ x, y: Y(y + 8), width: colW, height: 0.6, color: C.line });
      y += 20; });
    return y + 14; };
  const lbs = kg => num(kg) ? Math.round(num(kg) * 2.20462) + " lbs" : "";
  // A list of lines (awards) with a bullet; clipped to the space left.
  const list = (x, colW, y0, title, items, LIM) => {
    items = items.map(clean).filter(Boolean); if (!items.length || y0 + 40 > LIM) return y0;
    text(title.toUpperCase(), x, y0, { font: LAB, size: 9.5, color: C.muted, track: 1.2 });
    rule(x, y0, colW);
    let y = y0 + 25;
    for (const it of items) { const ls = wrap(it, ARCB, 10, colW - 14).slice(0, 2); if (y + (ls.length - 1) * 13 > LIM) break;
      page.drawCircle({ x: x + 3, y: Y(y - 3.5), size: 2.2, color: C.blue });
      ls.forEach((l, i) => text(l, x + 12, y + i * 13, { font: ARCB, size: 10, color: C.ink }));
      y += 13 * ls.length + 7; }
    return y + 12; };
  // Social media: one linked row per profile, named after the site.
  const SOC = [["instagram.com","Instagram"],["tiktok.com","TikTok"],["x.com","X"],["twitter.com","X"],["facebook.com","Facebook"],["youtube.com","YouTube"],["linkedin.com","LinkedIn"],["eurobasket.com","Eurobasket"],["proballers.com","Proballers"],["fiba.basketball","FIBA"]];
  const social = (x, colW, y0, urls, LIM) => {
    urls = urls.filter(u => /^https:\/\/[^\s]+$/i.test(u || "")); if (!urls.length || y0 + 40 > LIM) return y0;
    text("SOCIAL MEDIA", x, y0, { font: LAB, size: 9.5, color: C.muted, track: 1.2 });
    rule(x, y0, colW);
    let y = y0 + 26;
    for (const u of urls) { if (y > LIM) break;
      const host = u.replace(/^https:\/\/(www\.)?/i, ""), name = (SOC.find(([h]) => host.toLowerCase().startsWith(h)) || [0, "Link"])[1];
      text(name, x, y, { font: ARC, size: 9.5, color: C.muted });
      text(fit(host.replace(/\/$/, ""), ARCB, 10, colW - 90) + "  >", x + colW, y, { font: ARCB, size: 10, color: C.blue, align: "right" });
      link(x, y - 12, colW, 18, u);
      page.drawRectangle({ x, y: Y(y + 8), width: colW, height: 0.6, color: C.line });
      y += 20; }
    return y + 14; };
  let yl = section(0, top, "Measurements", [["Height", feet(j.altura)], ["Wingspan", feet(j.envergadura)], ["Weight", lbs(j.peso)]]);
  yl = section(0, yl, "Basketball", [["Current team", j.clube], ["League", j.liga], ["National team", j.selecao], ["Second position", j.posicao2 ? POS_EN[j.posicao2] || j.posicao2 : ""]]);
  const engT = j.inglesProva || (j.engScore ? `${j.engTest && j.engTest !== "none" ? j.engTest : "Test"} ${j.engScore}` : "");
  let yr = section(1, top, "Background", [["Passport", j.passaporte], ["English", j.ingles], ["Diplomas / tests", engT], ["Available", j.anoEntrada ? `${j.semestre || "Fall"} ${j.anoEntrada}` : ""]]);

  // Video: in the shorter column (the left one when the player has no other facts yet)
  const yr0 = yr;
  const vc = (yl === top && yr === top) ? 0 : (yr <= yl ? 1 : 0); if (vc === 0) yr = yl;
  const vx = colX[vc];
  text("VIDEO", vx, yr, { font: LAB, size: 9.5, color: C.muted, track: 1.2 });
  rule(vx, yr, colW);
  let vy = yr + 22;
  // Highlights (also on the Coach Portal) + full games (only here, in the PDF), as many buttons as fit above the call-out.
  const hl = [j.video, ...(Array.isArray(j.videosExtra) ? j.videosExtra : [])].filter(isYT);
  const fg = (Array.isArray(j.fullGames) ? j.fullGames : [j.videoFull]).filter(isYT);
  const btns = [...hl.map((u, i) => [u, hl.length > 1 ? `HIGHLIGHTS ${i + 1}` : "WATCH SEASON HIGHLIGHTS", C.night, C.blueL, C.white]),
                ...fg.map((u, i) => [u, fg.length > 1 ? `FULL GAME ${i + 1}` : "WATCH FULL GAME", C.soft, C.blue, C.ink])];
  if (!hl.length) { text("Season highlights available on request", vx, vy + 8, { font: ARC, size: 10, color: C.muted }); vy += 24; }
  // One button per row; when they do not all fit above the call-out, two per row with short labels.
  const room = Math.max(0, Math.floor((H - 58 - 70 - 14 - vy + 8) / 32));
  const two = btns.length > 2 || btns.length > room, bw = two ? (colW - 8) / 2 : colW;
  btns.slice(0, two ? room * 2 : room).forEach(([u, label, bg, tri, fgc], i) => {
    const bx = vx + (two ? (i % 2) * (bw + 8) : 0), by = vy + (two ? Math.floor(i / 2) : i) * 32;
    if (two) label = label.replace("WATCH SEASON ", "").replace("WATCH ", "");
    round(bx, by, bw, 26, 13, bg);
    page.drawSvgPath("M 0 0 L 8 5 L 0 10 Z", { x: bx + 14, y: Y(by + 8), color: tri });
    text(fit(label, LAB, 9.5, bw - 40), bx + 29, by + 17, { font: LAB, size: 9.5, color: fgc, track: 0.8 });
    link(bx, by, bw, 26, u); });

  // Awards and social media go in the space left on this page (one page per player; what does not fit is left out).
  const shown = Math.min(btns.length, two ? room * 2 : room);
  const ends = [yl, yr0]; ends[vc] = vy + (two ? Math.ceil(shown / 2) : shown) * 32 + 14;
  const awards = Array.isArray(j.premios) ? j.premios : [], socials = Array.isArray(j.redes) ? j.redes : [];
  const shorter = () => ends[0] <= ends[1] ? 0 : 1;
  let c = shorter(); ends[c] = list(colX[c], colW, ends[c], "Awards & honours", awards, LIM);
  c = shorter(); ends[c] = social(colX[c], colW, ends[c], socials, LIM);

  // ── Call-out and footer ──────────────────────────────────────
  const FB = 58;
  round(M, H - FB - 70, CW, 46, 0, C.soft);
  page.drawRectangle({ x: M, y: Y(H - FB - 24), width: 3, height: 46, color: C.blue });
  text("A Hoopticket agent will call you within 1–2 business days to talk about this player.", M + 18, H - FB - 70 + 28, { font: ARCB, size: 10.5, color: C.blue });
  const ct = contact || {};
  const who = [ct.nome, ct.cargo].filter(Boolean).join(", "), site = (ct.site || "").replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const reach = [who, ct.email, ct.telefone, site].filter(Boolean).join("  ·  ");
  const footer = () => {
    page.drawRectangle({ x: 0, y: 0, width: W, height: FB, color: C.night });
    text("HOOPTICKET COLLEGE", M, H - FB + 26, { font: LAB, size: 9.5, color: C.white, track: 1.2 });
    text(fit(reach || "Player contacts and documents are shared by our team after the call.", ARC, 8.5, CW - 10), M, H - FB + 42, { font: ARC, size: 8.5, color: C.onInk });
    if (ct.email) link(M, H - FB + 31, CW, 15, "mailto:" + ct.email);
    text("Confidential · prepared for this coach only", W - M, H - FB + 26, { font: ARC, size: 8.5, color: C.onInk, align: "right" }); };
  footer();

  doc.setTitle(clean(j.nome) + " · Hoopticket College");
  doc.setAuthor("Hoopticket College"); doc.setCreator("Hoopticket College");
  return await doc.save();
}

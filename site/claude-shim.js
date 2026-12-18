/* Hoopticket College · Supabase backend for the pages.
 * Implements the artifact-style use("db" | "user" | "assets") interface the pages were built on, as window.hoopApi,
 * plus window.hoop (sign-in state, role gate, invitations, coach portal calls).
 *
 * Load order on every page:
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js"></script>
 *   <script src="config.js"></script>
 *   <script src="claude-shim.js" data-require="staff|coach|none"></script>
 * data-require: "staff" (dashboard), "coach" (portal), "none" (sign-in pages, no redirect).
 */
(() => {
  const me = document.currentScript;
  const REQUIRE = (me && me.dataset.require) || "none";
  const C = window.HOOP_CONFIG || {};
  const configured = C.supabaseUrl && !/YOUR-PROJECT/.test(C.supabaseUrl) && C.supabaseAnonKey && !/YOUR-ANON/.test(C.supabaseAnonKey);
  // Coach view: an admin opens portal.html?view=<coach id> (or view=g:M / g:F) to see the portal as that coach does, read-only.
  // The header only works for admins (checked in the database) and only for reading.
  const VIEW = REQUIRE === "coach" ? (new URLSearchParams(location.search).get("view") || "").slice(0, 40) : "";
  const sb = configured && window.supabase
    ? window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { flowType: "implicit", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
        global: VIEW ? { headers: { "x-coach-view": VIEW } } : {} })
    : null;

  const page = p => new URL(p, location.href).href;
  const home = { admin: "dashboard.html", intern: "dashboard.html", coach: "portal.html" };

  async function loadProfile() {
    if (!sb) return { session: null, profile: null };
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return { session: null, profile: null };
    const { data: profile } = await sb.from("profiles").select("id,email,nome,papel,treinador_id").eq("id", session.user.id).maybeSingle();
    return { session, profile: profile || null };
  }

  // Role gate: runs before the page's own data code gets anything.
  const ready = (async () => {
    if (!sb) {
      if (REQUIRE !== "none") document.addEventListener("DOMContentLoaded", () => {
        document.body.insertAdjacentHTML("afterbegin", '<div role="alert" style="background:#f7dedc;color:#a1302b;padding:12px 16px;font:600 14px Archivo,sans-serif">Supabase is not configured yet. Fill in site/config.js.</div>');
      });
      return { session: null, profile: null, error: "not-configured" };
    }
    const st = await loadProfile();
    if (REQUIRE === "none") return st;
    if (!st.session) { location.replace(page("signin.html?next=" + encodeURIComponent(location.pathname.split("/").pop() || ""))); return new Promise(() => {}); }
    if (!st.profile) { await sb.auth.signOut(); location.replace(page("signin.html?e=noaccess")); return new Promise(() => {}); }
    const staff = st.profile.papel === "admin" || st.profile.papel === "intern";
    if (REQUIRE === "staff" && !staff) { location.replace(page(home[st.profile.papel] || "signin.html")); return new Promise(() => {}); }
    if (REQUIRE === "coach" && VIEW && st.profile.papel === "admin") { st.coachView = VIEW; coachViewBanner(); return st; }
    if (REQUIRE === "coach" && st.profile.papel !== "coach") { location.replace(page(home[st.profile.papel] || "signin.html")); return new Promise(() => {}); }
    return st;
  })();

  function coachViewBanner() {
    const add = () => {
      if (document.getElementById("coachViewBar")) return;
      const d = document.createElement("div"); d.id = "coachViewBar"; d.setAttribute("role", "status");
      d.style.cssText = "position:sticky;top:0;z-index:50;background:#0d0d10;color:#fff;padding:10px 16px;font:600 14px Archivo,sans-serif;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;border-bottom:3px solid #5070f0";
      const t = document.createElement("span"); t.textContent = "Coach view · you see what " + (VIEW.startsWith("g:") ? (VIEW === "g:F" ? "a women's coach" : "a men's coach") : "this coach") + " sees. Read-only: nothing you click is saved.";
      const a = document.createElement("a"); a.href = "dashboard.html"; a.textContent = "Back to the dashboard"; a.style.cssText = "color:#a0b2ff";
      d.append(t);
      if (VIEW.startsWith("g:")) { const o = document.createElement("a"); o.href = "portal.html?view=" + (VIEW === "g:F" ? "g:M" : "g:F"); o.textContent = VIEW === "g:F" ? "See the men's view" : "See the women's view"; o.style.cssText = "color:#a0b2ff"; d.append(o); }
      d.append(a); document.body.prepend(d);
    };
    if (document.body) add(); else document.addEventListener("DOMContentLoaded", add);
  }

  // Signed out in another tab, or session expired → back to sign-in.
  if (sb && REQUIRE !== "none") sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") location.replace(page("signin.html")); });

  async function signOut() { try { if (sb) await sb.auth.signOut(); } catch (e) {} location.replace(page("signin.html")); }
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest("#signout, [data-signout]");
    if (a) { e.preventDefault(); signOut(); }
  });

  /* ───────────── db: Firestore-like API on the "docs" table ───────────── */
  const rid = () => { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", b = crypto.getRandomValues(new Uint8Array(20)); return [...b].map(x => a[x % 62]).join(""); };
  const clean = o => JSON.parse(JSON.stringify(o ?? {}));
  const fail = error => { const e = new Error(error.message || "Database error"); e.code = error.code === "42501" ? "permission_denied" : error.code === "P0002" ? "not_found" : (error.code || "unknown"); return e; };
  const snap = rows => ({ docs: rows.map(r => ({ id: r.id, data: () => r.data })), size: rows.length, empty: !rows.length });

  class DocRef {
    constructor(path) {
      path = String(path).replace(/^\/+|\/+$/g, "");
      const i = path.lastIndexOf("/");
      if (i < 1) throw new Error("Bad document path: " + path);
      this.path = path; this.id = path.slice(i + 1); this.collection = path.slice(0, i);
    }
    async set(data) {
      const { error } = await sb.from("docs").upsert({ path: this.path, collection: this.collection, id: this.id, data: clean(data) }, { onConflict: "path" });
      if (error) throw fail(error);
    }
    async update(patch) {
      const { error } = await sb.rpc("doc_update", { p_path: this.path, p_patch: clean(patch) });
      if (error) throw fail(error);
    }
    async delete() {
      const { data, error } = await sb.from("docs").delete().eq("path", this.path).select("path");
      if (error) throw fail(error);
      if (!data || !data.length) throw new Error("Not deleted: you may not have permission to delete this.");
      localDel.forEach(f => f(this.path));                         // drop it on this screen at once, without waiting for realtime
    }
    async get() {
      const { data, error } = await sb.from("docs").select("id,data").eq("path", this.path).maybeSingle();
      if (error) throw fail(error);
      return { id: this.id, exists: !!data, data: () => (data ? data.data : undefined) };
    }
  }

  const localDel = new Set();
  class CollRef {
    constructor(name) { this.name = String(name).replace(/^\/+|\/+$/g, ""); }
    doc(id) { return new DocRef(this.name + "/" + (id || rid())); }
    async get() { return snap(await this.fetchAll()); }
    async fetchAll() {
      const rows = []; const N = 1000;
      for (let from = 0; ; from += N) {
        const { data, error } = await sb.from("docs").select("path,id,data").eq("collection", this.name).order("path").range(from, from + N - 1);
        if (error) throw fail(error);
        rows.push(...data); if (data.length < N) break;
      }
      return rows;
    }
    onSnapshot(next, onError) {
      const map = new Map(); let stopped = false, loading = null;
      const emit = () => { if (!stopped) next(snap([...map.values()])); };
      const onDel = k => { if (map.delete(k)) emit(); }; localDel.add(onDel);
      const load = () => loading || (loading = this.fetchAll().then(rows => {
        map.clear(); rows.forEach(r => map.set(r.path, r)); emit();
      }).catch(e => { if (onError) onError(e); }).finally(() => { loading = null; }));
      const ch = sb.channel("docs:" + this.name + ":" + rid().slice(0, 6))
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "docs", filter: "collection=eq." + this.name }, p => { map.set(p.new.path, p.new); emit(); })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "docs", filter: "collection=eq." + this.name }, p => { map.set(p.new.path, p.new); emit(); })
        // Deletes can't be filtered server-side; they carry only the path.
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "docs" }, p => { const k = p.old && p.old.path; if (k && map.delete(k)) emit(); })
        .subscribe(status => {
          if (status === "SUBSCRIBED") load();                       // (re)load after every (re)connect, so nothing is missed
          else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !map.size) load();
        });
      load();
      // Safety net if realtime is unavailable on the network: refresh every 2 minutes.
      const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 120000);
      return () => { stopped = true; localDel.delete(onDel); clearInterval(t); sb.removeChannel(ch); };
    }
  }

  const db = { collection: n => new CollRef(n), doc: p => new DocRef(p) };

  /* ───────────── user ───────────── */
  const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s || "");
  const user = {
    async id() { return (await ready).session?.user.id || null; },
    async role() { return (await ready).profile?.papel || null; },
    async name() { return (await ready).profile?.nome || ""; },
    async email() { return (await ready).profile?.email || ""; },
    async isOwner() { return (await ready).profile?.papel === "admin"; },
    async can(what) { const r = (await ready).profile?.papel; return what === "data.write" ? (r === "admin" || r === "intern") : !!r; },
    async profiles(ids) {
      const list = [...new Set((ids || []).filter(isUuid))];
      if (!list.length) return {};
      const { data, error } = await sb.from("profiles").select("id,nome,email").in("id", list);
      if (error) throw fail(error);
      return Object.fromEntries((data || []).map(p => [p.id, { name: p.nome || p.email.split("@")[0], email: p.email }]));
    }
  };

  /* ───────────── assets: player photos in Storage ───────────── */
  const assets = {
    async upload(file) {
      if (!file || !/^image\//.test(file.type)) throw new Error("Only images can be uploaded");
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
      const path = new Date().toISOString().slice(0, 7) + "/" + rid() + "." + ext;
      const { error } = await sb.storage.from("fotos").upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
      if (error) throw fail(error);
      return { url: sb.storage.from("fotos").getPublicUrl(path).data.publicUrl, path };
    }
  };

  // Pages call window.hoopApi.use(...). (Inside claude.ai the platform owns window.claude, so the pages no longer rely on that name.)
  window.hoopApi = {
    async use(kind) {
      const st = await ready;
      if (!sb || !st.session) return null;
      return kind === "db" ? db : kind === "user" ? user : kind === "assets" ? assets : null;
    }
  };

  /* ───────────── hoop: sign-in, invitations, coach portal ───────────── */
  async function callInvite(body) {
    const { data, error } = await sb.functions.invoke("invite", { body });
    if (error) {
      let msg = "The invitation could not be sent.";
      try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) {}
      throw new Error(msg);
    }
    return data;
  }
  async function callFn(name, body) {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) { let msg = "Something went wrong."; try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) {} throw new Error(msg); }
    return data;
  }
  // Staff: the coach PDF as a Blob (to look at it before it goes out).
  async function previewPdf(jogadorId, treinadorId) {
    const st = await ready; if (!st.session) throw new Error("Please sign in again.");
    const r = await fetch(window.HOOP_CONFIG.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/send-profiles", { method: "POST",
      headers: { "Content-Type": "application/json", apikey: window.HOOP_CONFIG.supabaseAnonKey, Authorization: "Bearer " + (await sb.auth.getSession()).data.session.access_token },
      body: JSON.stringify({ kind: "preview", jogadorId, treinadorId }) });
    if (!r.ok) { let m = "The PDF could not be made."; try { m = (await r.json()).error || m; } catch (e) {} throw new Error(m); }
    return await r.blob();
  }
  async function readOnly() {
    const bar = document.getElementById("coachViewBar");
    if (bar) { bar.style.background = "#5070f0"; setTimeout(() => { bar.style.background = "#0d0d10"; }, 900); }
    throw new Error("Coach view is read-only: nothing is saved.");
  }
  async function rpc(fn, args) { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw fail(error); return data; }

  window.hoop = {
    sb, ready, configured: !!sb, signOut, home: r => home[r] || "signin.html", page,
    inviteCoach: treinadorId => callInvite({ kind: "coach", treinadorId }),
    inviteStaff: (email, nome, papel) => callInvite({ kind: "staff", email, nome, papel }),
    revokeCoach: treinadorId => callInvite({ kind: "coach-revoke", treinadorId }),
    previewPdf,
    // Team documents (manuals, agreement, contracts) in the private "documentos" bucket: staff open them through a short-lived link.
    docs: {
      async upload(file, adminOnly) {
        if (!file) throw new Error("Choose a file");
        if (file.size > 25 * 1024 * 1024) throw new Error("The file is larger than 25 MB");
        const ext = (file.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "pdf";
        const path = (adminOnly ? "admin/" : "") + new Date().toISOString().slice(0, 7) + "/" + rid() + "." + ext;
        const { error } = await sb.storage.from("documentos").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
        if (error) throw fail(error);
        return path;
      },
      async url(path) {
        const { data, error } = await sb.storage.from("documentos").createSignedUrl(path, 600);
        if (error) throw fail(error);
        return data.signedUrl;
      },
      async remove(path) { const { error } = await sb.storage.from("documentos").remove([path]); if (error) throw fail(error); }
    },
    resendProfiles: (treinadorId, ids) => callFn("send-profiles", { kind: "resend", treinadorId, ids }),
    // Gmail draft after Final OK: one PDF per call (CPU limit), then one call that puts them in Gmail → Drafts.
    makeDraft: async (treinadorId, onStep) => {
      const plan = await callFn("send-profiles", { kind: "draft", treinadorId, plan: true });
      if (!plan || !plan.ok) return plan;
      const toB64 = blob => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(",")[1] || ""); f.onerror = rej; f.readAsDataURL(blob); });
      const pdfs = {}; let n = 0;
      for (const id of plan.ids) { if (onStep) onStep(++n, plan.ids.length); pdfs[id] = await toB64(await previewPdf(id, treinadorId)); }
      return await callFn("send-profiles", { kind: "draft", treinadorId, pdfs });
    },
    coachView: VIEW,
    portal: {
      me: () => rpc("portal_me"),
      players: () => rpc("portal_players"),
      setShortlist: ids => VIEW ? readOnly() : rpc("portal_set_shortlist", { p_ids: ids }),
      request: (ids, telefone, hora) => VIEW ? readOnly() : rpc("portal_request", { p_ids: ids, p_telefone: telefone, p_hora: hora }),
      sendProfiles: ids => VIEW ? readOnly() : callFn("send-profiles", { ids })
    }
  };
})();

# Hoopticket College — project notes for Claude Code

Recruiting platform for placing international basketball players in US colleges (NCAA / NAIA / NJCAA).
Everything user-facing is in English. Brand: blue #5070f0, black #0d0d10, white; fonts Hanken Grotesk + Space Grotesk (labels). Shared look in site/theme.css (dark header, pill buttons). On dark backgrounds use logo-dark.png (white/blue, transparent), never logo.png in a white box.

## Hosting
The site lives in the GitHub organization `hoopticket-college` (repo `hoopticket-college.github.io`) and is published by GitHub Pages at https://hoopticket-college.github.io: `.github/workflows/pages.yml` publishes `site/` on every push to main that touches it (free, no deploy limits). Netlify (startling-belekoy-a5c847.netlify.app) is no longer used. The Edge Functions take the site address from SITE_URL (default https://hoopticket-college.github.io).

## What is here
- `site/index.html` – public front page (no login): two halves, coaches / players, and a sign-up form for each (Supabase RPC `public_signup` → collection `inscricoes`). Yellow `.ph` boxes are placeholders still to fill (numbers, player cost). `privacy.html` = privacy notice.
- `site/signin.html` – sign-in (Supabase email + password). `forgot-password.html` → reset email; `set-password.html` = page opened by invitation / reset emails.
- `site/dashboard.html` – staff dashboard. View depends on the signed-in role (admin = full, intern = intern view).
  - Coach form: "Coach Portal access · the coach agreed" checkbox → on save, the `invite` Edge Function emails the coach a link to create a password.
  - Overview: no Coming up / Coach needs boxes. "Manuals & contracts" box = manuals, the Hoopticket agreement and contracts, grouped by type (`definicoes/recursos` {itens:[{id,titulo,tipo,nota,url | ficheiro,nomeFicheiro}]}); admin adds/removes (several files at once: drag them onto the box or into + Add; each gets its own title and type), interns read. Either a link or an uploaded file in the private Storage bucket `documentos` (staff read via 10-minute signed URLs, admin upload/delete; `window.hoop.docs`).
  - Overview has a "Website sign-ups" box: open one → Add + portal access (coach created and invited in one click) / Add as coach / Add as player, or Dismiss. Nothing from the public reaches the Coach Portal until staff add it.
  - Tabs: Overview (fits one screen only when the window is tall enough, else boxes keep a readable height and the page scrolls), Players, Coaches, Team (admin only).
  - Coaches: a sortable table (filters All/Mine/No owner/Late/Never contacted/Portal request, 50 per page; interns default to Mine) and a side panel per coach with tabs "Pipeline & contacts" and "Needs" (‹ › / ↑ ↓ move between coaches, Esc closes; full screen on phones).
    The table grows with the page (no inner scroll box); the side panel is sticky. Quick add and the full coach form both have "Additional comments" (`notas`).
    Pipeline stages (key → label): lead New, contact Contacted, call Talking, needs Needs known, proposed Players sent (old key "sent" reads as this), feedback Interested, offer Offer, committed Signed, lost Closed. Closing asks a reason (`fechoMotivo`) and an optional try-again date (`voltarEm`); on that date the coach comes back as a "Try again" step; a new contact reopens it.
    Several "needs" per coach, each with criteria that filter players live; pipeline stages; contact log with mandatory next step + date; standard step timings (definicoes/prazos).
  - Players: eligibility set by hand (`elegivel` yes | no | empty = not checked → green / red / amber light, used by the cards and the needs filter) + `ajudaFin` (needs financial help yes | no); age shown from the date of birth.
    Measurements are typed and shown in US units (ft'in, lbs) but stored in cm / kg (`altura`, `envergadura`, `peso`), so filters and old data keep working.
    Videos: `video` = first highlight, `videosExtra` = more highlights (Coach Portal + PDF), `fullGames` = full game links (only in the emailed PDF; `portal_players` sends coaches just `nFull`, the count). Old `videoFull` is read as a full game.
    English: `ingles` level (Native … None) + `inglesProva` diplomas / tests (old `engTest`/`engScore` shown as the test). Availability = `anoEntrada` + `semestre`.
    For the coach PDF: `bio`, `premios` (awards, list of lines), `redes` (social media links), `passaporte` (passport / nationality). The PDF is always one page per player: awards and social media fill the space left (what does not fit is left out).
    Our contact on the PDF footer: Team → Settings → "Our contact on the PDF" (`definicoes/contacto`: nome, cargo, email, telefone, site); without it the PDF shows the sending email.
    Reference & contact and Additional comments (`notas`) are staff only.
    Removed from the profile (old values stay in the data, not shown): Intended major, Placement, documents checklist, finances, dominant hand, injuries (shown inside Additional comments when that is empty), academics (GPA, high school, NCAA ID, SAT), club contract & amateurism.
  - Final OK (admin only) → automatically puts a Gmail draft (one PDF per Final-OK player, grouped by need) in the GMAIL_USER Drafts folder via `send-profiles` kind "draft" (IMAP APPEND); "Make Gmail draft" on the banner remakes it. Nothing is sent; staff review, send and log.
  - Team chat (header chat button, staff only): one room for admin + interns, collection `chat` (doc id = author uid + "_" + time; data {texto, em}). Text keeps links as tokens [[j:id]] [[t:id]] [[u:uid]] (# player/coach, @ person) shown as chips. Read state in `membros/<uid>.chatLido` → unread badge ("@" when mentioned) and "Seen by". RLS: staff read; write only your own ids; admin may delete any.
  - Team (fits one screen): person cards (Everyone, admin, full view, interns A–Z; click to filter) + tabs Review / Steps / Late / Deadlines met / Settings (Access, Step timings, Who handles each coach).
- `site/portal.html` – Coach Portal: coaches browse players, mark "I'm interested", request a PDF; requests show up in the dashboard (Portal requests).
  Coach view (admin only, read-only): "Coach view" in the dashboard header (men's / women's) opens `portal.html?view=<coach id | g:M | g:F>`; the shim sends header `x-coach-view`, which `portal_view_id()` honours only for admins and only in `portal_me` / `portal_players`.
- `tools/pdf/build_pdf.py` – one-page-per-player coach PDF (HTML → PDF with headless Chrome). `build_email.py` – email HTML/text for the Gmail draft.
- `tools/guide/build_guide.py` – the dashboard guide/presentation PDF.
- `site/guides/*.pdf` – one-page Coach Portal guide and test checklists (linked in Manuals & contracts).

## Backend (Supabase), see SETUP.md
- `site/claude-shim.js` implements the original artifact API `use("db" | "user" | "assets")` on Supabase as `window.hoopApi` (claude.ai owns `window.claude`), so page code stays the same:
  db → table `docs` (path, collection, id, data jsonb) with realtime; user → `profiles` (papel admin|intern|coach); assets → Storage bucket `fotos`.
  It also gates each page (`data-require="staff|coach|none"`) and exposes `window.hoop` (invites, coach portal RPCs, sign-out).
- `site/config.js` holds the Supabase URL + anon key.
- `supabase/schema.sql`: tables, RLS, `doc_update`, coach-only RPCs (`portal_me`, `portal_players`, `portal_set_shortlist`, `portal_request`). Coaches have no direct table access.
- `supabase/functions/send-profiles`: builds the one-page coach PDF per player (`pdf.js`, pdf-lib, Oswald/Archivo from jsDelivr) and emails it via Gmail SMTP (secrets GMAIL_USER, GMAIL_APP_PASSWORD). Coaches never download PDFs; staff can preview ("Coach PDF" in a player) and resend ("Email the PDFs" on a coach).
- `supabase/functions/signup-notify`: after a front-page sign-up (`public_signup` returns its id) emails the person a "we received it" message (player: parent in cc) and alerts all admins. Once per sign-up, only within 15 min (`signup_claim_mail`, service role only).
- `supabase/functions/invite`: sends invitations (kind coach | staff | coach-revoke), writes `profiles` + `convite` on the coach. Coach emails attach the one-page guide `site/guides/Coach-Portal-Guide.pdf` (fetched from the live site). Kind "forgot" (no sign-in) sends the Forgot password email through Gmail; it always answers ok and sends at most one a minute per address.

## Data model (collections)
- `jogadores` (players), `treinadores` (coaches: cargo "Head Coach" | "Assistant Coach", needs[], historico[] contacts, etapa stage, enviados[], recusados[], okFinal, pedidosPortal[] (estado new|contacted|closed, emailEm; emailFalhou {em, motivo} when the PDF email failed → red "Email failed" on Overview),
  responsavel = uid of the staff member who handles the coach, shown as "Handled by"; a next step belongs to historico[].responsavel if set, else the coach's owner, else whoever logged it),
- `membros` (uid → nome, papel, vistosPortal {coachId: last request seen, _desde} for the new-request bell), `tarefas/<uid>/itens` (auto work log, private), `revisoes` (admin reviews),
- `inscricoes` (front-page sign-ups: tipo coach|player, form fields, estado new|added|dismissed, ref to the created doc; written only through `public_signup`),
- `definicoes/prazos` (step timings in days), `definicoes/equipa` (slots Intern 1/2, gestores = full-view users).
Field names are Portuguese; UI text is English.

## Access rules (enforced in schema.sql)
- staff (admin + intern): read/write `jogadores`, `treinadores`, `inscricoes` (delete: admin only); read `membros`, `definicoes`; write own `membros/<uid>` and own `tarefas/<uid>/itens`.
- admin only: `revisoes`, write `definicoes`, read all `tarefas`, invite staff.
- public (anon): only `public_signup` (validated, rate-limited, honeypot field); cannot read anything.
- coach: only the portal RPCs (public player fields, own shortlist and requests).

// Generated from supabase/templates/*.html (keep them in step). Sent by the invite function through Gmail SMTP.
const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export function inviteHtml(o: { papel: string; nome: string; email: string; link: string; site: string }): string {
  const { papel, nome, email, link, site } = o;
  return papel === "coach" ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f8;font-family:Arial,Helvetica,sans-serif;color:#0d0d10">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:14px;overflow:hidden">

  <!-- ===== Coach ===== -->
  <!-- Header -->
  <tr><td style="background:#0d0d10;padding:26px 30px 30px;border-bottom:5px solid #5070f0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#ffffff;border-radius:8px;padding:8px 12px">
        <img src="${site}/logo.png" alt="Hoopticket College" height="40" style="display:block;height:40px;width:auto;border:0">
      </td></tr></table></td>
      <td align="right" style="font-size:11px;letter-spacing:2px;color:#a0b2ff;font-weight:bold">COACH PORTAL<br><span style="color:#ced6f0;letter-spacing:1px;font-weight:normal">Private invitation</span></td>
    </tr></table>
    <h1 style="margin:26px 0 8px;font-size:28px;line-height:1.15;color:#ffffff;text-transform:uppercase;letter-spacing:.5px">Your next international recruits, in one place</h1>
    <p style="margin:0;font-size:15px;line-height:1.5;color:#ced6f0">Hoopticket College places international basketball players in NCAA, NAIA and NJCAA programs. You now have access to our player pool.</p>
  </td></tr>

  <!-- Greeting + button -->
  <tr><td style="padding:28px 30px 6px;font-size:15px;line-height:1.6">
    <p style="margin:0 0 14px">Hi${nome ? " " + esc(nome) : ""},</p>
    <p style="margin:0 0 22px">Thank you for agreeing to work with us. We've opened your personal Coach Portal account. Create your password to see the players we represent, with measurements, stats, academics and video.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td align="center" style="background:#5070f0;border-radius:10px">
      <a href="${esc(link)}" style="display:inline-block;padding:15px 34px;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;letter-spacing:.3px">Create my password</a>
    </td></tr></table>
    <p style="margin:12px 0 0;text-align:center;font-size:12px;color:#5d6272">Takes less than a minute. Your login is <b style="color:#0d0d10">${esc(email)}</b></p>
    <p style="margin:18px 0 0;padding:12px 14px;background:#f4f6fb;border-left:3px solid #5070f0;font-size:13px;line-height:1.5;color:#2a2d38"><b>Please read the attached one-page guide</b> (Coach Portal Guide, PDF). It shows how to find players, ask for their profiles and reach us in under two minutes.</p>
  </td></tr>

  <!-- How it works -->
  <tr><td style="padding:30px 30px 8px">
    <div style="font-size:12px;letter-spacing:2px;font-weight:bold;color:#0d0d10;border-bottom:2px solid #0d0d10;padding-bottom:8px">HOW IT WORKS</div>
  </td></tr>
  <tr><td style="padding:0 30px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.5">
      <tr>
        <td valign="top" width="44" style="padding:14px 0"><div style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#5070f0;color:#ffffff;text-align:center;font-weight:bold">1</div></td>
        <td valign="top" style="padding:14px 0;border-bottom:1px solid #e1e5ef"><b>Browse and filter</b><br><span style="color:#5d6272">Filter by position, height, points per game and nationality, then open any player's profile.</span></td>
      </tr>
      <tr>
        <td valign="top" width="44" style="padding:14px 0"><div style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#5070f0;color:#ffffff;text-align:center;font-weight:bold">2</div></td>
        <td valign="top" style="padding:14px 0;border-bottom:1px solid #e1e5ef"><b>Shortlist the ones you like</b><br><span style="color:#5d6272">Tap "I'm interested" to build your shortlist. It is private to you.</span></td>
      </tr>
      <tr>
        <td valign="top" width="44" style="padding:14px 0"><div style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#5070f0;color:#ffffff;text-align:center;font-weight:bold">3</div></td>
        <td valign="top" style="padding:14px 0"><b>Get the profiles and a call</b><br><span style="color:#5d6272">Tap "Send me the info &amp; call me". We email you a one-page PDF per player, and a Hoopticket agent calls you within 1–2 business days.</span></td>
      </tr>
    </table>
  </td></tr>

  <!-- What each profile shows -->
  <tr><td style="padding:18px 30px 6px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fc;border-radius:10px"><tr><td style="padding:16px 18px;font-size:13px;line-height:1.6;color:#0d0d10">
      <b style="font-size:12px;letter-spacing:1.5px">ON EVERY PLAYER PROFILE</b><br>
      Height and wingspan (cm and ft) · Season stats · Current club and league · National team · High school status, GPA and English test · Enrollment term · Season highlights
    </td></tr></table>
  </td></tr>

  <!-- Small print -->
  <tr><td style="padding:22px 30px 26px;font-size:12px;line-height:1.6;color:#5d6272">
    This link can be used once and expires in 24 hours. If it has expired, go to the sign-in page and use "Forgot your password?", or reply to this email and we'll send a new one.<br><br>
    Didn't expect this invitation? You can ignore this email. Nothing happens until you create a password.
  </td></tr>

  <!-- Footer -->
  <tr><td style="background:#0d0d10;padding:18px 30px;font-size:12px;line-height:1.6;color:#ced6f0">
    <b style="color:#ffffff;letter-spacing:1.5px">HOOPTICKET COLLEGE</b><br>
    International basketball recruiting for US colleges. Player information is confidential and shared with you only.
  </td></tr>


</table>
</td></tr>
</table>
` : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f8;font-family:Arial,Helvetica,sans-serif;color:#0d0d10">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:14px;overflow:hidden">

  <!-- ===== Team member (intern / admin) ===== -->
  <tr><td style="background:#0d0d10;padding:26px 30px 30px;border-bottom:5px solid #5070f0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#ffffff;border-radius:8px;padding:8px 12px">
        <img src="${site}/logo.png" alt="Hoopticket College" height="40" style="display:block;height:40px;width:auto;border:0">
      </td></tr></table></td>
      <td align="right" style="font-size:11px;letter-spacing:2px;color:#a0b2ff;font-weight:bold">TEAM DASHBOARD<br><span style="color:#ced6f0;letter-spacing:1px;font-weight:normal">Private invitation</span></td>
    </tr></table>
    <h1 style="margin:26px 0 8px;font-size:28px;line-height:1.15;color:#ffffff;text-transform:uppercase;letter-spacing:.5px">Welcome to the Hoopticket team</h1>
    <p style="margin:0;font-size:15px;line-height:1.5;color:#ced6f0">You now have access to the recruiting dashboard we use to place international players in US college programs.</p>
  </td></tr>
  <tr><td style="padding:28px 30px 6px;font-size:15px;line-height:1.6">
    <p style="margin:0 0 14px">Hi${nome ? " " + esc(nome) : ""},</p>
    <p style="margin:0 0 22px">You've been added to the Hoopticket College team${papel === "admin" ? " as an admin" : " as an intern"}. Create your password to sign in to the dashboard.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td align="center" style="background:#5070f0;border-radius:10px">
      <a href="${esc(link)}" style="display:inline-block;padding:15px 34px;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;letter-spacing:.3px">Create my password</a>
    </td></tr></table>
    <p style="margin:12px 0 0;text-align:center;font-size:12px;color:#5d6272">Your login is <b style="color:#0d0d10">${esc(email)}</b></p>
  </td></tr>
  <tr><td style="padding:30px 30px 8px">
    <div style="font-size:12px;letter-spacing:2px;font-weight:bold;color:#0d0d10;border-bottom:2px solid #0d0d10;padding-bottom:8px">WHAT YOU'LL FIND THERE</div>
  </td></tr>
  <tr><td style="padding:0 30px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.5">
      <tr><td valign="top" width="44" style="padding:14px 0"><div style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#5070f0;color:#ffffff;text-align:center;font-weight:bold">1</div></td>
        <td valign="top" style="padding:14px 0;border-bottom:1px solid #e1e5ef"><b>Your to-do for today</b><br><span style="color:#5d6272">The calls and follow-ups assigned to you, with their deadlines.</span></td></tr>
      <tr><td valign="top" width="44" style="padding:14px 0"><div style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#5070f0;color:#ffffff;text-align:center;font-weight:bold">2</div></td>
        <td valign="top" style="padding:14px 0;border-bottom:1px solid #e1e5ef"><b>Your coaches</b><br><span style="color:#5d6272">Log every call, message and email on the coach, and set the next step.</span></td></tr>
      <tr><td valign="top" width="44" style="padding:14px 0"><div style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#5070f0;color:#ffffff;text-align:center;font-weight:bold">3</div></td>
        <td valign="top" style="padding:14px 0"><b>Players</b><br><span style="color:#5d6272">Profiles, documents and videos you help keep complete.</span></td></tr>
    </table>
  </td></tr>
  <tr><td style="padding:22px 30px 26px;font-size:12px;line-height:1.6;color:#5d6272">
    This link can be used once and expires in 24 hours. If it has expired, go to the sign-in page and use "Forgot your password?".<br><br>
    Player and coach information in the dashboard is confidential. Please don't share it outside the team.
  </td></tr>
  <tr><td style="background:#0d0d10;padding:18px 30px;font-size:12px;line-height:1.6;color:#ced6f0">
    <b style="color:#ffffff;letter-spacing:1.5px">HOOPTICKET COLLEGE</b><br>
    International basketball recruiting for US colleges.
  </td></tr>

</table>
</td></tr>
</table>
`;
}
export function resetHtml(o: { email: string; link: string; site: string }): string {
  const { email, link, site } = o;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f8;font-family:Arial,Helvetica,sans-serif;color:#0d0d10">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:14px;overflow:hidden">

  <tr><td style="background:#0d0d10;padding:26px 30px 28px;border-bottom:5px solid #5070f0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#ffffff;border-radius:8px;padding:8px 12px">
        <img src="${site}/logo.png" alt="Hoopticket College" height="40" style="display:block;height:40px;width:auto;border:0">
      </td></tr></table></td>
      <td align="right" style="font-size:11px;letter-spacing:2px;color:#a0b2ff;font-weight:bold">ACCOUNT</td>
    </tr></table>
    <h1 style="margin:24px 0 0;font-size:26px;line-height:1.15;color:#ffffff;text-transform:uppercase;letter-spacing:.5px">Set a new password</h1>
  </td></tr>

  <tr><td style="padding:28px 30px 8px;font-size:15px;line-height:1.6">
    <p style="margin:0 0 14px">Hi,</p>
    <p style="margin:0 0 22px">We received a request to set a new password for <b>${esc(email)}</b>. Tap the button to choose it. You'll be signed in right after.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td align="center" style="background:#5070f0;border-radius:10px">
      <a href="${esc(link)}" style="display:inline-block;padding:15px 34px;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;letter-spacing:.3px">Choose a new password</a>
    </td></tr></table>
  </td></tr>

  <tr><td style="padding:22px 30px 26px;font-size:12px;line-height:1.6;color:#5d6272">
    This link can be used once and expires in 24 hours. Need another one? Use "Forgot your password?" on the sign-in page.<br><br>
    Didn't ask for this? Ignore this email. Your password stays the same.
  </td></tr>

  <tr><td style="background:#0d0d10;padding:18px 30px;font-size:12px;line-height:1.6;color:#ced6f0">
    <b style="color:#ffffff;letter-spacing:1.5px">HOOPTICKET COLLEGE</b><br>
    International basketball recruiting for US colleges.
  </td></tr>

</table>
</td></tr>
</table>
`;
}

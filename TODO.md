# Hoopticket College – por fazer

Projeto Supabase: `hoopticket-college` (ref `sjqvkprwllnswguayjgy`, Irlanda). Site: https://hoopticket-college.github.io
Admins: antoniojmrocha24@gmail.com, omarkrayem@yahoo.com

## Emails (adiado – fazer antes de convidar coaches ou interns)
- [ ] Criar conta Gmail só para a Hoopticket (ex.: hoopticket.college@gmail.com)
- [ ] Ativar a verificação em dois passos nessa conta (myaccount.google.com/security)
- [ ] Criar palavra-passe de aplicação "Supabase" (myaccount.google.com/apppasswords) – não partilhar
- [ ] Supabase → Authentication → SMTP: host `smtp.gmail.com`, porta `465`, utilizador e remetente = esse Gmail, password = palavra-passe de aplicação, nome `Hoopticket College`
- [ ] Supabase → Edge Functions → Secrets: `GMAIL_USER` = esse Gmail, `GMAIL_APP_PASSWORD` = a mesma palavra-passe de aplicação (a função `send-profiles` envia os PDFs dos jogadores aos treinadores)
- [ ] Colar os templates: `supabase/templates/invite.html` (Invite user) e `recovery.html` (Reset password)
- [ ] Testar o PDF por email: no portal (conta de teste) pedir um jogador → o email chega com o PDF; no dashboard aparece "Emailed"
- [ ] Testar: criar um coach com um email de teste, marcar a autorização, gravar, confirmar que o email chega e que o link abre "Create your password"
- [ ] (Mais tarde, se houver domínio) trocar o Gmail pelo Resend com o domínio próprio e ligar o domínio ao GitHub Pages; atualizar Site URL / Redirect URLs no Supabase e o endereço na função `invite`

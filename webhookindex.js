// ─────────────────────────────────────────
//  Webhook Doppus → Resend + Supabase Auth
//  Kids Escolinha Online
// ─────────────────────────────────────────
//  Deploy: Railway (railway.app)
//  Variáveis de ambiente:
//    RESEND_API_KEY    → re_E5RsBo1U_...
//    SUPABASE_URL      → https://edkscjobyhbtbcrqtbao.supabase.co
//    SUPABASE_SERVICE_KEY → sua service_role key
//    WEBHOOK_SECRET    → string secreta pra validar a Doppus
//    SENHA_ACESSO      → senha fixa que todas as alunas recebem
// ─────────────────────────────────────────

const express       = require('express');
const { Resend }    = require('resend');
const { createClient } = require('@supabase/supabase-js');

const app    = express();
const resend = new Resend(process.env.RESEND_API_KEY);
const sb     = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY // service_role — só no servidor, nunca no frontend
);

app.use(express.json());

// ── Saúde ──────────────────────────────────
app.get('/', (req, res) => res.json({ status: 'ok', service: 'webhook-kids-escolinha' }));

// ── Webhook principal ──────────────────────
app.post('/webhook/doppus', async (req, res) => {
  try {
    const payload = req.body;

    // 1. Validar secret
    const secret = req.headers['x-webhook-secret'] || req.query.secret;
    if (secret !== process.env.WEBHOOK_SECRET) {
      console.warn('⚠️  Secret inválido');
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // 2. Só processa compras aprovadas
    const status = (payload?.status || payload?.payment_status || '').toLowerCase();
    if (!['approved', 'complete', 'paid'].includes(status)) {
      console.log('⏭  Ignorado, status:', status);
      return res.json({ skipped: true, status });
    }

    // 3. Extrair dados da compradora
    const nome  = payload?.customer?.name  || payload?.name  || 'Professora';
    const email = payload?.customer?.email || payload?.email || null;

    if (!email) {
      console.error('❌  E-mail não encontrado no payload');
      return res.status(422).json({ error: 'E-mail não encontrado' });
    }

    const senha = process.env.SENHA_ACESSO || 'interpreta2024';
    const primeiroNome = nome.split(' ')[0];

    // 4. Criar usuário no Supabase Auth
    const { data: userdata, error: userError } = await sb.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true // confirma o email automaticamente
    });

    if (userError && !userError.message.includes('already been registered')) {
      console.error('❌  Erro ao criar usuário Supabase:', userError.message);
      // Não retorna erro — continua e manda o email mesmo assim
    } else {
      console.log(`✅  Usuário criado no Supabase: ${email}`);
    }

    // 5. Enviar e-mail via Resend
    const { data: emailData, error: emailError } = await resend.emails.send({
      from:    'Kids Escolinha <onboarding@resend.dev>',
      to:      email,
      subject: '📚 Seu acesso ao Caderno de Interpretação de Texto chegou!',
      html:    buildEmail(primeiroNome, email, senha),
    });

    if (emailError) {
      console.error('❌  Erro Resend:', emailError);
      return res.status(500).json({ error: emailError });
    }

    console.log(`✅  E-mail enviado para ${email} — ID: ${emailData.id}`);
    return res.json({ success: true, emailId: emailData.id });

  } catch (err) {
    console.error('❌  Erro interno:', err);
    return res.status(500).json({ error: err.message });
  }
});

// ── Template do e-mail ─────────────────────
function buildEmail(nome, email, senha) {
  const areaUrl = 'https://areamembroskids.netlify.app/';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background:#F0F4FF;font-family:'Segoe UI',Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F0F4FF;padding:40px 16px">
  <tr><td align="center">
  <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">

    <!-- HEADER -->
    <tr>
      <td style="background:linear-gradient(135deg,#1239A8 0%,#1A4FD6 55%,#3B6FF0 100%);border-radius:20px 20px 0 0;padding:40px 44px 36px;text-align:center">
        <div style="font-size:3rem;margin-bottom:12px">📚</div>
        <h1 style="color:white;font-size:1.6rem;font-weight:900;margin:0 0 8px;line-height:1.2">
          Seu acesso chegou,<br>${nome}! 🎉
        </h1>
        <p style="color:rgba(255,255,255,.85);font-size:.95rem;margin:0;line-height:1.5">
          Caderno de Interpretação de Texto — 1º ao 5º Ano
        </p>
      </td>
    </tr>

    <!-- CORPO -->
    <tr>
      <td style="background:white;padding:36px 44px">
        <p style="color:#1E293B;font-size:.95rem;line-height:1.7;margin:0 0 24px">
          Olá, <strong>${nome}</strong>! Obrigada pela sua compra 💙<br>
          Seus materiais de interpretação estão prontos. Veja como acessar:
        </p>

        <!-- CREDENCIAIS -->
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#F0F4FF;border-radius:14px;margin-bottom:28px">
          <tr>
            <td style="padding:24px 28px">
              <p style="font-size:.75rem;font-weight:700;color:#1A4FD6;text-transform:uppercase;letter-spacing:.06em;margin:0 0 14px">🔐 Seus dados de acesso</p>
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:8px 0;border-bottom:1.5px solid #E8EEFF">
                    <span style="font-size:.82rem;color:#64748B;font-weight:600">E-mail</span><br>
                    <strong style="font-size:.95rem;color:#1E293B">${email}</strong>
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 0 0">
                    <span style="font-size:.82rem;color:#64748B;font-weight:600">Senha</span><br>
                    <strong style="font-size:1.1rem;color:#1A4FD6;letter-spacing:.08em;font-family:monospace">${senha}</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>

        <!-- BOTÃO -->
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px">
          <tr>
            <td align="center">
              <a href="${areaUrl}"
                 style="display:inline-block;background:linear-gradient(135deg,#16A34A,#22C55E);color:white;text-decoration:none;padding:16px 40px;border-radius:13px;font-weight:800;font-size:1rem">
                📖 Acessar meus materiais
              </a>
            </td>
          </tr>
        </table>

        <!-- DICA -->
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#FFFBEB;border:1.5px solid #FDE68A;border-radius:12px;margin-bottom:20px">
          <tr>
            <td style="padding:16px 20px;font-size:.83rem;color:#92400E;line-height:1.6">
              💡 <strong>Dica:</strong> dentro da área de membros você encontra o botão do Google Drive com todos os PDFs organizados por série.
            </td>
          </tr>
        </table>

        <p style="color:#64748B;font-size:.82rem;line-height:1.6;margin:0">
          Qualquer dúvida, responda este e-mail ou nos chame no Instagram.<br>
          Com carinho, <strong style="color:#1A4FD6">Kids Escolinha Online 💙</strong>
        </p>
      </td>
    </tr>

    <!-- FOOTER -->
    <tr>
      <td style="background:#F8FAFF;border-radius:0 0 20px 20px;padding:20px 44px;text-align:center;border-top:1.5px solid #E8EEFF">
        <p style="font-size:.74rem;color:#94A3B8;margin:0;line-height:1.6">
          Você recebeu este e-mail porque realizou uma compra na Kids Escolinha Online.<br>
          © ${new Date().getFullYear()} Kids Escolinha Online — todos os direitos reservados.
        </p>
      </td>
    </tr>

  </table>
  </td></tr>
</table>
</body>
</html>`;
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀  Rodando na porta ${PORT}`));

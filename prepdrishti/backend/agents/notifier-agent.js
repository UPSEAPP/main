// ============================================================
// Agent 5: Notifier Agent
// Emails you the daily review summary
// Posts top 5 approved questions to Telegram automatically
// ============================================================

export async function notifierAgent({ report, questions, articles, error }) {
  await Promise.allSettled([
    sendReviewEmail({ report, questions, error }),
    postToTelegram({ questions, articles })
  ]);
}

// ── Email to reviewer (you) ────────────────────────────────
async function sendReviewEmail({ report, questions, error }) {
  if (!process.env.RESEND_API_KEY) return;

  const passedCount = questions.filter(q => q.qa_passed).length;
  const flaggedCount = questions.filter(q => !q.qa_passed).length;

  const questionRows = questions.slice(0, 10).map((q, i) => `
    <tr style="border-bottom:1px solid #eee">
      <td style="padding:8px;font-size:13px">${i + 1}</td>
      <td style="padding:8px;font-size:13px">${q.question_text.substring(0, 80)}...</td>
      <td style="padding:8px;text-align:center">
        <span style="background:${q.qa_passed ? '#d1fae5' : '#fee2e2'};
          color:${q.qa_passed ? '#065f46' : '#991b1b'};
          padding:2px 8px;border-radius:10px;font-size:12px">
          ${q.qa_passed ? '✓ Pass' : '⚠ Flag'}
        </span>
      </td>
      <td style="padding:8px;font-size:12px;color:#666">${q.reviewer_note || '—'}</td>
    </tr>
  `).join('');

  const html = `
<!DOCTYPE html>
<html>
<body style="font-family:Arial,sans-serif;max-width:700px;margin:0 auto;padding:20px;color:#1a1a1a">
  <div style="background:#1c2d22;padding:20px;border-radius:10px;margin-bottom:24px">
    <h1 style="color:#e8d5a0;margin:0;font-size:22px">PrepDrishti — Daily Review Ready</h1>
    <p style="color:#7cc99a;margin:4px 0 0;font-size:14px">${report.date}</p>
  </div>

  ${error ? `<div style="background:#fee2e2;border:1px solid #f87171;padding:12px;border-radius:8px;margin-bottom:20px">
    <strong>⚠️ Pipeline Error:</strong> ${error}
  </div>` : ''}

  <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:12px;margin-bottom:24px">
    ${[
      ['Articles ingested', report.articlesIngested, '#eff6ff'],
      ['After filter', report.articlesFiltered, '#f0fdf4'],
      ['Questions QA passed', passedCount, '#f0fdf4'],
      ['Needs attention', flaggedCount, '#fff7ed']
    ].map(([label, value, bg]) => `
      <div style="background:${bg};padding:14px;border-radius:8px;text-align:center">
        <div style="font-size:28px;font-weight:bold;color:#1c2d22">${value}</div>
        <div style="font-size:12px;color:#666;margin-top:4px">${label}</div>
      </div>
    `).join('')}
  </div>

  <h2 style="font-size:16px;margin-bottom:12px">Questions ready for your review</h2>
  <table style="width:100%;border-collapse:collapse;margin-bottom:24px">
    <thead>
      <tr style="background:#f8f8f8">
        <th style="padding:8px;text-align:left;font-size:12px">#</th>
        <th style="padding:8px;text-align:left;font-size:12px">Question preview</th>
        <th style="padding:8px;text-align:center;font-size:12px">QA status</th>
        <th style="padding:8px;text-align:left;font-size:12px">Notes</th>
      </tr>
    </thead>
    <tbody>${questionRows}</tbody>
  </table>

  <div style="text-align:center;margin-top:24px">
    <a href="${process.env.NEXT_PUBLIC_APP_URL}/admin"
       style="background:#1c2d22;color:#e8d5a0;padding:14px 32px;border-radius:8px;
              text-decoration:none;font-size:15px;font-weight:bold">
      Open Admin Review Panel →
    </a>
  </div>

  <p style="font-size:12px;color:#999;margin-top:24px;text-align:center">
    PrepDrishti automated pipeline · ${new Date().toLocaleString('en-IN')}
  </p>
</body>
</html>`;

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'PrepDrishti Pipeline <pipeline@prepdrishti.com>',
        to: [process.env.REVIEWER_EMAIL],
        subject: `📚 ${passedCount} questions ready for review — PrepDrishti ${report.date}`,
        html
      })
    });
    console.log('[Notifier Agent] ✓ Review email sent');
  } catch (err) {
    console.error('[Notifier Agent] Email error:', err.message);
  }
}

// ── Telegram post of top 5 approved questions ──────────────
async function postToTelegram({ questions, articles }) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !questions?.length) return;

  const topQuestions = questions
    .filter(q => q.qa_passed)
    .slice(0, 5);

  if (!topQuestions.length) return;

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });

  let message = `📚 *PrepDrishti Daily Quiz*\n_${today}_\n\n`;
  message += `Today's current affairs MCQs are ready in the app!\n\n`;
  message += `*5 Quick Questions:*\n\n`;

  topQuestions.forEach((q, i) => {
    message += `*Q${i + 1}.* ${q.question_text.substring(0, 120)}${q.question_text.length > 120 ? '...' : ''}\n`;
    message += `(a) ${q.option_a.substring(0, 60)}\n`;
    message += `(b) ${q.option_b.substring(0, 60)}\n`;
    message += `(c) ${q.option_c.substring(0, 60)}\n`;
    message += `(d) ${q.option_d.substring(0, 60)}\n\n`;
  });

  message += `👉 [Full answers + explanations at prepdrishti.com](${process.env.NEXT_PUBLIC_APP_URL})\n`;
  message += `_Subscribe for unlimited daily MCQs — ₹299/month_`;

  try {
    await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: process.env.TELEGRAM_CHANNEL_ID,
          text: message,
          parse_mode: 'Markdown',
          disable_web_page_preview: false
        })
      }
    );
    console.log('[Notifier Agent] ✓ Telegram post sent');
  } catch (err) {
    console.error('[Notifier Agent] Telegram error:', err.message);
  }
}

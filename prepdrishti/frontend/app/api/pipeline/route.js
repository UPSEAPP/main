// ============================================================
// API Route: /api/pipeline
// Called by Vercel Cron at 6:00 AM IST daily
// Protected by CRON_SECRET so only Vercel can trigger it
// ============================================================

import { runOrchestrator } from '../../../backend/agents/orchestrator.js';

export async function GET(request) {
  // Security: verify the request comes from Vercel cron
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    console.log('[Pipeline API] Cron triggered — starting orchestrator');
    const report = await runOrchestrator();
    return Response.json({ success: true, report });
  } catch (error) {
    console.error('[Pipeline API] Orchestrator failed:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
}

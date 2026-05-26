// ============================================================
// API Route: /api/webhook/razorpay
// Handles payment events from Razorpay
// Upgrades/downgrades user plan automatically
// ============================================================

import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function POST(request) {
  const body = await request.text();
  const signature = request.headers.get('x-razorpay-signature');

  // Verify webhook signature
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(body)
    .digest('hex');

  if (signature !== expectedSignature) {
    console.error('[Razorpay Webhook] Invalid signature');
    return Response.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const event = JSON.parse(body);
  console.log(`[Razorpay Webhook] Event: ${event.event}`);

  try {
    switch (event.event) {

      // ── Payment successful → upgrade to Pro ───────────────
      case 'payment.captured':
      case 'subscription.charged': {
        const payment = event.payload.payment?.entity || event.payload.subscription?.entity;
        const userEmail = payment?.email || payment?.notes?.email;

        if (userEmail) {
          const endDate = new Date();
          endDate.setMonth(endDate.getMonth() + 1);

          // Update user plan to pro
          const { data: user } = await supabase
            .from('users')
            .update({ plan: 'pro' })
            .eq('email', userEmail)
            .select('id')
            .single();

          if (user) {
            // Upsert subscription record
            await supabase.from('subscriptions').upsert({
              user_id: user.id,
              razorpay_subscription_id: payment.subscription_id || payment.id,
              razorpay_payment_id: payment.id,
              plan: 'pro',
              status: 'active',
              amount: payment.amount,
              start_date: new Date().toISOString().split('T')[0],
              end_date: endDate.toISOString().split('T')[0]
            }, { onConflict: 'user_id' });

            console.log(`[Razorpay Webhook] ✓ Upgraded to Pro: ${userEmail}`);
          }
        }
        break;
      }

      // ── Subscription cancelled → downgrade to free ────────
      case 'subscription.cancelled':
      case 'subscription.completed': {
        const sub = event.payload.subscription?.entity;
        const userEmail = sub?.notes?.email;

        if (userEmail) {
          await supabase
            .from('users')
            .update({ plan: 'free' })
            .eq('email', userEmail);

          await supabase
            .from('subscriptions')
            .update({ status: 'cancelled' })
            .eq('razorpay_subscription_id', sub.id);

          console.log(`[Razorpay Webhook] ✓ Downgraded to Free: ${userEmail}`);
        }
        break;
      }

      default:
        console.log(`[Razorpay Webhook] Unhandled event: ${event.event}`);
    }

    return Response.json({ received: true });

  } catch (error) {
    console.error('[Razorpay Webhook] Error:', error);
    return Response.json({ error: 'Processing failed' }, { status: 500 });
  }
}

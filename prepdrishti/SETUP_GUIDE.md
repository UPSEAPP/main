# ============================================================
# PrepDrishti — Complete Setup Guide
# Follow these steps EXACTLY, in this order
# Time required: 2-3 hours for complete setup
# ============================================================

## WHAT YOU NEED BEFORE STARTING
- [ ] GitHub account (free) — github.com
- [ ] Supabase account (free) — supabase.com
- [ ] Vercel account (free) — vercel.com
- [ ] Anthropic API key — console.anthropic.com (add $20 credit to start)
- [ ] NewsAPI key (free) — newsapi.org
- [ ] Resend account (free) — resend.com
- [ ] Razorpay account — dashboard.razorpay.com (needs GST + bank account - OWNER's job)
- [ ] Telegram bot token — message @BotFather on Telegram

---

## STEP 1: GITHUB (5 minutes)
### Who does this: FRIEND

1. Go to github.com → New repository
2. Name: `prepdrishti`
3. Private: YES (this is your codebase)
4. Clone the repo to your computer:
   ```
   git clone https://github.com/YOUR_USERNAME/prepdrishti.git
   cd prepdrishti
   ```
5. Copy ALL the files from this folder into it
6. Push to GitHub:
   ```
   git add .
   git commit -m "Initial PrepDrishti setup"
   git push origin main
   ```

---

## STEP 2: SUPABASE DATABASE (15 minutes)
### Who does this: FRIEND

1. Go to supabase.com → New project
2. Name: `prepdrishti`
3. Database password: SAVE THIS (you'll need it later)
4. Region: South Asia (ap-south-1) — closest to India
5. Wait for project to initialize (~2 minutes)

6. Get your keys:
   - Go to Settings → API
   - Copy: `Project URL` → this is your `SUPABASE_URL`
   - Copy: `anon public` key → this is your `SUPABASE_ANON_KEY`
   - Copy: `service_role` key → this is your `SUPABASE_SERVICE_ROLE_KEY`

7. Run the database schema:
   - Go to SQL Editor (left sidebar)
   - Open file: `supabase/migrations/001_initial_schema.sql`
   - Paste the entire contents into SQL Editor
   - Click "Run"
   - You should see: "Success. No rows returned"

8. Enable Google OAuth:
   - Go to Authentication → Providers → Google
   - Enable it
   - Go to console.cloud.google.com → Create OAuth credentials
   - Add authorized redirect: `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback`
   - Paste Client ID and Secret into Supabase

---

## STEP 3: VERCEL DEPLOYMENT (10 minutes)
### Who does this: FRIEND

1. Go to vercel.com → Add New Project
2. Import from GitHub → select `prepdrishti`
3. Root directory: `frontend`
4. Framework: Next.js (auto-detected)
5. Click Deploy (first deploy will fail - that's OK, we add env vars next)

6. Add Environment Variables (Settings → Environment Variables):
   Add EVERY variable from .env.example with real values:

   ```
   NEXT_PUBLIC_SUPABASE_URL = https://xxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY = eyJxxx...
   SUPABASE_SERVICE_ROLE_KEY = eyJxxx...
   ANTHROPIC_API_KEY = sk-ant-xxx...
   NEWS_API_KEY = xxx...
   RAZORPAY_KEY_ID = rzp_live_xxx
   RAZORPAY_KEY_SECRET = xxx...
   RAZORPAY_WEBHOOK_SECRET = xxx...
   RESEND_API_KEY = re_xxx...
   REVIEWER_EMAIL = owner@email.com
   TELEGRAM_BOT_TOKEN = xxx...
   TELEGRAM_CHANNEL_ID = @prepdrishti_daily
   NEXT_PUBLIC_APP_URL = https://prepdrishti.com
   CRON_SECRET = (generate random 32-char string at random.org)
   ```

7. Redeploy: Deployments → Redeploy
8. Add custom domain: Settings → Domains → Add `prepdrishti.com`

---

## STEP 4: TELEGRAM BOT (10 minutes)
### Who does this: OWNER

1. Open Telegram → search @BotFather → Start
2. Send: `/newbot`
3. Name: `PrepDrishti Bot`
4. Username: `prepdrishtibot`
5. Copy the token → add to Vercel as `TELEGRAM_BOT_TOKEN`

6. Create your channel:
   - New Channel → `PrepDrishti Daily`
   - Add your bot as Administrator with "Post Messages" permission
   - Get channel ID: add @userinfobot to channel, it will show the ID
   - Add to Vercel as `TELEGRAM_CHANNEL_ID`

---

## STEP 5: RAZORPAY (30 minutes)
### Who does this: OWNER (needs GST registration)

1. Go to dashboard.razorpay.com → Create account
2. Complete KYC with:
   - PAN card
   - GST number (register at gst.gov.in first if you don't have one)
   - Bank account details
3. Wait for approval (1-2 business days)

4. Create subscription plan:
   - Products → Subscriptions → Plans → Create Plan
   - Amount: 29900 (₹299 in paise)
   - Period: monthly
   - Copy the Plan ID

5. Get API keys:
   - Settings → API Keys → Generate Key
   - Add to Vercel env vars

6. Set up webhook:
   - Settings → Webhooks → Add Webhook
   - URL: `https://prepdrishti.com/api/webhook/razorpay`
   - Events: payment.captured, subscription.charged, subscription.cancelled
   - Copy webhook secret → add to Vercel

---

## STEP 6: TEST THE PIPELINE (5 minutes)
### Who does this: FRIEND

Test the pipeline manually:
```bash
cd prepdrishti
curl -X GET https://prepdrishti.com/api/pipeline \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

Check Supabase → articles table and questions table for new rows.
Check your reviewer email for the daily summary.

---

## STEP 7: VERIFY CRON IS RUNNING
### Who does this: FRIEND

In Vercel dashboard:
- Settings → Crons
- You should see: `/api/pipeline` → `0 30 0 * * *`
- This triggers at 6:00 AM IST (00:30 UTC) every day

---

## DAILY WORKFLOW (OWNER — 30 minutes/day)

Every morning at ~7 AM:
1. Check email for "X questions ready for review" from PrepDrishti
2. Click "Open Admin Review Panel"
3. Review each question:
   - Green = QA passed (likely good, scan quickly)
   - Amber = QA flagged (check carefully)
4. Click Approve / Edit / Reject
5. Click "Publish X approved" button
6. Done — students see questions immediately

---

## COST SUMMARY AT LAUNCH

| Service | Free tier | Paid trigger |
|---------|-----------|--------------|
| Supabase | Up to 50k users | ₹1,700/mo at scale |
| Vercel | Up to 100GB bandwidth | ₹1,700/mo at scale |
| Claude API | Pay per use | ~₹15-40/day |
| NewsAPI | 100 req/day | ₹3,700/mo for full access |
| Resend | 3,000 emails/month | Free for long time |
| Razorpay | 2% per transaction | No monthly fee |

**Total at launch: ~₹1,500-2,000/month**
**At 500 paying users (₹1,49,500 revenue): ~₹8,000/month infra = 95% margin**

---

## IF SOMETHING BREAKS

1. Check Vercel logs: vercel.com → your project → Logs
2. Check Supabase logs: supabase.com → your project → Logs
3. Paste the error to Claude and ask for the fix

============================================================
PrepDrishti — Setup Complete
============================================================

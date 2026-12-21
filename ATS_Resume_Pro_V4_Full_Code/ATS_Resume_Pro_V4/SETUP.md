# ATS Resume Pro V4.0

This is a web app starter with:
- Email/password registration and login (Supabase Auth)
- Password recovery by email OTP (requires Supabase email template configuration)
- Resume analyzer, resume builder, and keyword matcher
- First 5 successful downloads free per account
- Monthly Premium subscription integration scaffold (Razorpay Subscriptions)
- Server-side download allowance check using a Postgres RPC

## Important: configure cloud services before real use

The included HTML/CSS/JS files are not a standalone production authentication/payment system. Real accounts, email OTP and paid subscriptions will work only after the setup below. Do not publish this version with placeholder keys.

## 1. Create a Supabase project
1. Create a project at https://supabase.com/
2. Open Project Settings -> API. Copy the Project URL and anon/public key.
3. In `script.js`, replace `YOUR_SUPABASE_PROJECT_URL` and `YOUR_SUPABASE_ANON_KEY`.
4. In Supabase SQL Editor, run all SQL in `supabase/schema.sql`.
5. In Authentication -> URL Configuration, set your deployed app URL and allowed redirect URLs.
6. In Authentication -> Providers -> Email, enable email signups. Configure SMTP for reliable delivery.
7. In Authentication -> Email Templates, customize the **Reset Password** template to include the OTP token. For example, use `{{ .Token }}` in the message and explain it is a six-digit recovery code. Supabase's recovery email template and OTP settings must match the app's `verifyOtp({ type: "recovery" })` flow.
8. For signup verification, use the confirmation template Supabase provides. The user may need to confirm before logging in.

## 2. Deploy Supabase Edge Functions
Use the Supabase Dashboard or Supabase CLI/cloud environment to deploy:
- `create-subscription`
- `razorpay-webhook`

The Edge Function code is in `supabase/functions/`. The functions require secrets:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; NEVER put this in browser code)
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET` (server-side only)
- `RAZORPAY_PLAN_ID`
- `RAZORPAY_WEBHOOK_SECRET`

Never expose service-role or Razorpay secret keys in `script.js`, HTML, or CSS.

## 3. Configure Razorpay monthly plan
1. Create/activate a Razorpay account and complete any required business verification.
2. In Razorpay Dashboard, create a monthly subscription plan and choose your actual monthly price.
3. Copy its Plan ID and set it as `RAZORPAY_PLAN_ID` in Supabase Edge Function secrets.
4. Set Razorpay webhook URL to your deployed `razorpay-webhook` Edge Function URL.
5. Subscribe to subscription events: activated, charged, pending, halted, cancelled, completed.
6. Set the webhook secret as `RAZORPAY_WEBHOOK_SECRET`.
7. Configure the Razorpay Key ID and Key Secret as Edge Function secrets.
8. Test with Razorpay test mode before accepting live payments.

The subscription amount is intentionally not hard-coded because you have not selected a monthly price yet. Razorpay Checkout will show the configured plan amount and renewal terms.

## 4. Run the app
For a quick local preview, open `index.html` in a browser. Browser CDN access is required. For auth redirects and real email links, deploy the folder to an HTTPS static host (for example, Netlify, Vercel, or Cloudflare Pages) and add that URL to Supabase's allowed URLs.

You do not need Python or Flutter to edit this web version. You will need a cloud deployment and provider configuration for real user accounts/payments.

## Current limitations / testing notes
- This is a web prototype/starter, not a native Android app.
- Resume analysis and keyword matching are heuristic utilities, not genuine AI or a validated ATS score.
- The builder downloads an HTML resume file; open it in a browser and use Print -> Save as PDF. The download entitlement is checked before generating the file.
- The free allowance is five successful authorizations per account. A browser interruption after authorization may consume one allowance; production apps should use a server-generated export job and confirm completion.
- Monthly Premium unlocks unlimited downloads while Razorpay webhook status is active.
- Add privacy policy, terms, account deletion, support contact, tax/renewal disclosures, abuse prevention and security review before public launch.
- Never put private API keys in frontend code.

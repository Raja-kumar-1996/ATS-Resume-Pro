import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const auth = req.headers.get("Authorization") || "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  const planId = Deno.env.get("RAZORPAY_PLAN_ID");
  if (!keyId || !keySecret || !planId) return Response.json({ error: "Payment provider is not configured yet. Set Razorpay secrets and a monthly plan ID." }, { status: 503 });
  const credentials = btoa(`${keyId}:${keySecret}`);
  const result = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: { "Authorization": `Basic ${credentials}`, "Content-Type": "application/json" },
    body: JSON.stringify({ plan_id: planId, total_count: 120, quantity: 1, customer_notify: 1, notes: { supabase_user_id: user.id, email: user.email || "" } })
  });
  const payload = await result.json();
  if (!result.ok) return Response.json({ error: payload.error?.description || "Could not create subscription" }, { status: 400 });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { error: dbError } = await admin.from("user_subscriptions").upsert({
    user_id: user.id, razorpay_subscription_id: payload.id, status: payload.status || "created"
  }, { onConflict: "razorpay_subscription_id" });
  if (dbError) return Response.json({ error: "Subscription created but account record could not be saved. Contact support." }, { status: 500 });
  return Response.json({ subscription_id: payload.id, key_id: keyId });
});

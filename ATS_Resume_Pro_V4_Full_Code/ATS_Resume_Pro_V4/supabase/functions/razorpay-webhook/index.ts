import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function hmacHex(secret: string, body: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}
serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const body = await req.text();
  const signature = req.headers.get("x-razorpay-signature") || "";
  const secret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
  if (!secret) return new Response("Webhook not configured", { status: 503 });
  const expected = await hmacHex(secret, body);
  if (signature.length !== expected.length || !crypto.subtle.timingSafeEqual) {
    // Deno runtime may not expose timingSafeEqual; use constant-time comparison below.
    let diff = signature.length ^ expected.length;
    for (let i = 0; i < Math.min(signature.length, expected.length); i++) diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff !== 0) return new Response("Invalid signature", { status: 400 });
  } else {
    let diff = 0;
    for (let i = 0; i < signature.length; i++) diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff !== 0) return new Response("Invalid signature", { status: 400 });
  }
  const event = JSON.parse(body);
  const sub = event.payload?.subscription?.entity;
  if (!sub?.id) return new Response("No subscription in event", { status: 200 });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: row } = await admin.from("user_subscriptions").select("user_id").eq("razorpay_subscription_id", sub.id).maybeSingle();
  if (!row) return new Response("Subscription not mapped", { status: 200 });
  const statusMap: Record<string,string> = {
    "subscription.activated": "active", "subscription.charged": "active",
    "subscription.pending": "pending", "subscription.halted": "halted",
    "subscription.cancelled": "cancelled", "subscription.completed": "completed"
  };
  const status = statusMap[event.event] || sub.status || "created";
  let periodEnd = null;
  if (sub.current_end) periodEnd = new Date(sub.current_end * 1000).toISOString();
  const { error } = await admin.from("user_subscriptions").update({
    status, current_period_end: periodEnd, updated_at: new Date().toISOString()
  }).eq("razorpay_subscription_id", sub.id);
  if (error) return new Response("Database update failed", { status: 500 });
  return new Response("ok", { status: 200 });
});

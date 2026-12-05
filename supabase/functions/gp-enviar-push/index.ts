// Função do Supabase que envia a notificação para o celular de cada pessoa.
// Chamada automaticamente pelo banco sempre que um aviso é criado.
// Usa os mesmos segredos do projeto já configurados para o app-dieta (CRON_SECRET e chaves VAPID).
// Publicada pelo GitHub Actions ou com: supabase functions deploy gp-enviar-push --no-verify-jwt
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  if (req.headers.get("Authorization") !== `Bearer ${Deno.env.get("CRON_SECRET")}`) return new Response("forbidden", { status: 403 });

  const n = await req.json();
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  webpush.setVapidDetails(
    Deno.env.get("VAPID_SUBJECT") ?? "mailto:contato@exemplo.com",
    Deno.env.get("VAPID_PUBLIC_KEY")!,
    Deno.env.get("VAPID_PRIVATE_KEY")!,
  );

  const { data: subs } = await sb.from("gp_push_subscriptions").select("*").eq("user_id", n.user_id);
  const payload = JSON.stringify({ title: n.title, body: n.body, item_id: n.item_id });
  let sent = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("gp_push_subscriptions").delete().eq("id", s.id);
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { "Content-Type": "application/json" } });
});

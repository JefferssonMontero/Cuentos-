// Verifica el teléfono con un código (Twilio Verify). Las claves viven en los secretos de Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const responder = (cuerpo: unknown, status = 200) => Response.json(cuerpo, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: { user } } = await admin.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
  if (!user) return responder({ error: "Inicia sesión" }, 401);
  const { data: perfil } = await admin.from("perfiles").select("rol").eq("user_id", user.id).maybeSingle();
  if (!perfil) return responder({ error: "Sin permiso" }, 403);

  const sid = Deno.env.get("TWILIO_ACCOUNT_SID"), token = Deno.env.get("TWILIO_AUTH_TOKEN"), verify = Deno.env.get("TWILIO_VERIFY_SID");
  if (!sid || !token || !verify) return responder({ error: "Los avisos todavía no están configurados." }, 503);

  const { accion, numero, canal = "sms", codigo, acepta } = await req.json().catch(() => ({}));
  if (!/^\+[1-9]\d{7,14}$/.test(numero || "")) return responder({ error: "Escribe el número con código de país, por ejemplo +18095551234" }, 400);
  if (!["sms", "whatsapp"].includes(canal)) return responder({ error: "Canal no válido" }, 400);
  if (acepta !== true) return responder({ error: "Debes aceptar recibir los avisos" }, 400);

  const twilio = (ruta: string, datos: Record<string, string>) =>
    fetch(`https://verify.twilio.com/v2/Services/${verify}/${ruta}`, {
      method: "POST", headers: { Authorization: "Basic " + btoa(`${sid}:${token}`) }, body: new URLSearchParams(datos),
    });

  if (accion === "enviar") {
    const r = await twilio("Verifications", { To: numero, Channel: canal });
    return r.ok ? responder({ ok: true }) : responder({ error: "No se pudo enviar el código. Revisa el número." }, 502);
  }
  if (accion === "comprobar") {
    const r = await twilio("VerificationCheck", { To: numero, Code: String(codigo || "") });
    const j = await r.json();
    if (j.status !== "approved") return responder({ error: "Código incorrecto o vencido" }, 400);
    const ahora = new Date().toISOString();
    const { error } = await admin.from("telefonos").upsert({ user_id: user.id, numero, canal, verificado_en: ahora, consentimiento_en: ahora, activo: true });
    return error ? responder({ error: "No se pudo guardar" }, 500) : responder({ ok: true });
  }
  return responder({ error: "Acción no válida" }, 400);
});

// Avisa por SMS o WhatsApp cuando se publica algo. Solo la cuenta administradora puede llamarla.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const responder = (cuerpo: unknown, status = 200) => Response.json(cuerpo, { status, headers: cors });
const TEXTOS = {
  poema: "Alguien acaba de escribir algo especialmente para ti. Hay un nuevo poema esperándote en Ikigai. ❤️",
  foto: "Un nuevo recuerdo acaba de llegar a nuestro pequeño universo. Entra a Ikigai para descubrirlo. 🎀",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: { user } } = await admin.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
  if (!user) return responder({ error: "Inicia sesión" }, 401);
  const { data: yo } = await admin.from("perfiles").select("rol").eq("user_id", user.id).maybeSingle();
  if (yo?.rol !== "admin") return responder({ error: "Sin permiso" }, 403);

  const { tipo, id } = await req.json().catch(() => ({}));
  if (tipo !== "poema" && tipo !== "foto") return responder({ error: "Tipo no válido" }, 400);
  let consulta = admin.from(tipo === "poema" ? "poemas" : "fotos").select("id").eq("id", id);
  if (tipo === "poema") consulta = consulta.eq("estado", "publicado");
  if (!(await consulta.maybeSingle()).data) return responder({ error: "Ese contenido no está publicado" }, 404);

  const sid = Deno.env.get("TWILIO_ACCOUNT_SID"), token = Deno.env.get("TWILIO_AUTH_TOKEN");
  if (!sid || !token) return responder({ estado: "sin_configurar" });
  const { data: destinos } = await admin.from("telefonos").select("user_id, numero, canal").eq("activo", true);
  if (!destinos?.length) return responder({ estado: "sin_destinatarios" });

  const resultados: string[] = [];
  for (const d of destinos) {
    const whatsapp = d.canal === "whatsapp";
    const desde = Deno.env.get(whatsapp ? "TWILIO_WHATSAPP_FROM" : "TWILIO_SMS_FROM");
    // WhatsApp exige una plantilla aprobada para mensajes iniciados por el negocio
    const plantilla = Deno.env.get(tipo === "poema" ? "TWILIO_PLANTILLA_POEMA" : "TWILIO_PLANTILLA_FOTO");
    if (!desde || (whatsapp && !plantilla)) { resultados.push("sin_configurar"); continue; }

    // se reserva el envío primero: si ya existe, no se repite (salvo que el anterior haya fallado)
    const fila = { tipo, ref_id: id, user_id: d.user_id };
    await admin.from("envios").delete().match(fila).eq("estado", "fallido");
    const reserva = await admin.from("envios").insert(fila);
    if (reserva.error) { resultados.push("repetido"); continue; }

    const datos: Record<string, string> = whatsapp
      ? { To: "whatsapp:" + d.numero, From: "whatsapp:" + desde, ContentSid: plantilla! }
      : { To: d.numero, From: desde, Body: TEXTOS[tipo] };
    let estado = "fallido", detalle = "";
    try {
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST", headers: { Authorization: "Basic " + btoa(`${sid}:${token}`) }, body: new URLSearchParams(datos),
      });
      const j = await r.json();
      if (r.ok) { estado = "aceptado"; detalle = j.sid; } else detalle = String(j.message || r.status);
    } catch (e) { detalle = String(e); }
    await admin.from("envios").update({ estado, detalle: detalle.slice(0, 300) }).match(fila);
    resultados.push(estado);
  }
  return responder({ estado: resultados.join(", ") });
});

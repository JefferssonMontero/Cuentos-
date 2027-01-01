// Entrada de la lectora con su enlace privado (sin correo ni contraseña).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const responder = (cuerpo: unknown, status = 200) => Response.json(cuerpo, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, opciones);
  const { llave } = await req.json().catch(() => ({}));
  if (typeof llave !== "string" || llave.length < 20) return responder({ error: "Enlace no válido" }, 400);
  const huella = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(llave)))).map((b) => b.toString(16).padStart(2, "0")).join("");
  const { data: enlace } = await admin.from("enlaces").select("hash").eq("hash", huella).maybeSingle();
  if (!enlace) return responder({ error: "Este enlace ya no sirve" }, 403);

  const email = `lectora-${crypto.randomUUID()}@ikigai.invalid`;
  const password = crypto.randomUUID() + crypto.randomUUID().slice(0, 20);
  const creado = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (creado.error) return responder({ error: "No se pudo entrar" }, 500);
  const perfil = await admin.from("perfiles").insert({ user_id: creado.data.user.id, rol: "lectora" });
  if (perfil.error) return responder({ error: "No se pudo entrar" }, 500);
  const sesion = await createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, opciones).auth.signInWithPassword({ email, password });
  if (sesion.error) return responder({ error: "No se pudo entrar" }, 500);
  const { access_token, refresh_token } = sesion.data.session;
  return responder({ access_token, refresh_token });
});

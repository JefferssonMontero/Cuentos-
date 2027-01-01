# Ikigai ♡

Diario romántico privado: poemas, fotos y sorpresas. HTML, CSS y JavaScript con Supabase.

## Cuentas
Hay solo dos: **admin** (quien escribe) y **lectora**. Cada persona crea su cuenta con correo y contraseña
y la activa con su código de un solo uso. Los códigos no se guardan en este repositorio.

La lectora no necesita correo: entra con un enlace privado (`#para=...`). Quien tenga ese enlace puede leer,
así que no se publica. Para anularlo, borra la fila en `public.enlaces` y los perfiles `lectora`.

## Seguridad
Los permisos se aplican en la base de datos (Row Level Security), no en la página. Las fotos están en un
bucket privado y se ven con enlaces temporales. Los borradores solo los ve la cuenta admin.

## Configuración pendiente en Supabase
1. Authentication → Sign In / Providers → Email: desactivar «Confirm email» (el correo integrado de Supabase solo envía a miembros del proyecto).
2. Avisos por teléfono: crear cuenta en Twilio y añadir en Edge Functions → Secrets:
   `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SID` (servicio Verify), `TWILIO_SMS_FROM`.
   Para WhatsApp además: `TWILIO_WHATSAPP_FROM`, `TWILIO_PLANTILLA_POEMA`, `TWILIO_PLANTILLA_FOTO` (plantillas aprobadas).

## Archivos
- `index.html`, `styles.css`, `app.js`: la aplicación.
- `content/settings.js`: URL y clave pública de Supabase, música opcional. Los demás archivos de `content/` ya no se usan.
- `supabase/esquema.sql` y `supabase/functions/`: base de datos y funciones (ya aplicadas).

La versión anterior está en la rama `respaldo-antes-rediseno`.

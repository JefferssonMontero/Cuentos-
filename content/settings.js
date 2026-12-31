// Configuración general del sitio.
// Edita este archivo para personalizar los textos principales.
// IMPORTANTE: no guardes contraseñas ni claves privadas aquí.

window.SITE_SETTINGS = {
  siteName: "Ikigai ♡",
  // Nombre corto para la barra/navegación
  shortName: "Ikigai ♡",
  // Frase principal de la portada
  heroTitle: "Para ti, siempre ♡",
  // Texto secundario de la portada
  heroSubtitle: "Porque hay sentimientos que merecen convertirse en palabras…",
  // Texto del botón principal
  heroButton: "Entrar a mi mundo ♡",
  // Mensaje de bienvenida (sección Inicio)
  welcomeTitle: "Bienvenida a mi rinconcito",
  welcomeText:
    "Este es un pequeño espacio hecho con cariño, para guardar palabras, recuerdos y momentos que significan mucho para mí. (Texto de demostración: puedes cambiarlo en content/settings.js).",
  // Firma o dedicatoria corta del pie
  footerNote: "Hecho con amor, para ti ♡",
  // Música ambiental opcional (coloca un archivo en assets/ y escribe la ruta aquí, por ejemplo: "assets/musica.mp3")
  // Déjalo en "" para ocultar el reproductor.
  musicSrc: "",
  musicTitle: "Música ambiental",
  // Mensaje de la sección sorpresa
  surpriseIntro: "Hay pequeñas sorpresas guardadas con mucho cariño.",

  // --- SINCRONIZACIÓN ENTRE DISPOSITIVOS (opcional pero recomendado) ---
  // Para que los cambios que guardes se vean en TODOS los dispositivos:
  // 1) Crea un proyecto en https://supabase.com
  // 2) Ejecuta el SQL del README.md para crear la tabla y la función.
  // 3) Pega aquí tu URL y tu anon/public key (son públicas, está bien).
  // 4) En la página, abre "Gestionar contenido" y define un PIN de propietario (se guarda solo en tu dispositivo).
  //    Ese PIN debe coincidir con el que pongas en el SQL (OWNER_PIN).
  supabaseUrl: "https://vebtrprsxcfitsjvdqcn.supabase.co",
  supabaseAnonKey: "sb_publishable_nIIM-54pSuMUecJoMrnA7g_ZTebhz5v"
};

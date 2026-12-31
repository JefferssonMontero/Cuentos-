// Poemas (contenido administrado por el propietario).
// Para agregar un poema, copia uno de los objetos y cambia los datos.
// Campos:
// - id: identificador único (no se repite). Ej: "poema-004"
// - title: título del poema
// - date: fecha visible. Ej: "2026-04-10"
// - category: categoría para organizar. Ej: "Amor", "Anhelo", "Gratitud"
// - image: (opcional) ruta a una imagen en assets/. Ej: "assets/foto.jpg" o "" si no hay
// - text: texto del poema. Usa \n para saltos de línea.
//
// NOTA: Estos son poemas de DEMOSTRACIÓN. Reemplázalos por tus propios textos.

window.POEMS = [
  {
    id: "poema-demo-001",
    title: "Carta de demostración",
    date: "2026-01-01",
    category: "Demostración",
    image: "",
    text:
      "Este es un poema de demostración.\n\nAquí puedes escribir tus propias palabras,\nesas que nacen del corazón\ny quieren quedarse para siempre.\n\nCuando estés listo, abre el archivo\ncontent/poems.js\ny reemplaza este texto por tu poema real.\n\n— (Texto de ejemplo, no personal)"
  },
  {
    id: "poema-demo-002",
    title: "Pequeño recordatorio",
    date: "2026-02-14",
    category: "Demostración",
    image: "",
    text:
      "Otro texto de ejemplo para mostrar\ncómo se ve la lectura en la página.\n\nCada poema puede tener su fecha,\nsu categoría y su propio ritmo.\n\nEscribe suave, escribe sincero,\nque aquí tus palabras tienen un hogar.\n\n— (Texto de ejemplo, no personal)"
  },
  {
    id: "poema-demo-003",
    title: "Luz suave",
    date: "2026-03-20",
    category: "Demostración",
    image: "",
    text:
      "Hay sentimientos que no hacen ruido,\npero iluminan todo por dentro.\n\nEste espacio es para guardarlos\ncon cuidado, con ternura,\ncon la calma de quien quiere bien.\n\n— (Texto de ejemplo, no personal)"
  }
];

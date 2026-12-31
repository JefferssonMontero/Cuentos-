# Ikigai ♡

Una página web romántica, kawaii y moderna — un regalo digital hecho con cariño.

> **Yo escribo nuestra historia. Ella la disfruta.**

## Qué es

Ikigai ♡ es una página personal de lectura (solo visualización) para compartir poemas, dedicatorias, recuerdos y momentos especiales. Está pensada para verse hermoso en celular y también funciona en tablet y computadora.

## Secciones

- **Inicio**: portada con mensaje especial y acceso a todo.
- **Mis poemas**: tarjetas con título, fecha y categoría; lectura tipo carta.
- **Dedicatorias**: mensajes cortos.
- **Nuestros recuerdos**: galería de fotos con fecha y descripción.
- **Nuestra historia**: línea de tiempo.
- **Favoritos**: poemas marcados por la visitante (se guardan solo en su dispositivo, no modifican el contenido).
- **Una sorpresa para ti**: mensajitos para descubrir.

## Importante (permisos)

- **Propietario (tú):** editas el contenido directamente en los archivos del proyecto.
- **Visitante:** solo puede leer/ver. **No hay** formularios públicos, ni editor, ni botones de administración, ni forma de subir o borrar contenido desde la página.
- Los "Favoritos" se guardan en el `localStorage` del navegador de la visitante; eso **no** cambia los archivos ni el contenido original.

## Cómo agregar o editar tu contenido

Todo el contenido está en la carpeta `content/`. Abre estos archivos y reemplaza los textos de demostración por los tuyos:

| Archivo | Qué contiene |
|---|---|
| `content/settings.js` | Nombre del sitio, frases de portada, mensaje de bienvenida, música opcional. |
| `content/poems.js` | Poemas (título, fecha, categoría, texto). |
| `content/dedications.js` | Dedicatorias cortas. |
| `content/memories.js` | Recuerdos/fotos (fecha, título, descripción, imagen). |
| `content/timeline.js` | Momentos de la historia (línea de tiempo). |
| `content/surprises.js` | Mensajes sorpresa. |

### Agregar un poema

En `content/poems.js`, copia un objeto y pégalo dentro de la lista:

```js
{
  id: "poema-004",          // identificador único (no repetir)
  title: "Tu título",
  date: "2026-04-10",       // AAAA-MM-DD
  category: "Amor",         // la categoría que quieras
  image: "",                // opcional: "assets/mi-foto.jpg"
  text: "Escribe aquí tu poema.\nUsa \\n para saltos de línea.\n\nDeja una línea en blanco para separar párrafos."
},
```

### Agregar una foto/recuerdo

1. Copia la imagen a la carpeta `assets/` (ej. `assets/recuerdo-1.jpg`).
2. En `content/memories.js` agrega:

```js
{
  id: "mem-004",
  date: "2026-04-10",
  title: "Título del recuerdo",
  description: "Una descripción cortita.",
  image: "assets/recuerdo-1.jpg"
},
```

### Música (opcional)

1. Coloca un archivo de audio en `assets/` (por ejemplo `assets/musica.mp3`).
2. En `content/settings.js` cambia:
   ```js
   musicSrc: "assets/musica.mp3",
   ```
La música **nunca** se reproduce sola: solo suena si la visitante toca el botón.

## Publicar en GitHub Pages

1. Sube el proyecto a tu repositorio en GitHub.
2. En GitHub: **Settings → Pages**.
3. En "Source", elige la rama `main` y la carpeta `/ (root)`.
4. Guarda. Tu página quedará publicada en la URL que GitHub te muestre.

## Privacidad (nota importante)

GitHub Pages publica archivos estáticos: **cualquiera con el enlace puede ver la página**. Esta plantilla no incluye contraseñas falsas en JavaScript (eso no es seguridad real). Si necesitas que sea privada de verdad, debes usar una solución de acceso real (por ejemplo, un hosting con autenticación/contraseña a nivel de servidor o un servicio con control de acceso).

## Estructura del proyecto

```text
.
├── index.html
├── styles.css
├── app.js
├── README.md
├── assets/
│   ├── favicon.svg
│   └── hero-illustration.svg
└── content/
    ├── settings.js
    ├── poems.js
    ├── dedications.js
    ├── memories.js
    ├── timeline.js
    └── surprises.js
```

## Tecnología

- HTML + CSS + JavaScript (sin dependencias).
- Diseño mobile-first, adaptable a celular/tablet/PC.
- Animaciones suaves y respeto a `prefers-reduced-motion`.
- Ilustraciones SVG originales incluidas (sin usar personajes/marcas oficiales).
/* Ikigai ♡ : diario privado. Los permisos se aplican en Supabase (RLS); aquí solo se muestra. */
(() => {
  "use strict";
  const S = window.SITE_SETTINGS || {};
  const nube = window.supabase.createClient(S.supabaseUrl, S.supabaseAnonKey);
  const $ = (id) => document.getElementById(id);
  let perfil = null, vista = "inicio", canalVivo = null;
  let poemas = [], fotos = [], momentos = [], favoritos = new Set(), envios = [], telefono = null;
  let ajustes = { mensaje: "", fecha_especial: null };
  const enlaces = new Map();
  const esAdmin = () => perfil?.rol === "admin";

  // ---------- utilidades (todo el texto se inserta como texto, nunca como HTML) ----------
  function h(tag, attrs = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e[k] = v;
      else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...hijos.filter((x) => x !== false && x != null));
    return e;
  }
  const boton = (texto, accion, clase = "boton") => h("button", { type: "button", class: clase, onclick: accion }, texto);
  let relojAviso;
  function avisar(t) { $("aviso").textContent = t || ""; clearTimeout(relojAviso); if (t) relojAviso = setTimeout(() => ($("aviso").textContent = ""), 4500); }
  function revisar({ data, error }) { if (error) throw error; return data; }
  async function intentar(fn) { try { await fn(); } catch (e) { console.error(e); avisar(e.message || "Algo salió mal"); } }
  const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const fechaLarga = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("es-DO", { day: "numeric", month: "long", year: "numeric" });
  const publicados = () => poemas.filter((p) => p.estado === "publicado");
  const visto = (k) => { try { return localStorage.getItem("visto_" + k) || perfil.visto_en; } catch { return perfil.visto_en; } };
  const esNuevo = (k, x) => !esAdmin() && x.publicado_en && new Date(x.publicado_en) > new Date(visto(k));
  function marcarVisto(k) {
    const ahora = new Date().toISOString();
    try { localStorage.setItem("visto_" + k, ahora); } catch {}
    nube.from("perfiles").update({ visto_en: ahora }).eq("user_id", perfil.user_id).then(() => {});
  }
  function confirmar(texto) {
    return new Promise((ok) => {
      const d = $("dialogo");
      const cerrar = (r) => { d.close(); ok(r); };
      d.replaceChildren(h("div", {}, h("h3", {}, texto), h("div", { class: "fila" }, boton("Sí, eliminar", () => cerrar(true)), boton("Cancelar", () => cerrar(false), "boton suave"))));
      d.oncancel = () => ok(false);
      d.showModal();
    });
  }
  function corazones() {
    for (let i = 0; i < 12; i++) {
      const c = h("span", { class: "corazon", "aria-hidden": "true" }, "♥");
      c.style.cssText = `left:${Math.random() * 95}vw;font-size:${14 + Math.random() * 22}px;animation-delay:${Math.random() * 0.8}s`;
      document.body.append(c);
      setTimeout(() => c.remove(), 3600);
    }
  }

  // ---------- acceso ----------
  let registrando = false;
  $("btnRegistro").onclick = () => {
    registrando = !registrando;
    $("fAcceso").querySelector(".boton").textContent = registrando ? "Crear mi cuenta ♡" : "Entrar ♡";
    $("btnRegistro").textContent = registrando ? "Ya tengo cuenta: entrar" : "Es mi primera vez: crear mi cuenta";
    $("clave").autocomplete = registrando ? "new-password" : "current-password";
  };
  $("fAcceso").onsubmit = (e) => {
    e.preventDefault();
    intentar(async () => {
      const datos = { email: $("correo").value.trim(), password: $("clave").value };
      const r = registrando ? await nube.auth.signUp(datos) : await nube.auth.signInWithPassword(datos);
      if (r.error) throw new Error(r.error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos" : r.error.message);
      if (!r.data.session) return avisar("Revisa tu correo para confirmar la cuenta y vuelve a entrar.");
      await entrar();
    });
  };
  $("fCodigo").onsubmit = (e) => {
    e.preventDefault();
    intentar(async () => {
      revisar(await nube.rpc("canjear_codigo", { p_codigo: $("codigo").value, p_nombre: $("nombre").value }));
      await entrar();
    });
  };
  $("btnSalir").onclick = async () => { await nube.auth.signOut(); location.reload(); };

  // Enlace privado de ella (#para=...): entra sin correo ni contraseña
  async function entrarConEnlace() {
    const llave = new URLSearchParams(location.hash.slice(1)).get("para");
    if (!llave) return null;
    $("fAcceso").hidden = true;
    avisar("Abriendo nuestro pequeño universo…");
    try {
      const s = await llamar("entrar", { llave });
      const { data } = revisar(await nube.auth.setSession(s));
      avisar("");
      return data.session;
    } catch (e) {
      $("fAcceso").hidden = false;
      throw e;
    }
  }

  async function entrar() {
    let { data: { session } } = await nube.auth.getSession();
    if (!session) session = await entrarConEnlace();
    if (!session) return;
    perfil = revisar(await nube.from("perfiles").select().eq("user_id", session.user.id).maybeSingle());
    $("fAcceso").hidden = true;
    $("btnSalir").hidden = perfil?.rol === "lectora";
    if (!perfil) { $("fCodigo").hidden = false; return; }
    $("barra").hidden = $("nav").hidden = false;
    $("navPrivado").hidden = !esAdmin();
    await cargar();
    ir("inicio");
    escuchar();
    if (!esAdmin() && !telefono) {
      let luego = false;
      try { luego = !!localStorage.getItem("telefono_luego"); } catch {}
      if (!luego) pedirTelefono();
    }
  }

  // ---------- datos y tiempo real ----------
  async function cargar() {
    const [a, b, c, d, e, f, g] = await Promise.all([
      nube.from("poemas").select().order("fecha", { ascending: false }).order("actualizado", { ascending: false }),
      nube.from("fotos").select().order("fecha", { ascending: false }).order("publicado_en", { ascending: false }),
      nube.from("momentos").select().order("fecha"),
      nube.from("ajustes").select().maybeSingle(),
      nube.from("favoritos").select(),
      nube.from("telefonos").select().eq("user_id", perfil.user_id).maybeSingle(),
      esAdmin() ? nube.from("envios").select().order("creado", { ascending: false }).limit(20) : { data: [] },
    ]);
    poemas = revisar(a); fotos = revisar(b); momentos = revisar(c); ajustes = revisar(d) || ajustes;
    favoritos = new Set(revisar(e).map((x) => x.poema_id)); telefono = revisar(f); envios = revisar(g);
    const faltan = fotos.flatMap((x) => [x.ruta, x.miniatura]).filter((r) => !(enlaces.get(r)?.vence > Date.now()));
    if (faltan.length) {
      for (const s of revisar(await nube.storage.from("recuerdos").createSignedUrls(faltan, 3600))) {
        if (s.signedUrl) enlaces.set(s.path, { url: s.signedUrl, vence: Date.now() + 50 * 60000 });
      }
    }
  }
  const url = (r) => enlaces.get(r)?.url || "";
  let relojRecarga;
  function recargar() {
    clearTimeout(relojRecarga);
    relojRecarga = setTimeout(() => intentar(async () => { await cargar(); pintar(); }), 300);
  }
  function escuchar() {
    if (canalVivo) return;
    canalVivo = nube.channel("ikigai");
    for (const table of ["poemas", "fotos", "momentos", "ajustes"]) canalVivo.on("postgres_changes", { event: "*", schema: "public", table }, recargar);
    canalVivo.subscribe((estado) => { if (estado === "SUBSCRIBED") recargar(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) recargar(); });
  }

  // ---------- navegación ----------
  let leyendo = null;
  function ir(v) {
    if (v === "privado" && !esAdmin()) v = "inicio";
    vista = v;
    for (const s of document.querySelectorAll(".vista")) s.hidden = s.id !== "v-" + v;
    for (const b of $("nav").querySelectorAll("button")) {
      if (b.dataset.ir === (v === "lectura" ? "poemas" : v)) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    }
    if (v === "privado") pintarPrivado();
    pintar();
    if (v === "poemas" || v === "recuerdos") setTimeout(() => { if (vista === v) { marcarVisto(v === "poemas" ? "poemas" : "fotos"); puntos(); } }, 2500);
    window.scrollTo(0, 0);
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-ir]"); if (b && perfil) ir(b.dataset.ir); });
  function puntos() {
    $("nav").querySelector('[data-ir="poemas"]').classList.toggle("hay-nuevo", publicados().some((p) => esNuevo("poemas", p)));
    $("nav").querySelector('[data-ir="recuerdos"]').classList.toggle("hay-nuevo", fotos.some((f) => esNuevo("fotos", f)));
  }
  function pintar() {
    if (!perfil) return;
    puntos();
    if (vista === "inicio") pintarInicio();
    if (vista === "poemas") pintarPoemas();
    if (vista === "lectura") pintarLectura();
    if (vista === "recuerdos") pintarGaleria();
    if (vista === "sorpresas") pintarSorpresas();
    if (vista === "privado") pintarHistorial();
  }

  // ---------- inicio ----------
  function pintarInicio() {
    const ultimo = publicados()[0], foto = [...fotos].sort((a, b) => b.publicado_en.localeCompare(a.publicado_en))[0];
    const dias = ajustes.fecha_especial ? Math.floor((new Date(hoy()) - new Date(ajustes.fecha_especial)) / 86400000) : null;
    $("v-inicio").replaceChildren(
      h("div", { class: "tarjeta portada" },
        h("img", { src: "assets/hero-illustration.svg", alt: "", width: 180, height: 180 }),
        h("h1", {}, "Bienvenida a nuestro pequeño universo"),
        h("p", { class: "fecha" }, new Date().toLocaleDateString("es-DO", { weekday: "long", day: "numeric", month: "long", year: "numeric" })),
        h("p", {}, ajustes.mensaje),
        dias !== null && dias >= 0 && h("p", {}, h("span", { class: "dias" }, String(dias)), h("br"), `días desde el ${fechaLarga(ajustes.fecha_especial)}`),
        boton("Descubrir una sorpresa 🎁", sorprender)),
      ultimo ? h("button", { type: "button", class: "tarjeta", onclick: () => leer(ultimo.id) },
        h("span", { class: "fecha" }, "Último poema"), esNuevo("poemas", ultimo) && h("span", { class: "nuevo" }, "Nuevo"),
        h("h3", {}, "💌 " + ultimo.titulo), h("span", { class: "fecha" }, fechaLarga(ultimo.fecha)))
        : h("p", { class: "tarjeta" }, "El primer poema está por llegar ♡"),
      foto ? h("button", { type: "button", class: "polaroid", onclick: () => abrirVisor(fotos.indexOf(foto), fotos) },
        h("img", { src: url(foto.miniatura), alt: foto.titulo || "Última fotografía" }), foto.titulo || "Nuestra última foto") : h("p", { class: "tarjeta" }, "Todavía no hay fotografías."),
      !esAdmin() && boton(telefono?.activo ? "🔔 Avisos activados" : "🔕 Avisos en mi teléfono", pedirTelefono, "boton suave"));
  }
  function sorprender() {
    const lista = momentos.filter((m) => m.tipo === "sorpresa");
    if (!lista.length) return avisar("Aún no hay sorpresas guardadas.");
    const m = lista[Math.floor(Math.random() * lista.length)];
    const d = $("dialogo");
    d.oncancel = null;
    d.replaceChildren(h("div", {}, h("h3", {}, "🎁 " + (m.titulo || "Para ti")), h("p", {}, m.texto), boton("Guardar en el corazón ♡", () => d.close())));
    d.showModal();
    corazones();
  }

  // ---------- poemas ----------
  function pintarPoemas() {
    const q = $("buscar").value.trim().toLowerCase();
    const lista = publicados().filter((p) => (!$("soloFav").checked || favoritos.has(p.id)) && (p.titulo + " " + p.cuerpo).toLowerCase().includes(q));
    $("listaPoemas").replaceChildren(...(lista.length ? lista.map((p) =>
      h("button", { type: "button", class: "tarjeta sobre", onclick: () => leer(p.id) },
        h("span", { class: "icono", "aria-hidden": "true" }, "💌"), esNuevo("poemas", p) && h("span", { class: "nuevo" }, "Nuevo"),
        h("h3", {}, p.titulo), h("span", { class: "fecha" }, fechaLarga(p.fecha) + (favoritos.has(p.id) ? " · ♥" : ""))))
      : [h("p", { class: "tarjeta" }, "No hay poemas que mostrar todavía ♡")]));
  }
  $("buscar").oninput = $("soloFav").onchange = pintarPoemas;
  function leer(id) { leyendo = id; ir("lectura"); corazones(); }
  function pintarLectura() {
    const p = publicados().find((x) => x.id === leyendo);
    if (!p) return void $("v-lectura").replaceChildren(h("p", { class: "tarjeta" }, "Este poema ya no está disponible."), boton("Volver", () => ir("poemas"), "boton suave"));
    const fav = favoritos.has(p.id);
    $("v-lectura").replaceChildren(
      h("article", { class: "tarjeta carta" }, h("h2", {}, p.titulo), h("p", { class: "fecha" }, fechaLarga(p.fecha)), h("div", { class: "cuerpo" }, p.cuerpo), h("p", { class: "firma" }, "Con todo mi amor ♡")),
      h("div", { class: "fila" }, boton("← Volver", () => ir("poemas"), "boton suave"),
        boton(fav ? "♥ Favorito" : "♡ Marcar favorito", () => intentar(async () => {
          revisar(fav ? await nube.from("favoritos").delete().match({ user_id: perfil.user_id, poema_id: p.id }) : await nube.from("favoritos").insert({ poema_id: p.id }));
          fav ? favoritos.delete(p.id) : favoritos.add(p.id);
          pintarLectura();
        }))));
  }

  // ---------- recuerdos ----------
  function pintarGaleria() {
    const sel = $("album"), actual = sel.value;
    const albumes = [...new Set(fotos.map((f) => f.album).filter(Boolean))];
    sel.replaceChildren(h("option", { value: "" }, "Todos los álbumes"), ...albumes.map((a) => h("option", { value: a }, a)));
    sel.value = albumes.includes(actual) ? actual : "";
    const lista = fotos.filter((f) => !sel.value || f.album === sel.value);
    $("galeria").replaceChildren(...(lista.length ? lista.map((f, i) =>
      h("button", { type: "button", class: "polaroid", onclick: () => abrirVisor(i, lista) },
        h("img", { src: url(f.miniatura), alt: f.titulo || "Recuerdo", loading: "lazy" }), (esNuevo("fotos", f) ? "✨ " : "") + (f.titulo || fechaLarga(f.fecha))))
      : [h("p", { class: "tarjeta" }, "Aquí vivirán nuestras fotos ♡")]));
  }
  $("album").onchange = pintarGaleria;
  let visorLista = [], visorI = 0, toqueX = 0;
  function abrirVisor(i, lista) { visorLista = lista; mostrarFoto(i); $("visor").showModal(); }
  function mostrarFoto(i) {
    visorI = (i + visorLista.length) % visorLista.length;
    const f = visorLista[visorI];
    const img = $("visor").querySelector("img");
    img.src = url(f.ruta); img.alt = f.titulo || "Recuerdo";
    $("visor").querySelector(".pie").replaceChildren(h("strong", {}, f.titulo), h("span", {}, f.descripcion), h("small", {}, `${fechaLarga(f.fecha)} · ${visorI + 1} de ${visorLista.length}`));
  }
  $("visor").querySelector(".cerrar").onclick = () => $("visor").close();
  $("visor").querySelector("img").onclick = (e) => mostrarFoto(visorI + (e.clientX < innerWidth / 3 ? -1 : 1));
  $("visor").ontouchstart = (e) => (toqueX = e.touches[0].clientX);
  $("visor").ontouchend = (e) => { const d = e.changedTouches[0].clientX - toqueX; if (Math.abs(d) > 50) { e.preventDefault(); mostrarFoto(visorI + (d < 0 ? 1 : -1)); } };
  $("visor").onkeydown = (e) => { if (e.key === "ArrowRight") mostrarFoto(visorI + 1); if (e.key === "ArrowLeft") mostrarFoto(visorI - 1); };

  // ---------- sorpresas, dedicatorias e historia ----------
  function pintarSorpresas() {
    const de = (t) => momentos.filter((m) => m.tipo === t);
    const bloque = (titulo, lista) => lista.length ? [h("h2", {}, titulo), ...lista.map((m) =>
      h("div", { class: "tarjeta" }, m.titulo && h("h3", {}, m.titulo), h("p", {}, m.texto), h("span", { class: "fecha" }, fechaLarga(m.fecha))))] : [];
    $("v-sorpresas").replaceChildren(h("h2", {}, "Sorpresas"),
      h("button", { type: "button", class: "tarjeta sobre", onclick: sorprender }, h("span", { class: "icono" }, "💝"), h("h3", {}, "Toca el sobre"), h("span", { class: "fecha" }, "Un mensaje al azar, solo para ti")),
      ...bloque("Dedicatorias", de("dedicatoria").reverse()), ...bloque("Nuestra historia", de("historia")));
  }

  // ---------- avisos en el teléfono ----------
  async function llamar(funcion, body) {
    const { data, error } = await nube.functions.invoke(funcion, { body });
    if (!error) return data;
    let mensaje = "No se pudo conectar con el servidor";
    try { mensaje = (await error.context.json()).error || mensaje; } catch {}
    throw new Error(mensaje);
  }
  function pedirTelefono() {
    const d = $("dialogo");
    d.oncancel = null;
    const luego = () => { try { localStorage.setItem("telefono_luego", "1"); } catch {} d.close(); };
    if (telefono) {
      d.replaceChildren(h("div", {}, h("h3", {}, "🔔 Avisos"), h("p", {}, `${telefono.numero} por ${telefono.canal}. ${telefono.activo ? "Activados." : "Desactivados."}`),
        boton(telefono.activo ? "Desactivar avisos" : "Activar avisos", () => intentar(async () => {
          revisar(await nube.from("telefonos").update({ activo: !telefono.activo }).eq("user_id", perfil.user_id)); d.close(); await cargar(); pintar();
        })),
        boton("Borrar mi número", () => intentar(async () => { revisar(await nube.from("telefonos").delete().eq("user_id", perfil.user_id)); d.close(); await cargar(); pintar(); }), "enlace"),
        boton("Cerrar", () => d.close(), "boton suave")));
      return d.showModal();
    }
    const numero = h("input", { type: "tel", placeholder: "+18095551234", autocomplete: "tel", required: true });
    const canal = h("select", {}, h("option", { value: "sms" }, "Mensaje de texto (SMS)"), h("option", { value: "whatsapp" }, "WhatsApp"));
    const acepta = h("input", { type: "checkbox", required: true });
    const codigo = h("input", { inputmode: "numeric", autocomplete: "one-time-code", maxlength: 8 });
    const cajaCodigo = h("label", { hidden: true }, "Código que te llegó", codigo);
    const enviar = h("button", { class: "boton" }, "Enviarme el código");
    const form = h("form", {}, h("h3", {}, "🔔 ¿Te aviso cuando haya algo nuevo?"),
      h("label", {}, "Tu número con código de país", numero), h("label", {}, "¿Por dónde?", canal),
      h("label", { class: "check" }, acepta, "Acepto recibir avisos de nuevos poemas y fotos. Puedo desactivarlos cuando quiera."),
      cajaCodigo, enviar, boton("Ahora no", luego, "enlace"));
    let paso = "enviar";
    form.onsubmit = (e) => {
      e.preventDefault();
      enviar.disabled = true;
      intentar(async () => {
        await llamar("telefono", { accion: paso, numero: numero.value.replace(/[\s()-]/g, ""), canal: canal.value, acepta: acepta.checked, codigo: codigo.value.trim() });
        if (paso === "enviar") { paso = "comprobar"; cajaCodigo.hidden = false; enviar.textContent = "Confirmar"; numero.readOnly = true; return; }
        d.close(); avisar("Listo, te avisaré ♡"); await cargar(); pintar();
      }).finally(() => (enviar.disabled = false));
    };
    d.replaceChildren(form);
    d.showModal();
  }

  // ---------- mi espacio privado (la base de datos también exige ser admin) ----------
  let editando = null;
  async function avisarPublicacion(tipo, id) {
    try {
      const r = await llamar("notificar", { tipo, id });
      avisar({ sin_configurar: "Publicado. Los avisos al teléfono aún no están configurados.", sin_destinatarios: "Publicado. No hay ningún teléfono con avisos activos." }[r.estado] || "Publicado. Aviso: " + r.estado);
    } catch (e) { avisar("Publicado, pero el aviso falló: " + e.message); }
  }
  async function reducir(archivo, lado, calidad) {
    const img = await createImageBitmap(archivo, { imageOrientation: "from-image" }).catch(() => { throw new Error("No pude leer esa imagen. Prueba con JPG o PNG."); });
    const k = Math.min(1, lado / Math.max(img.width, img.height));
    const c = h("canvas", { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo preparar la foto"))), "image/jpeg", calidad));
  }
  function pintarPrivado() {
    const titulo = h("input", { maxlength: 120, required: true });
    const fecha = h("input", { type: "date", value: hoy(), required: true });
    const cuerpo = h("textarea", { rows: 10, maxlength: 20000, placeholder: "Escribe aquí lo que sientes…" });
    const rotulo = h("h3", {}, "✍️ Nuevo poema");
    const limpiar = () => { editando = null; titulo.value = cuerpo.value = ""; fecha.value = hoy(); rotulo.textContent = "✍️ Nuevo poema"; };
    const guardar = (estado) => intentar(async () => {
      if (!fPoema.reportValidity()) return;
      const antes = poemas.find((p) => p.id === editando);
      const primera = estado === "publicado" && !antes?.publicado_en;
      const fila = { titulo: titulo.value.trim(), cuerpo: cuerpo.value, fecha: fecha.value, estado, actualizado: new Date().toISOString() };
      if (primera) fila.publicado_en = fila.actualizado;
      const guardado = revisar(await (editando ? nube.from("poemas").update(fila).eq("id", editando) : nube.from("poemas").insert(fila)).select().single());
      limpiar(); await cargar(); pintarHistorial();
      if (primera) await avisarPublicacion("poema", guardado.id);
      else avisar(estado === "borrador" ? "Borrador guardado (ella no lo ve)." : "Cambios guardados.");
    });
    const fPoema = h("form", { class: "tarjeta", onsubmit: (e) => e.preventDefault() }, rotulo,
      h("label", {}, "Título", titulo), h("label", {}, "Fecha", fecha), h("label", {}, "Poema", cuerpo),
      h("div", { class: "fila" }, boton("Publicar ♡", () => guardar("publicado")), boton("Guardar borrador", () => guardar("borrador"), "boton suave"), boton("Limpiar", limpiar, "enlace")));
    fPoema.editar = (p) => { editando = p.id; titulo.value = p.titulo; cuerpo.value = p.cuerpo; fecha.value = p.fecha; rotulo.textContent = "✍️ Editando"; fPoema.scrollIntoView({ behavior: "smooth" }); };

    const archivos = h("input", { type: "file", accept: "image/*", multiple: true, required: true });
    const fTitulo = h("input", { maxlength: 120 }), fDesc = h("textarea", { rows: 2, maxlength: 2000 }), fAlbum = h("input", { maxlength: 60, placeholder: "Ej. Nuestro primer viaje" }), fFecha = h("input", { type: "date", value: hoy(), required: true });
    const subir = h("button", { class: "boton" }, "Publicar fotos 📸");
    const fFotos = h("form", { class: "tarjeta" }, h("h3", {}, "📸 Subir recuerdos"), h("label", {}, "Fotos", archivos), h("label", {}, "Título", fTitulo), h("label", {}, "Descripción", fDesc), h("label", {}, "Álbum", fAlbum), h("label", {}, "Fecha", fFecha), subir);
    fFotos.onsubmit = (e) => {
      e.preventDefault();
      subir.disabled = true;
      intentar(async () => {
        let primera = null, n = 0;
        for (const a of archivos.files) {
          avisar(`Subiendo ${++n} de ${archivos.files.length}…`);
          const id = crypto.randomUUID(), ruta = `fotos/${id}.jpg`, miniatura = `mini/${id}.jpg`;
          const bucket = nube.storage.from("recuerdos");
          revisar(await bucket.upload(ruta, await reducir(a, 1600, 0.84), { contentType: "image/jpeg" }));
          revisar(await bucket.upload(miniatura, await reducir(a, 480, 0.78), { contentType: "image/jpeg" }));
          const r = await nube.from("fotos").insert({ ruta, miniatura, titulo: fTitulo.value.trim(), descripcion: fDesc.value.trim(), album: fAlbum.value.trim(), fecha: fFecha.value }).select().single();
          if (r.error) { await bucket.remove([ruta, miniatura]); throw r.error; }
          primera ||= r.data.id;
        }
        fFotos.reset(); fFecha.value = hoy(); await cargar(); pintarHistorial();
        if (primera) await avisarPublicacion("foto", primera); // un solo aviso por tanda
      }).finally(() => (subir.disabled = false));
    };

    const aFecha = h("input", { type: "date", value: ajustes.fecha_especial || "" }), aMensaje = h("textarea", { rows: 2, maxlength: 500 });
    aMensaje.value = ajustes.mensaje;
    const fAjustes = h("form", { class: "tarjeta", onsubmit: (e) => { e.preventDefault(); intentar(async () => {
      revisar(await nube.from("ajustes").update({ fecha_especial: aFecha.value || null, mensaje: aMensaje.value.trim() }).eq("id", 1)); await cargar(); avisar("Portada actualizada."); }); } },
      h("h3", {}, "🏠 Portada"), h("label", {}, "Nuestra fecha especial", aFecha), h("label", {}, "Mensaje romántico", aMensaje), h("button", { class: "boton" }, "Guardar"));

    const mTipo = h("select", {}, h("option", { value: "sorpresa" }, "Sorpresa"), h("option", { value: "dedicatoria" }, "Dedicatoria"), h("option", { value: "historia" }, "Momento de nuestra historia"));
    const mTitulo = h("input", { maxlength: 120 }), mTexto = h("textarea", { rows: 3, maxlength: 3000, required: true }), mFecha = h("input", { type: "date", value: hoy(), required: true });
    const fMomentos = h("form", { class: "tarjeta" }, h("h3", {}, "🎁 Sorpresas, dedicatorias e historia"), h("label", {}, "Tipo", mTipo), h("label", {}, "Título", mTitulo), h("label", {}, "Texto", mTexto), h("label", {}, "Fecha", mFecha), h("button", { class: "boton" }, "Añadir"));
    fMomentos.onsubmit = (e) => { e.preventDefault(); intentar(async () => {
      revisar(await nube.from("momentos").insert({ tipo: mTipo.value, titulo: mTitulo.value.trim(), texto: mTexto.value.trim(), fecha: mFecha.value }));
      mTitulo.value = mTexto.value = ""; await cargar(); pintarHistorial(); avisar("Añadido ♡"); }); };

    $("v-privado").replaceChildren(h("h2", {}, "Mi espacio privado"), fPoema, fFotos, fAjustes, fMomentos, h("div", { id: "historial", class: "lista" }));
    pintarPrivado.editar = fPoema.editar;
    pintarHistorial();
  }
  function pintarHistorial() {
    const caja = $("historial");
    if (!caja) return;
    const borrar = (texto, fn) => boton("Eliminar", async () => { if (await confirmar(texto)) intentar(async () => { await fn(); await cargar(); pintar(); }); }, "enlace");
    const fila = (titulo, detalle, ...acciones) => h("div", { class: "tarjeta" }, h("strong", {}, titulo), detalle, h("div", { class: "fila" }, ...acciones));
    caja.replaceChildren(
      h("h3", {}, "Poemas"), ...poemas.map((p) => fila(p.titulo,
        h("span", { class: "estado " + p.estado }, `${p.estado === "publicado" ? "Publicado" : "Borrador"} · ${fechaLarga(p.fecha)}`),
        boton("Editar", () => pintarPrivado.editar(p), "enlace"),
        borrar("¿Eliminar este poema?", async () => revisar(await nube.from("poemas").delete().eq("id", p.id))))),
      h("h3", {}, "Fotos"), ...fotos.map((f) => fila(f.titulo || fechaLarga(f.fecha),
        h("img", { src: url(f.miniatura), alt: "", width: 90, height: 90, loading: "lazy" }),
        borrar("¿Eliminar esta fotografía?", async () => { revisar(await nube.from("fotos").delete().eq("id", f.id)); revisar(await nube.storage.from("recuerdos").remove([f.ruta, f.miniatura])); }))),
      h("h3", {}, "Sorpresas, dedicatorias e historia"), ...momentos.map((m) => fila(m.titulo || m.tipo, h("span", { class: "fecha" }, m.texto),
        borrar("¿Eliminar este texto?", async () => revisar(await nube.from("momentos").delete().eq("id", m.id))))),
      h("h3", {}, "Avisos enviados"), ...(envios.length ? envios.map((e) => fila(`${e.tipo}: ${e.estado}`, h("span", { class: "fecha" }, new Date(e.creado).toLocaleString("es-DO")))) : [h("p", {}, "Todavía no se ha enviado ninguno.")]));
  }

  // ---------- compartir y música (como antes) ----------
  $("btnCompartir").onclick = async () => {
    try {
      const limpio = location.origin + location.pathname; // nunca se comparte la llave privada
      if (navigator.share) await navigator.share({ title: "Ikigai ♡", url: limpio });
      else { await navigator.clipboard.writeText(limpio); avisar("Enlace copiado ♡"); }
    } catch (e) { if (e.name !== "AbortError") avisar("No se pudo compartir"); }
  };
  if (S.musicSrc) {
    const m = $("musica"), b = $("btnMusica");
    m.src = S.musicSrc; b.hidden = false;
    b.onclick = () => intentar(async () => { if (m.paused) await m.play(); else m.pause(); b.textContent = m.paused ? "♫" : "❚❚"; });
  }

  intentar(entrar);
})();

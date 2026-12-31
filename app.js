/**
 * Ikigai ♡ - Logica de la pagina
 * - Navegacion entre secciones (solo lectura para visitantes)
 * - Render de poemas, dedicatorias, recuerdos, historia y sorpresas
 * - Favoritos guardados localmente en el dispositivo (no modifica contenido)
 * - Musica ambiental opcional (solo con interaccion del usuario)
 * - Panel "Gestionar" (solo propietario) para editar contenido e Inicio
 * - Sincronizacion opcional con Supabase para reflejar cambios en todos los dispositivos
 */
(function () {
  "use strict";

  // ---------- Datos base (desde /content/*.js) ----------
  const DEFAULT_SETTINGS = Object.assign({}, window.SITE_SETTINGS || {});
  const DEFAULT_CONTENT = {
    poemas: Array.isArray(window.POEMS) ? window.POEMS : [],
    dedicatorias: Array.isArray(window.DEDICATIONS) ? window.DEDICATIONS : [],
    recuerdos: Array.isArray(window.MEMORIES) ? window.MEMORIES : [],
    historia: Array.isArray(window.TIMELINE) ? window.TIMELINE : [],
    sorpresas: Array.isArray(window.SURPRISES) ? window.SURPRISES : [],
  };

  const CONTENT_KEY = "ikigai_content_v1";
  const SETTINGS_KEY = "ikigai_settings_v1";
  const PIN_KEY = "ikigai_owner_pin_v1";

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function loadJSON(key) { try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; } catch (_) { return null; } }
  function saveJSON(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {} }

  // SETTINGS (editable: inicio)
  const SETTINGS = Object.assign({}, DEFAULT_SETTINGS, loadJSON(SETTINGS_KEY) || {});
  // keep supabase creds from file as source of truth if file has them
  if (DEFAULT_SETTINGS.supabaseUrl) SETTINGS.supabaseUrl = DEFAULT_SETTINGS.supabaseUrl;
  if (DEFAULT_SETTINGS.supabaseAnonKey) SETTINGS.supabaseAnonKey = DEFAULT_SETTINGS.supabaseAnonKey;

  // CONTENT
  const localContent = loadJSON(CONTENT_KEY) || {};
  const CONTENT = {
    poemas: Array.isArray(localContent.poemas) ? localContent.poemas : clone(DEFAULT_CONTENT.poemas),
    dedicatorias: Array.isArray(localContent.dedicatorias) ? localContent.dedicatorias : clone(DEFAULT_CONTENT.dedicatorias),
    recuerdos: Array.isArray(localContent.recuerdos) ? localContent.recuerdos : clone(DEFAULT_CONTENT.recuerdos),
    historia: Array.isArray(localContent.historia) ? localContent.historia : clone(DEFAULT_CONTENT.historia),
    sorpresas: Array.isArray(localContent.sorpresas) ? localContent.sorpresas : clone(DEFAULT_CONTENT.sorpresas),
  };
  let POEMS = CONTENT.poemas;
  let DEDICATIONS = CONTENT.dedicatorias;
  let MEMORIES = CONTENT.recuerdos;
  let TIMELINE = CONTENT.historia;
  let SURPRISES = CONTENT.sorpresas;

  // ---------- Helpers ----------
  const $ = (id) => document.getElementById(id);
  const qsa = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  function escapeHTML(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  function formatDate(iso) {
    if (!iso) return "";
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(iso);
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (Number.isNaN(d.getTime())) return String(iso);
    try { return d.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }); }
    catch (_) { return String(iso); }
  }
  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function showToast(msg) {
    const el = $("shareToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2400);
  }

  // ---------- Sync (Supabase, opcional) ----------
  const hasSupabase = !!(SETTINGS.supabaseUrl && SETTINGS.supabaseAnonKey && window.supabase && window.supabase.createClient);
  let cloud = null;
  let pushTimer = null;
  let applyingRemote = false;

  function getOwnerPin() { try { return localStorage.getItem(PIN_KEY) || ""; } catch (_) { return ""; } }
  function setOwnerPin(v) { try { localStorage.setItem(PIN_KEY, v || ""); } catch (_) {} }
  function setSyncStatus(text, ok) {
    const el = $("syncStatus");
    if (!el) return;
    el.textContent = text;
    el.style.color = ok ? "#6E9A62" : "#A07A8A";
  }
  function payloadState() {
    return {
      settings: {
        siteName: SETTINGS.siteName || "",
        shortName: SETTINGS.shortName || "",
        heroTitle: SETTINGS.heroTitle || "",
        heroSubtitle: SETTINGS.heroSubtitle || "",
        heroButton: SETTINGS.heroButton || "",
        welcomeTitle: SETTINGS.welcomeTitle || "",
        welcomeText: SETTINGS.welcomeText || "",
        footerNote: SETTINGS.footerNote || "",
        surpriseIntro: SETTINGS.surpriseIntro || "",
        musicSrc: SETTINGS.musicSrc || "",
        musicTitle: SETTINGS.musicTitle || ""
      },
      content: { poemas: POEMS, dedicatorias: DEDICATIONS, recuerdos: MEMORIES, historia: TIMELINE, sorpresas: SURPRISES }
    };
  }
  function saveLocalAll() { saveJSON(CONTENT_KEY, CONTENT); saveJSON(SETTINGS_KEY, payloadState().settings); }

  function applyRemoteState(state) {
    if (!state || typeof state !== "object") return;
    applyingRemote = true;
    try {
      if (state.settings && typeof state.settings === "object") {
        const keepUrl = SETTINGS.supabaseUrl;
        const keepKey = SETTINGS.supabaseAnonKey;
        Object.assign(SETTINGS, state.settings);
        SETTINGS.supabaseUrl = keepUrl;
        SETTINGS.supabaseAnonKey = keepKey;
      }
      const c = state.content || {};
      if (Array.isArray(c.poemas)) CONTENT.poemas = c.poemas;
      if (Array.isArray(c.dedicatorias)) CONTENT.dedicatorias = c.dedicatorias;
      if (Array.isArray(c.recuerdos)) CONTENT.recuerdos = c.recuerdos;
      if (Array.isArray(c.historia)) CONTENT.historia = c.historia;
      if (Array.isArray(c.sorpresas)) CONTENT.sorpresas = c.sorpresas;
      POEMS = CONTENT.poemas; DEDICATIONS = CONTENT.dedicatorias; MEMORIES = CONTENT.recuerdos; TIMELINE = CONTENT.historia; SURPRISES = CONTENT.sorpresas;
      saveLocalAll();
      renderAll();
    } finally {
      applyingRemote = false;
    }
  }

  async function pullRemote() {
    if (!cloud) return;
    const { data, error } = await cloud.from("ikigai_state").select("state").eq("id", "main").maybeSingle();
    if (error) { console.warn("sync pull error", error.message); setSyncStatus("sin conexion", false); return; }
    if (data && data.state) { applyRemoteState(data.state); setSyncStatus("sincronizado", true); }
    else { setSyncStatus("conectado (sin datos aun)", true); }
  }

  async function pushRemote() {
    if (!cloud || applyingRemote) return;
    setSyncStatus("guardando...", false);
    const pin = getOwnerPin();
    const { error } = await cloud.rpc("ikigai_save_state", { p_pin: pin, p_state: payloadState() });
    if (error) {
      console.warn("sync push error", error.message);
      setSyncStatus("error al guardar (revisa PIN)", false);
      showToast("No se pudo sincronizar. Revisa PIN/config.");
      return;
    }
    setSyncStatus("sincronizado ✓", true);
  }

  function schedulePush() {
    saveLocalAll();
    if (!cloud || applyingRemote) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushRemote, 500);
  }

  function initSync() {
    const pinInput = $("ownerPinInput");
    if (pinInput) pinInput.value = getOwnerPin();
    const savePinBtn = $("btnSavePin");
    if (savePinBtn) savePinBtn.addEventListener("click", () => {
      setOwnerPin(($("ownerPinInput")?.value || "").trim());
      showToast(getOwnerPin() ? "PIN guardado en este dispositivo" : "PIN eliminado");
      if (cloud) pushRemote();
    });

    if (!hasSupabase) { setSyncStatus("local (configura Supabase)", false); return; }
    try {
      cloud = window.supabase.createClient(SETTINGS.supabaseUrl, SETTINGS.supabaseAnonKey);
    } catch (e) {
      console.warn("supabase init error", e);
      setSyncStatus("error de config", false);
      return;
    }
    setSyncStatus("conectando...", false);
    pullRemote();
    try {
      cloud.channel("ikigai-state")
        .on("postgres_changes", { event: "*", schema: "public", table: "ikigai_state", filter: "id=eq.main" }, (payload) => {
          const state = payload.new && payload.new.state;
          if (state) { applyRemoteState(state); setSyncStatus("sincronizado", true); }
        })
        .subscribe();
    } catch (e) { console.warn("realtime unavailable", e); }
  }
  // ---------- Aplicar configuración (Inicio) ----------
  function applySettings() {
    const name = SETTINGS.siteName || "Ikigai ♡";
    document.title = name;
    const setText = (id, val) => { const el = $(id); if (el && typeof val === "string") el.textContent = val; };
    setText("heroTitle", SETTINGS.heroTitle || "Para ti, siempre ♡");
    setText("heroSubtitle", SETTINGS.heroSubtitle || "");
    const btnEnter = $("btnEnter");
    if (btnEnter && SETTINGS.heroButton) btnEnter.innerHTML = "<span>" + escapeHTML(SETTINGS.heroButton) + "</span>";
    setText("welcomeTitle", SETTINGS.welcomeTitle || "");
    setText("welcomeText", SETTINGS.welcomeText || "");
    setText("footerNote", SETTINGS.footerNote || "");
    setText("surpriseIntro", SETTINGS.surpriseIntro || "");
    setupMusic();
  }

  // ---------- Música (opcional) ----------
  function setupMusic() {
    const btn = $("btnMusic");
    const audio = $("bgMusic");
    const src = (SETTINGS.musicSrc || "").trim();
    if (!btn || !audio) return;
    if (!src) { btn.hidden = true; return; }
    if (audio.getAttribute("data-src") !== src) {
      audio.src = src;
      audio.setAttribute("data-src", src);
      audio.load();
    }
    audio.preload = "none";
    audio.loop = true;
    audio.volume = 0.6;
    btn.hidden = false;
    btn.setAttribute("title", (SETTINGS.musicTitle || "Música ambiental"));
    if (!btn._bound) {
      btn._bound = true;
      btn.addEventListener("click", async () => {
        try {
          if (audio.paused) {
            await audio.play();
            btn.classList.add("playing");
            btn.setAttribute("aria-pressed", "true");
            btn.setAttribute("aria-label", "Pausar música");
          } else {
            audio.pause();
            btn.classList.remove("playing");
            btn.setAttribute("aria-pressed", "false");
            btn.setAttribute("aria-label", "Reproducir música");
          }
        } catch (_) {
          btn.classList.remove("playing");
          btn.setAttribute("aria-pressed", "false");
        }
      });
      audio.addEventListener("ended", () => {
        btn.classList.remove("playing");
        btn.setAttribute("aria-pressed", "false");
      });
    }
  }

  // ---------- Compartir / Invitar ----------
  async function shareSite() {
    const shareData = {
      title: SETTINGS.siteName || "Ikigai ♡",
      text: "Te hice un rinconcito para ti ♡",
      url: window.location.href
    };
    if (navigator.share) {
      try { await navigator.share(shareData); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    const url = window.location.href;
    try { await navigator.clipboard.writeText(url); showToast("Enlace copiado ♡"); return; }
    catch (_) {
      const ta = document.createElement("textarea");
      ta.value = url; ta.setAttribute("readonly", ""); ta.style.position = "absolute"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); showToast("Enlace copiado ♡"); }
      catch (_) { window.prompt("Copia este enlace:", url); }
      document.body.removeChild(ta);
    }
  }

  // ---------- Navegación ----------
  const VIEW_IDS = {
    inicio: "view-inicio",
    poemas: "view-poemas",
    poema: "view-poema",
    dedicatorias: "view-dedicatorias",
    recuerdos: "view-recuerdos",
    historia: "view-historia",
    favoritos: "view-favoritos",
    sorpresa: "view-sorpresa",
    gestionar: "view-gestionar",
  };

  let currentView = "inicio";
  let currentPoemId = null;
  const FAV_KEY = "ikigai_favorites_v1";
  let favorites = new Set();
  try { const raw = localStorage.getItem(FAV_KEY); const arr = raw ? JSON.parse(raw) : []; if (Array.isArray(arr)) favorites = new Set(arr.filter(x => typeof x === "string")); } catch (_) {}

  function saveFavorites() { try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(favorites))); } catch (_) {} }
  function isFav(id) { return favorites.has(id); }
  function toggleFav(id) {
    if (!id) return;
    if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
    saveFavorites();
    renderPoemsList(); renderFavorites(); syncFavButton();
  }

  function showApp() {
    const cover = $("view-cover");
    const app = $("app");
    if (cover) { cover.classList.remove("active"); cover.style.display = "none"; }
    if (app) { app.classList.remove("hidden"); app.setAttribute("aria-hidden", "false"); }
  }
  function showCover() {
    const cover = $("view-cover");
    const app = $("app");
    if (cover) { cover.classList.add("active"); cover.style.display = ""; }
    if (app) { app.classList.add("hidden"); app.setAttribute("aria-hidden", "true"); }
  }
  function buildHash(viewName, poemId) {
    if (viewName === "poema" && poemId) return "#poema/" + encodeURIComponent(poemId);
    if (viewName === "inicio") return "#inicio";
    return "#" + viewName;
  }
  function parseHash() {
    const raw = (location.hash || "").replace(/^#/, "").trim();
    if (!raw) return { view: "cover" };
    const parts = raw.split("/").map(p => decodeURIComponent(p));
    if (parts[0] === "poema" && parts[1]) return { view: "poema", poemId: parts[1] };
    if (VIEW_IDS[parts[0]]) return { view: parts[0] };
    return { view: "cover" };
  }
  function navigate(viewName, options) {
    const opts = Object.assign({ pushHash: true, scroll: true }, options);
    const target = VIEW_IDS[viewName] ? viewName : "inicio";
    if (target === "poema" && !currentPoemId) return navigate("poemas", opts);
    currentView = target;
    showApp();
    Object.keys(VIEW_IDS).forEach((name) => {
      const el = $(VIEW_IDS[name]);
      if (el) el.classList.toggle("active", name === target);
    });
    const navKey = target === "poema" ? "poemas" : target;
    qsa(".nav-btn[data-view]").forEach((btn) => {
      const isActive = btn.getAttribute("data-view") === navKey;
      if (isActive) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
    });
    if (opts.pushHash) {
      const hash = buildHash(target, currentPoemId);
      if (hash !== location.hash) history.replaceState(null, "", hash);
    }
    if (opts.scroll) window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    if (target === "favoritos") renderFavorites();
    if (target === "gestionar") renderAdmin();
  }
  function handleRoute() {
    const route = parseHash();
    if (route.view === "cover") { showCover(); return; }
    if (route.view === "poema") {
      const poem = POEMS.find(p => p.id === route.poemId);
      if (poem) { openPoem(poem.id, { pushHash: false, scroll: false }); return; }
      navigate("poemas", { pushHash: true, scroll: false }); return;
    }
    navigate(route.view, { pushHash: false, scroll: false });
  }

  // ---------- Render: Poemas ----------
  function getCategories() {
    const set = new Set();
    POEMS.forEach(p => { if (p && p.category) set.add(String(p.category)); });
    return Array.from(set);
  }
  function renderCategoryFilter() {
    const sel = $("poemFilter");
    if (!sel) return;
    const cats = getCategories();
    const current = sel.value || "all";
    sel.innerHTML = '<option value="all">Todos</option>' + cats.map(c => '<option value="' + escapeHTML(c) + '">' + escapeHTML(c) + '</option>').join("");
    if (cats.includes(current)) sel.value = current;
  }
  function poemPreview(text, maxLen) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    return clean.length <= maxLen ? clean : clean.slice(0, maxLen - 1).trimEnd() + "…";
  }
  function heartSvg(filled) {
    if (filled) return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s-7.5-4.5-7.5-10.2A4.8 4.8 0 0 1 9.3 6c1.5 0 2.9.7 3.7 1.9.8-1.2 2.2-1.9 3.7-1.9a4.8 4.8 0 0 1 4.8 4.8C21.5 16.5 12 21 12 21z" fill="currentColor"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s-7.5-4.5-7.5-10.2A4.8 4.8 0 0 1 9.3 6c1.5 0 2.9.7 3.7 1.9.8-1.2 2.2-1.9 3.7-1.9a4.8 4.8 0 0 1 4.8 4.8C21.5 16.5 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  }
  function renderPoemsList() {
    const list = $("poemsList");
    const empty = $("poemsEmpty");
    const filter = $("poemFilter");
    if (!list) return;
    const cat = filter ? filter.value : "all";
    const items = POEMS.filter(p => cat === "all" || p.category === cat);
    if (items.length === 0) { list.innerHTML = ""; if (empty) empty.hidden = false; return; }
    if (empty) empty.hidden = true;
    list.innerHTML = items.map(p => {
      const fav = isFav(p.id);
      const date = formatDate(p.date);
      return '<article class="poem-card">' +
        '<div class="poem-card-top">' +
          '<span class="poem-card-cat">' + escapeHTML(p.category || "Poema") + '</span>' +
          '<span class="fav-indicator ' + (fav ? "is-fav" : "") + '" aria-label="' + (fav ? "En favoritos" : "No en favoritos") + '">' + heartSvg(fav) + '</span>' +
        '</div>' +
        '<h3 class="poem-card-title">' + escapeHTML(p.title || "Sin título") + '</h3>' +
        (date ? '<p class="poem-card-date">' + escapeHTML(date) + '</p>' : '') +
        '<p class="poem-card-preview">' + escapeHTML(poemPreview(p.text, 140)) + '</p>' +
        '<div class="poem-card-actions">' +
          '<button class="btn-read" type="button" data-open-poem="' + escapeHTML(p.id) + '"><span>Leer</span><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '</div>' +
      '</article>';
    }).join("");
  }
  function openPoem(id, options) {
    const poem = POEMS.find(p => p.id === id);
    if (!poem) { navigate("poemas"); return; }
    currentPoemId = id;
    renderPoemReading(poem);
    navigate("poema", options);
  }
  function renderPoemReading(poem) {
    const title = $("poemTitle");
    const date = $("poemDate");
    const cat = $("poemCategory");
    const body = $("poemBody");
    if (title) title.textContent = poem.title || "Sin título";
    if (date) date.textContent = formatDate(poem.date);
    if (cat) { cat.textContent = poem.category || "Poema"; cat.style.display = poem.category ? "" : "none"; }
    if (body) {
      const raw = String(poem.text || "");
      const blocks = raw.split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
      body.innerHTML = blocks.length <= 1
        ? "<p>" + escapeHTML(raw).replace(/\n/g, "<br>") + "</p>"
        : blocks.map(b => "<p>" + escapeHTML(b).replace(/\n/g, "<br>") + "</p>").join("");
    }
    syncFavButton();
  }
  function syncFavButton() {
    const btn = $("btnFavPoem");
    if (!btn) return;
    const fav = currentPoemId && isFav(currentPoemId);
    btn.classList.toggle("is-fav", !!fav);
    btn.setAttribute("aria-pressed", fav ? "true" : "false");
    btn.setAttribute("aria-label", fav ? "Quitar de favoritos" : "Marcar como favorito");
    const text = btn.querySelector(".fav-btn-text");
    if (text) text.textContent = fav ? "Guardado" : "Favorito";
  }

  // ---------- Render: Dedicatorias ----------
  function renderDedications() {
    const list = $("dedicationsList");
    if (!list) return;
    if (!DEDICATIONS.length) { list.innerHTML = '<p class="empty-state">Aún no hay dedicatorias.</p>'; return; }
    list.innerHTML = DEDICATIONS.map(d => (
      '<article class="dedication-card">' +
        '<span class="dedication-quote" aria-hidden="true">“</span>' +
        '<p class="dedication-text">' + escapeHTML(d.text || "") + '</p>' +
        (d.date ? '<p class="dedication-date">' + escapeHTML(formatDate(d.date)) + '</p>' : '') +
      '</article>'
    )).join("");
  }

  // ---------- Render: Recuerdos ----------
  function renderMemories() {
    const list = $("memoriesList");
    if (!list) return;
    if (!MEMORIES.length) { list.innerHTML = '<p class="empty-state">Aún no hay recuerdos.</p>'; return; }
    list.innerHTML = MEMORIES.map(m => {
      const hasImg = m.image && String(m.image).trim();
      const media = hasImg
        ? '<img src="' + escapeHTML(m.image) + '" alt="' + escapeHTML(m.title || "Recuerdo") + '" loading="lazy" decoding="async">'
        : '<div class="memory-placeholder" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h4l1.5-2h5L16 7h4v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.2"/></svg><span>Foto de recuerdo</span></div>';
      return '<article class="memory-card">' +
        '<div class="memory-media">' + media + '</div>' +
        '<div class="memory-body">' +
          (m.date ? '<p class="memory-date">' + escapeHTML(formatDate(m.date)) + '</p>' : '') +
          '<h3 class="memory-title">' + escapeHTML(m.title || "Recuerdo") + '</h3>' +
          (m.description ? '<p class="memory-desc">' + escapeHTML(m.description) + '</p>' : '') +
        '</div>' +
      '</article>';
    }).join("");
  }

  // ---------- Render: Historia ----------
  function renderTimeline() {
    const list = $("timelineList");
    if (!list) return;
    if (!TIMELINE.length) { list.innerHTML = '<p class="empty-state">Aún no hay momentos en la historia.</p>'; return; }
    list.innerHTML = TIMELINE.map(t => (
      '<article class="timeline-item">' +
        '<span class="timeline-dot" aria-hidden="true"></span>' +
        '<div class="timeline-card">' +
          (t.date ? '<p class="timeline-date">' + escapeHTML(formatDate(t.date)) + '</p>' : '') +
          '<h3 class="timeline-title">' + escapeHTML(t.title || "Momento") + '</h3>' +
          (t.text ? '<p class="timeline-text">' + escapeHTML(t.text) + '</p>' : '') +
        '</div>' +
      '</article>'
    )).join("");
  }

  // ---------- Render: Favoritos ----------
  function renderFavorites() {
    const list = $("favoritesList");
    const empty = $("favoritesEmpty");
    if (!list) return;
    const favPoems = POEMS.filter(p => isFav(p.id));
    if (!favPoems.length) { list.innerHTML = ""; if (empty) empty.hidden = false; return; }
    if (empty) empty.hidden = true;
    list.innerHTML = favPoems.map(p => {
      const date = formatDate(p.date);
      return '<article class="poem-card">' +
        '<div class="poem-card-top">' +
          '<span class="poem-card-cat">' + escapeHTML(p.category || "Poema") + '</span>' +
          '<span class="fav-indicator is-fav" aria-label="En favoritos">' + heartSvg(true) + '</span>' +
        '</div>' +
        '<h3 class="poem-card-title">' + escapeHTML(p.title || "Sin título") + '</h3>' +
        (date ? '<p class="poem-card-date">' + escapeHTML(date) + '</p>' : '') +
        '<p class="poem-card-preview">' + escapeHTML(poemPreview(p.text, 120)) + '</p>' +
        '<div class="poem-card-actions">' +
          '<button class="btn-read" type="button" data-open-poem="' + escapeHTML(p.id) + '"><span>Leer</span><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '</div>' +
      '</article>';
    }).join("");
  }

  // ---------- Render: Sorpresas ----------
  function renderSurprises() {
    const list = $("surprisesList");
    if (!list) return;
    if (!SURPRISES.length) { list.innerHTML = '<p class="empty-state">Aún no hay sorpresas.</p>'; return; }
    list.innerHTML = SURPRISES.map((s, i) => {
      const id = s.id || ("sur-" + i);
      return '<button class="surprise-card" type="button" data-surprise="' + escapeHTML(id) + '" aria-expanded="false">' +
        '<div class="surprise-top">' +
          '<h3 class="surprise-title">' + escapeHTML(s.title || "Sorpresa") + '</h3>' +
          '<span class="surprise-badge"><span class="surprise-badge-closed" aria-hidden="true">♡</span><span class="surprise-badge-open" aria-hidden="true">✦</span></span>' +
        '</div>' +
        '<p class="surprise-hint">Toca para abrir</p>' +
        '<div class="surprise-reveal">' + escapeHTML(s.text || "") + '</div>' +
      '</button>';
    }).join("");
  }

  // ---------- Admin / Gestionar ----------
  let adminTab = "inicio";
  const ADMIN_META = {
    inicio:      { label: "Inicio",      fields: ["settings"] },
    poemas:      { label: "Poema",       fields: ["title","date","category","image","text"] },
    dedicatorias:{ label: "Dedicatoria", fields: ["date","text"] },
    recuerdos:   { label: "Recuerdo",    fields: ["title","date","image","text"] },
    historia:    { label: "Momento",     fields: ["title","date","text"] },
    sorpresas:   { label: "Sorpresa",    fields: ["title","text"] },
  };

  function getAdminList() { return CONTENT[adminTab]; }
  function setAdminList(arr) {
    CONTENT[adminTab] = arr;
    POEMS = CONTENT.poemas; DEDICATIONS = CONTENT.dedicatorias; MEMORIES = CONTENT.recuerdos; TIMELINE = CONTENT.historia; SURPRISES = CONTENT.sorpresas;
  }
  function genId(prefix) { return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,7); }

  function showEl(id, on) { const el = $(id); if (el) el.style.display = on ? "" : "none"; }
  function setVal(id, v) { const el = $(id); if (el) el.value = v || ""; }
  function getVal(id) { return ($(id)?.value || "").trim(); }

  function ensureInicioExtra() {
    let extra = $("inicioExtra");
    if (extra) return extra;
    const grid = document.querySelector(".admin-grid");
    if (!grid || !grid.parentNode) return null;
    extra = document.createElement("div");
    extra.id = "inicioExtra";
    extra.className = "admin-grid";
    extra.style.marginTop = "12px";
    grid.parentNode.insertBefore(extra, grid.nextSibling);
    return extra;
  }

  function renderAdmin() {
    const meta = ADMIN_META[adminTab];
    const isInicio = adminTab === "inicio";
    const listWrap = document.querySelector(".admin-list-wrap");
    const exportBox = $("exportBox");
    const extra = ensureInicioExtra();

    if (listWrap) listWrap.style.display = isInicio ? "none" : "";
    if (exportBox) exportBox.style.display = isInicio ? "none" : "";
    if (extra) extra.style.display = isInicio ? "" : "none";

    // reset base labels/placeholders
    const titleLabel = document.querySelector("#field-title span");
    const catLabel = document.querySelector("#field-category span");
    const textLabel = $("adminTextLabel");
    if (titleLabel) titleLabel.textContent = "Título";
    if (catLabel) catLabel.textContent = "Categoría";
    if ($("adminTitle")) $("adminTitle").placeholder = "Título";
    if ($("adminCategory")) $("adminCategory").placeholder = "Ej: Amor, Gratitud...";
    if ($("adminText")) $("adminText").placeholder = "Escribe aquí...";

    showEl("field-title", isInicio || meta.fields.includes("title"));
    showEl("field-date", !isInicio && meta.fields.includes("date"));
    showEl("field-category", isInicio || meta.fields.includes("category"));
    showEl("field-image", !isInicio && meta.fields.includes("image"));
    showEl("field-text", isInicio || meta.fields.includes("text"));

    if (isInicio) {
      if (titleLabel) titleLabel.textContent = "Título principal (portada)";
      if (catLabel) catLabel.textContent = "Texto del botón principal";
      if (textLabel) textLabel.textContent = "Texto de bienvenida (Inicio)";
      if ($("adminTitle")) $("adminTitle").placeholder = "Para ti, siempre ♡";
      if ($("adminCategory")) $("adminCategory").placeholder = "Entrar a mi mundo ♡";
      if ($("adminText")) $("adminText").placeholder = "Mensaje de bienvenida...";
      setVal("adminTitle", SETTINGS.heroTitle);
      setVal("adminCategory", SETTINGS.heroButton);
      setVal("adminText", SETTINGS.welcomeText);
      if (extra) {
        extra.innerHTML =
          '<label class="field field-full"><span>Subtítulo de portada</span><input id="setHeroSubtitle" class="input" type="text" placeholder="Porque hay sentimientos..."></label>' +
          '<label class="field"><span>Título de bienvenida</span><input id="setWelcomeTitle" class="input" type="text" placeholder="Bienvenida a mi rinconcito"></label>' +
          '<label class="field"><span>Firma del pie</span><input id="setFooterNote" class="input" type="text" placeholder="Hecho con amor, para ti ♡"></label>' +
          '<label class="field field-full"><span>Texto de la sección sorpresa</span><input id="setSurpriseIntro" class="input" type="text" placeholder="Hay pequeñas sorpresas..."></label>';
        setVal("setHeroSubtitle", SETTINGS.heroSubtitle);
        setVal("setWelcomeTitle", SETTINGS.welcomeTitle);
        setVal("setFooterNote", SETTINGS.footerNote);
        setVal("setSurpriseIntro", SETTINGS.surpriseIntro);
      }
      showEl("adminCancelBtn", false);
      const save = $("adminSaveBtn"); if (save) save.innerHTML = "<span>Guardar cambios</span>";
      return;
    }

    if (textLabel) textLabel.textContent = (adminTab === "dedicatorias" || adminTab === "sorpresas") ? "Mensaje" : (adminTab === "recuerdos" ? "Descripción" : "Texto");
    const hint = $("adminListHint");
    if (hint) hint.textContent = "Elementos de " + adminTab + ". Puedes editar o eliminar.";
    renderAdminList();
  }

  function clearAdminForm() {
    if (adminTab === "inicio") { renderAdmin(); return; }
    ["adminEditId","adminTitle","adminDate","adminCategory","adminImage","adminText"].forEach(id => setVal(id, ""));
    showEl("adminCancelBtn", false);
    const save = $("adminSaveBtn"); if (save) save.innerHTML = "<span>Guardar</span>";
  }

  function readAdminForm() {
    const base = { id: getVal("adminEditId") || genId(adminTab.slice(0,3)) };
    if (adminTab === "poemas") return Object.assign(base, { title:getVal("adminTitle"), date:getVal("adminDate"), category:getVal("adminCategory")||"Sin categoría", image:getVal("adminImage"), text:($("adminText")?.value||"").trim() });
    if (adminTab === "dedicatorias") return Object.assign(base, { date:getVal("adminDate"), text:($("adminText")?.value||"").trim() });
    if (adminTab === "recuerdos") return Object.assign(base, { title:getVal("adminTitle"), date:getVal("adminDate"), description:($("adminText")?.value||"").trim(), image:getVal("adminImage") });
    if (adminTab === "historia") return Object.assign(base, { date:getVal("adminDate"), title:getVal("adminTitle"), text:($("adminText")?.value||"").trim() });
    if (adminTab === "sorpresas") return Object.assign(base, { title:getVal("adminTitle"), text:($("adminText")?.value||"").trim() });
    return base;
  }

  function fillAdminForm(item) {
    setVal("adminEditId", item.id);
    setVal("adminTitle", item.title);
    setVal("adminDate", item.date);
    setVal("adminCategory", item.category);
    setVal("adminImage", item.image);
    setVal("adminText", item.text || item.description || "");
    showEl("adminCancelBtn", true);
    const save = $("adminSaveBtn"); if (save) save.innerHTML = "<span>Actualizar</span>";
    $("adminForm")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  }

  function renderAdminList() {
    const list = $("adminItemsList");
    if (!list) return;
    const arr = getAdminList();
    if (!arr.length) { list.innerHTML = '<p class="empty-state">No hay elementos todavía.</p>'; return; }
    list.innerHTML = arr.map((item, idx) => {
      const title = escapeHTML(item.title || item.text || item.description || ("Elemento " + (idx+1)));
      const meta = escapeHTML([item.date ? formatDate(item.date) : "", item.category || ""].filter(Boolean).join(" · "));
      const preview = escapeHTML(String(item.text || item.description || "").slice(0, 110));
      return '<div class="admin-item">' +
        '<div class="admin-item-body">' +
          '<p class="admin-item-title">' + title + '</p>' +
          (meta ? '<p class="admin-item-meta">' + meta + '</p>' : '') +
          (preview ? '<p class="admin-item-preview">' + preview + (String(item.text||item.description||"").length>110 ? "…" : "") + '</p>' : '') +
        '</div>' +
        '<div class="admin-item-actions">' +
          '<button type="button" class="mini-btn" data-admin-edit="' + idx + '">Editar</button>' +
          '<button type="button" class="mini-btn danger" data-admin-del="' + idx + '">Eliminar</button>' +
        '</div>' +
      '</div>';
    }).join("");
  }

  function exportCurrentContent() {
    const out = $("exportOutput");
    const fn = $("exportFileName");
    if (adminTab === "inicio") {
      if (fn) fn.textContent = "settings.js (referencia)";
      if (out) out.value = "window.SITE_SETTINGS = " + JSON.stringify(payloadState().settings, null, 2) + ";\n";
    } else {
      const map = { poemas:["poems.js","POEMS"], dedicatorias:["dedications.js","DEDICATIONS"], recuerdos:["memories.js","MEMORIES"], historia:["timeline.js","TIMELINE"], sorpresas:["surprises.js","SURPRISES"] };
      const m = map[adminTab];
      if (fn) fn.textContent = m[0];
      if (out) out.value = "window." + m[1] + " = " + JSON.stringify(getAdminList(), null, 2) + ";\n";
    }
    const box = $("exportBox"); if (box) box.open = true;
  }

  function handleAdminSubmit(e) {
    e.preventDefault();
    if (adminTab === "inicio") {
      SETTINGS.heroTitle = getVal("adminTitle") || SETTINGS.heroTitle;
      SETTINGS.heroButton = getVal("adminCategory") || SETTINGS.heroButton;
      SETTINGS.welcomeText = ($("adminText")?.value || "").trim();
      SETTINGS.heroSubtitle = getVal("setHeroSubtitle");
      SETTINGS.welcomeTitle = getVal("setWelcomeTitle");
      SETTINGS.footerNote = getVal("setFooterNote");
      SETTINGS.surpriseIntro = getVal("setSurpriseIntro");
      schedulePush();
      renderAll();
      showToast("Inicio actualizado ♡");
      return;
    }
    const item = readAdminForm();
    const textLike = (item.text || item.description || "").trim();
    if (adminTab === "poemas" && (!item.title || !textLike)) { showToast("Escribe título y texto del poema"); return; }
    if ((adminTab === "dedicatorias" || adminTab === "sorpresas") && !textLike) { showToast("Escribe el mensaje"); return; }
    if (adminTab === "recuerdos" && (!item.title && !textLike && !item.image)) { showToast("Agrega título, descripción o imagen"); return; }
    if (adminTab === "historia" && (!item.title && !textLike)) { showToast("Agrega un título o texto"); return; }

    const arr = getAdminList();
    const editId = getVal("adminEditId");
    const idx = editId ? arr.findIndex(x => x.id === editId) : -1;
    if (idx >= 0) arr[idx] = item; else arr.unshift(item);
    setAdminList(arr);
    schedulePush();
    clearAdminForm();
    renderAll();
    showToast(idx >= 0 ? "Actualizado ♡" : "Guardado ♡");
  }

  function resetLocalChanges() {
    if (!confirm("Esto borrará los cambios guardados en este navegador y volverá al contenido original de los archivos. ¿Continuar?")) return;
    localStorage.removeItem(CONTENT_KEY);
    localStorage.removeItem(SETTINGS_KEY);
    Object.keys(SETTINGS).forEach(k => { delete SETTINGS[k]; });
    Object.assign(SETTINGS, clone(DEFAULT_SETTINGS));
    CONTENT.poemas = clone(DEFAULT_CONTENT.poemas);
    CONTENT.dedicatorias = clone(DEFAULT_CONTENT.dedicatorias);
    CONTENT.recuerdos = clone(DEFAULT_CONTENT.recuerdos);
    CONTENT.historia = clone(DEFAULT_CONTENT.historia);
    CONTENT.sorpresas = clone(DEFAULT_CONTENT.sorpresas);
    POEMS = CONTENT.poemas; DEDICATIONS = CONTENT.dedicatorias; MEMORIES = CONTENT.recuerdos; TIMELINE = CONTENT.historia; SURPRISES = CONTENT.sorpresas;
    renderAll();
    showToast("Cambios locales borrados");
  }

  function renderAll() {
    applySettings();
    renderCategoryFilter();
    renderPoemsList();
    renderDedications();
    renderMemories();
    renderTimeline();
    renderSurprises();
    renderFavorites();
    renderAdmin();
  }

  function bindEvents() {
    const btnShare = $("btnShare");
    if (btnShare) btnShare.addEventListener("click", shareSite);

    const btnEnter = $("btnEnter");
    if (btnEnter) btnEnter.addEventListener("click", () => navigate("poemas"));

    const brand = $("btnHomeBrand");
    if (brand) brand.addEventListener("click", () => navigate("inicio"));

    qsa(".nav-btn[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => { const view = btn.getAttribute("data-view"); if (view) navigate(view); });
    });
    qsa("[data-goto]").forEach((el) => {
      el.addEventListener("click", () => { const view = el.getAttribute("data-goto"); if (view) navigate(view); });
    });
    const filter = $("poemFilter");
    if (filter) filter.addEventListener("change", renderPoemsList);

    document.addEventListener("click", (e) => {
      const readBtn = e.target.closest("[data-open-poem]");
      if (readBtn) { const id = readBtn.getAttribute("data-open-poem"); if (id) openPoem(id); return; }

      const surprise = e.target.closest("[data-surprise]");
      if (surprise) {
        const revealed = surprise.classList.toggle("revealed");
        surprise.setAttribute("aria-expanded", revealed ? "true" : "false");
        return;
      }

      const edit = e.target.closest("[data-admin-edit]");
      if (edit) { const idx = Number(edit.getAttribute("data-admin-edit")); const item = getAdminList()[idx]; if (item) fillAdminForm(item); return; }
      const del = e.target.closest("[data-admin-del]");
      if (del) {
        const idx = Number(del.getAttribute("data-admin-del"));
        const arr = getAdminList();
        if (idx >= 0 && arr[idx]) {
          if (!confirm("¿Eliminar este elemento?")) return;
          arr.splice(idx, 1); setAdminList(arr); schedulePush(); renderAll(); showToast("Eliminado");
        }
        return;
      }
      const openAdmin = e.target.closest("#btnOpenAdmin");
      if (openAdmin) { navigate("gestionar"); }
    });

    const back = $("btnBackPoems");
    if (back) back.addEventListener("click", () => navigate("poemas"));
    const favBtn = $("btnFavPoem");
    if (favBtn) favBtn.addEventListener("click", () => toggleFav(currentPoemId));

    // Admin
    qsa(".admin-tab[data-admin-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        adminTab = btn.getAttribute("data-admin-tab") || "inicio";
        qsa(".admin-tab[data-admin-tab]").forEach(b => { const on = b === btn; b.classList.toggle("active", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
        clearAdminForm();
        renderAdmin();
        if (adminTab !== "inicio") exportCurrentContent();
      });
    });
    const form = $("adminForm");
    if (form) form.addEventListener("submit", handleAdminSubmit);
    const cancel = $("adminCancelBtn");
    if (cancel) cancel.addEventListener("click", clearAdminForm);
    const exportBtn = $("btnExportContent");
    if (exportBtn) exportBtn.addEventListener("click", () => { exportCurrentContent(); showToast("Contenido listo para copiar"); });
    const copyBtn = $("btnCopyExport");
    if (copyBtn) copyBtn.addEventListener("click", async () => {
      const out = $("exportOutput"); if (!out) return;
      try { await navigator.clipboard.writeText(out.value); showToast("Copiado ♡"); }
      catch (_) { out.select(); document.execCommand("copy"); showToast("Copiado ♡"); }
    });
    const resetBtn = $("btnResetLocal");
    if (resetBtn) resetBtn.addEventListener("click", resetLocalChanges);

    window.addEventListener("hashchange", handleRoute);
  }

  function init() {
    bindEvents();
    renderAll();
    initSync();
    handleRoute();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

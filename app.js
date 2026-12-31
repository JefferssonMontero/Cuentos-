/**
 * Ikigai ♡ - Lógica de la página
 * - Navegación entre secciones (solo lectura)
 * - Render de poemas, dedicatorias, recuerdos, historia y sorpresas
 * - Favoritos guardados localmente en el dispositivo (no modifica el contenido)
 * - Música ambiental opcional (solo con interacción del usuario)
 */
(function () {
  "use strict";

  // ---------- Datos (cargados desde /content/*.js) ----------
  const SETTINGS = window.SITE_SETTINGS || {};
  const POEMS = Array.isArray(window.POEMS) ? window.POEMS : [];
  const DEDICATIONS = Array.isArray(window.DEDICATIONS) ? window.DEDICATIONS : [];
  const MEMORIES = Array.isArray(window.MEMORIES) ? window.MEMORIES : [];
  const TIMELINE = Array.isArray(window.TIMELINE) ? window.TIMELINE : [];
  const SURPRISES = Array.isArray(window.SURPRISES) ? window.SURPRISES : [];

  // ---------- Helpers ----------
  const $ = (id) => document.getElementById(id);
  const qs = (sel, ctx = document) => ctx.querySelector(sel);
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
    // Acepta YYYY-MM-DD o texto libre; si es ISO, lo formatea en español.
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(iso);
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (Number.isNaN(d.getTime())) return String(iso);
    try {
      return d.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
    } catch (_) {
      return String(iso);
    }
  }

  function uid() {
    return "id-" + Math.random().toString(36).slice(2, 9);
  }

  // ---------- Estado ----------
  let currentView = "inicio";
  let currentPoemId = null;
  let favorites = loadFavorites();

  const FAV_KEY = "ikigai_favorites_v1";

  function loadFavorites() {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(favorites)));
    } catch (_) {
      /* sin bloqueo: favoritos solo son una comodidad local */
    }
  }

  function isFav(id) {
    return favorites.has(id);
  }

  function toggleFav(id) {
    if (!id) return;
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    saveFavorites();
    // refrescar UI afectada
    renderPoemsList();
    renderFavorites();
    syncFavButton();
  }

  // ---------- Aplicar configuración ----------
  function applySettings() {
    const name = SETTINGS.siteName || "Ikigai ♡";
    document.title = name;
    const setText = (id, val) => { const el = $(id); if (el && typeof val === "string" && val.trim()) el.textContent = val; };
    setText("heroTitle", SETTINGS.heroTitle);
    setText("heroSubtitle", SETTINGS.heroSubtitle);
    const btnEnter = $("btnEnter");
    if (btnEnter && SETTINGS.heroButton) btnEnter.innerHTML = "<span>" + escapeHTML(SETTINGS.heroButton) + "</span>";
    setText("welcomeTitle", SETTINGS.welcomeTitle);
    setText("welcomeText", SETTINGS.welcomeText);
    setText("footerNote", SETTINGS.footerNote);
    setText("surpriseIntro", SETTINGS.surpriseIntro);

    // Marca mini
    qsa(".brand-mini, .footer-brand").forEach((el) => {
      el.innerHTML = 'Ik<span class="brand-heart" aria-hidden="true">♡</span>gai';
    });

    setupMusic();
  }

  // ---------- Compartir / Invitar ----------
  function showToast(msg) {
    const el = document.getElementById('shareToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  async function shareSite() {
    const shareData = {
      title: (window.SITE_SETTINGS && window.SITE_SETTINGS.siteName) || 'Ikigai ♡',
      text: 'Te hice un rinconcito para ti ♡',
      url: window.location.href
    };
    if (navigator.share) {
      try { await navigator.share(shareData); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Enlace copiado ♡');
      return;
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly','');
      ta.style.position = 'absolute';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); showToast('Enlace copiado ♡'); }
      catch (_) { window.prompt('Copia este enlace:', url); }
      document.body.removeChild(ta);
    }
  }
  // ---------- Música (opcional) ----------
  function setupMusic() {
    const btn = $("btnMusic");
    const audio = $("bgMusic");
    const src = (SETTINGS.musicSrc || "").trim();
    if (!btn || !audio) return;
    if (!src) {
      btn.hidden = true;
      return;
    }
    audio.src = src;
    audio.preload = "none";
    audio.loop = true;
    audio.volume = 0.6;
    btn.hidden = false;
    btn.setAttribute("aria-label", "Reproducir música");
    btn.setAttribute("title", (SETTINGS.musicTitle || "Música ambiental"));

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
        // Si el navegador bloquea la reproducción, no hacemos nada agresivo.
        btn.classList.remove("playing");
        btn.setAttribute("aria-pressed", "false");
      }
    });

    audio.addEventListener("ended", () => {
      btn.classList.remove("playing");
      btn.setAttribute("aria-pressed", "false");
    });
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
  };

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

  function navigate(viewName, options) {
    const opts = Object.assign({ pushHash: true, scroll: true }, options);
    const target = VIEW_IDS[viewName] ? viewName : "inicio";

    // La vista "poema" requiere un poema seleccionado
    if (target === "poema" && !currentPoemId) {
      return navigate("poemas", opts);
    }

    currentView = target;
    showApp();

    // activar sección
    Object.keys(VIEW_IDS).forEach((name) => {
      const el = $(VIEW_IDS[name]);
      if (!el) return;
      const active = name === target;
      el.classList.toggle("active", active);
    });

    // nav activa (la vista "poema" marca "poemas")
    const navKey = target === "poema" ? "poemas" : target;
    qsa(".nav-btn[data-view]").forEach((btn) => {
      const isActive = btn.getAttribute("data-view") === navKey;
      if (isActive) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    // hash
    if (opts.pushHash) {
      const hash = buildHash(target, currentPoemId);
      if (hash !== location.hash) {
        history.replaceState(null, "", hash);
      }
    }

    if (opts.scroll) {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }

    // render bajo demanda
    if (target === "favoritos") renderFavorites();
  }

  function buildHash(viewName, poemId) {
    if (viewName === "poema" && poemId) return "#poema/" + encodeURIComponent(poemId);
    if (viewName === "inicio") return "#inicio";
    return "#" + viewName;
  }

  function parseHash() {
    const raw = (location.hash || "").replace(/^#/, "").trim();
    if (!raw) return { view: "cover" };
    const parts = raw.split("/").map((p) => decodeURIComponent(p));
    if (parts[0] === "poema" && parts[1]) return { view: "poema", poemId: parts[1] };
    if (VIEW_IDS[parts[0]]) return { view: parts[0] };
    return { view: "cover" };
  }

  function handleRoute() {
    const route = parseHash();
    if (route.view === "cover") {
      // Si el usuario ya estaba dentro (hash vacío pero app visible) no forzamos.
      // Por defecto mostramos portada solo cuando no hay hash.
      showCover();
      return;
    }
    if (route.view === "poema") {
      const poem = POEMS.find((p) => p.id === route.poemId);
      if (poem) {
        openPoem(poem.id, { pushHash: false, scroll: false });
        return;
      }
      navigate("poemas", { pushHash: true, scroll: false });
      return;
    }
    navigate(route.view, { pushHash: false, scroll: false });
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  // ---------- Render: Poemas ----------
  function getCategories() {
    const set = new Set();
    POEMS.forEach((p) => { if (p && p.category) set.add(String(p.category)); });
    return Array.from(set);
  }

  function renderCategoryFilter() {
    const sel = $("poemFilter");
    if (!sel) return;
    const cats = getCategories();
    const current = sel.value || "all";
    sel.innerHTML = '<option value="all">Todos</option>' + cats.map((c) => (
      '<option value="' + escapeHTML(c) + '">' + escapeHTML(c) + '</option>'
    )).join("");
    // restaurar selección si aún existe
    if (cats.includes(current)) sel.value = current;
  }

  function poemPreview(text, maxLen) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (clean.length <= maxLen) return clean;
    return clean.slice(0, maxLen - 1).trimEnd() + "…";
  }

  function heartSvg(filled) {
    if (filled) {
      return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s-7.5-4.5-7.5-10.2A4.8 4.8 0 0 1 9.3 6c1.5 0 2.9.7 3.7 1.9.8-1.2 2.2-1.9 3.7-1.9a4.8 4.8 0 0 1 4.8 4.8C21.5 16.5 12 21 12 21z" fill="currentColor"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s-7.5-4.5-7.5-10.2A4.8 4.8 0 0 1 9.3 6c1.5 0 2.9.7 3.7 1.9.8-1.2 2.2-1.9 3.7-1.9a4.8 4.8 0 0 1 4.8 4.8C21.5 16.5 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  }

  function renderPoemsList() {
    const list = $("poemsList");
    const empty = $("poemsEmpty");
    const filter = $("poemFilter");
    if (!list) return;
    const cat = filter ? filter.value : "all";
    const items = POEMS.filter((p) => cat === "all" || p.category === cat);

    if (items.length === 0) {
      list.innerHTML = "";
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    list.innerHTML = items.map((p) => {
      const fav = isFav(p.id);
      const date = formatDate(p.date);
      const preview = poemPreview(p.text, 140);
      return (
        '<article class="poem-card">' +
          '<div class="poem-card-top">' +
            '<span class="poem-card-cat">' + escapeHTML(p.category || "Poema") + '</span>' +
            '<span class="fav-indicator ' + (fav ? "is-fav" : "") + '" aria-label="' + (fav ? "Marcado como favorito" : "No está en favoritos") + '" title="' + (fav ? "En favoritos" : "") + '">' +
              heartSvg(fav) +
            '</span>' +
          '</div>' +
          '<h3 class="poem-card-title">' + escapeHTML(p.title || "Sin título") + '</h3>' +
          (date ? '<p class="poem-card-date">' + escapeHTML(date) + '</p>' : '') +
          '<p class="poem-card-preview">' + escapeHTML(preview) + '</p>' +
          '<div class="poem-card-actions">' +
            '<button class="btn-read" type="button" data-open-poem="' + escapeHTML(p.id) + '">' +
              '<span>Leer</span>' +
              '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '</button>' +
          '</div>' +
        '</article>'
      );
    }).join("");
  }

  function openPoem(id, options) {
    const poem = POEMS.find((p) => p.id === id);
    if (!poem) {
      navigate("poemas");
      return;
    }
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
    if (cat) {
      cat.textContent = poem.category || "Poema";
      cat.style.display = poem.category ? "" : "none";
    }
    if (body) {
      // Renderizar como párrafos separados por líneas en blanco
      const raw = String(poem.text || "");
      const blocks = raw.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
      if (blocks.length <= 1) {
        body.innerHTML = "<p>" + escapeHTML(raw).replace(/\n/g, "<br>") + "</p>";
      } else {
        body.innerHTML = blocks.map((b) => "<p>" + escapeHTML(b).replace(/\n/g, "<br>") + "</p>").join("");
      }
    }
    syncFavButton();
  }

  function syncFavButton() {
    const btn = $("btnFavPoem");
    if (!btn) return;
    const fav = currentPoemId && isFav(currentPoemId);
    btn.classList.toggle("is-fav", !!fav);
    btn.setAttribute("aria-pressed", fav ? "true" : "false");
    const label = fav ? "Quitar de favoritos" : "Marcar como favorito";
    btn.setAttribute("aria-label", label);
    const text = btn.querySelector(".fav-btn-text");
    if (text) text.textContent = fav ? "Guardado" : "Favorito";
  }

  // ---------- Render: Dedicatorias ----------
  function renderDedications() {
    const list = $("dedicationsList");
    if (!list) return;
    if (DEDICATIONS.length === 0) {
      list.innerHTML = '<p class="empty-state">Aún no hay dedicatorias. (Agrega las tuyas en content/dedications.js)</p>';
      return;
    }
    list.innerHTML = DEDICATIONS.map((d) => (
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
    if (MEMORIES.length === 0) {
      list.innerHTML = '<p class="empty-state">Aún no hay recuerdos. (Agrega los tuyos en content/memories.js)</p>';
      return;
    }
    list.innerHTML = MEMORIES.map((m) => {
      const hasImg = m.image && String(m.image).trim();
      const media = hasImg
        ? '<img src="' + escapeHTML(m.image) + '" alt="' + escapeHTML(m.title || "Recuerdo") + '" loading="lazy" decoding="async">'
        : '<div class="memory-placeholder" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h4l1.5-2h5L16 7h4v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.2"/></svg>' +
            '<span>Foto de recuerdo</span>' +
          '</div>';
      return (
        '<article class="memory-card">' +
          '<div class="memory-media">' + media + '</div>' +
          '<div class="memory-body">' +
            (m.date ? '<p class="memory-date">' + escapeHTML(formatDate(m.date)) + '</p>' : '') +
            '<h3 class="memory-title">' + escapeHTML(m.title || "Recuerdo") + '</h3>' +
            (m.description ? '<p class="memory-desc">' + escapeHTML(m.description) + '</p>' : '') +
          '</div>' +
        '</article>'
      );
    }).join("");
  }

  // ---------- Render: Timeline ----------
  function renderTimeline() {
    const list = $("timelineList");
    if (!list) return;
    if (TIMELINE.length === 0) {
      list.innerHTML = '<p class="empty-state">Aún no hay momentos en la historia. (Agrega los tuyos en content/timeline.js)</p>';
      return;
    }
    list.innerHTML = TIMELINE.map((t) => (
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
    const favPoems = POEMS.filter((p) => isFav(p.id));

    if (favPoems.length === 0) {
      list.innerHTML = "";
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    list.innerHTML = favPoems.map((p) => {
      const date = formatDate(p.date);
      const preview = poemPreview(p.text, 120);
      return (
        '<article class="poem-card">' +
          '<div class="poem-card-top">' +
            '<span class="poem-card-cat">' + escapeHTML(p.category || "Poema") + '</span>' +
            '<span class="fav-indicator is-fav" aria-label="En favoritos">' + heartSvg(true) + '</span>' +
          '</div>' +
          '<h3 class="poem-card-title">' + escapeHTML(p.title || "Sin título") + '</h3>' +
          (date ? '<p class="poem-card-date">' + escapeHTML(date) + '</p>' : '') +
          '<p class="poem-card-preview">' + escapeHTML(preview) + '</p>' +
          '<div class="poem-card-actions">' +
            '<button class="btn-read" type="button" data-open-poem="' + escapeHTML(p.id) + '">' +
              '<span>Leer</span>' +
              '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '</button>' +
          '</div>' +
        '</article>'
      );
    }).join("");
  }

  // ---------- Render: Sorpresas ----------
  function renderSurprises() {
    const list = $("surprisesList");
    if (!list) return;
    if (SURPRISES.length === 0) {
      list.innerHTML = '<p class="empty-state">Aún no hay sorpresas. (Agrega las tuyas en content/surprises.js)</p>';
      return;
    }
    list.innerHTML = SURPRISES.map((s, i) => {
      const id = s.id || ("sur-" + i);
      return (
        '<button class="surprise-card" type="button" data-surprise="' + escapeHTML(id) + '" aria-expanded="false">' +
          '<div class="surprise-top">' +
            '<h3 class="surprise-title">' + escapeHTML(s.title || "Sorpresa") + '</h3>' +
            '<span class="surprise-badge">' +
              '<span class="surprise-badge-closed" aria-hidden="true">♡</span>' +
              '<span class="surprise-badge-open" aria-hidden="true">✦</span>' +
            '</span>' +
          '</div>' +
          '<p class="surprise-hint">Toca para abrir</p>' +
          '<div class="surprise-reveal">' + escapeHTML(s.text || "") + '</div>' +
        '</button>'
      );
    }).join("");
  }
  // ---------- Eventos ----------
  function bindEvents() {
    // Compartir / invitar
    const btnShare = document.getElementById('btnShare');
    if (btnShare) btnShare.addEventListener('click', shareSite);

    // Entrar
    const btnEnter = document.getElementById('btnEnter');
    if (btnEnter) {
      btnEnter.addEventListener("click", () => {
        navigate("poemas", { pushHash: true, scroll: true });
      });
    }

    // Marca -> inicio
    const brand = $("btnHomeBrand");
    if (brand) {
      brand.addEventListener("click", () => navigate("inicio"));
    }

    // Nav inferior
    qsa(".nav-btn[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const view = btn.getAttribute("data-view");
        if (view) navigate(view);
      });
    });

    // Tarjetas de inicio (data-goto)
    qsa("[data-goto]").forEach((el) => {
      el.addEventListener("click", () => {
        const view = el.getAttribute("data-goto");
        if (view) navigate(view);
      });
    });

    // Filtro de poemas
    const filter = $("poemFilter");
    if (filter) filter.addEventListener("change", renderPoemsList);

    // Clicks delegados (leer poema)
    document.addEventListener("click", (e) => {
      const readBtn = e.target.closest("[data-open-poem]");
      if (readBtn) {
        const id = readBtn.getAttribute("data-open-poem");
        if (id) openPoem(id);
        return;
      }

      // sorpresa
      const surprise = e.target.closest("[data-surprise]");
      if (surprise) {
        const revealed = surprise.classList.toggle("revealed");
        surprise.setAttribute("aria-expanded", revealed ? "true" : "false");
        const hint = surprise.querySelector(".surprise-hint");
        if (hint) hint.textContent = revealed ? "" : "Toca para abrir";
        return;
      }
    });

    // Volver a lista de poemas
    const back = $("btnBackPoems");
    if (back) back.addEventListener("click", () => navigate("poemas"));

    // Favorito
    const favBtn = $("btnFavPoem");
    if (favBtn) favBtn.addEventListener("click", () => toggleFav(currentPoemId));

    // Hash routing
    window.addEventListener("hashchange", handleRoute);
  }

  // ---------- Init ----------
  function init() {
    applySettings();
    renderCategoryFilter();
    renderPoemsList();
    renderDedications();
    renderMemories();
    renderTimeline();
    renderSurprises();
    renderFavorites();
    bindEvents();
    handleRoute();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

/* =========================================================
   Senja — Buku Menu
   Data  : data/produk.json
   Fitur : render katalog, filter kategori, pencarian, sort,
           modal detail, tema gelap.
   ========================================================= */
(() => {
  'use strict';

  const DATA_URL = 'data/produk.json';
  const LS_THEME = 'senja.theme';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    toko: {},
    kategori: [],
    produk: [],
    filter: { kategori: 'semua', q: '', sort: 'rekomendasi' },
    active: null,
    lastFocus: null
  };

  /* ---------- Util ---------- */
  const nf = new Intl.NumberFormat('id-ID');

  const rupiah = (n) => `Rp ${nf.format(n)}`;
  const rupiahHTML = (n) => `<small>Rp</small>${nf.format(n)}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const safeGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage penuh / diblokir */ } };

  const kategoriNama = (id) => (state.kategori.find((k) => k.id === id) || {}).nama || id;

  const debounce = (fn, wait = 160) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  };

  /* ---------- Tema ---------- */
  function setTheme(theme, persist = true) {
    document.documentElement.dataset.theme = theme;
    const btn = $('#themeToggle');
    if (btn) btn.setAttribute('aria-pressed', String(theme === 'dark'));
    if (persist) safeSet(LS_THEME, theme);
  }

  function initTheme() {
    const saved = safeGet(LS_THEME);
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(saved === 'dark' || saved === 'light' ? saved : (systemDark ? 'dark' : 'light'), false);
  }

  /* ---------- Data ---------- */
  async function loadData() {
    renderSkeleton();
    $('#errorState').hidden = true;
    try {
      const res = await fetch(DATA_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !Array.isArray(data.produk)) throw new Error('Format data tidak valid');

      state.toko = data.toko || {};
      state.kategori = data.kategori || [];
      state.produk = data.produk;

      hydrateHero();
      hydrateStats();
      renderChips();
      renderGrid();
    } catch (err) {
      showError(err);
    }
  }

  function showError(err) {
    console.error('[Senja] Gagal memuat data:', err);
    $('#grid').innerHTML = '';
    $('#grid').hidden = true;
    $('#resultInfo').textContent = '';
    $('#emptyState').hidden = true;
    $('#errorState').hidden = false;
  }

  function hydrateHero() {
    const hero = state.produk.find((p) => p.label === 'Best Seller') || state.produk[0];
    if (!hero) return;
    $('#heroImg').src = hero.gambar;
    $('#heroImg').alt = hero.nama;
    $('#heroTag').textContent = hero.label || 'Menu pilihan';
    $('#floatRating').textContent = Number(hero.rating).toFixed(1);
    $('#floatUlasan').textContent = `${nf.format(hero.ulasan)} ulasan`;
    $('#floatNama').textContent = hero.nama;
    $('#floatHarga').textContent = rupiah(hero.harga);
  }

  function hydrateStats() {
    const rata = state.produk.reduce((a, p) => a + Number(p.rating || 0), 0) / (state.produk.length || 1);
    $('#statMenu').textContent = state.produk.length;
    $('#statRating').textContent = rata.toFixed(1);
    $('#statKategori').textContent = Math.max(state.kategori.length - 1, 0);
    $('#tahun').textContent = new Date().getFullYear();
  }

  /* ---------- Filter & render ---------- */
  function getVisible() {
    const { kategori, q, sort } = state.filter;
    let list = state.produk.slice();

    if (kategori !== 'semua') list = list.filter((p) => p.kategori === kategori);

    const term = q.trim().toLowerCase();
    if (term) {
      list = list.filter((p) => {
        const hay = `${p.nama} ${p.deskripsi} ${kategoriNama(p.kategori)}`.toLowerCase();
        return hay.includes(term);
      });
    }

    switch (sort) {
      case 'termurah': list.sort((a, b) => a.harga - b.harga); break;
      case 'termahal': list.sort((a, b) => b.harga - a.harga); break;
      case 'rating': list.sort((a, b) => b.rating - a.rating); break;
      case 'nama': list.sort((a, b) => a.nama.localeCompare(b.nama, 'id')); break;
      default: break; // rekomendasi = urutan data
    }
    return list;
  }

  function renderChips() {
    $('#chips').innerHTML = state.kategori.map((k) => {
      const count = k.id === 'semua'
        ? state.produk.length
        : state.produk.filter((p) => p.kategori === k.id).length;
      const selected = state.filter.kategori === k.id;
      return `<button class="chip" type="button" role="tab" aria-selected="${selected}" data-kategori="${esc(k.id)}">
        ${esc(k.nama)}<span class="chip-count">${count}</span>
      </button>`;
    }).join('');
  }

  function cardHTML(p, i) {
    const habis = p.tersedia === false;
    const label = habis ? 'Habis' : (p.label || '');
    const delay = Math.min(i * 35, 280);

    return `
      <article class="card${habis ? ' is-habis' : ''}" style="animation-delay:${delay}ms">
        <a class="card-link" href="#" data-open="${esc(p.id)}" aria-label="Lihat detail ${esc(p.nama)}">
          <div class="card-media">
            <img src="${esc(p.gambar)}" alt="${esc(p.nama)}" width="800" height="600" loading="lazy" decoding="async"
                 onerror="this.onerror=null;this.src='img/placeholder.svg'">
            ${label ? `<span class="badge${habis ? ' badge--habis' : ''}">${esc(label)}</span>` : ''}
            <span class="card-rating">${Number(p.rating).toFixed(1)}</span>
          </div>
          <div class="card-body">
            <p class="card-kicker">${esc(kategoriNama(p.kategori))}</p>
            <h3 class="card-title">${esc(p.nama)}</h3>
            <p class="card-desc">${esc(p.deskripsi)}</p>
            <div class="card-foot">
              <div class="price">${rupiahHTML(p.harga)}</div>
            </div>
          </div>
        </a>
      </article>`;
  }

  function renderGrid() {
    const list = getVisible();
    const grid = $('#grid');
    const info = $('#resultInfo');

    grid.hidden = false;
    grid.setAttribute('aria-busy', 'false');
    grid.innerHTML = list.map(cardHTML).join('');

    $('#emptyState').hidden = list.length > 0;

    if (!list.length) {
      info.textContent = '';
      return;
    }
    const kat = state.filter.kategori === 'semua'
      ? ''
      : ` · kategori <strong>${esc(kategoriNama(state.filter.kategori))}</strong>`;
    info.innerHTML = `Menampilkan <strong>${list.length}</strong> dari ${state.produk.length} menu${kat}`;
  }

  function renderSkeleton() {
    $('#grid').hidden = false;
    $('#grid').setAttribute('aria-busy', 'true');
    $('#grid').innerHTML = Array.from({ length: 8 }).map(() => `
      <div class="skeleton" aria-hidden="true">
        <div class="sk-media"></div>
        <div class="sk-line w-40"></div>
        <div class="sk-line w-70"></div>
        <div class="sk-line w-90"></div>
        <div class="sk-line w-90"></div>
      </div>`).join('');
  }

  /* ---------- Modal detail ---------- */
  function openModal(id) {
    const p = state.produk.find((x) => x.id === id);
    if (!p) return;

    state.active = p;
    state.lastFocus = document.activeElement;

    $('#modalImg').src = p.gambar;
    $('#modalImg').alt = p.nama;
    $('#modalKategori').textContent = kategoriNama(p.kategori);
    $('#modalTitle').textContent = p.nama;
    $('#modalDesc').textContent = p.deskripsi;
    $('#modalRating').textContent = Number(p.rating).toFixed(1);
    $('#modalUlasan').textContent = `${nf.format(p.ulasan)} ulasan`;
    $('#modalTerjual').textContent = `${nf.format(p.terjual)} terjual`;
    $('#modalHarga').innerHTML = rupiahHTML(p.harga);

    const badge = $('#modalBadge');
    if (p.label) {
      badge.hidden = false;
      badge.textContent = p.label;
    } else {
      badge.hidden = true;
    }

    $('#modalDetail').innerHTML = (p.detail || []).map((d) => `<li>${esc(d)}</li>`).join('');

    const options = $('#modalOptions');
    if (p.pilihan && p.pilihan.length) {
      options.hidden = false;
      $('#optionChips').innerHTML = p.pilihan
        .map((o) => `<span class="option-chip">${esc(o)}</span>`).join('');
    } else {
      options.hidden = true;
      $('#optionChips').innerHTML = '';
    }

    $('#modal').hidden = false;
    lockBody(true);
    requestAnimationFrame(() => $('#modalClose').focus());
  }

  function closeModal() {
    if ($('#modal').hidden) return;
    $('#modal').hidden = true;
    state.active = null;
    lockBody(false);
    if (state.lastFocus && document.contains(state.lastFocus)) state.lastFocus.focus();
  }

  function lockBody(locked) {
    document.body.classList.toggle('is-locked', Boolean(locked));
  }

  /* ---------- Event ---------- */
  function bindEvents() {
    // Tema
    $('#themeToggle').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      setTheme(next);
    });

    // Header shadow
    const header = $('#siteHeader');
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Pencarian
    const search = $('#search');
    const clear = $('#searchClear');

    const applySearch = debounce((value) => {
      state.filter.q = value;
      renderGrid();
    }, 140);

    search.addEventListener('input', () => {
      clear.hidden = !search.value;
      applySearch(search.value);
    });

    clear.addEventListener('click', () => {
      search.value = '';
      clear.hidden = true;
      state.filter.q = '';
      renderGrid();
      search.focus();
    });

    // Sort
    $('#sort').addEventListener('change', (e) => {
      state.filter.sort = e.target.value;
      renderGrid();
    });

    // Kategori
    $('#chips').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-kategori]');
      if (!chip) return;
      state.filter.kategori = chip.dataset.kategori;
      $$('#chips .chip').forEach((c) => c.setAttribute('aria-selected', String(c === chip)));
      renderGrid();
    });

    // Grid: buka detail
    $('#grid').addEventListener('click', (e) => {
      const openBtn = e.target.closest('[data-open]');
      if (!openBtn) return;
      e.preventDefault();
      openModal(openBtn.dataset.open);
    });

    // Modal
    $('#modalClose').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', (e) => {
      if (e.target.closest('[data-close-modal]')) closeModal();
    });

    // Reset & error
    $('#resetFilter').addEventListener('click', () => {
      state.filter = { kategori: 'semua', q: '', sort: 'rekomendasi' };
      $('#search').value = '';
      $('#searchClear').hidden = true;
      $('#sort').value = 'rekomendasi';
      renderChips();
      renderGrid();
    });
    $('#retryBtn').addEventListener('click', () => loadData());

    // Pilih acak
    $('#surpriseBtn').addEventListener('click', () => {
      const tersedia = state.produk.filter((p) => p.tersedia !== false);
      if (!tersedia.length) return;
      const pick = tersedia[Math.floor(Math.random() * tersedia.length)];
      openModal(pick.id);
    });

    // Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#modal').hidden) closeModal();
    });
  }

  /* ---------- Start ---------- */
  function init() {
    initTheme();
    $('#tahun').textContent = new Date().getFullYear();
    bindEvents();
    loadData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

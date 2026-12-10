/* GTA VI companion – shared data loading + detail view.
   Data provided by metaforge.app (https://metaforge.app/gta-6). */

const GTA = (() => {
  const SOURCE = 'https://metaforge.app/api/gta-6/database';
  const SNAPSHOT = './data/database.json';
  const IMG_BASE = 'https://static.metaforge.app/';
  const PROXIES = [
    u => u,
    u => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
    u => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  ];

  // Top-level keys that aren't browsable entry lists
  const SKIP_KEYS = new Set(['game', 'gallery', 'wallpapers']);

  const LABELS = {
    radio: 'Radio Stations', weapon_mods: 'Weapon Mods', weaponmods: 'Weapon Mods',
  };
  // MetaForge pages we know exist, for the "View on MetaForge" link
  const MF_PAGES = new Set(['characters','regions','places','wildlife','brands','radio','vehicles','weapons','activities','gameplay','achievements']);

  let _db = null;

  async function tryJson(url, opts) {
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('bad shape');
    return data;
  }

  async function load() {
    if (_db) return _db;
    // 1) snapshot committed by the GitHub Action (fast, no CORS issues)
    try { _db = await tryJson(SNAPSHOT, { cache: 'no-cache' }); return _db; } catch (e) {}
    // 2) live API, direct then via CORS proxies
    for (const p of PROXIES) {
      try { _db = await tryJson(p(SOURCE), { headers: { Accept: 'application/json' } }); return _db; } catch (e) {}
    }
    throw new Error('Could not load GTA VI data from MetaForge.');
  }

  function categories(db) {
    return Object.keys(db).filter(k =>
      !SKIP_KEYS.has(k) && Array.isArray(db[k]) && db[k].length &&
      typeof db[k][0] === 'object' && db[k][0] && 'name' in db[k][0]);
  }

  function label(key) {
    if (LABELS[key]) return LABELS[key];
    return key.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  function img(path) {
    if (!path || typeof path !== 'string') return '';
    if (/^https?:\/\//.test(path)) return path;
    return IMG_BASE + path.replace(/^\/+/, '');
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  function nice(key) {
    return String(key).replace(/_/g, ' ').replace(/\bkmh\b/, 'km/h').replace(/\bs$/, '(s)')
      .replace(/\b0 60\b/, '0–60').replace(/\b60 0\b/, '60–0').replace(/^\w/, c => c.toUpperCase());
  }

  function money(n) {
    if (n == null || n === '') return '—';
    const v = Number(n);
    return isNaN(v) ? String(n) : '$' + v.toLocaleString('en-US');
  }

  function isImagePath(s) { return typeof s === 'string' && /\.(webp|png|jpe?g|gif|avif)(\?|$)/i.test(s); }

  // slug -> {cat, entry} index for cross-links
  let _index = null;
  function index(db) {
    if (_index) return _index;
    _index = new Map();
    for (const c of categories(db)) for (const e of db[c]) if (e.slug && !_index.has(e.slug)) _index.set(e.slug, { cat: c, entry: e });
    return _index;
  }

  function firstImage(e) {
    return e.icon || e.image || e.portrait || e.banner || e.thumb ||
      (Array.isArray(e.gallery) && e.gallery.find(isImagePath)) || '';
  }

  function heroImage(e) {
    return e.portrait || e.banner || e.image ||
      (Array.isArray(e.gallery) && e.gallery.find(isImagePath)) || e.icon || '';
  }

  // ---------- generic detail renderer ----------
  const HIDE = new Set(['slug','name','tab','description','tagline','icon','portrait','banner','image','thumb','heading','gallery','quote']);

  function renderValue(v) {
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (v && typeof v === 'object' && 'name' in v) return chip(v);
    return esc(v);
  }

  function chip(ref) {
    return `<button class="link-chip" data-slug="${esc(ref.slug || '')}">${esc(ref.name)}</button>`;
  }

  function renderStats(obj) {
    const nums = Object.entries(obj).filter(([, v]) => typeof v === 'number');
    if (!nums.length) return '';
    const max = Math.max(10, ...nums.map(([, v]) => v));
    return nums.map(([k, v]) => `<div class="stat"><span>${esc(nice(k))}</span>
      <div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, v / max * 100)}%"></div></div>
      <span class="stat-val">${esc(v)}</span></div>`).join('');
  }

  function renderDetail(e, cat, db) {
    const hero = heroImage(e);
    let h = '';
    if (hero) h += `<img class="modal-hero" src="${esc(img(hero))}" alt="" onerror="this.remove()">`;
    h += `<div class="modal-body">`;
    h += `<div><h2>${esc(e.name)}</h2>`;
    const subs = [e.subcategory, e.role, e.manufacturer && e.manufacturer !== e.subcategory ? e.manufacturer : null].filter(Boolean);
    if (subs.length) h += `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${subs.map((s,i)=>`<span class="tag ${i===1?'gold':i===2?'teal':''}">${esc(s)}</span>`).join('')}</div>`;
    h += `</div>`;
    if (e.heading) h += `<div class="tagline">${esc(e.heading)}</div>`;
    if (e.tagline) h += `<div class="tagline">${esc(e.tagline)}</div>`;
    if (e.quote) h += `<div class="tagline">“${esc(typeof e.quote === 'object' ? (e.quote.text || JSON.stringify(e.quote)) : e.quote)}”</div>`;
    if (e.description) h += `<div class="desc">${esc(e.description)}</div>`;

    const scalars = [], blocks = [];
    for (const [k, v] of Object.entries(e)) {
      if (HIDE.has(k) || v == null || v === '') continue;
      if (Array.isArray(v) && !v.length) continue;
      if (typeof v !== 'object' || (!Array.isArray(v) && 'name' in v && Object.keys(v).length <= 3)) {
        const isPrice = /price|cost|value|payout|reward_cash/.test(k) && typeof v === 'number';
        scalars.push(`<dt>${esc(nice(k))}</dt><dd>${isPrice ? money(v) : renderValue(v)}</dd>`);
      } else if (Array.isArray(v)) {
        if (v.every(x => x && typeof x === 'object' && 'name' in x && Object.keys(x).length <= 3)) {
          blocks.push(sec(nice(k), `<div class="link-chips">${v.map(chip).join('')}</div>`));
        } else if (v.every(x => typeof x !== 'object')) {
          if (v.every(isImagePath)) blocks.push(sec(nice(k), gallery(v)));
          else blocks.push(sec(nice(k), `<div class="link-chips">${v.map(x => `<span class="link-chip" style="cursor:default">${esc(x)}</span>`).join('')}</div>`));
        } else {
          blocks.push(sec(nice(k), table(v)));
        }
      } else {
        const allNum = Object.values(v).every(x => typeof x === 'number');
        if (k === 'stats' || (allNum && Object.keys(v).length >= 3 && Object.values(v).every(x => x <= 10))) blocks.push(sec(nice(k), renderStats(v)));
        else blocks.push(sec(nice(k), `<dl class="kv">${Object.entries(v).filter(([,x]) => x != null && x !== '').map(([a, b]) =>
          `<dt>${esc(nice(a))}</dt><dd>${typeof b === 'object' ? esc(Array.isArray(b) ? b.map(x => x?.name ?? x).join(', ') : (b.name ?? JSON.stringify(b))) : renderValue(b)}</dd>`).join('')}</dl>`));
      }
    }
    if (scalars.length) h += sec('Details', `<dl class="kv">${scalars.join('')}</dl>`);
    h += blocks.join('');
    if (Array.isArray(e.gallery) && e.gallery.length) {
      const pics = e.gallery.map(g => typeof g === 'string' ? g : (g && (g.src || g.image || g.url))).filter(Boolean);
      if (pics.length) h += sec(`Gallery (${pics.length})`, gallery(pics));
    }
    const page = MF_PAGES.has(cat) ? `database/${cat}` : 'database';
    const mfCat = cat === 'achievements' ? 'database/achievements' : page;
    h += `<a class="mf-link" href="https://metaforge.app/gta-6/${mfCat}" target="_blank" rel="noopener">View on MetaForge ›</a>`;
    h += `</div>`;
    return h;
  }

  function sec(title, body) { return body ? `<div><div class="section-title">${esc(title)}</div>${body}</div>` : ''; }
  function gallery(paths) { return `<div class="gallery">${paths.map(p => `<img loading="lazy" src="${esc(img(p))}" alt="" onerror="this.remove()">`).join('')}</div>`; }
  function table(rows) {
    const cols = [...new Set(rows.flatMap(r => r && typeof r === 'object' ? Object.keys(r) : []))]
      .filter(c => !['slug','icon','image','tab'].includes(c)).slice(0, 5);
    return `<table class="sub-table"><tr>${cols.map(c => `<th>${esc(nice(c))}</th>`).join('')}</tr>${rows.map(r =>
      `<tr>${cols.map(c => { const v = r?.[c]; return `<td>${v == null ? '' : typeof v === 'object' ? esc(v.name ?? (Array.isArray(v) ? v.map(x => x?.name ?? x).join(', ') : '')) : esc(v)}</td>`; }).join('')}</tr>`).join('')}</table>`;
  }

  // ---------- modal plumbing ----------
  function ensureModal() {
    if (document.getElementById('modal-bg')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div class="modal-bg" id="modal-bg"><div class="modal" id="modal"><button class="modal-close" id="modal-close" aria-label="Close">✕</button><div id="modal-content"></div></div></div>
      <div class="lightbox" id="lightbox"><img alt=""></div>`);
    const bg = document.getElementById('modal-bg');
    bg.addEventListener('click', ev => { if (ev.target === bg) closeModal(); });
    document.getElementById('modal-close').onclick = closeModal;
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { closeLightbox(); closeModal(); } });
    const lb = document.getElementById('lightbox');
    lb.onclick = closeLightbox;
    document.getElementById('modal-content').addEventListener('click', ev => {
      const c = ev.target.closest('.link-chip[data-slug]');
      if (c && c.dataset.slug && _db) {
        const hit = index(_db).get(c.dataset.slug);
        if (hit) openDetail(hit.entry, hit.cat);
      }
      if (ev.target.matches('.gallery img')) { lb.querySelector('img').src = ev.target.src; lb.classList.add('open'); }
    });
  }
  function closeLightbox() { document.getElementById('lightbox')?.classList.remove('open'); }
  function closeModal() { document.getElementById('modal-bg')?.classList.remove('open'); document.body.style.overflow = ''; }

  function openDetail(entry, cat, renderer) {
    ensureModal();
    document.getElementById('modal-content').innerHTML = (renderer || renderDetail)(entry, cat, _db);
    document.getElementById('modal').scrollTop = 0;
    document.getElementById('modal-bg').classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  // ---------- localStorage checklist ----------
  function store(key) {
    const k = 'gta6.' + key;
    let set;
    try { set = new Set(JSON.parse(localStorage.getItem(k) || '[]')); } catch (e) { set = new Set(); }
    const save = () => { try { localStorage.setItem(k, JSON.stringify([...set])); } catch (e) {} };
    return {
      has: s => set.has(s),
      toggle: s => { set.has(s) ? set.delete(s) : set.add(s); save(); return set.has(s); },
      get size() { return set.size; },
      all: () => [...set],
    };
  }

  return { load, categories, label, img, esc, money, nice, firstImage, heroImage, renderDetail, renderStats, openDetail, store, index };
})();

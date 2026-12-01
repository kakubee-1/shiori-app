'use strict';
/* =========================================================
   共通ユーティリティ・保存・自動取得（写真/位置/解説）・時刻計算
   ========================================================= */

/* ---------- 文字まわり ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// {漢字|かな} → ふりがな
const ruby = (s) => esc(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>').replace(/\n/g, '<br>');
const plain = (s) => String(s ?? '').replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1');
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const clone = (o) => JSON.parse(JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ---------- 日付・時刻 ---------- */
const WD = '日月火水木金土';
function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return new Date();
  return new Date(+m[1], +m[2] - 1, +m[3]);
}
function isoDate(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function dayDate(trip, i) { const d = parseDate(trip.startDate); d.setDate(d.getDate() + i); return d; }
function fmtDay(d) { return `${d.getMonth() + 1}月${d.getDate()}日（${WD[d.getDay()]}）`; }
function fmtYear(d, era) {
  if (era === 'wareki') {
    try { return new Intl.DateTimeFormat('ja-JP-u-ca-japanese', { era: 'long', year: 'numeric' }).format(d); } catch (e) { /* fallthrough */ }
  }
  return `${d.getFullYear()}年`;
}
function fmtRange(trip) {
  const s = dayDate(trip, 0), n = trip.days.length;
  let r = fmtYear(s, trip.era) + fmtDay(s);
  if (n > 1) {
    const e = dayDate(trip, n - 1);
    r += '〜' + (e.getMonth() !== s.getMonth() ? `${e.getMonth() + 1}月` : '') + `${e.getDate()}日（${WD[e.getDay()]}）`;
  }
  return r;
}
const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const toHHMM = (min) => { min = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`; };
const showTime = (t) => (t ? t.replace(/^0(\d):/, '$1:') : '');
function seasonOf(d) { const m = d.getMonth() + 1; return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'; }

/* ---------- 距離・移動時間 ---------- */
function distKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const hasGeo = (it) => it && typeof it.lat === 'number' && typeof it.lng === 'number';
// a から b への移動時間（分）。位置が分からなければ null
function travelMin(a, b) {
  const mv = MOVES[a.move || ''];
  if (!a.move || !mv) return 0;
  if (!hasGeo(a) || !hasGeo(b)) return null;
  const km = distKm(a, b) * mv.road;
  return Math.max(5, Math.round(mv.base + (km / mv.speed) * 60));
}
// 時刻を自動計算：前の予定の時刻＋滞在＋移動。🔒の予定は時刻を固定
function autoSchedule(day) {
  const items = day.items;
  if (!items.length) return;
  if (!items[0].time) items[0].time = '09:00';
  for (let i = 1; i < items.length; i++) {
    const p = items[i - 1], c = items[i];
    if (c.lock && c.time) continue;
    const base = toMin(p.time);
    if (base == null) continue;
    let tm = travelMin(p, c);
    if (tm == null) tm = 20;
    c.time = toHHMM(Math.ceil((base + (+p.stay || 0) + tm) / 5) * 5);
  }
}

/* ---------- 保存（IndexedDB：写真が多くても大丈夫） ---------- */
const Store = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('shiori-app', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('trips', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = (mode, fn) => open().then((db) => new Promise((res, rej) => {
    const t = db.transaction('trips', mode);
    const req = fn(t.objectStore('trips'));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
  return {
    all: () => tx('readonly', (s) => s.getAll()),
    get: (id) => tx('readonly', (s) => s.get(id)),
    put: (trip) => tx('readwrite', (s) => s.put(trip)),
    del: (id) => tx('readwrite', (s) => s.delete(id)),
  };
})();

/* ---------- 自動取得：Wikipedia / Wikimedia Commons / OpenStreetMap / 国土地理院 ---------- */
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

// 検索用の名前に整える（「〜着」「（…）」などを取る）
function searchName(it) {
  if (it.query && it.query.trim()) return it.query.trim();
  let s = plain(it.title).replace(/[（(][^）)]*[）)]/g, ' ');
  s = s.split(/[〜～]/)[0];
  s = s.replace(/[　\s]*(着|発|出発|到着|集合|解散|散策|見学)$/, '');
  s = s.replace(/^(.*?)[　\s]+(昼食|夕食|朝食)$/, '$1');
  return s.replace(/[　\s]+/g, ' ').trim();
}
function isLookupTarget(it) {
  const n = searchName(it);
  return n && !GENERIC_TITLES.test(n) && !['start', 'goal'].includes(it.kind) || (it.query && it.query.trim());
}

function tidyExtract(t) {
  if (!t) return '';
  let s = t.replace(/\n+/g, ' ').trim();
  // 最初の（読み・英語表記など）を省く
  s = s.replace(/（[^）]{0,80}）/, '').replace(/\([^)]{0,80}\)/, '');
  const parts = s.split('。').filter(Boolean);
  let out = '';
  for (const p of parts) {
    if ((out + p).length > 150 && out) break;
    out += p + '。';
  }
  return out;
}

async function wikiSearch(name) {
  const u = 'https://ja.wikipedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: name, gsrlimit: '5',
    prop: 'coordinates|pageimages|extracts|info', inprop: 'url', piprop: 'thumbnail|name', pithumbsize: '900',
    exintro: '1', explaintext: '1', exlimit: '5', colimit: '5',
  });
  const j = await getJSON(u);
  const pages = Object.values((j.query && j.query.pages) || {});
  if (!pages.length) return [];
  const norm = (s) => s.replace(/[\s　]|[（(].*?[）)]/g, '');
  const n = norm(name);
  const score = (p) => {
    const t = norm(p.title);
    return (p.coordinates ? 2 : 0) + (t === n ? 6 : t.includes(n) || n.includes(t) ? 3 : 0) - (p.index || 0) * 0.3;
  };
  return pages.map((p) => ({
    title: p.title, url: p.fullurl, score: score(p),
    lat: p.coordinates ? p.coordinates[0].lat : null, lng: p.coordinates ? p.coordinates[0].lon : null,
    desc: tidyExtract(p.extract),
    // 位置図・地図・ロゴ（.svg）は写真として使わない
    photo: p.thumbnail && !/map|location|locator|logo|\.svg|地図|位置/i.test(p.pageimage || '') ? { url: p.thumbnail.source, credit: 'Wikipedia「' + p.title + '」より', link: p.pageimage ? 'https://ja.wikipedia.org/wiki/File:' + encodeURIComponent(p.pageimage) : p.fullurl } : null,
  })).sort((a, b) => b.score - a.score);
}

// Nominatim は1秒1回まで（利用規約）
let lastNominatim = 0;
async function nominatim(q) {
  const wait = 1100 - (Date.now() - lastNominatim);
  if (wait > 0) await sleep(wait);
  lastNominatim = Date.now();
  const u = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q, format: 'jsonv2', limit: '1', 'accept-language': 'ja' });
  const j = await getJSON(u);
  if (!j.length) return null;
  return { lat: +j[0].lat, lng: +j[0].lon, title: j[0].name || j[0].display_name, src: 'OpenStreetMap' };
}
async function gsiSearch(q) {
  const j = await getJSON('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(q));
  if (!j.length) return null;
  const [lng, lat] = j[0].geometry.coordinates;
  return { lat, lng, title: j[0].properties.title, src: '国土地理院' };
}

// 旅行エリアの中心（候補の取り違えを防ぐ）
async function areaCenter(trip) {
  if (!trip.area) return null;
  if (trip.areaGeo && trip.areaGeo.q === trip.area) return trip.areaGeo;
  let g = null;
  try {
    const w = await wikiSearch(trip.area);
    const hit = w.find((x) => x.lat != null);
    if (hit) g = { lat: hit.lat, lng: hit.lng };
  } catch (e) { /* ignore */ }
  if (!g) { try { g = await nominatim(trip.area); } catch (e) { /* ignore */ } }
  if (g) trip.areaGeo = { q: trip.area, lat: g.lat, lng: g.lng };
  return trip.areaGeo || null;
}

// 1件の予定について：位置・解説・写真を探す
async function lookupPlace(name, trip) {
  const center = await areaCenter(trip);
  const near = (g) => !center || g.lat == null || distKm(center, g) < 120;
  const res = { lat: null, lng: null, geoSrc: '', desc: '', descSrc: '', photo: null };
  try {
    const list = await wikiSearch(name);
    const good = list.find((x) => x.score >= 3 && near(x)) || list.find((x) => x.lat != null && near(x) && x.score >= 2);
    if (good) {
      if (good.lat != null) Object.assign(res, { lat: good.lat, lng: good.lng, geoSrc: 'Wikipedia' });
      res.desc = good.desc; res.descSrc = good.url; res.photo = good.photo;
    }
  } catch (e) { console.warn('wiki', e); }
  if (res.lat == null) {
    const tries = [name, trip.area ? trip.area + ' ' + name : null].filter(Boolean);
    for (const q of tries) {
      try {
        const g = await nominatim(q);
        if (g && near(g)) { Object.assign(res, { lat: g.lat, lng: g.lng, geoSrc: g.src }); break; }
      } catch (e) { console.warn('osm', e); }
    }
  }
  if (res.lat == null) {
    try { const g = await gsiSearch(name); if (g && near(g)) Object.assign(res, { lat: g.lat, lng: g.lng, geoSrc: g.src }); } catch (e) { /* ignore */ }
  }
  if (!res.photo) {
    try { const c = await commonsPhotos(name, 1); if (c[0]) res.photo = c[0]; } catch (e) { /* ignore */ }
  }
  return res;
}

// 写真の候補（Wikimedia Commons）
async function commonsPhotos(q, limit = 12) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: q + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: String(limit),
    prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '900', iiextmetadatafilter: 'Artist|LicenseShortName',
  });
  const j = await getJSON(u);
  const pages = Object.values((j.query && j.query.pages) || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  return pages.filter((p) => p.imageinfo && p.imageinfo[0].thumburl).map((p) => {
    const ii = p.imageinfo[0], md = ii.extmetadata || {};
    const artist = stripHtml(md.Artist && md.Artist.value).slice(0, 60);
    const lic = md.LicenseShortName ? md.LicenseShortName.value : '';
    return { url: ii.thumburl, link: ii.descriptionurl, credit: [artist, lic].filter(Boolean).join(' / ') + '（Wikimedia Commons）' };
  });
}

// アップロード画像を縮小して保存用の dataURL に
function resizeImage(file, max = 1400) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = rej;
    fr.onload = () => {
      const img = new Image();
      img.onerror = rej;
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.82));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/* ---------- 持ち物リスト生成 ---------- */
function generatePacking({ audience = 'adult', nights = 1, season = 'spring', tags = [] }) {
  const out = [], seen = new Set();
  const add = (cat, text) => {
    text = text.replace('{n}', nights);
    if (seen.has(text)) return;
    seen.add(text);
    out.push({ id: uid(), cat, text, done: false });
  };
  const skip = new Set(nights > 0 ? [] : PACKING.overnightOnly);
  const kids = audience === 'kids';
  for (const [cat, list] of Object.entries(kids ? PACKING.kidsBase : PACKING.base)) list.forEach((t) => !skip.has(t) && add(cat, t));
  for (const [cat, list] of Object.entries(PACKING.audience[audience] || {})) list.forEach((t) => add(cat, t));
  (PACKING.season[season] || []).forEach((t) => add(kids ? 'きせつの もの' : '季節もの', t));
  tags.forEach((k) => PACKING.tags[k] && PACKING.tags[k].items.forEach((t) => add(PACKING.tags[k].label.replace(/^\S+\s/, ''), t)));
  out.forEach((p) => { p.auto = true; });
  return out;
}

/* ---------- 新しい旅 ---------- */
function newItem(o = {}) {
  return Object.assign({ id: uid(), time: '', kind: 'spot', title: '', note: '', stay: 60, move: '', moveNote: '', lock: false, hl: false, query: '', lat: null, lng: null, geoSrc: '', desc: '', photo: null }, o);
}
function newTrip() {
  const d = new Date(); d.setDate(d.getDate() + 14);
  return {
    id: uid(), title: '', subtitle: '', area: '', startDate: isoDate(d), era: 'seireki',
    audience: 'family', theme: 'modern', message: '', members: '', rules: DEFAULT_RULES.join('\n'), notes: '',
    days: [{ items: [newItem({ time: '08:00', kind: 'start', title: '自宅 出発', stay: 0, lock: true, move: 'car' })] }],
    gourmet: [], packing: [], packOpts: { tags: [] }, checks: {},
    createdAt: Date.now(), updatedAt: Date.now(),
  };
}
const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
const themeLocked = (th) => !CONFIG.unlockAll && th.tier === 'pro';

/* ---------- Google Fonts を必要な分だけ読み込む ---------- */
const loadedFonts = new Set();
function fontFamily(spec) { return spec.split(':')[0]; }
function loadFont(spec, text) {
  const key = spec + (text ? '|' + text : '');
  if (loadedFonts.has(key) || loadedFonts.has(spec)) return;
  loadedFonts.add(key);
  const [fam, axis] = spec.split(':');
  let href = 'https://fonts.googleapis.com/css2?family=' + fam.replace(/ /g, '+') + (axis ? ':' + axis : '') + '&display=swap';
  if (text) href += '&text=' + encodeURIComponent(text);
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href;
  document.head.appendChild(l);
}
function loadThemeFonts(th) { th.fonts.forEach((f) => loadFont(f)); }

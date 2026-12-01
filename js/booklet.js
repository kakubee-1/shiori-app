'use strict';
/* =========================================================
   しおり本体の描画（表紙・行程表・見どころ・地図・グルメ・持ち物・おまけ・裏表紙）
   ========================================================= */

const SPOT_KINDS = ['spot', 'play', 'shop', 'onsen', 'hotel', 'event', 'meal'];

// 地図に出る予定に通し番号をつける
function numberStops(trip) {
  const map = {};
  trip.days.forEach((d) => { let n = 0; d.items.forEach((it) => { if (hasGeo(it)) map[it.id] = ++n; }); });
  return map;
}
function allPhotos(trip) {
  const out = [];
  trip.days.forEach((d) => d.items.forEach((it) => it.photo && out.push({ ...it.photo, name: plain(it.title) })));
  (trip.gourmet || []).forEach((g) => g.photo && out.push({ ...g.photo, name: g.name }));
  return out;
}
function placeholders(trip) {
  const out = [];
  trip.days.forEach((d) => d.items.forEach((it) => {
    if (SPOT_KINDS.includes(it.kind) && it.title && !GENERIC_TITLES.test(searchName(it))) out.push({ name: plain(it.title), icon: KINDS[it.kind].icon });
  }));
  return out;
}
const sec = (text, extra = '') => `<h2 class="sec-title"${extra}><span>${esc(text)}</span></h2>`;
const chk = (trip, key) => `<span class="chk${trip.checks && trip.checks[key] ? ' on' : ''}" data-chk="${esc(key)}" role="checkbox" aria-checked="${!!(trip.checks && trip.checks[key])}"></span>`;
const img = (p, cls = '') => `<img class="${cls}" src="${esc(p.url)}" alt="${esc(p.name || '')}" decoding="async" referrerpolicy="no-referrer">`;

function renderBooklet(trip, opts = {}) {
  const th = themeById(trip.theme);
  const au = AUDIENCES[trip.audience] || AUDIENCES.adult;
  const W = au.words;
  const nums = numberStops(trip);
  const v = th.vars;
  const style = `--paper:${v.paper};--ink:${v.ink};--accent:${v.accent};--accent2:${v.accent2};--soft:${v.soft};` +
    `--fh:'${fontFamily(th.fonts[0])}';--fb:'${fontFamily(th.fonts[1])}';--scale:${au.scale}`;
  const pages = [];
  const wrap = (ps) => `<div class="booklet aud-${esc(trip.audience)}" data-theme="${th.id}" data-head="${th.head}" data-cover="${th.cover}" style="${style}">` +
    ps.map((p, i) => p.replace('<!--no-->', i ? `<div class="page-no">${i}</div>` : '').replace(/<\/section>\s*$/, decoHTML(th, i, p.includes('page-cover')) + '</section>')).join('') + '</div>';
  if (opts.only === 'packing') return wrap([packingPage(trip, W)]);

  pages.push(coverPage(trip, th, au));
  trip.days.forEach((d, i) => pages.push(dayPage(trip, d, i, W, nums, i === 0)));
  const spots = spotsPage(trip, W, nums);
  if (spots) pages.push(spots);
  pages.push(mapPage(trip, W, opts));
  if ((trip.gourmet || []).some((g) => g.name)) pages.push(foodPage(trip, W));
  if ((trip.packing || []).length) pages.push(packingPage(trip, W));
  pages.push(extraPage(trip, au));
  pages.push(backPage(trip, au));
  return wrap(pages);
}

/* ---------- 飾り（テーマのイラスト・ステッカー） ----------
   ページの四すみの余白に、テーマの絵文字イラストを貼る。表紙は多めに。 */
function decoHTML(th, i, cover) {
  const d = th.deco;
  if (!d || !d.length) return '';
  const spots = cover ? ['tl', 'tr', 'ml', 'mr', 'bl', 'br'] : (i % 2 ? ['tl', 'br'] : ['tr', 'bl']);
  const s = spots.map((pos, k) => `<span class="dc dc-${pos}" style="--r:${((i * 7 + k * 11) % 5) * 6 - 12}deg">${d[(i * 2 + k) % d.length]}</span>`).join('');
  return `<div class="deco" aria-hidden="true">${s}</div>`;
}
// 縦書きで数字が横に寝ないように：2けたまでは縦中横、3けた以上は全角にする
const toZenkaku = (s) => s.replace(/[0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xFEE0));
function tateNum(html) {
  return String(html).replace(/(<[^>]*>)|(\d+)/g, (m, tag, d) => tag || (d.length <= 2 ? `<span class="tcy">${d}</span>` : toZenkaku(d)));
}

/* ---------- 表紙 ---------- */
function coverPage(trip, th, au) {
  const counts = { hero: 4, collage: 9, polaroid: 4, grid: 9, tilt: 4, film: 5, circle: 3, tategaki: 3, school: 6 };
  const n = counts[th.cover] || 6;
  const photos = allPhotos(trip);
  const ph = placeholders(trip);
  const cells = [];
  for (let i = 0; i < n; i++) {
    const p = photos[i];
    if (p) cells.push(`<figure class="cv-ph">${img(p)}<figcaption>${esc(p.name)}</figcaption></figure>`);
    else {
      const q = ph[i] || { name: '', icon: ['✈️', '🗺️', '📷', '🎒', '🌸', '🚃', '⛴️', '🍙', '⭐'][i % 9] };
      cells.push(`<figure class="cv-ph empty"><span>${q.icon}</span><figcaption>${esc(q.name)}</figcaption></figure>`);
    }
  }
  const tate = th.cover === 'tategaki' ? tateNum : (s) => s;
  const title = tate(ruby(trip.title || '旅のしおり'));
  const tag = tate(esc(trip.subtitle || th.tagline || ''));
  const kidsName = trip.audience === 'kids' || trip.audience === 'family';
  return `<section class="page page-cover">
    <div class="cv-head">
      ${tag ? `<p class="cv-tag">${tag}</p>` : ''}
      <h1 class="cv-title">${title}</h1>
      <p class="cv-date">${tate(esc(fmtRange(trip)))}</p>
    </div>
    <div class="cv-photos cv-${th.cover}">${cells.join('')}</div>
    ${th.cover === 'school' ? `<div class="cv-name">${kidsName ? '<span>　　年　　組</span>' : ''}<span>${kidsName ? 'なまえ' : '名前'}</span><i></i></div>` : ''}
    ${trip.message ? `<p class="cv-msg">${ruby(trip.message)}</p>` : ''}
    <div class="cv-foot">${trip.area ? `<span>📍 ${esc(trip.area)}</span>` : ''}<span>${esc(au.icon)} ${esc(au.label)}</span></div>
  </section>`;
}

/* ---------- 行程表（1日1ページ） ---------- */
function dayPage(trip, day, di, W, nums, first) {
  const color = DAY_COLORS[di % DAY_COLORS.length];
  const rows = [];
  day.items.forEach((it, ii) => {
    const k = KINDS[it.kind] || KINDS.spot;
    const no = nums[it.id];
    rows.push(`<li class="tl-item kind-${it.kind}${it.hl ? ' hl' : ''}" data-id="${it.id}" data-day="${di}">
      <div class="tl-time">${esc(showTime(it.time))}</div>
      <div class="tl-dot">${k.icon}</div>
      <div class="tl-body">
        <div class="tl-title">${ruby(it.title || '（予定）')}${no ? `<span class="mapno" style="--dc:${color}">${no}</span>` : ''}</div>
        ${it.note ? `<div class="tl-note">${ruby(it.note)}</div>` : ''}
      </div>
      ${trip.audience === 'kids' || trip.audience === 'family' ? chk(trip, 'tl-' + it.id) : ''}
    </li>`);
    const next = day.items[ii + 1];
    if (next && (it.move || it.moveNote)) {
      const mv = MOVES[it.move] || MOVES[''];
      const tm = it.move ? travelMin(it, next) : null;
      const label = it.moveNote ? ruby(it.moveNote) : (mv.label ? `${esc(mv.label)}で移動` : '');
      rows.push(`<li class="tl-move" style="--mc:${mv.color}"><span class="mv-arrow"></span><span class="mv-text">${mv.icon} ${label}${tm ? `<small>約${tm}分</small>` : ''}</span></li>`);
    } else if (next) {
      rows.push('<li class="tl-move plain"><span class="mv-arrow"></span></li>');
    }
  });
  return `<section class="page page-day">
    ${first ? sec(W.itinerary) : ''}
    <div class="day-head" style="--dc:${color}"><span class="day-badge">${di + 1}日目</span><span class="day-date">${esc(fmtDay(dayDate(trip, di)))}</span></div>
    <ol class="timeline">${rows.join('')}</ol>
    <!--no-->
  </section>`;
}

/* ---------- 見どころ ---------- */
function spotsPage(trip, W, nums) {
  const cards = [];
  trip.days.forEach((d, di) => d.items.forEach((it) => {
    if (!SPOT_KINDS.includes(it.kind) || !(it.photo || it.desc)) return;
    const no = nums[it.id];
    const color = DAY_COLORS[di % DAY_COLORS.length];
    cards.push(`<article class="spot-card">
      ${it.photo ? `<div class="sp-photo">${img({ ...it.photo, name: plain(it.title) })}</div>` : ''}
      <div class="sp-body">
        <h3>${no ? `<span class="mapno" style="--dc:${color}">${no}</span>` : ''}${ruby(it.title)}</h3>
        ${it.desc ? `<p>${ruby(it.desc)}</p>` : ''}
        ${trip.audience === 'kids' ? `<div class="sp-kids">${chk(trip, 'sp-' + it.id)}<span>いった！みつけた！</span><span class="stamp-box">スタンプ</span></div>` : ''}
      </div>
    </article>`);
  }));
  if (!cards.length) return '';
  return `<section class="page page-spots">${sec(W.spots)}<div class="spot-grid">${cards.join('')}</div><!--no--></section>`;
}

/* ---------- 地図 ---------- */
function gmapsDayUrl(day) {
  const pts = day.items.filter(hasGeo).map((it) => `${it.lat},${it.lng}`);
  if (pts.length < 2) return '';
  const wp = pts.slice(1, -1).slice(0, 8);
  return 'https://www.google.com/maps/dir/?api=1&origin=' + pts[0] + '&destination=' + pts[pts.length - 1] + (wp.length ? '&waypoints=' + encodeURIComponent(wp.join('|')) : '');
}
function mapPage(trip, W) {
  const usedMoves = new Set();
  const lists = trip.days.map((d, di) => {
    const color = DAY_COLORS[di % DAY_COLORS.length];
    let n = 0;
    const li = d.items.filter(hasGeo).map((it) => `<li><span class="mapno" style="--dc:${color}">${++n}</span>${ruby(it.title)}</li>`).join('');
    d.items.forEach((it) => it.move && usedMoves.add(it.move));
    const url = gmapsDayUrl(d);
    return li ? `<div class="map-day"><div class="map-day-h" style="--dc:${color}">${di + 1}日目</div><ol>${li}</ol>${url ? `<a class="gmaps no-print" href="${esc(url)}" target="_blank" rel="noopener">🧭 Googleマップでルートを開く</a>` : ''}</div>` : '';
  }).join('');
  const legend = [...usedMoves].map((m) => `<span class="lg"><i style="background:${MOVES[m].color}"></i>${MOVES[m].icon}${MOVES[m].label}</span>`).join('');
  return `<section class="page page-map">${sec(W.map)}
    <div class="map-box" data-map="1"></div>
    ${legend ? `<div class="map-legend">${legend}</div>` : ''}
    <div class="map-lists">${lists || '<p class="muted">行程の場所が見つかると、ここに地図とルートが表示されます。</p>'}</div>
    <!--no-->
  </section>`;
}

/* ---------- グルメ ---------- */
function foodPage(trip, W) {
  const cards = trip.gourmet.filter((g) => g.name).map((g) => `<article class="food-card">
    ${g.photo ? `<div class="fd-photo">${img({ ...g.photo, name: g.name })}</div>` : '<div class="fd-photo empty">🍽️</div>'}
    <div class="fd-body"><h3>${ruby(g.name)}</h3>${g.desc ? `<p>${ruby(g.desc)}</p>` : ''}
    <div class="fd-check">${chk(trip, 'fd-' + g.id)}<span>${trip.audience === 'kids' ? 'たべた！' : '食べた！'}</span></div></div>
  </article>`).join('');
  return `<section class="page page-food">${sec(W.food)}<div class="food-grid">${cards}</div><!--no--></section>`;
}

/* ---------- 持ち物 ---------- */
function packingPage(trip, W) {
  const groups = {};
  trip.packing.forEach((p) => (groups[p.cat || 'その他'] = groups[p.cat || 'その他'] || []).push(p));
  const html = Object.entries(groups).map(([cat, list]) => `<div class="pk-group"><h4>${esc(cat)}</h4><ul>${
    list.map((p) => `<li>${chk(trip, 'pk-' + p.id)}<span>${esc(p.text)}</span></li>`).join('')}</ul></div>`).join('');
  return `<section class="page page-packing">${sec(W.packing)}<div class="pk-cols">${html}</div><!--no--></section>`;
}

/* ---------- 対象別のおまけページ ---------- */
function lines(n) { return Array.from({ length: n }, () => '<div class="wline"></div>').join(''); }
function extraPage(trip, au) {
  const blocks = [];
  const memberLines = (trip.members || '').split('\n').map((s) => s.trim()).filter(Boolean);
  for (const ex of au.extras) {
    if (ex === 'budget') {
      const rows = ['交通費', '宿泊費', '食事', '入場料・体験', 'おみやげ', 'その他'].map((r) => `<tr><th>${r}</th><td></td><td></td></tr>`).join('');
      blocks.push(`<div class="ex-block"><h4>💴 予算メモ</h4><table class="ex-table"><thead><tr><th></th><th>予算</th><th>実際</th></tr></thead><tbody>${rows}<tr class="total"><th>合計</th><td></td><td></td></tr></tbody></table></div>`);
    }
    if (ex === 'memo') blocks.push(`<div class="ex-block"><h4>📝 メモ</h4>${trip.notes ? `<p class="ex-notes">${ruby(trip.notes)}</p>` : ''}${lines(6)}</div>`);
    if (ex === 'roles') {
      const rows = (memberLines.length ? memberLines : ['', '', '', '']).map((m) => { const [n, r] = m.split(/[:：]/); return `<tr><td>${esc(n || '')}</td><td>${esc(r || '')}</td></tr>`; }).join('');
      blocks.push(`<div class="ex-block"><h4>🙋 役割分担</h4><table class="ex-table"><thead><tr><th>名前</th><th>係</th></tr></thead><tbody>${rows}</tbody></table></div>`);
    }
    if (ex === 'split') {
      const rows = Array.from({ length: 6 }, () => '<tr><td></td><td></td><td></td></tr>').join('');
      blocks.push(`<div class="ex-block"><h4>💸 割り勘メモ</h4><table class="ex-table"><thead><tr><th>なにに</th><th>払った人</th><th>金額</th></tr></thead><tbody>${rows}</tbody></table>${trip.notes ? `<p class="ex-notes">${ruby(trip.notes)}</p>` : ''}</div>`);
    }
    if (ex === 'rules') {
      const rules = (trip.rules || '').split('\n').map((s) => s.trim()).filter(Boolean);
      if (rules.length) blocks.push(`<div class="ex-block"><h4>🤝 ${esc(au.words.rules || au.words.extra)}</h4><ol class="ex-rules">${rules.map((r) => `<li>${ruby(r)}</li>`).join('')}</ol></div>`);
    }
    if (ex === 'contacts') {
      const rows = (memberLines.length ? memberLines : ['', '', '']).map((m) => { const [n, r] = m.split(/[:：]/); return `<tr><td>${esc(n || '')}</td><td>${esc(r || '')}</td><td></td></tr>`; }).join('');
      blocks.push(`<div class="ex-block"><h4>📞 メンバー・連絡先</h4><table class="ex-table"><thead><tr><th>名前</th><th>係</th><th>電話</th></tr></thead><tbody>${rows}</tbody></table><p class="ex-small">まいごになったら：その場をうごかず、近くの大人やお店の人に「この番号に電話してください」と伝えよう。</p></div>`);
    }
    if (ex === 'stamps') {
      const boxes = Array.from({ length: 6 }, (_, i) => `<div class="stamp-cell"><span>${i + 1}</span></div>`).join('');
      blocks.push(`<div class="ex-block"><h4>🔖 スタンプ・きねん らん</h4><div class="stamp-grid">${boxes}</div></div>`);
    }
    if (ex === 'diary') {
      const days = trip.days.map((_, i) => `<div class="diary-day"><div class="diary-h">${i + 1}日目 ${esc(fmtDay(dayDate(trip, i)))}　てんき：☀️ ☁️ ☔</div><div class="diary-draw">${trip.audience === 'kids' ? 'たのしかったことを え で かこう' : 'いちばんの思い出'}</div>${lines(3)}</div>`).join('');
      blocks.push(`<div class="ex-block"><h4>📔 ${trip.audience === 'kids' ? 'たびの にっき' : '子どもの旅日記'}</h4>${days}</div>`);
    }
  }
  return `<section class="page page-extra">${sec(au.words.extra)}<div class="ex-wrap">${blocks.join('')}</div><!--no--></section>`;
}

/* ---------- 裏表紙（クレジット表記つき） ---------- */
function backPage(trip, au) {
  const credits = new Map();
  trip.days.forEach((d) => d.items.forEach((it) => { if (it.photo && it.photo.credit && !it.photo.own) credits.set(it.photo.credit, it.photo.link); }));
  (trip.gourmet || []).forEach((g) => { if (g.photo && g.photo.credit && !g.photo.own) credits.set(g.photo.credit, g.photo.link); });
  const cr = [...credits].map(([c, l]) => `<li>${l ? `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(c)}</a>` : esc(c)}</li>`).join('');
  const descWiki = trip.days.some((d) => d.items.some((it) => it.descSrc));
  return `<section class="page page-back">
    <div class="bk-end">${esc(au.words.end)}</div>
    <div class="bk-frames"><div class="bk-frame">📷<small>${esc(au.words.back)}をはろう</small></div><div class="bk-frame">📷</div></div>
    <div class="bk-credit">
      ${cr ? `<p>写真クレジット</p><ul>${cr}</ul>` : ''}
      ${descWiki ? '<p>解説の一部は Wikipedia（CC BY-SA 4.0）より</p>' : ''}
      <p>地図：© OpenStreetMap contributors / 国土地理院</p>
      <p class="bk-app">made with ${esc(CONFIG.appName)}</p>
    </div>
  </section>`;
}

/* =========================================================
   地図（Leaflet）：番号つきピン＋移動手段ごとの色の矢印
   ========================================================= */
const MapView = {
  maps: [],
  clear() { this.maps.forEach((m) => { try { m.remove(); } catch (e) { /* ignore */ } }); this.maps = []; },
  invalidate() { this.maps.forEach((m) => m.invalidateSize()); },
  renderAll(root, trip) {
    this.clear();
    root.querySelectorAll('.map-box[data-map]').forEach((el) => this.render(el, trip));
  },
  render(el, trip) {
    const pts = [];
    trip.days.forEach((d) => d.items.forEach((it) => hasGeo(it) && pts.push(it)));
    if (!window.L) { el.innerHTML = '<div class="map-empty">地図を読み込めませんでした（オフライン？）</div>'; return; }
    if (!pts.length) { el.innerHTML = '<div class="map-empty">🗺️ 場所が見つかった予定がまだありません<br><small>編集画面の「✨ まとめて自動取得」で探せます</small></div>'; return; }
    const inJapan = pts.every((p) => p.lat > 20 && p.lat < 46 && p.lng > 122 && p.lng < 154);
    const map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25, attributionControl: true });
    if (inJapan) {
      L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">国土地理院</a>', crossOrigin: true }).addTo(map);
    } else {
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' }).addTo(map);
    }
    const bounds = [];
    trip.days.forEach((d, di) => {
      const color = DAY_COLORS[di % DAY_COLORS.length];
      let prev = null, prevMove = '', n = 0;
      d.items.forEach((it) => {
        if (!hasGeo(it)) { if (it.move) prevMove = it.move; return; }
        n++;
        const ll = [it.lat, it.lng];
        bounds.push(ll);
        if (prev && distKm(prev, it) > 0.02) this.curve(map, prev, it, MOVES[prevMove] ? MOVES[prevMove].color : color, !prevMove);
        L.marker(ll, {
          icon: L.divIcon({ className: 'pin', html: `<span style="--dc:${color}">${n}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] }),
          zIndexOffset: 1000 - di * 100,
        }).addTo(map).bindPopup(`<b>${di + 1}日目 ${n}. ${esc(plain(it.title))}</b><br>${esc(showTime(it.time))}`);
        prev = it; prevMove = it.move || '';
      });
    });
    if (bounds.length === 1) map.setView(bounds[0], 14);
    else map.fitBounds(bounds, { padding: [28, 28] });
    this.maps.push(map);
    setTimeout(() => map.invalidateSize(), 50);
  },
  // しおりの手描き矢印のような、ゆるいカーブの矢印
  curve(map, a, b, color, dashed) {
    const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);
    const ax = a.lng, ay = merc(a.lat), bx = b.lng, by = merc(b.lat);
    const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay;
    const cx = mx - dy * 0.18, cy = my + dx * 0.18;
    const unmerc = (y) => (360 / Math.PI) * Math.atan(Math.exp((y * Math.PI) / 180)) - 90;
    const P = (t) => [(1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t * t * by, (1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t * t * bx];
    const line = [];
    for (let i = 0; i <= 24; i++) { const [y, x] = P(i / 24); line.push([unmerc(y), x]); }
    L.polyline(line, { color, weight: 4, opacity: 0.9, dashArray: dashed ? '6 6' : null, lineCap: 'round' }).addTo(map);
    const [y1, x1] = P(0.8), [y2, x2] = P(0.84);
    const ang = (Math.atan2(-(y2 - y1), x2 - x1) * 180) / Math.PI;
    L.marker([unmerc(y2), x2], {
      icon: L.divIcon({ className: 'arrowhead', html: `<i style="border-left-color:${color};transform:rotate(${ang}deg)"></i>`, iconSize: [14, 14], iconAnchor: [7, 7] }),
      interactive: false,
    }).addTo(map);
  },
};

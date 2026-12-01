'use strict';
/* =========================================================
   画面：ホーム / 編集 / しおりを見る / 持ち物リスト
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
let cur = null;          // 表示中の旅
let edDay = 0;           // 編集中の日
const openItems = new Set();
let nowTimer = null;

/* ---------- 小物 ---------- */
function toast(msg, ms = 2800) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t);
  if (ms) toast.t = setTimeout(() => t.classList.remove('show'), ms);
}
let modalResolve = null;
function modal(html, wide) {
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card${wide ? ' wide' : ''}"><button class="modal-x" data-close aria-label="閉じる">×</button>${html}</div>`;
  m.hidden = false;
  return m.firstElementChild;
}
function closeModal(val = null) {
  $('#modal').hidden = true; $('#modal').innerHTML = '';
  if (modalResolve) { const r = modalResolve; modalResolve = null; r(val); }
}
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

/* ---------- 保存 ---------- */
let pendingSave = null, saveTimer = null;
function saveSoon() { pendingSave = cur; clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 500); setSaved('保存中…'); }
async function flushSave() {
  clearTimeout(saveTimer);
  if (!pendingSave) return;
  const t = pendingSave; pendingSave = null;
  t.updatedAt = Date.now();
  try { await Store.put(t); setSaved('✓ 保存しました'); } catch (e) { toast('保存できませんでした：' + e.message, 6000); }
}
function setSaved(s) { const el = $('#savedState'); if (el) el.textContent = s; }
window.addEventListener('beforeunload', () => { if (pendingSave) flushSave(); });

/* ---------- ルーター ---------- */
window.addEventListener('hashchange', route);
async function route() {
  await flushSave();
  MapView.clear(); clearInterval(nowTimer); closeModal(); clearPrintLook();
  app.onclick = app.oninput = app.onchange = app.onpointerdown = null;
  window.scrollTo(0, 0);
  const [, view, id] = (location.hash.slice(1) || '/').split('/');
  try {
    if (view === 'edit' && id) return await showEditor(id);
    if (view === 'view' && id) return await showViewer(id);
    if (view === 'packing') return showPacking();
    return await showHome();
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="empty-state"><p>読み込みでエラーが起きました：${esc(e.message)}</p><a class="btn" href="#/">ホームへ</a></div>`;
  }
}
function setBar(html = '') { $('#barTools').innerHTML = html; }
function notFound() { app.innerHTML = '<div class="empty-state"><p>しおりが見つかりませんでした。</p><a class="btn primary" href="#/">ホームへ</a></div>'; }

/* =========================================================
   ホーム
   ========================================================= */
async function showHome() {
  setBar('');
  document.title = CONFIG.appName;
  const trips = (await Store.all()).sort((a, b) => b.updatedAt - a.updatedAt);
  app.innerHTML = `
  <section class="hero">
    <h1>旅のしおりを、かんたんに。</h1>
    <p>行き先と予定を入れるだけで、<b>写真・解説・ルート地図・行程表</b>を自動でまとめます。<br>スマホで見ても、印刷して配っても。</p>
    <div class="hero-btns">
      <button class="btn primary big" data-act="new">＋ 新しいしおりを作る</button>
      <button class="btn big" data-act="sample">📖 サンプルを見る（下関・門司）</button>
    </div>
  </section>
  <section class="tools">
    <a class="tool-card" href="#/packing"><span>🎒</span><b>持ち物リストだけ作る</b><small>無料・印刷できる</small></a>
    <label class="tool-card"><span>📥</span><b>しおりファイルを読み込む</b><small>.json ファイル</small><input type="file" accept=".json,application/json" hidden data-act="import"></label>
  </section>
  <h2 class="h2">マイしおり</h2>
  <div class="trip-list">${trips.length ? trips.map(tripCard).join('') : '<p class="empty">まだしおりがありません。「新しいしおりを作る」から始めましょう。</p>'}</div>`;

  app.onclick = async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const id = b.closest('[data-id]') && b.closest('[data-id]').dataset.id;
    if (act === 'new') {
      openWizard();
    } else if (act === 'sample') {
      const t = makeSampleTrip();
      t.packing = generatePacking({ audience: t.audience, nights: t.days.length - 1, season: seasonOf(parseDate(t.startDate)), tags: t.packOpts.tags });
      t.autoFetch = true;
      await Store.put(t); location.hash = '#/view/' + t.id;
    } else if (act === 'dup') {
      const t = clone(await Store.get(id)); t.id = uid(); t.title = plain(t.title) + '（コピー）'; t.createdAt = t.updatedAt = Date.now();
      await Store.put(t); showHome();
    } else if (act === 'export') {
      exportTrip(await Store.get(id));
    } else if (act === 'del') {
      const t = await Store.get(id);
      if (confirm(`「${plain(t.title) || '無題のしおり'}」を削除します。元に戻せません。よろしいですか？`)) { await Store.del(id); showHome(); toast('削除しました'); }
    }
  };
  app.onchange = async (e) => {
    if (e.target.dataset.act !== 'import' || !e.target.files[0]) return;
    try {
      const t = JSON.parse(await e.target.files[0].text());
      if (!t || !Array.isArray(t.days)) throw new Error('しおりのファイルではないようです');
      if (await Store.get(t.id)) t.id = uid();
      t.updatedAt = Date.now();
      await Store.put(t); toast('読み込みました'); showHome();
    } catch (err) { toast('読み込めませんでした：' + err.message, 5000); }
  };
}
function tripCard(t) {
  const th = themeById(t.theme);
  const p = allPhotos(t)[0];
  return `<article class="trip-card" data-id="${t.id}">
    <a class="tc-cover" href="#/view/${t.id}" style="background:${th.vars.soft};color:${th.vars.accent}">${p ? img(p) : '<span>🗺️</span>'}</a>
    <div class="tc-body">
      <h3>${esc(plain(t.title) || '（無題のしおり）')}</h3>
      <p class="tc-date">${esc(fmtRange(t))}</p>
      <p class="tc-tags"><span>${esc(th.name)}</span><span>${esc((AUDIENCES[t.audience] || AUDIENCES.adult).label)}</span></p>
      <div class="tc-btns">
        <a class="btn sm primary" href="#/view/${t.id}">見る</a>
        <a class="btn sm" href="#/edit/${t.id}">編集</a>
        <button class="btn sm" data-act="dup">複製</button>
        <button class="btn sm" data-act="export">ファイル保存</button>
        <button class="btn sm danger" data-act="del">削除</button>
      </div>
    </div>
  </article>`;
}
function exportTrip(t) {
  const blob = new Blob([JSON.stringify(t)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (plain(t.title) || 'shiori').replace(/[\\/:*?"<>|]/g, '_') + '.shiori.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('ファイルに保存しました。相手は「しおりファイルを読み込む」で開けます');
}

/* =========================================================
   新しいしおり：3ステップで作る（行き先・宿 → だれと → 雰囲気）
   ========================================================= */
function openWizard() {
  const d = new Date(); d.setDate(d.getDate() + 14);
  const w = { step: 1, area: '', title: '', startDate: isoDate(d), days: 2, hotel: '', from: '自宅', move: 'car', audience: 'family', theme: '' };
  const STEPS = ['行き先と宿', 'だれと行く？', '雰囲気を選ぶ'];
  const card = modal('<div id="wz"></div>', true);
  card.classList.add('wz-card');
  const root = $('#wz', card);

  const recommended = () => {
    const au = AUDIENCES[w.audience] || AUDIENCES.adult;
    const season = seasonOf(parseDate(w.startDate) || new Date());
    return [...new Set([season, ...(au.recommend || [])])].map(themeById).filter(Boolean);
  };
  const draw = () => {
    const head = `<ol class="wz-steps">${STEPS.map((s, i) => `<li class="${i + 1 === w.step ? 'on' : i + 1 < w.step ? 'done' : ''}"><b>${i + 1}</b><span>${s}</span></li>`).join('')}</ol>`;
    let body = '';
    if (w.step === 1) {
      const dayOpts = Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}"${w.days === i + 1 ? ' selected' : ''}>${i === 0 ? '日帰り' : `${i}泊${i + 1}日`}</option>`).join('');
      const moveOpts = Object.entries(MOVES).filter(([k]) => k).map(([k, m]) => `<option value="${k}"${w.move === k ? ' selected' : ''}>${m.icon} ${m.label}</option>`).join('');
      body = `<h3>どこへ行く？</h3>
        ${field('行き先 <em class="req">必須</em>', `<input data-w="area" value="${esc(w.area)}" placeholder="例：下関・門司、京都、沖縄" autofocus>`, '写真や場所を自動で探すときのヒントになります')}
        <div class="grid3">
          ${field('出発日', `<input type="date" data-w="startDate" value="${esc(w.startDate)}">`)}
          ${field('日数', `<select data-w="days">${dayOpts}</select>`)}
          ${field('おもな移動', `<select data-w="move">${moveOpts}</select>`)}
        </div>
        ${w.days > 1 ? field('泊まるところ（宿・ホテルの名前）', `<input data-w="hotel" value="${esc(w.hotel)}" placeholder="例：〇〇温泉 △△旅館（あとで決めてもOK）">`, '入れると、宿の写真と場所を自動で探します') : ''}
        ${field('出発するところ', `<input data-w="from" value="${esc(w.from)}" placeholder="自宅">`)}
        ${field('しおりのタイトル', `<input data-w="title" value="${esc(w.title)}" placeholder="${esc((w.area || '〇〇') + '旅行のしおり')}">`, '空欄なら「行き先＋旅行のしおり」になります')}`;
    } else if (w.step === 2) {
      body = `<h3>だれと行く？</h3><p class="help">選んだ相手に合わせて、言葉づかいやページ（スタンプ欄・割り勘メモ・家族のやくそく など）が変わります。</p>
        <div class="aud-grid">${Object.entries(AUDIENCES).map(([k, a]) => `
          <button type="button" class="aud-card${w.audience === k ? ' on' : ''}" data-w-aud="${k}"><span class="aud-i">${a.icon}</span><b>${a.label}</b><small>${a.desc}</small></button>`).join('')}</div>`;
    } else {
      const rec = recommended();
      if (!w.theme) w.theme = rec[0].id;
      const rest = THEMES.filter((th) => !rec.includes(th));
      body = `<h3>しおりの雰囲気は？</h3>
        <p class="wz-sub">✨ おすすめ（${esc(AUDIENCES[w.audience].label)}・季節に合わせて）</p>
        <div class="theme-grid">${rec.map((th) => themeCard(th, w.theme, 'data-w-theme')).join('')}</div>
        <p class="wz-sub">ほかの雰囲気</p>
        <div class="theme-grid">${rest.map((th) => themeCard(th, w.theme, 'data-w-theme')).join('')}</div>
        <p class="help">あとから編集画面でいつでも変えられます。</p>`;
    }
    const foot = `<div class="wz-foot">
      ${w.step > 1 ? '<button type="button" class="btn" data-w-go="-1">← もどる</button>' : '<span></span>'}
      ${w.step < 3 ? '<button type="button" class="btn primary" data-w-go="1">つぎへ →</button>' : '<button type="button" class="btn primary big" data-w-make>📖 しおりを作る</button>'}
    </div>`;
    root.innerHTML = head + `<div class="wz-body">${body}</div>` + foot;
    if (w.step === 3) loadGalleryFonts();
    const f = $('[autofocus]', root); if (f) f.focus();
  };

  root.oninput = root.onchange = (e) => {
    const k = e.target.dataset.w;
    if (!k) return;
    w[k] = k === 'days' ? +e.target.value : e.target.value;
    if (k === 'days' && e.type === 'change') draw();
    if (k === 'area') { const t = $('[data-w="title"]', root); if (t) t.placeholder = (w.area || '〇〇') + '旅行のしおり'; }
  };
  root.onclick = async (e) => {
    const a = e.target.closest('[data-w-aud]');
    if (a) { w.audience = a.dataset.wAud; w.theme = ''; draw(); return; }
    const th = e.target.closest('[data-w-theme]');
    if (th) {
      if (themeLocked(themeById(th.dataset.wTheme))) return toast('🔒 このテーマは有料版で使えます');
      w.theme = th.dataset.wTheme;
      $$('[data-w-theme]', root).forEach((b) => b.classList.toggle('on', b === th));
      return;
    }
    const go = e.target.closest('[data-w-go]');
    if (go) {
      if (w.step === 1 && !w.area.trim()) { toast('行き先を入れてください'); $('[data-w="area"]', root).focus(); return; }
      w.step += +go.dataset.wGo; draw(); root.scrollIntoView({ block: 'start' }); return;
    }
    if (e.target.closest('[data-w-make]')) {
      const t = tripFromWizard(w);
      await Store.put(t);
      closeModal();
      location.hash = '#/edit/' + t.id;
      toast('しおりができました！行程表に予定を足していきましょう', 4000);
    }
  };
  root.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); const n = $('[data-w-go="1"]', root); if (n) n.click(); } };
  draw();
}

function tripFromWizard(w) {
  const t = newTrip();
  const area = w.area.trim();
  const from = w.from.trim() || '自宅';
  const hotel = w.hotel.trim();
  Object.assign(t, {
    area, title: w.title.trim() || `${area}旅行のしおり`, startDate: w.startDate,
    audience: w.audience, theme: w.theme || 'modern', rules: rulesFor(w.audience),
  });
  t.days = Array.from({ length: w.days }, (_, i) => {
    const items = [];
    if (i === 0) items.push(newItem({ time: '08:00', kind: 'start', title: `${from} 出発`, stay: 0, lock: true, move: w.move }));
    else items.push(newItem({ time: '09:00', kind: 'hotel', title: `${hotel || '宿'} 出発`, query: hotel, stay: 0, lock: true, move: w.move }));
    if (i < w.days - 1) items.push(newItem({ time: '17:00', kind: 'hotel', title: `${hotel || '宿'} チェックイン`, query: hotel, stay: 0, lock: true }));
    else items.push(newItem({ time: '18:00', kind: 'goal', title: `${from} 着`, stay: 0 }));
    return { items };
  });
  t.packing = generatePacking({ audience: t.audience, nights: w.days - 1, season: seasonOf(parseDate(t.startDate) || new Date()), tags: [] });
  if (hotel) t.autoFetch = true;
  return t;
}

/* =========================================================
   しおりを見る（スマホ表示・印刷）
   ========================================================= */
async function showViewer(id) {
  const trip = await Store.get(id);
  if (!trip) return notFound();
  cur = trip;
  document.title = plain(trip.title) || CONFIG.appName;
  loadThemeFonts(themeById(trip.theme));
  setBar(`<a class="btn sm" href="#/edit/${id}">✏️ 編集</a><button class="btn sm" data-bar="print">🖨️ 印刷・PDF</button>`);
  app.innerHTML = `<div class="viewer">
    <div class="view-tools no-print">
      <button class="btn" data-act="autofetch">✨ 写真・地図を自動で集める</button>
      <button class="btn" data-act="export">💾 ファイルで渡す</button>
      <button class="btn" data-act="print">🖨️ 印刷・PDF保存</button>
    </div>
    <div id="nextbar" class="nextbar no-print" hidden></div>
    <div id="bk"></div>
  </div>`;
  renderViewerBooklet();
  nowTimer = setInterval(updateNow, 60000);

  app.onclick = async (e) => {
    const c = e.target.closest('.chk[data-chk]');
    if (c) {
      const k = c.dataset.chk;
      cur.checks = cur.checks || {};
      cur.checks[k] = !cur.checks[k];
      c.classList.toggle('on', cur.checks[k]);
      c.setAttribute('aria-checked', cur.checks[k]);
      saveSoon();
      return;
    }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'print') doPrint();
    if (b.dataset.act === 'export') exportTrip(cur);
    if (b.dataset.act === 'autofetch') runAutoFetch(() => renderViewerBooklet());
    if (b.dataset.act === 'gonext') { const n = $('.tl-item.next'); if (n) n.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  };
  if (trip.autoFetch) {
    delete trip.autoFetch; saveSoon();
    runAutoFetch(() => renderViewerBooklet());
  }
}
function renderViewerBooklet() {
  const bk = $('#bk');
  if (!bk) return;
  clearPrintLook();   // 中とじプレビュー中に描き直すときは、ふつうの表示に戻す
  MapView.clear();
  bk.innerHTML = renderBooklet(cur);
  MapView.renderAll(bk, cur);
  updateNow();
}
function updateNow() {
  const bar = $('#nextbar');
  if (!bar || !cur) return;
  const W = (AUDIENCES[cur.audience] || AUDIENCES.adult).words;
  const now = new Date();
  const di = cur.days.findIndex((_, i) => isoDate(dayDate(cur, i)) === isoDate(now));
  $$('.tl-item').forEach((el) => el.classList.remove('past', 'next'));
  if (di < 0) { bar.hidden = true; return; }
  const mins = now.getHours() * 60 + now.getMinutes();
  const items = cur.days[di].items;
  const next = items.find((it) => toMin(it.time) != null && toMin(it.time) >= mins);
  items.forEach((it) => {
    const el = $(`.tl-item[data-id="${it.id}"]`);
    if (!el) return;
    const t = toMin(it.time);
    if (next && it.id === next.id) { el.classList.add('next'); el.dataset.label = W.next; } else if (t != null && t < mins) el.classList.add('past');
  });
  bar.hidden = false;
  if (next) {
    const diff = toMin(next.time) - mins;
    const left = diff >= 60 ? `${Math.floor(diff / 60)}時間${diff % 60}分` : `${diff}分`;
    bar.innerHTML = `<button class="nb-main" data-act="gonext"><b>${esc(W.next)}</b> ${esc(showTime(next.time))} ${ruby(next.title)}<small>あと${left}</small></button>` +
      (hasGeo(next) ? `<a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${next.lat},${next.lng}">🧭 ナビ</a>` : '');
  } else {
    bar.innerHTML = '<div class="nb-main"><b>今日の予定はおしまい！</b> おつかれさまでした 🎉</div>';
  }
}
/* ---------- 印刷 ----------
   ・中とじ冊子：A4横に2ページずつ並べて両面印刷 → 重ねて半分に折り、真ん中をホチキス
   ・1ページずつ：A5 縦（PDF保存向け）
   ・インク節約／白黒写真／写真を明るく（裏うつり・透け対策） */
const PRINT_KEY = 'shiori-print';
function printOpts() {
  try { return Object.assign({ layout: 'saddle', side: 'both', ink: false, bw: false, light: true }, JSON.parse(localStorage.getItem(PRINT_KEY) || '{}')); } catch (e) { return { layout: 'saddle', side: 'both', ink: false, bw: false, light: true }; }
}
const bookletPages = () => $$('#bk .booklet > .page');
const sheetCount = (n) => Math.ceil(n / 4);

function doPrint() {
  if (!$('#bk .booklet')) return;
  if (document.body.classList.contains('saddle')) return printNow();
  const o = printOpts();
  const n = bookletPages().length;
  const radio = (name, val, label, sub = '') => `<label class="pr-opt"><input type="radio" name="${name}" value="${val}"${o[name] === val ? ' checked' : ''}><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  const check = (name, label, sub = '') => `<label class="pr-chk"><input type="checkbox" name="${name}"${o[name] ? ' checked' : ''}><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  const card = modal(`<h3>🖨️ 印刷のしかた</h3>
    <form id="prForm" class="pr-form">
      <div class="pr-row">
        ${radio('layout', 'saddle', '📖 中とじ冊子', `A4用紙 ${sheetCount(n)}枚に両面印刷 → 重ねて半分に折ってホチキス。A5の冊子になります`)}
        ${radio('layout', 'single', '📄 1ページずつ', 'A5で1ページずつ。PDFに保存してスマホで配るときに')}
      </div>
      <fieldset class="pr-side"><legend>両面印刷のしかた</legend>
        ${radio('side', 'both', '両面印刷できるプリンター', 'プリンターの設定で「両面・短辺とじ」を選びます')}
        ${radio('side', 'front', '手で裏返す：① おもて面だけ', '先におもて面だけを印刷')}
        ${radio('side', 'back', '手で裏返す：② うら面だけ', '印刷した紙を裏返してセットし直してから')}
      </fieldset>
      <fieldset><legend>インク・透け対策</legend>
        ${check('ink', 'インク節約', '背景の色や飾りを消して白い紙にします')}
        ${check('bw', '写真を白黒に', 'カラーインクを使いません')}
        ${check('light', '写真を少し明るく', '濃い写真は裏に透けやすいので、少し明るくします')}
      </fieldset>
    </form>
    <details class="pr-tips"><summary>💡 きれいに作るコツ</summary><ul>
      <li><b>紙</b>：両面印刷は、ふつうのコピー用紙だと透けやすいです。「厚口」のコピー用紙か、インクジェット用の「両面マット紙」がおすすめ。</li>
      <li><b>プリンターの設定</b>：用紙はA4、倍率は「100%（実際のサイズ）」。両面なら「短辺とじ（短い辺でめくる）」。</li>
      <li><b>手で裏返すとき</b>：まず1枚だけ①②を試して、向きと順番を確認してから全部刷ると失敗しません。</li>
      <li><b>とじ方</b>：印刷した紙を順番どおりに重ねて半分に折り、折り目の真ん中をホチキスで2か所。中とじ用ホチキスがなければ、ホチキスを開いて段ボールの上で針を刺し、裏から指で折り曲げればOK。</li>
      <li>ページが4の倍数にならないときは、白いところを<b>メモページ</b>で埋めます。</li>
    </ul></details>
    <div class="wz-foot"><button type="button" class="btn" data-close>キャンセル</button><button type="button" class="btn primary big" data-pr-go>つぎへ →</button></div>`, true);
  const form = $('#prForm', card);
  const sync = () => { $('.pr-side', card).hidden = form.layout.value !== 'saddle'; $('[data-pr-go]', card).textContent = form.layout.value === 'saddle' ? '並びを確認する →' : '🖨️ 印刷する'; };
  form.onchange = sync; sync();
  $('[data-pr-go]', card).onclick = () => {
    const next = { layout: form.layout.value, side: form.side.value, ink: form.ink.checked, bw: form.bw.checked, light: form.light.checked };
    localStorage.setItem(PRINT_KEY, JSON.stringify(next));
    closeModal();
    applyPrintLook(next);
    if (next.layout === 'saddle') enterSaddle(next);
    else { setPageSize('A5 portrait'); printNow(true); }
  };
}
function applyPrintLook(o) {
  const c = document.body.classList;
  c.toggle('pr-ink', !!o.ink); c.toggle('pr-bw', !!o.bw); c.toggle('pr-light', !!o.light);
}
function setPageSize(size) {
  let s = $('#pageSize');
  if (!size) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement('style'); s.id = 'pageSize'; document.head.appendChild(s); }
  s.textContent = `@page { size: ${size}; margin: 0; }`;
}
function clearPrintLook() {
  document.body.classList.remove('pr-ink', 'pr-bw', 'pr-light', 'saddle');
  setPageSize(null);
  const b = $('#saddleBar'); if (b) b.remove();
}
// 写真がまだ読み込み中なら待ってから印刷（最大10秒）
async function printNow(single) {
  MapView.invalidate();
  const loading = $$('.booklet img').filter((i) => !i.complete);
  if (loading.length) {
    toast(`📷 写真を読み込んでいます…（${loading.length}枚）`, 0);
    await Promise.race([Promise.all(loading.map((i) => new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))), sleep(10000)]);
    toast('印刷画面を開きます', 1500);
  }
  await sleep(400);
  window.print();
  if (single) clearPrintLook();
}

/* 中とじの並び：n ページ（4の倍数）を A4 の表裏に割り付ける
   1枚目 おもて [n, 1] / うら [2, n-1]、2枚目 おもて [n-2, 3] / うら [4, n-3] … */
function saddleOrder(n) {
  const out = [];
  for (let s = 0; s < n / 4; s++) {
    out.push({ sheet: s + 1, side: 'front', pages: [n - 1 - 2 * s, 2 * s] });
    out.push({ sheet: s + 1, side: 'back', pages: [2 * s + 1, n - 2 - 2 * s] });
  }
  return out;
}
function memoPageEl(trip) {
  const kids = trip.audience === 'kids';
  const el = document.createElement('section');
  el.className = 'page page-memo';
  el.innerHTML = `<h2 class="sec-title"><span>${kids ? 'じゆうちょう' : 'メモ'}</span></h2><div class="memo-lines"></div><div class="page-no"></div>`;
  return el;
}
async function enterSaddle(o) {
  const bk = $('#bk .booklet');
  if (!bk) return;
  toast('📖 冊子の並びを作っています…', 0);
  try { await Promise.race([document.fonts.ready, sleep(3000)]); } catch (e) { /* フォント待ちに失敗しても続ける */ }
  $('#toast').classList.remove('show');
  setPageSize('A4 landscape');
  // 1) 冊子のページの大きさ（A5）で並べて、長いページは「つづき」に分ける
  document.body.classList.add('saddle-measure');
  bookletPages().forEach(splitLongPage);
  // 2) 少しだけはみ出すページは、少し縮めて収める
  bookletPages().forEach(shrinkToFit);
  document.body.classList.remove('saddle-measure');
  document.body.classList.add('saddle');
  const pages = bookletPages();
  const back = pages[pages.length - 1];
  while (pages.length % 4) { const m = memoPageEl(cur); bk.insertBefore(m, back); pages.splice(pages.length - 1, 0, m); }
  pages.forEach((p, i) => { const no = $(':scope > .page-no', p); if (no) no.textContent = i ? i : ''; });
  const n = pages.length;
  const wrapEl = document.createElement('div');
  wrapEl.className = 'sheets';
  saddleOrder(n).filter((s) => o.side === 'both' || s.side === o.side).forEach((s) => {
    const label = document.createElement('div');
    label.className = 'sheet-label no-print';
    label.textContent = `${s.sheet}枚目・${s.side === 'front' ? 'おもて' : 'うら'}（${s.pages.map((i) => (i === 0 ? '表紙' : i === n - 1 ? '裏表紙' : i + 'ページ')).join(' ｜ ')}）`;
    const sh = document.createElement('div');
    sh.className = 'sheet';
    s.pages.forEach((i) => sh.appendChild(pages[i]));
    wrapEl.append(label, sh);
  });
  bk.appendChild(wrapEl);
  fitSheetPages();
  const bar = document.createElement('div');
  bar.id = 'saddleBar'; bar.className = 'saddle-bar no-print';
  const sideTxt = { both: '両面印刷（短辺とじ）', front: '① おもて面だけ', back: '② うら面だけ' }[o.side];
  bar.innerHTML = `<div><b>📖 中とじ冊子の並び</b>：A4横 ${n / 4}枚・${n}ページ／${sideTxt}<br><small>重ねて半分に折り、真ん中をホチキスでとめると、このしおりになります</small></div>
    <div class="sb-btns"><button class="btn" data-sb="back">✖ もどる</button><button class="btn" data-sb="opts">⚙️ 設定</button><button class="btn primary" data-sb="print">🖨️ 印刷する</button></div>`;
  bar.onclick = (e) => {
    const b = e.target.closest('[data-sb]');
    if (!b) return;
    if (b.dataset.sb === 'print') printNow();
    else { clearPrintLook(); renderViewerBooklet(); if (b.dataset.sb === 'opts') doPrint(); }
  };
  $('#bk').before(bar);
  window.scrollTo(0, 0);
}
// ページの中身が下の余白（ページ番号の所）まで来ているか。spare は残したいすき間(px)
function overflows(p, spare = 4) {
  const limit = p.clientHeight - parseFloat(getComputedStyle(p).paddingBottom) - spare;
  return [...p.children].some((c) => !c.matches('.page-no, .deco') && c.offsetTop + c.offsetHeight > limit);
}
const SPLIT_SEL = '.timeline, .spot-grid, .food-grid, .pk-cols, .ex-wrap, .map-lists';
const HEAD_SEL = '.sec-title, .day-head';
// 1ページに入りきらないページを、項目（予定・見どころ・持ち物…）の切れ目で次のページへ送る
function splitLongPage(page) {
  if (page.matches('.page-cover, .page-back') || !overflows(page, -page.clientHeight * 0.08)) return;
  let p = page;
  for (let g = 0; g < 12 && overflows(p); g++) {
    const q = page.cloneNode(false);
    q.classList.add('page-cont');
    let headEnd = null;
    $$(':scope > ' + HEAD_SEL.split(', ').join(', :scope > '), p).forEach((h) => {
      const c = h.cloneNode(true);
      $$('.cont', c).forEach((x) => x.remove());
      if (c.matches('.sec-title')) { const s = c.querySelector('span') || c; s.insertAdjacentHTML('beforeend', '<small class="cont">（つづき）</small>'); }
      q.appendChild(c); headEnd = c;
    });
    if (!headEnd) { headEnd = document.createElement('div'); headEnd.className = 'cont-top'; q.appendChild(headEnd); }
    const dc = $(':scope > .deco', p); if (dc) q.appendChild(dc.cloneNode(true));
    const no = $(':scope > .page-no', p);
    q.appendChild(no ? no.cloneNode(false) : document.createElement('div'));
    if (!no) q.lastChild.className = 'page-no';
    p.after(q);
    const clones = new Map();
    let moved = 0;
    while (overflows(p) && moved < 400) {
      const content = [...p.children].filter((c) => !c.matches('.page-no, .deco') && !c.matches(HEAD_SEL));
      const last = content[content.length - 1];
      if (!last || (content.length === 1 && !(last.matches(SPLIT_SEL) && last.children.length > 1))) break;
      if (last.matches(SPLIT_SEL) && last.children.length) {
        let cl = clones.get(last);
        if (!cl) { cl = last.cloneNode(false); clones.set(last, cl); headEnd.after(cl); }
        cl.prepend(last.lastElementChild);
        if (!last.children.length) last.remove();
      } else {
        headEnd.after(last);
      }
      moved++;
    }
    // 時刻表の矢印だけが先頭に来ないように
    $$('.timeline', q).forEach((ol) => { while (ol.firstElementChild && ol.firstElementChild.matches('.tl-move')) ol.firstElementChild.remove(); });
    if (!moved) { q.remove(); break; }
    p = q;
  }
}
// 少しはみ出すページ：中身を同じ幅のまま縮小して収める
function shrinkToFit(p) {
  if (!overflows(p)) return;
  // 表紙は写真の高さを詰めて収める（全体を縮めると小さくなりすぎるため）
  const ph = p.matches('.page-cover') && $('.cv-photos', p);
  if (ph) {
    const limit = p.clientHeight - parseFloat(getComputedStyle(p).paddingBottom) - 6;
    const bottom = Math.max(...[...p.children].filter((c) => !c.matches('.page-no, .deco')).map((c) => c.offsetTop + c.offsetHeight));
    const h = ph.offsetHeight - (bottom - limit);
    if (h > ph.offsetHeight * 0.45) { ph.style.maxHeight = h + 'px'; ph.style.overflow = 'hidden'; }
    if (!overflows(p)) return;
  }
  const cs = getComputedStyle(p);
  const padT = parseFloat(cs.paddingTop), padB = parseFloat(cs.paddingBottom), padL = parseFloat(cs.paddingLeft), padR = parseFloat(cs.paddingRight);
  const W = p.clientWidth - padL - padR;
  const avail = p.clientHeight - padT - padB - 6;
  const fit = document.createElement('div');
  fit.className = 'page-fit';
  [...p.children].filter((c) => !c.matches('.page-no, .deco')).forEach((c) => fit.appendChild(c));
  p.prepend(fit);
  fit.style.width = W + 'px';
  const f = Math.max(0.5, Math.min(1, avail / fit.offsetHeight));
  fit.style.zoom = f;
  fit.style.marginLeft = ((W - W * f) / 2 / f) + 'px';
}
// 画面に収まるように中とじプレビューを縮小表示
function fitSheetPages() {
  const box = $('#bk');
  if (box) box.style.setProperty('--sz', Math.min(1, (box.clientWidth - 8) / (297 * 96 / 25.4)).toFixed(3));
  MapView.invalidate();
}
window.addEventListener('beforeprint', () => MapView.invalidate());
document.addEventListener('click', (e) => { if (e.target.closest('[data-bar="print"]')) doPrint(); });

/* ---------- まとめて自動取得 ---------- */
let fetching = false;
async function runAutoFetch(after) {
  if (fetching) return toast('いま探しています…');
  fetching = true;
  const trip = cur;
  const targets = [];
  trip.days.forEach((d) => d.items.forEach((it) => {
    if (isLookupTarget(it) && (!hasGeo(it) || !it.photo || !it.desc)) targets.push({ it, kind: 'item' });
  }));
  (trip.gourmet || []).forEach((g) => { if (g.name && (!g.photo || !g.desc)) targets.push({ it: g, kind: 'food' }); });
  if (!targets.length) { fetching = false; return toast('探す予定がありません（すべて設定済みです）'); }
  let done = 0, found = 0;
  for (const tg of targets) {
    const name = tg.kind === 'food' ? plain(tg.it.name) : searchName(tg.it);
    toast(`✨ 探しています… ${++done}/${targets.length}「${name}」`, 0);
    try {
      const r = await lookupPlace(name, trip);
      const it = tg.it;
      let hit = false;
      if (tg.kind === 'item' && !hasGeo(it) && r.lat != null) { it.lat = r.lat; it.lng = r.lng; it.geoSrc = r.geoSrc; hit = true; }
      if (!it.desc && r.desc) { it.desc = r.desc; it.descSrc = r.descSrc; hit = true; }
      if (!it.photo && r.photo) { it.photo = r.photo; hit = true; }
      if (hit) found++;
    } catch (e) { console.warn(e); }
  }
  fetching = false;
  if (trip === cur) { pendingSave = trip; await flushSave(); } else { await Store.put(trip); }
  toast(`✨ 完了！ ${found}件の予定に写真・位置・解説を追加しました`, 4000);
  if (after && trip === cur) after();
}

/* =========================================================
   編集画面
   ========================================================= */
async function showEditor(id) {
  const trip = await Store.get(id);
  if (!trip) return notFound();
  cur = trip; edDay = 0; openItems.clear();
  document.title = '編集：' + (plain(trip.title) || CONFIG.appName);
  loadThemeFonts(themeById(trip.theme));
  setBar(`<span id="savedState" class="saved">✓ 保存済み</span><a class="btn sm primary" href="#/view/${id}">👀 完成を見る</a>`);
  app.innerHTML = `<div class="editor">
    <div class="ed-tabs"><button data-tab="form" class="on">✏️ 入力</button><button data-tab="preview">👀 プレビュー</button></div>
    <div class="ed-form" id="edForm">${editorForm()}</div>
    <div class="ed-preview" id="edPreview"><div class="pv-scroll"><div id="bk"></div></div></div>
  </div>`;
  loadGalleryFonts();
  refreshPreview();
  app.onclick = onEditorClick;
  app.oninput = onEditorInput;
  app.onchange = onEditorChange;
  app.onpointerdown = onGripDown;
  if (trip.autoFetch) {
    delete trip.autoFetch; saveSoon();
    runAutoFetch(() => { rerenderItin(); refreshPreview(); });
  }
}

const refreshPreview = debounce(() => {
  const bk = $('#bk');
  if (!bk || !cur || !$('#edForm')) return;
  MapView.clear();
  bk.innerHTML = renderBooklet(cur);
  MapView.renderAll(bk, cur);
}, 450);
function changed() { saveSoon(); refreshPreview(); }

function field(label, inner, help = '') {
  return `<label class="fld"><span class="fld-l">${label}</span>${inner}${help ? `<small class="help">${help}</small>` : ''}</label>`;
}
function editorForm() {
  const t = cur;
  const th = themeById(t.theme);
  const dayOpts = Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}"${t.days.length === i + 1 ? ' selected' : ''}>${i === 0 ? '日帰り' : `${i}泊${i + 1}日`}</option>`).join('');
  return `
  <details class="card" open><summary>① 基本情報</summary><div class="card-in">
    ${field('しおりのタイトル', `<input data-f="title" value="${esc(t.title)}" placeholder="例：下関・門司旅行のしおり">`, 'ふりがなは <code>{漢字|かんじ}</code> と書くとつきます')}
    ${field('キャッチコピー', `<input data-f="subtitle" value="${esc(t.subtitle)}" placeholder="空欄ならテーマの言葉「${esc(th.tagline)}」">`)}
    ${field('行き先エリア', `<input data-f="area" value="${esc(t.area)}" placeholder="例：下関、京都、沖縄">`, '写真や場所を自動で探すときのヒントになります')}
    <div class="grid3">
      ${field('出発日', `<input type="date" data-f="startDate" value="${esc(t.startDate)}">`)}
      ${field('日数', `<select data-act="days">${dayOpts}</select>`)}
      ${field('年の表示', `<select data-f="era"><option value="seireki"${t.era !== 'wareki' ? ' selected' : ''}>西暦（2025年）</option><option value="wareki"${t.era === 'wareki' ? ' selected' : ''}>和暦（令和7年）</option></select>`)}
    </div>
    ${field('表紙のひとこと', `<textarea data-f="message" rows="2" placeholder="例：トンネルを歩いて本州へ！">${esc(t.message)}</textarea>`)}
  </div></details>

  <details class="card" open><summary>② だれと行く？</summary><div class="card-in">
    <div class="aud-grid">${Object.entries(AUDIENCES).map(([k, a]) => `
      <button class="aud-card${t.audience === k ? ' on' : ''}" data-aud="${k}"><span class="aud-i">${a.icon}</span><b>${a.label}</b><small>${a.desc}</small></button>`).join('')}
    </div>
  </div></details>

  <details class="card" open><summary>③ 雰囲気を選ぶ</summary><div class="card-in">
    <div class="theme-grid">${THEMES.map((th) => themeCard(th)).join('')}</div>
    ${CONFIG.unlockAll ? '' : '<p class="help">🔒 PRO テーマは有料版で使えます</p>'}
  </div></details>

  <details class="card" open><summary>④ 行程表</summary><div class="card-in" id="itin">${itinHTML()}</div></details>

  <details class="card"><summary>⑤ 名物・グルメ</summary><div class="card-in" id="food">${foodHTML()}</div></details>

  <details class="card"><summary>⑥ 持ち物リスト</summary><div class="card-in" id="pack">${packHTML()}</div></details>

  <details class="card"><summary>⑦ メンバー・やくそく・メモ</summary><div class="card-in">
    ${field('メンバーと係', `<textarea data-f="members" rows="3" placeholder="パパ：運転係&#10;ママ：会計係">${esc(t.members)}</textarea>`, '「名前：係」で1行ずつ。友達・ファミリー向けの表に入ります')}
    ${field(`やくそく・ルール（${esc((AUDIENCES[t.audience] || AUDIENCES.adult).label)}）`, `<textarea data-f="rules" rows="5">${esc(t.rules)}</textarea>`, '「だれと行く？」を変えると、ここと持ち物リストもその相手向けに入れ替わります（自分で書きかえた文はそのまま残ります）')}
    ${field('メモ', `<textarea data-f="notes" rows="3" placeholder="予約番号・集合場所など">${esc(t.notes)}</textarea>`)}
  </div></details>
  <p class="help center">入力した内容はこの端末に自動保存されます。</p>`;
}
function themeCard(th, selected = cur && cur.theme, attr = 'data-theme-pick') {
  const v = th.vars;
  const locked = themeLocked(th);
  return `<button type="button" class="th-card${selected === th.id ? ' on' : ''}${locked ? ' locked' : ''}" ${attr}="${th.id}">
    <div class="booklet th-mini" data-theme="${th.id}" data-head="${th.head}" style="--paper:${v.paper};--ink:${v.ink};--accent:${v.accent};--accent2:${v.accent2};--soft:${v.soft};--fh:'${fontFamily(th.fonts[0])}';--fb:'${fontFamily(th.fonts[1])}'">
      <div class="page">${th.deco ? `<span class="mini-deco">${th.deco.slice(0, 2).join('')}</span>` : ''}<div class="mini-tag">${esc(th.tagline)}</div><h2 class="sec-title"><span>行程表</span></h2>
      <div class="mini-sw"><i style="background:${v.accent}"></i><i style="background:${v.accent2}"></i><i style="background:${v.soft}"></i></div></div>
    </div>
    <span class="th-name">${esc(th.name)}${th.tier === 'pro' ? '<em class="pro">PRO</em>' : '<em class="free">無料</em>'}${locked ? ' 🔒' : ''}</span>
  </button>`;
}
function loadGalleryFonts() {
  THEMES.forEach((th) => loadFont(fontFamily(th.fonts[0]) + (th.fonts[0].includes(':') ? ':' + th.fonts[0].split(':')[1] : ''), '行程表' + th.tagline + th.name));
}

/* ---------- 行程表エディタ ---------- */
function itinHTML() {
  const t = cur;
  if (edDay >= t.days.length) edDay = t.days.length - 1;
  const day = t.days[edDay];
  const tabs = t.days.map((_, i) => `<button class="day-tab${i === edDay ? ' on' : ''}" data-day="${i}" style="--dc:${DAY_COLORS[i % DAY_COLORS.length]}">${i + 1}日目<small>${esc(fmtDay(dayDate(t, i)))}</small></button>`).join('');
  const kindOpts = (k) => Object.entries(KINDS).map(([key, v]) => `<option value="${key}"${key === k ? ' selected' : ''}>${v.icon} ${v.label}</option>`).join('');
  const moveOpts = (m) => Object.entries(MOVES).map(([key, v]) => `<option value="${key}"${key === (m || '') ? ' selected' : ''}>${v.icon} ${key ? v.label : '移動手段なし'}</option>`).join('');
  const rows = day.items.map((it, i) => {
    const open = openItems.has(it.id);
    const next = day.items[i + 1];
    const tm = next && it.move ? travelMin(it, next) : null;
    const st = [hasGeo(it) ? '<span class="st ok">📍位置</span>' : '<span class="st">📍未設定</span>', it.photo ? '<span class="st ok">📷写真</span>' : '', it.desc ? '<span class="st ok">📝解説</span>' : ''].join('');
    return `<div class="it-card${it.hl ? ' hl' : ''}" data-i="${i}">
      <div class="it-row">
        <span class="it-grip" title="ドラッグして順番を入れ替え" aria-label="ドラッグして順番を入れ替え">⠿</span>
        <input type="time" class="it-time" data-if="time" value="${esc(it.time)}" aria-label="時刻">
        <button class="ib lock${it.lock ? ' on' : ''}" data-act="lock" title="${it.lock ? '時刻を固定中（自動計算で変わりません）' : '自動計算で時刻が変わります'}">${it.lock ? '🔒' : '🔓'}</button>
        <select class="it-kind" data-if="kind" aria-label="種類">${kindOpts(it.kind)}</select>
        <input class="it-title" data-if="title" value="${esc(it.title)}" placeholder="行き先・予定（例：赤間神宮）">
        <span class="it-ud"><button class="ib" data-act="up" title="ひとつ上と入れ替え"${i === 0 ? ' disabled' : ''}>▲</button><button class="ib" data-act="down" title="ひとつ下と入れ替え"${i === day.items.length - 1 ? ' disabled' : ''}>▼</button></span>
        <button class="ib" data-act="more" aria-expanded="${open}" title="くわしく">${open ? '▴' : '▾'}</button>
      </div>
      <div class="it-status">${st}</div>
      <div class="it-more"${open ? '' : ' hidden'}>
        ${field('メモ（行程表に小さく出ます）', `<textarea data-if="note" rows="2" placeholder="例：〜宮本武蔵・佐々木小次郎像">${esc(it.note)}</textarea>`)}
        <div class="grid2">
          ${field('滞在時間（分）', `<input type="number" data-if="stay" min="0" step="5" value="${esc(it.stay)}">`)}
          <label class="fld chkline"><input type="checkbox" data-if="hl"${it.hl ? ' checked' : ''}> ★ 目立たせる</label>
        </div>
        ${field('検索に使う名前', `<div class="row"><input data-if="query" value="${esc(it.query)}" placeholder="${esc(searchName(it) || '例：海峡ゆめタワー')}"><button class="btn sm" data-act="lookup">🔍 自動で探す</button></div>`, '予定名と正式名称がちがうときに入れてください')}
        <div class="geo">${hasGeo(it) ? `📍 ${it.lat.toFixed(4)}, ${it.lng.toFixed(4)} <small>（${esc(it.geoSrc || '手入力')}）</small> <button class="linkbtn" data-act="clearGeo">位置を消す</button>` : '📍 位置未設定 <small>（「自動で探す」で地図に出ます）</small>'}</div>
        ${field('解説（見どころページに出ます）', `<textarea data-if="desc" rows="3" placeholder="自動で探すと Wikipedia から入ります。自分の言葉に書きかえてもOK">${esc(it.desc)}</textarea>`)}
        <div class="photo-row">
          ${it.photo ? `<img src="${esc(it.photo.url)}" alt="" referrerpolicy="no-referrer">` : '<div class="nophoto">写真なし</div>'}
          <div><button class="btn sm" data-act="photo">📷 写真を選ぶ</button>${it.photo ? ' <button class="btn sm" data-act="rmphoto">外す</button>' : ''}
          ${it.photo && it.photo.credit ? `<small class="help">${esc(it.photo.credit)}</small>` : ''}</div>
        </div>
        <div class="it-ops">
          <button class="btn sm" data-act="dupItem">複製</button>
          ${t.days.length > 1 ? `<select class="btn sm" data-act="toDay"><option value="">別の日へ…</option>${t.days.map((_, d) => d === edDay ? '' : `<option value="${d}">${d + 1}日目へ</option>`).join('')}</select>` : ''}
          <button class="btn sm danger" data-act="delItem">削除</button>
        </div>
      </div>
    </div>
    ${next ? `<div class="mv-row" data-i="${i}" style="--mc:${MOVES[it.move || ''].color}">
      <span class="mv-ar">↓</span>
      <select data-if="move" aria-label="移動手段">${moveOpts(it.move)}</select>
      <input data-if="moveNote" value="${esc(it.moveNote)}" placeholder="移動メモ（例：御裳川→唐戸）">
      ${tm ? `<span class="mv-min">約${tm}分</span>` : ''}
    </div>` : ''}`;
  }).join('');
  return `<div class="day-tabs">${tabs}</div>
    <div class="it-tools">
      <button class="btn sm" data-act="schedule">⏱ 時刻を自動計算</button>
      <button class="btn sm accent" data-act="autofetch">✨ 写真・位置・解説をまとめて自動取得</button>
    </div>
    <p class="help">🔒 の予定は時刻を固定。それ以外は「前の予定＋滞在時間＋移動時間」で計算します。</p>
    <div class="it-list">${rows || '<p class="empty">まだ予定がありません</p>'}</div>
    <div class="add-row">
      <input id="quickAdd" placeholder="行き先を入れて Enter（例：門司港レトロ）">
      <button class="btn primary" data-act="addItem">＋ 予定を追加</button>
    </div>`;
}
function rerenderItin() { const el = $('#itin'); if (el) el.innerHTML = itinHTML(); }
function flashItem(i) {
  const c = $(`.it-list .it-card[data-i="${i}"]`);
  if (!c) return;
  c.classList.add('moved'); setTimeout(() => c.classList.remove('moved'), 900);
}

/* ---------- 予定をドラッグして並べ替え（マウス・指どちらでも） ---------- */
function onGripDown(e) {
  const grip = e.target.closest('.it-grip');
  if (!grip) return;
  e.preventDefault();
  const list = $('.it-list');
  const card = grip.closest('.it-card');
  const from = +card.dataset.i;
  const day = cur.days[edDay];
  const scroller = (() => { const f = $('#edForm'); return f && f.scrollHeight > f.clientHeight + 4 && getComputedStyle(f).overflowY !== 'visible' ? f : null; })();
  let ins = from, lastY = e.clientY, raf = 0;
  card.classList.add('dragging');
  document.body.classList.add('is-dragging');
  try { grip.setPointerCapture(e.pointerId); } catch (err) { /* 古いブラウザ */ }
  const mark = () => {
    const cards = $$('.it-card', list);
    ins = cards.length;
    for (let k = 0; k < cards.length; k++) { const r = cards[k].getBoundingClientRect(); if (lastY < r.top + r.height / 2) { ins = k; break; } }
    cards.forEach((c) => c.classList.remove('drop-before', 'drop-after'));
    if (ins === from || ins === from + 1) return;
    if (ins < cards.length) cards[ins].classList.add('drop-before'); else cards[cards.length - 1].classList.add('drop-after');
  };
  const autoScroll = () => {
    const top = scroller ? scroller.getBoundingClientRect().top : 0;
    const bottom = scroller ? scroller.getBoundingClientRect().bottom : innerHeight;
    const d = lastY < top + 60 ? -12 : lastY > bottom - 60 ? 12 : 0;
    if (d) { scroller ? (scroller.scrollTop += d) : window.scrollBy(0, d); mark(); }
    raf = requestAnimationFrame(autoScroll);
  };
  const move = (ev) => { lastY = ev.clientY; mark(); };
  const end = () => {
    cancelAnimationFrame(raf);
    grip.removeEventListener('pointermove', move);
    grip.removeEventListener('pointerup', end);
    grip.removeEventListener('pointercancel', end);
    document.body.classList.remove('is-dragging');
    card.classList.remove('dragging');
    $$('.it-card', list).forEach((c) => c.classList.remove('drop-before', 'drop-after'));
    const to = ins > from ? ins - 1 : ins;
    if (to === from) return;
    const [it] = day.items.splice(from, 1);
    day.items.splice(to, 0, it);
    rerenderItin(); flashItem(to); changed();
    toast('順番を入れ替えました。時刻は「⏱ 時刻を自動計算」で直せます');
  };
  grip.addEventListener('pointermove', move);
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  raf = requestAnimationFrame(autoScroll);
}

/* ---------- 「だれと行く？」に合わせて、持ち物とやくそくを入れ替える ---------- */
function syncAudienceContent() {
  const aud = cur.audience;
  const label = (AUDIENCES[aud] || AUDIENCES.adult).label;
  const done = [];
  const rulesIsDefault = !(cur.rules || '').trim() || Object.keys(RULES).some((k) => cur.rules.trim() === rulesFor(k));
  if (rulesIsDefault) {
    cur.rules = rulesFor(aud);
    const ta = $('[data-f="rules"]'); if (ta) ta.value = cur.rules;
    done.push('やくそく');
  }
  const lbl = $('[data-f="rules"]') && $('[data-f="rules"]').closest('.fld').querySelector('.fld-l');
  if (lbl) lbl.textContent = `やくそく・ルール（${label}）`;
  if ((cur.packing || []).length) {
    const own = cur.packing.filter((p) => !p.auto && p.cat === 'じぶんで追加');
    cur.packing = generatePacking({ audience: aud, nights: cur.days.length - 1, season: seasonOf(parseDate(cur.startDate) || new Date()), tags: (cur.packOpts && cur.packOpts.tags) || [] }).concat(own);
    rerenderPack();
    done.push('持ち物リスト');
  }
  toast((done.length ? `${done.join('と')}を「${label}」に合わせて入れ替えました` : `「${label}」にしました`) +
    (rulesIsDefault ? '' : '（やくそくは書きかえてあるので、そのままにしました）'), 4500);
}

/* ---------- グルメ ---------- */
function foodHTML() {
  const list = (cur.gourmet || []).map((g, i) => `<div class="food-ed" data-g="${i}">
    <div class="row"><input data-gf="name" value="${esc(g.name)}" placeholder="例：瓦そば"><button class="btn sm" data-act="foodLookup">🔍 解説と写真を探す</button><button class="btn sm danger" data-act="foodDel">削除</button></div>
    <textarea data-gf="desc" rows="2" placeholder="どんな食べ物？">${esc(g.desc)}</textarea>
    <div class="photo-row">${g.photo ? `<img src="${esc(g.photo.url)}" alt="" referrerpolicy="no-referrer">` : '<div class="nophoto">写真なし</div>'}
      <div><button class="btn sm" data-act="foodPhoto">📷 写真を選ぶ</button>${g.photo ? ' <button class="btn sm" data-act="foodRmPhoto">外す</button>' : ''}</div></div>
  </div>`).join('');
  return `${list || '<p class="help">ご当地グルメや食べたいものを入れると「名物・グルメ」ページができます。</p>'}<button class="btn sm primary" data-act="foodAdd">＋ グルメを追加</button>`;
}
function rerenderFood() { const el = $('#food'); if (el) el.innerHTML = foodHTML(); }

/* ---------- 持ち物 ---------- */
function packHTML() {
  const tags = (cur.packOpts && cur.packOpts.tags) || [];
  const tagHtml = Object.entries(PACKING.tags).map(([k, v]) => `<label class="tag-chk"><input type="checkbox" data-pt="${k}"${tags.includes(k) ? ' checked' : ''}> ${v.label}</label>`).join('');
  const items = (cur.packing || []).map((p, i) => `<div class="pk-ed" data-p="${i}"><span class="pk-cat">${esc(p.cat)}</span><input data-pk="text" value="${esc(p.text)}"><button class="ib" data-act="pkDel" title="削除">×</button></div>`).join('');
  return `<p class="help">旅の日数・季節・「だれと行く？」に合わせて自動で作ります。</p>
    <div class="tag-grid">${tagHtml}</div>
    <button class="btn sm accent" data-act="pkGen">🎒 持ち物リストを自動で作る</button>
    <div class="pk-list">${items}</div>
    <div class="row"><input id="pkNew" placeholder="追加する持ち物"><button class="btn sm" data-act="pkAdd">＋ 追加</button></div>`;
}
function rerenderPack() { const el = $('#pack'); if (el) el.innerHTML = packHTML(); }

/* ---------- 編集イベント ---------- */
function itemOf(el) {
  const c = el.closest('[data-i]');
  return c ? { i: +c.dataset.i, it: cur.days[edDay].items[+c.dataset.i] } : null;
}
function onEditorInput(e) {
  const el = e.target;
  if (el.dataset.f) { cur[el.dataset.f] = el.value; return changed(); }
  if (el.dataset.if) {
    const r = itemOf(el); if (!r) return;
    const f = el.dataset.if;
    if (f === 'hl') r.it.hl = el.checked;
    else if (f === 'stay') r.it.stay = Math.max(0, parseInt(el.value, 10) || 0);
    else if (f === 'title') { r.it.title = el.value; }
    else if (f !== 'kind' && f !== 'move') r.it[f] = el.value;
    if (f === 'time' && el.value) { r.it.lock = true; const b = el.parentElement.querySelector('.lock'); if (b) { b.classList.add('on'); b.textContent = '🔒'; } }
    return changed();
  }
  if (el.dataset.gf) { const g = cur.gourmet[+el.closest('[data-g]').dataset.g]; g[el.dataset.gf] = el.value; return changed(); }
  if (el.dataset.pk) { const p = cur.packing[+el.closest('[data-p]').dataset.p]; p.text = el.value; return changed(); }
}
function onEditorChange(e) {
  const el = e.target;
  if (el.dataset.f === 'startDate' || el.dataset.f === 'era') { cur[el.dataset.f] = el.value; rerenderItin(); return changed(); }
  if (el.dataset.if === 'kind' || el.dataset.if === 'move') {
    const r = itemOf(el); if (!r) return;
    r.it[el.dataset.if] = el.value;
    rerenderItin(); return changed();
  }
  if (el.dataset.if === 'hl') { rerenderItin(); return; }
  if (el.dataset.act === 'days') return setDays(+el.value);
  if (el.dataset.act === 'toDay' && el.value !== '') {
    const r = itemOf(el); const to = +el.value;
    cur.days[edDay].items.splice(r.i, 1);
    cur.days[to].items.push(r.it);
    toast(`${to + 1}日目の最後に移動しました`);
    rerenderItin(); return changed();
  }
  if (el.dataset.pt) {
    cur.packOpts = cur.packOpts || { tags: [] };
    const s = new Set(cur.packOpts.tags);
    el.checked ? s.add(el.dataset.pt) : s.delete(el.dataset.pt);
    cur.packOpts.tags = [...s];
    return saveSoon();
  }
}
function setDays(n) {
  const t = cur;
  if (n < t.days.length) {
    const lost = t.days.slice(n).reduce((a, d) => a + d.items.length, 0);
    if (lost && !confirm(`${n + 1}日目以降の予定（${lost}件）が消えます。よろしいですか？`)) { rerenderItin(); $('[data-act="days"]').value = t.days.length; return; }
    t.days = t.days.slice(0, n);
  } else {
    while (t.days.length < n) t.days.push({ items: [newItem({ time: '08:00', kind: 'hotel', title: '宿 出発', stay: 0, lock: true })] });
  }
  rerenderItin(); changed();
}

async function onEditorClick(e) {
  const tab = e.target.closest('[data-tab]');
  if (tab) {
    $$('.ed-tabs button').forEach((b) => b.classList.toggle('on', b === tab));
    $('.editor').classList.toggle('show-preview', tab.dataset.tab === 'preview');
    if (tab.dataset.tab === 'preview') setTimeout(() => MapView.invalidate(), 60);
    return;
  }
  const aud = e.target.closest('[data-aud]');
  if (aud) {
    if (cur.audience === aud.dataset.aud) return;
    cur.audience = aud.dataset.aud;
    $$('.aud-card').forEach((b) => b.classList.toggle('on', b === aud));
    syncAudienceContent();
    return changed();
  }
  const tp = e.target.closest('[data-theme-pick]');
  if (tp) {
    const th = themeById(tp.dataset.themePick);
    if (themeLocked(th)) return toast('🔒 このテーマは PRO 版で使えます');
    cur.theme = th.id; loadThemeFonts(th);
    $$('.th-card').forEach((b) => b.classList.toggle('on', b === tp));
    const sub = $('[data-f="subtitle"]'); if (sub) sub.placeholder = `空欄ならテーマの言葉「${th.tagline}」`;
    return changed();
  }
  const dt = e.target.closest('[data-day]');
  if (dt && dt.classList.contains('day-tab')) { edDay = +dt.dataset.day; return rerenderItin(); }

  const b = e.target.closest('[data-act]');
  if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
  const act = b.dataset.act;
  const day = cur.days[edDay];
  const r = itemOf(b);

  switch (act) {
    case 'more':
      openItems.has(r.it.id) ? openItems.delete(r.it.id) : openItems.add(r.it.id);
      return rerenderItin();
    case 'lock':
      r.it.lock = !r.it.lock; rerenderItin(); return changed();
    case 'up': case 'down': {
      const j = r.i + (act === 'up' ? -1 : 1);
      if (j < 0 || j >= day.items.length) return;
      [day.items[r.i], day.items[j]] = [day.items[j], day.items[r.i]];
      rerenderItin(); flashItem(j); toast('順番を入れ替えました。時刻は「⏱ 時刻を自動計算」で直せます');
      return changed();
    }
    case 'dupItem':
      day.items.splice(r.i + 1, 0, Object.assign(clone(r.it), { id: uid() }));
      rerenderItin(); return changed();
    case 'delItem':
      if ((r.it.title || r.it.desc) && !confirm(`「${plain(r.it.title) || '予定'}」を削除しますか？`)) return;
      day.items.splice(r.i, 1); rerenderItin(); return changed();
    case 'addItem': return addItem();
    case 'schedule':
      day.items.forEach((it) => { if (!it.time) it.lock = false; });
      autoSchedule(day); rerenderItin(); changed();
      return toast('⏱ 時刻を計算しました（🔒の予定はそのまま）');
    case 'autofetch':
      return runAutoFetch(() => { rerenderItin(); rerenderFood(); refreshPreview(); });
    case 'lookup': {
      const name = searchName(r.it);
      if (!name) return toast('予定名を入れてください');
      b.disabled = true; b.textContent = '探しています…';
      try {
        const res = await lookupPlace(name, cur);
        if (res.lat != null) { r.it.lat = res.lat; r.it.lng = res.lng; r.it.geoSrc = res.geoSrc; }
        if (res.desc && (!r.it.desc || confirm('解説を見つかった文章に置きかえますか？'))) { r.it.desc = res.desc; r.it.descSrc = res.descSrc; }
        if (res.photo && !r.it.photo) r.it.photo = res.photo;
        toast(res.lat != null || res.photo || res.desc ? `「${name}」が見つかりました` : `「${name}」は見つかりませんでした。検索名を変えてみてください`, 4000);
      } catch (err) { toast('検索できませんでした（ネット接続を確認してください）'); }
      openItems.add(r.it.id); rerenderItin(); return changed();
    }
    case 'clearGeo':
      r.it.lat = r.it.lng = null; r.it.geoSrc = ''; rerenderItin(); return changed();
    case 'photo': {
      const p = await pickPhoto(searchName(r.it) || plain(r.it.title));
      if (p) { r.it.photo = p; rerenderItin(); changed(); }
      return;
    }
    case 'rmphoto': r.it.photo = null; rerenderItin(); return changed();

    case 'foodAdd': cur.gourmet = cur.gourmet || []; cur.gourmet.push({ id: uid(), name: '', desc: '', photo: null }); rerenderFood(); return changed();
    case 'foodDel': { const i = +b.closest('[data-g]').dataset.g; cur.gourmet.splice(i, 1); rerenderFood(); return changed(); }
    case 'foodRmPhoto': { const g = cur.gourmet[+b.closest('[data-g]').dataset.g]; g.photo = null; rerenderFood(); return changed(); }
    case 'foodPhoto': {
      const g = cur.gourmet[+b.closest('[data-g]').dataset.g];
      const p = await pickPhoto(plain(g.name) || '料理');
      if (p) { g.photo = p; rerenderFood(); changed(); }
      return;
    }
    case 'foodLookup': {
      const g = cur.gourmet[+b.closest('[data-g]').dataset.g];
      if (!g.name) return toast('料理名を入れてください');
      b.disabled = true; b.textContent = '探しています…';
      try {
        const res = await lookupPlace(plain(g.name), { area: '' });
        if (res.desc && !g.desc) g.desc = res.desc;
        if (res.photo && !g.photo) g.photo = res.photo;
        toast(res.desc || res.photo ? '見つかりました' : '見つかりませんでした');
      } catch (err) { toast('検索できませんでした'); }
      rerenderFood(); return changed();
    }

    case 'pkGen': {
      if ((cur.packing || []).length && !confirm('いまのリストを作り直します。よろしいですか？')) return;
      cur.packing = generatePacking({ audience: cur.audience, nights: cur.days.length - 1, season: seasonOf(parseDate(cur.startDate)), tags: (cur.packOpts && cur.packOpts.tags) || [] });
      rerenderPack(); toast(`🎒 ${cur.packing.length}個の持ち物リストを作りました`); return changed();
    }
    case 'pkDel': cur.packing.splice(+b.closest('[data-p]').dataset.p, 1); rerenderPack(); return changed();
    case 'pkAdd': {
      const inp = $('#pkNew');
      if (!inp.value.trim()) return;
      cur.packing = cur.packing || [];
      cur.packing.push({ id: uid(), cat: 'じぶんで追加', text: inp.value.trim(), done: false });
      rerenderPack(); $('#pkNew').focus(); return changed();
    }
  }
}
function addItem() {
  const day = cur.days[edDay];
  const inp = $('#quickAdd');
  const title = inp ? inp.value.trim() : '';
  const last = day.items[day.items.length - 1];
  if (last && !last.move) last.move = last.kind === 'start' ? 'car' : 'walk';
  const it = newItem({ title });
  day.items.push(it);
  if (last && toMin(last.time) != null) {
    let tm = travelMin(last, it); if (tm == null) tm = 20;
    it.time = toHHMM(Math.ceil((toMin(last.time) + (+last.stay || 0) + tm) / 5) * 5);
  }
  rerenderItin(); changed();
  const q = $('#quickAdd'); if (q) q.focus();
  // 名前があれば自動で位置・写真を探す
  if (title && isLookupTarget(it)) {
    lookupPlace(searchName(it), cur).then((res) => {
      if (res.lat != null) { it.lat = res.lat; it.lng = res.lng; it.geoSrc = res.geoSrc; }
      if (res.desc && !it.desc) { it.desc = res.desc; it.descSrc = res.descSrc; }
      if (res.photo && !it.photo) it.photo = res.photo;
      if ($('#itin')) { rerenderItin(); changed(); }
    }).catch(() => {});
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && e.target.id === 'quickAdd') { e.preventDefault(); addItem(); }
  if (e.key === 'Enter' && !e.isComposing && e.target.id === 'pkNew') { e.preventDefault(); $('[data-act="pkAdd"]').click(); }
});

/* ---------- 写真えらび ---------- */
function pickPhoto(name) {
  const m = modal(`<h3>📷 写真を選ぶ</h3>
    <div class="row"><input id="ppq" value="${esc(name)}" placeholder="さがす言葉"><button class="btn primary" id="ppgo">検索</button></div>
    <div id="ppres" class="pp-grid"></div>
    <div class="pp-own">
      <label class="btn">📁 自分の写真を使う<input type="file" accept="image/*" hidden id="ppfile"></label>
      <div class="row"><input id="ppurl" placeholder="または画像のURLを貼り付け"><button class="btn" id="ppurlgo">使う</button></div>
    </div>
    <p class="help">検索結果は Wikimedia Commons / Wikipedia の写真です。作者・ライセンスは裏表紙に自動で表記されます。<br>しおりを販売・配布するときは、自分で撮った写真を使うのが安心です。</p>`, true);
  return new Promise((resolve) => {
    modalResolve = resolve;
    let results = [];
    const search = async () => {
      const q = $('#ppq', m).value.trim();
      const box = $('#ppres', m);
      if (!q) return;
      box.innerHTML = '<p class="muted">探しています…</p>';
      try {
        const [w, c] = await Promise.all([wikiSearch(q).catch(() => []), commonsPhotos(q, 18).catch(() => [])]);
        results = [...w.filter((x) => x.photo).slice(0, 3).map((x) => x.photo), ...c];
        const seen = new Set();
        results = results.filter((p) => !seen.has(p.url) && seen.add(p.url));
        box.innerHTML = results.length ? results.map((p, i) => `<button class="pp-item" data-pp="${i}" title="${esc(p.credit)}"><img src="${esc(p.url)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')
          : '<p class="muted">見つかりませんでした。言葉を変えてみてください（例：正式名称、地名＋名前）</p>';
      } catch (e) { box.innerHTML = '<p class="muted">検索できませんでした（ネット接続を確認してください）</p>'; }
    };
    m.addEventListener('click', (e) => {
      const it = e.target.closest('[data-pp]');
      if (it) closeModal(results[+it.dataset.pp]);
      if (e.target.id === 'ppgo') search();
      if (e.target.id === 'ppurlgo') { const u = $('#ppurl', m).value.trim(); if (/^https?:\/\//.test(u)) closeModal({ url: u, credit: '', own: true }); else toast('http から始まるURLを入れてください'); }
    });
    $('#ppq', m).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) search(); });
    $('#ppfile', m).addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { closeModal({ url: await resizeImage(f), credit: '', own: true }); } catch (err) { toast('画像を読み込めませんでした'); }
    });
    search();
  });
}

/* =========================================================
   持ち物リスト（無料ツール）
   ========================================================= */
function showPacking() {
  setBar('<button class="btn sm" data-bar="print">🖨️ 印刷</button>');
  document.title = '持ち物リスト｜' + CONFIG.appName;
  let st;
  try { st = JSON.parse(localStorage.getItem('shiori-packing')); } catch (e) { st = null; }
  st = st || { audience: 'family', nights: 1, season: seasonOf(new Date()), tags: [], theme: 'note', packing: [], checks: {} };
  const save = () => localStorage.setItem('shiori-packing', JSON.stringify(st));
  const freeThemes = THEMES.filter((t) => t.tier === 'free');
  const render = () => {
    loadThemeFonts(themeById(st.theme));
    const pseudo = { ...st, title: '持ち物リスト', days: [] };
    $('#pkPreview').innerHTML = st.packing.length ? renderBooklet(pseudo, { only: 'packing' }) : '<p class="empty">条件を選んで「リストを作る」を押してください</p>';
  };
  app.innerHTML = `<div class="packing-tool">
    <div class="card no-print"><div class="card-in">
      <h2 class="h2">🎒 持ち物リストを作る</h2>
      <div class="grid3">
        ${field('だれと', `<select id="pa">${Object.entries(AUDIENCES).map(([k, a]) => `<option value="${k}"${st.audience === k ? ' selected' : ''}>${a.icon} ${a.label}</option>`).join('')}</select>`)}
        ${field('泊数', `<select id="pn">${Array.from({ length: 8 }, (_, i) => `<option value="${i}"${+st.nights === i ? ' selected' : ''}>${i ? i + '泊' : '日帰り'}</option>`).join('')}</select>`)}
        ${field('季節', `<select id="ps">${[['spring', '🌸 春'], ['summer', '🌻 夏'], ['autumn', '🍁 秋'], ['winter', '⛄ 冬']].map(([k, l]) => `<option value="${k}"${st.season === k ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}
      </div>
      <div class="tag-grid">${Object.entries(PACKING.tags).map(([k, v]) => `<label class="tag-chk"><input type="checkbox" data-pt="${k}"${st.tags.includes(k) ? ' checked' : ''}> ${v.label}</label>`).join('')}</div>
      ${field('デザイン', `<select id="pt">${freeThemes.map((t) => `<option value="${t.id}"${st.theme === t.id ? ' selected' : ''}>${t.name}</option>`).join('')}</select>`)}
      <div class="row"><button class="btn primary" id="pgo">🎒 リストを作る</button><button class="btn" data-bar="print">🖨️ 印刷</button></div>
      <p class="help">リストの□はタップでチェックできます（この端末に保存）。</p>
    </div></div>
    <div id="pkPreview"></div>
  </div>`;
  render();
  app.onchange = (e) => {
    const el = e.target;
    if (el.id === 'pa') st.audience = el.value;
    if (el.id === 'pn') st.nights = +el.value;
    if (el.id === 'ps') st.season = el.value;
    if (el.id === 'pt') { st.theme = el.value; render(); }
    if (el.dataset.pt) { const s = new Set(st.tags); el.checked ? s.add(el.dataset.pt) : s.delete(el.dataset.pt); st.tags = [...s]; }
    save();
  };
  app.onclick = (e) => {
    if (e.target.id === 'pgo') { st.packing = generatePacking(st); st.checks = {}; save(); render(); toast(`${st.packing.length}個のリストを作りました`); }
    const c = e.target.closest('.chk[data-chk]');
    if (c) { st.checks[c.dataset.chk] = !st.checks[c.dataset.chk]; c.classList.toggle('on', st.checks[c.dataset.chk]); save(); }
  };
}

/* =========================================================
   起動
   ========================================================= */
$('#appName').textContent = CONFIG.appName;
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
$('#installBtn').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#installBtn').hidden = true; });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
route();

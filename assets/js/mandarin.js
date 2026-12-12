// Mandarin lesson cards (/mandarin/). Cards come from /mandarin/decks.json,
// built from Anki decks by _dev/build-mandarin.py. Progress lives in localStorage.

const KINDS = { rule: 'Sound rules', drill: 'Sound drills', swap: 'Word swaps', grammar: 'Grammar' };
const KEY = 'mandarin-cards';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let store = {};
try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* private mode */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ } };

let DECKS = [];
const st = {
  deck: store.deck, view: store.view || 'cards', dir: store.dir || 'h', kind: 'all',
  order: null, i: 0, flipped: false, py: store.py ?? true, yue: store.yue ?? true,
  rate: store.rate || '0.85', onlyNew: false, autoplay: false,
};
const known = (id) => (store.known || {})[id];
const setKnown = (id, v) => { store.known ||= {}; if (v) store.known[id] = 1; else delete store.known[id]; save(); };

// ---- speech -----------------------------------------------------------------
let voice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => /zh[-_]CN/i.test(v.lang)) || vs.find((v) => /^zh/i.test(v.lang)) || null;
  $('[data-voice-note]').textContent = voice
    ? `Voice: ${voice.name}. Audio uses your browser’s built-in Chinese voice.`
    : 'No Chinese voice found in this browser yet. On Mac or iPhone add one in Settings → Accessibility → Spoken Content; on Windows add the Chinese (Simplified) language pack.';
}
function say(t) {
  if (!t || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'zh-CN'; if (voice) u.voice = voice; u.rate = +st.rate;
  speechSynthesis.speak(u);
}
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
else $('[data-voice-note]').textContent = 'This browser has no speech support, so audio is off.';

// ---- state helpers ------------------------------------------------------------
const deck = () => DECKS.find((d) => d.id === st.deck) || DECKS[0];
const cards = () => deck().cards.filter((c) => st.kind === 'all' || c.k === st.kind);
const sayText = (c) => c.say ?? (c.h + (c.x ? '。' + c.x : ''));
const curCard = () => { const id = st.order && st.order[st.i]; return deck().cards.find((c) => c.id === id); };
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function resetOrder(rand) {
  let cs = cards(); if (st.onlyNew) cs = cs.filter((c) => !known(c.id));
  st.order = (rand ? shuffle(cs) : cs).map((c) => c.id); st.i = 0; st.flipped = false;
}

// ---- rendering ---------------------------------------------------------------------
function renderDecks() {
  $('[data-decks]').innerHTML = DECKS.map((d) => `<button type="button" data-d="${esc(d.id)}" aria-pressed="${d.id === deck().id}">${esc(d.title)}</button>`).join('');
}
function filtersHTML() {
  let h = '';
  if (deck().kind === 'bridge') h += ['all', ...Object.keys(KINDS)].map((k) => `<button type="button" class="m-chip" data-k="${k}" aria-pressed="${st.kind === k}">${k === 'all' ? 'All' : KINDS[k]}</button>`).join('');
  if (st.view === 'cards') h += `<button type="button" class="m-chip" data-act="shuf">Shuffle</button><button type="button" class="m-chip" data-act="onlyNew" aria-pressed="${st.onlyNew}">Hide known</button><button type="button" class="m-chip" data-act="reset">Clear progress</button>`;
  return `<div class="m-filters">${h}</div>`;
}
function vocabFront(c) {
  if (st.dir === 'e') return `<div class="m-en">${esc(c.e)}</div>`;
  if (st.dir === 'a') return `<div class="m-mid" aria-hidden="true">\u{1F50A}</div><div class="m-hint">Listen, then say the meaning</div>`;
  return `<div class="m-big zh" lang="zh-CN">${esc(c.h)}</div>`;
}
function vocabBack(c) {
  return `<div class="m-big m-big--sm zh" lang="zh-CN">${esc(c.h)}</div>
  <div class="m-py pyx">${esc(c.p)}</div><div class="m-en">${esc(c.e)}</div>
  ${c.c ? `<div class="m-yue yuex zh" lang="yue">粤 ${esc(c.c)}</div>` : ''}
  ${c.x ? `<div class="m-ex zh" lang="zh-CN">${esc(c.x)}</div><div class="m-exp pyx">${esc(c.xp)}</div>` : ''}`;
}
function renderCards() {
  const d = deck(); const byId = Object.fromEntries(d.cards.map((c) => [c.id, c]));
  if (!st.order) resetOrder(false);
  const ids = st.order.filter((id) => byId[id]);
  const all = cards(); const k = all.filter((c) => known(c.id)).length;
  const bar = `<div class="m-prog"><i style="width:${all.length ? (k / all.length) * 100 : 0}%"></i></div>
    <div class="m-stat"><span>${k} of ${all.length} known</span><span>${ids.length ? Math.min(st.i + 1, ids.length) + ' / ' + ids.length : ''}</span></div>`;
  if (st.i >= ids.length) {
    return filtersHTML() + `<div class="m-card m-done"><div class="m-mid"><span class="zh" lang="zh-CN">完成！</span> Round done.</div>
      <div class="m-ctrl"><button type="button" class="btn btn--solid" data-act="again">Go again</button></div></div>` + bar;
  }
  const c = byId[ids[st.i]];
  const body = d.kind === 'vocab'
    ? (st.flipped ? vocabBack(c) : vocabFront(c))
    : `<div class="m-mid zh m-ans">${esc(c.f)}</div>` + (st.flipped ? `<div class="m-back"><div class="m-mid zh m-ans">${esc(c.b)}</div></div>` : '');
  const tag = d.kind === 'vocab' ? d.title : KINDS[c.k] || c.k;
  return filtersHTML() + `<div class="m-card" data-act="flip" tabindex="0" role="button" aria-label="Flip card">
    <span class="m-tag">${esc(tag)}</span>${known(c.id) ? '<span class="m-known">✓ Known</span>' : ''}
    ${body}${st.flipped ? '' : '<div class="m-hint">Tap or press space to flip</div>'}</div>
    <div class="m-ctrl">
      <button type="button" class="btn" data-act="prev">← Back</button>
      <button type="button" class="btn btn--solid" data-act="say">\u{1F50A} Hear it</button>
      <button type="button" class="btn m-again" data-act="no">Again</button>
      <button type="button" class="btn m-got" data-act="yes">Got it ✓</button>
    </div>` + bar;
}
function renderList() {
  const d = deck(); const cs = cards();
  if (d.kind === 'vocab') {
    return filtersHTML() + `<table class="m-table"><thead><tr><th></th><th>汉字</th><th class="pyx">Pinyin</th><th>English</th><th class="yuex">Cantonese</th><th>Example</th></tr></thead><tbody>` +
      cs.map((c) => `<tr><td><button type="button" class="m-play" data-say="${esc(sayText(c))}" aria-label="Play ${esc(c.h)}">\u{1F50A}</button></td>
        <td class="m-h zh" data-l="汉字" lang="zh-CN">${esc(c.h)}</td><td class="m-py pyx" data-l="Pinyin">${esc(c.p)}</td><td data-l="English">${esc(c.e)}</td>
        <td class="yuex zh" data-l="Cantonese" lang="yue">${esc(c.c)}</td>
        <td data-l="Example">${c.x ? `<div class="zh" lang="zh-CN">${esc(c.x)}</div><div class="m-exp pyx" style="font-size:14px">${esc(c.xp)}</div>` : ''}</td></tr>`).join('') +
      `</tbody></table><p class="m-note">Example-sentence pinyin is machine-generated; trust the word pinyin first.</p>`;
  }
  const groups = st.kind === 'all' ? Object.keys(KINDS) : [st.kind];
  return filtersHTML() + groups.map((g) => {
    const gs = cs.filter((c) => c.k === g);
    if (!gs.length) return '';
    return `<h2 class="m-group">${KINDS[g]}<span>${gs.length}</span></h2><table class="m-table"><thead><tr><th></th><th>Prompt</th><th>Answer</th></tr></thead><tbody>` +
      gs.map((c) => `<tr><td>${c.say ? `<button type="button" class="m-play" data-say="${esc(c.say)}" aria-label="Play">\u{1F50A}</button>` : ''}</td>
        <td class="zh m-ans" data-l="Prompt">${esc(c.f)}</td><td class="zh m-ans" data-l="Answer" style="color:var(--accent)">${esc(c.b)}</td></tr>`).join('') + '</tbody></table>';
  }).join('');
}
function render() {
  renderDecks();
  document.body.classList.toggle('hidepy', !st.py);
  document.body.classList.toggle('hideyue', !st.yue);
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === st.view));
  const voc = deck().kind === 'vocab';
  $('[data-dir-wrap]').hidden = !(voc && st.view === 'cards');
  document.querySelectorAll('[data-vocab-only]').forEach((el) => { el.hidden = !voc; });
  $('[data-stage]').innerHTML = st.view === 'cards' ? renderCards() : renderList();
  if (st.view === 'cards' && st.dir === 'a' && voc && !st.flipped && st.autoplay) {
    st.autoplay = false; const c = curCard(); if (c) say(sayText(c).split('。')[0]);
  }
}

// ---- actions ---------------------------------------------------------------------------
const flip = () => { st.flipped = !st.flipped; render(); };
const step = (n) => { st.i = Math.max(0, st.i + n); st.flipped = false; st.autoplay = true; render(); };
const mark = (v) => { const c = curCard(); if (!c) return; setKnown(c.id, v); if (!v) st.order.push(c.id); step(1); };

function wire() {
  $('[data-decks]').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    st.deck = store.deck = b.dataset.d; save(); st.kind = 'all'; st.order = null; render();
  });
  document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { st.view = store.view = b.dataset.view; save(); render(); }; });
  const dir = $('[data-dir]'); dir.value = st.dir;
  dir.onchange = (e) => { st.dir = store.dir = e.target.value; save(); st.flipped = false; st.autoplay = true; render(); };
  const py = $('[data-py]'); py.checked = st.py; py.onchange = (e) => { st.py = store.py = e.target.checked; save(); render(); };
  const yue = $('[data-yue]'); yue.checked = st.yue; yue.onchange = (e) => { st.yue = store.yue = e.target.checked; save(); render(); };
  const rate = $('[data-rate]'); rate.value = st.rate; rate.onchange = (e) => { st.rate = store.rate = e.target.value; save(); };

  $('[data-stage]').addEventListener('click', (e) => {
    const t = e.target.closest('[data-say],[data-k],[data-act]'); if (!t) return;
    if (t.dataset.say !== undefined) return say(t.dataset.say);
    if (t.dataset.k) { st.kind = t.dataset.k; st.order = null; return render(); }
    switch (t.dataset.act) {
      case 'flip': return flip();
      case 'say': { const c = curCard(); return c && say(sayText(c)); }
      case 'prev': return step(-1);
      case 'yes': return mark(true);
      case 'no': return mark(false);
      case 'shuf': case 'again': resetOrder(true); return render();
      case 'onlyNew': st.onlyNew = !st.onlyNew; resetOrder(false); return render();
      case 'reset': deck().cards.forEach((c) => setKnown(c.id, false)); resetOrder(false); return render();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (st.view !== 'cards' || e.metaKey || e.ctrlKey || e.altKey || /SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const onCard = e.target.dataset?.act === 'flip';
    if (e.key === ' ' || e.key === 'Enter') { if (e.target.tagName === 'BUTTON' || e.target.tagName === 'A' || e.target.tagName === 'SUMMARY') return; if (!onCard && e.key === 'Enter') return; e.preventDefault(); flip(); }
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === '1') mark(false);
    else if (e.key === '2') mark(true);
    else if (e.key === 'p' || e.key === 'P') { const c = curCard(); if (c) say(sayText(c)); }
  });
}

fetch('/mandarin/decks.json')
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((data) => {
    DECKS = data;
    if (!DECKS.length) { $('[data-stage]').innerHTML = '<p class="m-note">No decks yet.</p>'; return; }
    wire(); render();
  })
  .catch(() => { $('[data-stage]').innerHTML = '<p class="m-note">Couldn’t load the cards. Try reloading the page.</p>'; });

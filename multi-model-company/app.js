'use strict';

/* مجلس — client
   كل اللي بيحصل هنا عرض. المفاتيح والنداءات كلها على السيرفر. */

const EXAMPLES = [
  'اكتب لي بوست قصير عن التضخم في مصر لجمهور فيسبوك',
  'قارن بين خطة مذاكرة ٣ أيام وخطة ٧ أيام لمادة فيزيكس قبل الفاينل',
  'اقترح اسم وهوية لموقع بيع موديلات AI',
];

const q = (sel, root = document) => root.querySelector(sel);

const state = {
  config: null,
  models: [],
  running: false,
  panels: new Map(),
  manager: null,
  startedAt: 0,
  ticker: null,
};

init();

async function init() {
  bindStatic();
  const [cfg, mdl] = await Promise.all([
    fetch('/api/config').then((r) => r.json()).catch(() => null),
    fetch('/api/models').then((r) => r.json()).catch(() => ({ models: [] })),
  ]);

  if (!cfg) {
    q('#council').innerHTML = '<p class="empty">مقدرتش أقرا إعدادات السيرفر. اتأكد إنه شغال.</p>';
    return;
  }

  state.config = cfg;
  state.models = mdl.models && mdl.models.length ? mdl.models : [];

  renderMode(cfg, mdl.source);
  renderCouncil(cfg);
  renderExamples();
  loadGallery();

  const params = new URLSearchParams(location.search);
  if (params.get('autorun')) {
    const task = params.get('task') || EXAMPLES[0];
    q('#task').value = task;
    setTimeout(run, 350);
  }
}

/* ---------------- static wiring ---------------- */

function bindStatic() {
  q('#run').addEventListener('click', run);

  q('#task').addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      run();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && document.activeElement !== q('#task')) {
      e.preventDefault();
      run();
    }
  });
}

function renderMode(cfg, modelSource) {
  const chip = q('#mode-chip');
  const text = q('#mode-text');
  const fine = q('#fineprint');
  const foot = q('#foot-mode');

  if (cfg.mode === 'live') {
    chip.classList.add('live');
    text.textContent = `متصل بـ ${cfg.provider}`;
    fine.innerHTML =
      `<strong>متصل حقيقي.</strong> النداءات بتروح لـ ${cfg.provider} من السيرفر، والمفتاح مش بيوصل للمتصفح. ` +
      `قائمة الموديلات: ${modelSource === 'provider' ? 'من المزوّد' : 'قائمة مبدئية — المزوّد مردّش على /models'}.`;
    foot.textContent = `live · ${cfg.provider}`;
  } else {
    text.textContent = 'وضع العرض التجريبي';
    fine.innerHTML =
      '<strong>وضع العرض:</strong> الردود المكتوبة في الصفحة دي مكتوبة مسبقًا، عشان تقدر تشوف الشكل من غير مفتاح ' +
      'ومن غير أي تكلفة. حط <strong>AI_API_KEY</strong> و<strong>AI_BASE_URL</strong> في ملف .env وهتشتغل على مزوّد حقيقي ' +
      'بنفس الكود بالظبط.';
    foot.textContent = 'demo · مفيش مفتاح';
  }
}

function renderExamples() {
  const box = q('#examples');
  box.innerHTML = '';
  for (const text of EXAMPLES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'example';
    b.textContent = text;
    b.addEventListener('click', () => {
      q('#task').value = text;
      q('#task').focus();
    });
    box.appendChild(b);
  }
}

/* ---------------- panels ---------------- */

function fillModels(select, preferred) {
  const list = state.models.slice();
  if (!list.length) list.push(preferred || 'default');
  select.innerHTML = '';
  for (const id of list) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = id;
    select.appendChild(opt);
  }
  // موديل افتراضي مش موجود عند المزوّد = أول موديل عنده، مش اسم هيترفض
  select.value = list.includes(preferred) ? preferred : list[0];
}

function renderCouncil(cfg) {
  const council = q('#council');
  council.innerHTML = '';
  state.panels.clear();

  for (const spec of cfg.panels) {
    const card = document.createElement('article');
    card.className = 'panel';
    card.dataset.panel = spec.id;
    card.dataset.accent = spec.accent;
    card.dataset.state = 'idle';
    card.innerHTML = `
      <div class="panel-head">
        <div class="panel-id">
          <span class="dot"></span>
          <h3>${spec.label}</h3>
          <span class="tag">${spec.tag}</span>
        </div>
        <select class="model-select" aria-label="موديل ${spec.label}"></select>
      </div>
      <div class="panel-body placeholder">جاهز. لسه مفيش شغل.</div>
      <div class="panel-foot">
        <span class="status"><span class="sdot"></span><span class="stext">جاهز</span></span>
        <span class="handoff"></span>
      </div>`;

    const refs = {
      spec,
      card,
      body: q('.panel-body', card),
      status: q('.stext', card),
      handoff: q('.handoff', card),
      select: q('select', card),
      text: '',
    };
    fillModels(refs.select, spec.defaultModel);
    state.panels.set(spec.id, refs);
    council.appendChild(card);
  }

  const slot = q('#manager-slot');
  const m = cfg.manager;
  const card = document.createElement('article');
  card.className = 'panel manager';
  card.dataset.panel = m.id;
  card.dataset.accent = m.accent;
  card.dataset.state = 'idle';
  card.innerHTML = `
    <div class="panel-head">
      <div class="panel-id">
        <span class="dot"></span>
        <h3>${m.label}</h3>
        <span class="tag">${m.tag}</span>
      </div>
      <div class="received" data-received>مستني مخرجات الفريق.</div>
      <select class="model-select" aria-label="موديل المدير"></select>
    </div>
    <div class="panel-body placeholder">هيكتب الإجابة النهائية بعد ما الأربعة يخلصوا.</div>
    <div class="panel-foot">
      <span class="status"><span class="sdot"></span><span class="stext">جاهز</span></span>
      <span class="handoff"></span>
    </div>`;

  state.manager = {
    spec: m,
    card,
    body: q('.panel-body', card),
    status: q('.stext', card),
    handoff: q('.handoff', card),
    select: q('select', card),
    received: q('[data-received]', card),
    text: '',
  };
  fillModels(state.manager.select, m.defaultModel);
  slot.innerHTML = '';
  slot.appendChild(card);
}

/* ---------------- run ---------------- */

async function run() {
  if (state.running) return;

  const task = q('#task').value.trim();
  if (!task) {
    q('#task').focus();
    q('#task').style.borderColor = 'rgba(242,113,126,.55)';
    setTimeout(() => (q('#task').style.borderColor = ''), 1200);
    return;
  }

  resetForRun();
  state.running = true;
  setBusy(true);

  const payload = { task, panels: {}, managerModel: state.manager.select.value };
  for (const [id, ref] of state.panels) payload.panels[id] = ref.select.value;

  let response;
  try {
    response = await fetch('/api/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    fatal(`مقدرتش أوصل للسيرفر: ${err.message}`);
    endRun();
    return;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    fatal(body.error || 'التشغيل فشل');
    endRun();
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut;
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const raw = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        handleEvent(raw);
      }
    }
  } catch (err) {
    fatal(`الاتصال اتقطع: ${err.message}`);
  }

  endRun();
}

function endRun() {
  state.running = false;
  setBusy(false);
  if (state.ticker) {
    clearInterval(state.ticker);
    state.ticker = null;
  }
  loadGallery();
}

function setBusy(busy) {
  const btn = q('#run');
  btn.disabled = busy;
  q('.btn-label', btn).textContent = busy ? 'المجلس شغال…' : 'شغّل المجلس';
  q('.btn-keys', btn).style.visibility = busy ? 'hidden' : 'visible';
}

function resetForRun() {
  q('#timeline').innerHTML = '';
  for (const ref of state.panels.values()) {
    ref.text = '';
    ref.card.dataset.state = 'waiting';
    ref.body.classList.add('placeholder');
    ref.body.textContent = 'مستني دوره…';
    ref.handoff.textContent = '';
    ref.status.textContent = 'مستني';
  }
  const m = state.manager;
  m.text = '';
  m.card.dataset.state = 'waiting';
  m.body.classList.add('placeholder');
  m.body.textContent = 'مستني الأربعة يخلصوا…';
  m.handoff.textContent = '';
  m.status.textContent = 'مستني';
  m.received.innerHTML = '<span>مستني مخرجات الفريق.</span>';
  state.startedAt = Date.now();

  state.ticker = setInterval(tick, 120);
}

function tick() {
  const elapsed = ((Date.now() - state.startedAt) / 1000).toFixed(1);
  for (const ref of state.panels.values()) {
    if (ref.card.dataset.state === 'running') ref.status.textContent = `${elapsed} ث`;
  }
  if (state.manager.card.dataset.state === 'running') {
    state.manager.status.textContent = `${elapsed} ث`;
  }
}

/* ---------------- SSE ---------------- */

function handleEvent(raw) {
  let event = 'message';
  const dataLines = [];
  for (const line of raw.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    else if (line.startsWith(':')) continue;
  }
  if (!dataLines.length) return;
  let payload;
  try {
    payload = JSON.parse(dataLines.join('\n'));
  } catch {
    return;
  }
  route(event, payload);
}

function route(event, p) {
  switch (event) {
    case 'run_start':
      addTimeline({
        accent: 'gold',
        who: 'المجلس',
        what: `بدأ التشغيل على ${p.panels.length} نماذج بالتوازي.`,
      });
      break;

    case 'panel_start': {
      const ref = state.panels.get(p.panel);
      if (!ref) break;
      ref.card.dataset.state = 'running';
      ref.body.classList.remove('placeholder');
      ref.body.textContent = '';
      ref.text = '';
      ref.status.textContent = 'بيكتب…';
      appendCaret(ref.body, ref.card.dataset.accent);
      break;
    }

    case 'panel_delta': {
      const ref = state.panels.get(p.panel);
      if (!ref) break;
      ref.text += p.text;
      paintStreaming(ref.body, ref.text);
      break;
    }

    case 'panel_done': {
      const ref = state.panels.get(p.panel);
      if (!ref) break;
      ref.card.dataset.state = 'done';
      ref.body.classList.remove('placeholder');
      ref.body.textContent = p.text;
      ref.status.textContent = `${(p.ms / 1000).toFixed(1)} ث · ${p.chars} حرف`;
      ref.handoff.textContent = p.handoff;
      addTimeline({
        accent: ref.card.dataset.accent,
        who: `${ref.spec.label} سلّم للمدير`,
        what: p.handoff,
        time: `${(p.ms / 1000).toFixed(1)} ث`,
      });
      break;
    }

    case 'panel_error': {
      const ref = state.panels.get(p.panel);
      if (!ref) break;
      ref.card.dataset.state = 'error';
      ref.body.classList.remove('placeholder');
      ref.body.innerHTML = `<span class="err">${escapeHtml(p.message)}</span>`;
      ref.status.textContent = 'فشل';
      ref.handoff.textContent = 'مفيش تسليم';
      addTimeline({
        accent: 'rose',
        who: `${ref.spec.label} — فشل`,
        what: p.message,
        time: `${(p.ms / 1000).toFixed(1)} ث`,
      });
      break;
    }

    case 'manager_start': {
      const m = state.manager;
      m.card.dataset.state = 'running';
      m.body.classList.remove('placeholder');
      m.body.textContent = '';
      m.text = '';
      m.status.textContent = 'بيقرا وبيحكم…';
      appendCaret(m.body, 'gold');
      if (p.receivedFrom && p.receivedFrom.length) {
        m.received.innerHTML =
          `<span>استلم من ${p.receivedFrom.length}:</span>` +
          p.receivedFrom.map((r) => `<span class="who">${r.label}</span>`).join('');
        addTimeline({
          accent: 'gold',
          who: 'المدير استلم من الفريق',
          what: `استلم ${p.receivedFrom.length} مخرجات (${p.receivedFrom.map((r) => r.label).join('، ')}) وبدأ يكتب الإجابة النهائية.`,
        });
      }
      break;
    }

    case 'manager_delta': {
      const m = state.manager;
      m.text += p.text;
      paintStreaming(m.body, m.text);
      break;
    }

    case 'manager_done': {
      const m = state.manager;
      m.card.dataset.state = 'done';
      m.body.classList.remove('placeholder');
      m.body.textContent = p.text;
      m.status.textContent = `${(p.ms / 1000).toFixed(1)} ث · ${p.chars} حرف`;
      m.handoff.textContent = p.handoff || 'الإجابة النهائية';
      addTimeline({
        accent: 'gold',
        who: 'المدير — الإجابة النهائية',
        what: p.handoff || 'سلّم الإجابة النهائية',
        time: `${(p.ms / 1000).toFixed(1)} ث`,
      });
      break;
    }

    case 'manager_error': {
      const m = state.manager;
      m.card.dataset.state = 'error';
      m.body.innerHTML = `<span class="err">${escapeHtml(p.message)}</span>`;
      m.status.textContent = 'فشل';
      break;
    }

    case 'run_done':
      addTimeline({
        accent: 'teal',
        who: 'خلصت',
        what: `الجلسة كاملة في ${(p.totalMs / 1000).toFixed(1)} ثانية${p.saved ? ' — واتحفظت في المعرض' : ''}.`,
        time: `${(p.totalMs / 1000).toFixed(1)} ث`,
      });
      break;

    case 'warn':
      addTimeline({ accent: 'rose', who: 'تنبيه', what: p.message });
      break;

    case 'fatal':
      fatal(p.message);
      break;

    default:
      break;
  }
}

function paintStreaming(body, text) {
  body.textContent = visibleText(text);
  appendCaret(body, body.parentElement.dataset.accent);
  body.scrollTop = body.scrollHeight;
}

/* سطر «تسليم:» بيتشال من النص المعروض وبيظهر في سطر التسليم تحت اللوحة */
function visibleText(text) {
  const idx = text.search(/(^|\n)\s*تسليم\s*[:：]/);
  return idx >= 0 ? text.slice(0, idx).replace(/\s+$/, '') : text;
}

function appendCaret(body, accent) {
  const caret = document.createElement('span');
  caret.className = 'caret';
  body.appendChild(caret);
}

function fatal(message) {
  addTimeline({ accent: 'rose', who: 'خطأ', what: message });
}

/* ---------------- timeline ---------------- */

function addTimeline({ accent, who, what, time }) {
  const list = q('#timeline');
  const empty = q('.empty', list);
  if (empty) empty.remove();
  const li = document.createElement('li');
  li.dataset.accent = accent || 'gold';
  li.innerHTML =
    `<span class="who">${escapeHtml(who)}</span>` +
    `<span class="what">${escapeHtml(what || '')}</span>` +
    (time ? `<span class="t">${escapeHtml(time)}</span>` : '');
  list.appendChild(li);
}

/* ---------------- gallery ---------------- */

async function loadGallery() {
  const box = q('#runs-list');
  let runs = [];
  try {
    const res = await fetch('/api/runs?limit=9');
    const json = await res.json();
    runs = json.runs || [];
  } catch {
    box.innerHTML = '<p class="empty">مقدرتش أقرا الجلسات المحفوظة.</p>';
    return;
  }

  if (!runs.length) {
    box.innerHTML = '<p class="empty">لسه مفيش جلسات. أول تشغيل هيتحفظ هنا لوحده.</p>';
    return;
  }

  box.innerHTML = '';
  for (const run of runs) {
    box.appendChild(runCard(run));
  }
}

function runCard(run) {
  const card = document.createElement('article');
  card.className = 'run-card';
  card.tabIndex = 0;

  const managerText = (run.manager && run.manager.text) || '';
  const models = (run.panels || []).map((p) => p.model);
  if (run.manager && run.manager.model) models.push(run.manager.model);

  card.innerHTML = `
    <p class="run-task">${escapeHtml(run.task)}</p>
    <div class="run-meta">
      <span class="tag ${run.mode === 'live' ? 'live' : 'demo'}">${run.mode === 'live' ? 'حقيقي' : 'تجريبي'}</span>
      <span>${timeAgo(run.startedAt)}</span>
      <span>· ${((run.totalMs || 0) / 1000).toFixed(1)} ث</span>
      <span>· ${(run.panels || []).length + 1} نماذج</span>
    </div>
    <p class="run-excerpt">${escapeHtml(managerText)}</p>
    <div class="run-models">${models.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}</div>
    <div class="run-more"></div>`;

  const more = q('.run-more', card);
  const dl = document.createElement('dl');
  for (const p of run.panels || []) {
    const dt = document.createElement('dt');
    dt.textContent = `${p.label} — ${p.model}`;
    const dd = document.createElement('dd');
    dd.textContent = p.error ? `فشل: ${p.error}` : p.text || '—';
    dl.append(dt, dd);
  }
  if (run.manager) {
    const dt = document.createElement('dt');
    dt.textContent = `المدير — ${run.manager.model}`;
    const dd = document.createElement('dd');
    dd.textContent = run.manager.text || '—';
    dl.append(dt, dd);
  }
  more.appendChild(dl);

  const toggle = () => card.classList.toggle('open');
  card.addEventListener('click', toggle);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  });

  return card;
}

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff)) return '';
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'دلوقتي';
  if (mins < 60) return `من ${mins} دقيقة`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `من ${hours} ساعة`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'امبارح';
  return `من ${days} أيام`;
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

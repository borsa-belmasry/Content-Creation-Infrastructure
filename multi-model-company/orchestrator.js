'use strict';

/**
 * المجلس — orchestrator
 *
 * Runs several models at the same time on one task, then a manager model
 * reads every output and writes the final answer. Every step emits an event
 * so the browser can show the handoff live.
 *
 * Provider-agnostic: talks plain OpenAI-compatible /chat/completions.
 * The key never leaves this process.
 */

const store = require('./store');
const demo = require('./demo-runs');

const CALL_TIMEOUT_MS = Number(process.env.CALL_TIMEOUT_MS || 180000);

const PANELS = [
  {
    id: 'researcher',
    label: 'الباحث',
    tag: 'حقائق وسياق',
    accent: 'amber',
    defaultModel: 'gemini-4-argon',
    system:
      'إنت «الباحث» في مجلس من أربع نماذج ذكاء اصطناعي بيشتغلوا على مهمة واحدة. ' +
      'شغلك تجيب المادة الخام: الحقائق، الأرقام، التواريخ، الأمثلة، وأي حاجة لازم تتأكد قبل الإجابة. ' +
      'مهم إنك تقول بصراحة لما تكون حاجة مش متأكد منها. متكتبش إجابة نهائية ومتجمّلش. ' +
      'اكتب من ٨٠ لـ ١٤٠ كلمة بالعامية المصرية، وآخر سطر في ردك لازم يكون بالشكل ده بالظبط: ' +
      '"تسليم: <جملة واحدة قصيرة بتقول فيها إيه اللي سلّمته>"',
  },
  {
    id: 'analyst',
    label: 'المحلل',
    tag: 'أرقام ومنطق',
    accent: 'teal',
    defaultModel: 'gpt-6.2-sol',
    system:
      'إنت «المحلل» في مجلس من أربع نماذج ذكاء اصطناعي بيشتغلوا على مهمة واحدة. ' +
      'شغلك تفكّك المهمة لأجزائها، تقارن الخيارات، تحسب بالأرقام لو فيها أرقام، ' +
      'وتقول أي خيار أقوى وليه. متكررش كلام حد، ومتكتبش إجابة نهائية. ' +
      'اكتب من ٨٠ لـ ١٤٠ كلمة بالعامية المصرية، وآخر سطر في ردك لازم يكون بالشكل ده بالظبط: ' +
      '"تسليم: <جملة واحدة قصيرة بتقول فيها إيه اللي سلّمته>"',
  },
  {
    id: 'writer',
    label: 'الكاتب',
    tag: 'صياغة وإيقاع',
    accent: 'violet',
    defaultModel: 'claude-sonnet-5.5',
    system:
      'إنت «الكاتب» في مجلس من أربع نماذج ذكاء اصطناعي بيشتغلوا على مهمة واحدة. ' +
      'شغلك تكتب مسودة جاهزة للاستخدام بالعامية المصرية: جُمل قصيرة، إيقاع كويس، من غير مقدمات فاضية ' +
      'ومن غير كلام منمنم. اكتب زي ما بتتكلم، ومتشرحش إنك بتكتب مسودة. ' +
      'اكتب من ٨٠ لـ ١٤٠ كلمة، وآخر سطر في ردك لازم يكون بالشكل ده بالظبط: ' +
      '"تسليم: <جملة واحدة قصيرة بتقول فيها إيه اللي سلّمته>"',
  },
  {
    id: 'critic',
    label: 'الناقد',
    tag: 'ثغرات ومخاطر',
    accent: 'rose',
    defaultModel: 'grok-4.7',
    system:
      'إنت «الناقد» في مجلس من أربع نماذج ذكاء اصطناعي بيشتغلوا على مهمة واحدة. ' +
      'شغلك تدوّر على اللي ممكن يبوّظ الشغل: افتراضات مش مثبتة، أرقام مش متأكد منها، نبرة غلط، ' +
      'حاجة ممكن تضايق الجمهور، أو خطر لو اتنشرت كده. قول ٣ نقط بالكتير، كل واحدة سطر. ' +
      'متكتبش إجابة بديلة، انت بتحكم مش بتكتب. ' +
      'اكتب من ٨٠ لـ ١٤٠ كلمة بالعامية المصرية، وآخر سطر في ردك لازم يكون بالشكل ده بالظبط: ' +
      '"تسليم: <جملة واحدة قصيرة بتقول فيها إيه اللي سلّمته>"',
  },
];

const MANAGER = {
  id: 'manager',
  label: 'المدير',
  tag: 'الحكم النهائي',
  accent: 'gold',
  defaultModel: 'claude-opus-5.5',
  system:
    'إنت «المدير» في مجلس من أربع نماذج ذكاء اصطناعي. هتستلم مخرجات أربعة نماذج اشتغلوا على نفس المهمة: ' +
    'باحث، محلل، كاتب، ناقد. مهمتك تكتب الإجابة النهائية اللي المستخدم هيقراها. ' +
    'خد أقوى حاجة من كل واحد، وسيب اللي مش نافع، وصلّح اللي الناقد شاور عليه. ' +
    'لو في خلاف بينهم، قول مين الأصح وليه في سطر واحد. ' +
    'اكتب بالعامية المصرية، جُمل قصيرة، وابدأ بالإجابة على طول من غير أي مقدمة. ' +
    'من ١٥٠ لـ ٢٥٠ كلمة. متقولش "المخرج الأول قال" ولا "النموذج الفلاني" — إنت بتحكم، مش بتحكي. ' +
    'آخر سطر في ردك لازم يكون بالشكل ده بالظبط: ' +
    '"تسليم: <جملة واحدة قصيرة بتقول فيها إيه اللي سلّمته>"',
};

const FALLBACK_MODELS = [
  'claude-opus-5.5',
  'claude-sonnet-5.5',
  'claude-haiku-5.5',
  'gpt-6.3-astra',
  'gpt-6.2-sol',
  'gpt-6.1-terra',
  'gemini-4-argon',
  'gemini-4-carbon',
  'gemini-3.8-flash',
  'grok-4.7',
  'kimi-k3.1-pro',
  'deepseek-v4',
  'deepseek-v4-flash',
  'qwen-3.8-max',
  'glm-5.4',
];

/** Pulls the trailing "تسليم: ..." line out of a model answer. */
function splitHandoff(text) {
  const lines = String(text || '').split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line) continue;
    const m = line.match(/^تسليم\s*[:：]\s*(.+)$/);
    if (m) {
      const clean = lines.slice(0, i).join('\n').trim();
      return { clean: clean || text.trim(), handoff: m[1].trim() };
    }
    break;
  }
  return { clean: String(text || '').trim(), handoff: '' };
}

function countChars(text) {
  return String(text || '').replace(/\s+/g, ' ').trim().length;
}

/** Streams text deltas from an OpenAI-compatible endpoint. */
async function* chatStream({ baseUrl, apiKey, model, messages, temperature = 0.5, signal }) {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages, stream: true, temperature }),
    signal,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`المزوّد رجّع ${res.status}: ${body.slice(0, 240)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let cut;
    while ((cut = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      let json;
      try {
        json = JSON.parse(payload);
      } catch {
        continue;
      }
      const choice = json.choices && json.choices[0];
      const delta = choice && choice.delta && choice.delta.content;
      if (delta) yield delta;
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function tokenize(text) {
  return String(text).match(/\S+\s*/g) || [];
}

/**
 * One worker panel: streams its answer and reports what it handed over.
 */
async function runPanel({ panel, task, mode, provider, emit }) {
  const started = Date.now();
  let text = '';

  emit('panel_start', { panel: panel.id, label: panel.label, model: panel.model });

  try {
    if (mode === 'demo') {
      const script = demo.panelText(panel.id, task);
      for (const token of tokenize(script)) {
        text += token;
        emit('panel_delta', { panel: panel.id, text: token });
        await sleep(28 + Math.random() * 40);
      }
    } else {
      const stream = chatStream({
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        model: panel.model,
        messages: [
          { role: 'system', content: panel.system },
          {
            role: 'user',
            content:
              `المهمة اللي المجلس شغال عليها:\n"""${task}"""\n\n` +
              `دورك: ${panel.label} — ${panel.tag}. اشتغل على دورك بس.`,
          },
        ],
      });
      for await (const delta of stream) {
        text += delta;
        emit('panel_delta', { panel: panel.id, text: delta });
      }
    }
  } catch (err) {
    const ms = Date.now() - started;
    emit('panel_error', { panel: panel.id, message: String(err.message || err), ms });
    return { id: panel.id, label: panel.label, model: panel.model, text, ms, handoff: '', error: String(err.message || err) };
  }

  const ms = Date.now() - started;
  const { clean, handoff } = splitHandoff(text);
  const finalHandoff = handoff || `سلّم ${countChars(clean)} حرف من ${panel.tag}`;

  emit('panel_done', {
    panel: panel.id,
    ms,
    chars: countChars(clean),
    text: clean,
    handoff: finalHandoff,
  });

  return { id: panel.id, label: panel.label, model: panel.model, text: clean, ms, handoff: finalHandoff };
}

async function runManager({ manager, task, outputs, mode, provider, emit }) {
  const started = Date.now();
  const good = outputs.filter((o) => o.text && !o.error);

  const blocks = outputs
    .map((o) =>
      o.error
        ? `[${o.label} — ${o.model}]\n(فشل: ${o.error})`
        : `[${o.label} — ${o.model}]\n${o.text}`
    )
    .join('\n\n');

  const prompt =
    `المهمة:\n"""${task}"""\n\n` +
    `دي مخرجات ${outputs.length} نماذج اشتغلوا عليها في نفس الوقت:\n\n${blocks}\n\n` +
    'اكتب الإجابة النهائية.';

  let text = '';
  emit('manager_start', {
    model: manager.model,
    receivedFrom: good.map((o) => ({ id: o.id, label: o.label, handoff: o.handoff })),
  });

  try {
    if (mode === 'demo') {
      const script = demo.managerText(task, outputs);
      for (const token of tokenize(script)) {
        text += token;
        emit('manager_delta', { text: token });
        await sleep(16 + Math.random() * 30);
      }
    } else {
      const stream = chatStream({
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        model: manager.model,
        messages: [
          { role: 'system', content: manager.system },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
      });
      for await (const delta of stream) {
        text += delta;
        emit('manager_delta', { text: delta });
      }
    }
  } catch (err) {
    const ms = Date.now() - started;
    emit('manager_error', { message: String(err.message || err), ms });
    return { model: manager.model, text, ms, error: String(err.message || err) };
  }

  const ms = Date.now() - started;
  const { clean, handoff } = splitHandoff(text);
  emit('manager_done', { ms, chars: countChars(clean), text: clean, handoff });
  return { model: manager.model, text: clean, ms, handoff };
}

/**
 * Runs the whole council. `emit(eventName, payload)` writes to the browser.
 */
async function runCouncil({ runId, task, panelSpecs, managerSpec, mode, provider, emit }) {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();

  emit('run_start', {
    runId,
    task,
    mode,
    startedAt,
    panels: panelSpecs.map((p) => ({ id: p.id, label: p.label, model: p.model, accent: p.accent })),
    manager: { model: managerSpec.model },
  });

  const outputs = await Promise.all(
    panelSpecs.map((panel) => runPanel({ panel, task, mode, provider, emit }))
  );

  const managerOutput = await runManager({
    manager: managerSpec,
    task,
    outputs,
    mode,
    provider,
    emit,
  });

  const run = {
    id: runId,
    task,
    startedAt,
    mode,
    provider: mode === 'demo' ? 'demo' : provider.host,
    panels: outputs,
    manager: managerOutput,
    totalMs: Date.now() - t0,
  };

  let saved = false;
  try {
    await store.save(run);
    saved = true;
  } catch (err) {
    emit('warn', { message: `مقدرتش أحفظ الجلسة: ${err.message}` });
  }

  emit('run_done', { runId, saved, totalMs: run.totalMs });
  return run;
}

module.exports = {
  PANELS,
  MANAGER,
  FALLBACK_MODELS,
  runCouncil,
  splitHandoff,
  countChars,
  CALL_TIMEOUT_MS,
};

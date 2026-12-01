(() => {
  'use strict';

  const template = 'Create a 3D icon of {subject} with softly rounded edges. Use {surface} in {color}. Show the icon {view}. Use soft studio lighting from the upper left, a gentle contact shadow, and a neutral background. Center the icon in a square composition.';
  const defaults = {
    subject: 'wireless headphones', shape: 'cube', material: 'ceramic',
    gloss: 1, yaw: 30, pitch: 15, color: '#9BBCA6', template
  };
  const angles = { yaw: [0, 15, 30, 45], pitch: [0, 15, 35] };
  const shapeNames = { cube: '둥근 큐브', sphere: '구' };
  const materials = { clay: '클레이', ceramic: '세라믹', acrylic: '아크릴' };
  const glossNames = ['무광', '은은한 광택', '유광'];
  const surfaces = {
    clay: [
      'fine-grained matte clay with soft, diffuse highlights',
      'smooth satin clay with a subtle sheen over its fine grain',
      'polished clay with a glossy sealed finish and defined highlights'
    ],
    ceramic: [
      'matte unglazed ceramic with a fine porcelain texture',
      'satin-glazed ceramic with soft, broad highlights',
      'gloss-glazed ceramic with crisp reflections on its smooth surface'
    ],
    acrylic: [
      'frosted translucent acrylic with diffuse highlights and hazy edges',
      'satin translucent acrylic with soft reflections and light-tinted edges',
      'polished translucent acrylic with sharp reflections and luminous tinted edges'
    ]
  };
  const slots = ['subject', 'surface', 'view', 'color'];
  const slotPattern = /(\{(?:subject|surface|view|color)\})/g;
  const storageKey = 'icon-studio.editor.v1';

  function templateError(value) {
    if (typeof value !== 'string' || !value.trim()) return '템플릿을 입력해 주세요.';
    const invalid = slots.filter(key => value.split(`{${key}}`).length !== 2);
    return invalid.length ? `${invalid.map(key => `{${key}}`).join(', ')} 블록을 각각 한 번씩 넣어 주세요.` : '';
  }

  function readState(raw, colors) {
    const next = { ...defaults };
    if (!raw || typeof raw !== 'object') return next;
    if (typeof raw.subject === 'string') next.subject = raw.subject;
    if (Object.hasOwn(shapeNames, raw.shape)) next.shape = raw.shape;
    if (Object.hasOwn(materials, raw.material)) next.material = raw.material;
    if ([0, 1, 2].includes(raw.gloss)) next.gloss = raw.gloss;
    for (const axis of ['yaw', 'pitch']) {
      if (angles[axis].includes(raw[axis])) next[axis] = raw[axis];
    }
    const color = typeof raw.color === 'string' && raw.color.toUpperCase();
    if (/^#[A-F0-9]{6}$/.test(color) && colors.has(color)) next.color = color;
    if (!templateError(raw.template)) next.template = raw.template;
    return next;
  }

  function buildBlocks(state, colorName) {
    const yaw = state.yaw === 0 ? 'directly from the front' : `from ${state.yaw}° to the right of a straight-on front view, revealing its right side`;
    const pitch = state.pitch === 0 ? 'at eye level (0° elevation)' : `looking down from ${state.pitch}° above eye level`;
    return {
      subject: state.subject.trim() || '[subject]',
      surface: surfaces[state.material][state.gloss],
      view: `${yaw}, ${pitch}`,
      color: colorName ? `${colorName} (${state.color})` : `the exact color ${state.color}`
    };
  }

  function composePrompt(state, colorName) {
    const blocks = buildBlocks(state, colorName);
    return state.template.split(slotPattern).map((part, index) => (
      index % 2 ? { key: part.slice(1, -1), text: blocks[part.slice(1, -1)] } : { text: part }
    ));
  }

  // The block mapping can also be checked without a browser or a graphics context.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { defaults, templateError, readState, composePrompt };
  }
  if (typeof document === 'undefined') return;

  function start() {
    const id = name => document.getElementById(name);
    const all = selector => Array.from(document.querySelectorAll(selector));
    const choices = Object.fromEntries(['shape', 'material', 'color'].map(key => [key, all(`[data-${key}]`)]));
    const palette = new Map(choices.color.map(button => [button.dataset.color.toUpperCase(), button.dataset]));
    let saved;
    try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Storage can be unavailable in local file mode. */ }
    let state = readState(saved, palette);
    let grid = false;
    let promptText = '';
    let previousBlocks;
    let previewSignature = '';
    let thumbnailColor = '';
    let toastTimer;
    const controls = ['gloss', 'yaw', 'pitch'];
    const dialog = id('template-dialog');
    const editor = id('template-editor');
    const engine = window.IconRenderer;
    const scene = engine?.mount(id('scene'));

    function persist() {
      try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* The current session still works. */ }
    }

    function announce(message) {
      const node = id('toast');
      if (!node) return;
      clearTimeout(toastTimer);
      node.textContent = message;
      node.classList.add('visible');
      toastTimer = setTimeout(() => node.classList.remove('visible'), 1900);
    }

    function renderPrompt() {
      const parts = composePrompt(state, palette.get(state.color)?.english);
      const fragment = document.createDocumentFragment();
      const currentBlocks = {};
      for (const { key, text } of parts) {
        if (!key) { fragment.append(document.createTextNode(text)); continue; }
        const span = document.createElement('span');
        span.className = 'prompt-block';
        if (previousBlocks && previousBlocks[key] !== text) span.classList.add('changed');
        span.dataset.block = key;
        span.textContent = text;
        currentBlocks[key] = text;
        fragment.append(span);
      }
      previousBlocks = currentBlocks;
      promptText = parts.map(part => part.text).join('');
      id('prompt-output').replaceChildren(fragment);
      id('word-count').textContent = `${promptText.trim().split(/\s+/u).length} words`;
    }

    function renderScene() {
      const { shape, material, gloss, yaw, pitch, color } = state;
      const settings = { shape, material, gloss, yaw, pitch, color, zoom: 1 };
      const signature = JSON.stringify(settings);
      if (scene && signature !== previewSignature) {
        scene.update(settings);
        previewSignature = signature;
      }
      if (engine?.thumbnail && thumbnailColor !== color) {
        for (const canvas of all('canvas[data-sample]')) {
          engine.thumbnail(canvas, { shape: 'sphere', material: canvas.dataset.sample, gloss: 1, yaw: 30, pitch: 15, color, zoom: 1 });
        }
        thumbnailColor = color;
      }
    }

    function render() {
      if (id('subject').value !== state.subject) id('subject').value = state.subject;
      for (const [key, group] of Object.entries(choices)) {
        for (const button of group) {
          const value = key === 'color' ? button.dataset.color.toUpperCase() : button.dataset[key];
          const active = value === state[key];
          button.classList.toggle('active', active);
          button.setAttribute('aria-pressed', String(active));
        }
      }
      for (const key of controls) {
        const index = key === 'gloss' ? state.gloss : angles[key].indexOf(state[key]);
        const label = key === 'gloss' ? glossNames[index] : `${state[key]}°`;
        const input = id(key);
        input.value = String(index);
        input.style.setProperty('--progress', `${100 * index / Number(input.max)}%`);
        input.setAttribute('aria-valuetext', label);
        id(`${key}-value`).textContent = label;
        all(`[data-ticks="${key}"] > span`).forEach((tick, i) => tick.classList.toggle('active', i === index));
      }
      id('color-value').textContent = state.color;
      id('color-name').textContent = palette.get(state.color)?.name || state.color;
      id('stage').style.setProperty('--sample-color', state.color);
      id('modeling-caption').textContent = shapeNames[state.shape];
      id('surface-caption').textContent = `${materials[state.material]} · ${glossNames[state.gloss]}`;
      id('scene').setAttribute('aria-label', `${id('color-name').textContent} ${materials[state.material]} ${shapeNames[state.shape]}, ${glossNames[state.gloss]}, 좌우 ${state.yaw}도, 내려다보는 각도 ${state.pitch}도`);
      renderPrompt();
      renderScene();
    }

    function change(partial) {
      state = { ...state, ...partial };
      render();
      persist();
    }

    for (const [key, group] of Object.entries(choices)) {
      for (const button of group) {
        button.addEventListener('click', () => change({ [key]: key === 'color' ? button.dataset.color.toUpperCase() : button.dataset[key] }));
      }
    }
    for (const key of controls) {
      id(key).addEventListener('input', event => {
        const index = Number(event.currentTarget.value);
        change({ [key]: key === 'gloss' ? index : angles[key][index] });
      });
    }
    id('subject').addEventListener('input', event => {
      event.currentTarget.setCustomValidity('');
      change({ subject: event.currentTarget.value });
    });
    id('reset').addEventListener('click', () => {
      change({ ...defaults, subject: state.subject, template: state.template });
      announce('스타일을 기본값으로 되돌렸어요.');
    });
    id('grid-toggle').addEventListener('click', event => {
      grid = !grid;
      id('stage').classList.toggle('show-grid', grid);
      event.currentTarget.setAttribute('aria-pressed', String(grid));
    });

    function showTemplateError(message) {
      id('template-error').textContent = message;
      editor.setAttribute('aria-invalid', String(Boolean(message)));
    }
    id('template-open').addEventListener('click', () => {
      editor.value = state.template;
      showTemplateError('');
      dialog.showModal();
      editor.focus();
    });
    id('template-close').addEventListener('click', () => dialog.close());
    id('template-cancel').addEventListener('click', () => dialog.close());
    id('template-default').addEventListener('click', () => {
      editor.value = defaults.template;
      showTemplateError('');
      editor.focus();
    });
    editor.addEventListener('input', () => {
      if (editor.getAttribute('aria-invalid') === 'true') showTemplateError(templateError(editor.value));
    });
    id('template-save').addEventListener('click', event => {
      event.preventDefault();
      const problem = templateError(editor.value);
      showTemplateError(problem);
      if (problem) { editor.focus(); return; }
      change({ template: editor.value.trim() });
      dialog.close();
      announce('프롬프트 템플릿을 저장했어요.');
    });

    async function copyText(text) {
      try { await navigator.clipboard.writeText(text); return true; } catch { /* Try local-file and older browser support. */ }
      const textarea = document.createElement('textarea');
      const previousFocus = document.activeElement;
      textarea.value = text;
      textarea.style.cssText = 'position:fixed;top:0;left:-9999px;';
      document.body.append(textarea);
      textarea.select();
      try { return document.execCommand('copy'); } catch { return false; }
      finally { textarea.remove(); previousFocus?.focus({ preventScroll: true }); }
    }
    id('copy-prompt').addEventListener('click', async () => {
      if (!state.subject.trim()) {
        const input = id('subject');
        input.setCustomValidity('아이콘 주제를 입력해 주세요.');
        input.focus();
        input.reportValidity();
        return;
      }
      if (await copyText(promptText)) { announce('프롬프트를 복사했어요.'); return; }
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(id('prompt-output'));
      selection.removeAllRanges();
      selection.addRange(range);
      announce('선택된 프롬프트를 복사해 주세요.');
    });
    id('grid-toggle').setAttribute('aria-pressed', 'false');
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

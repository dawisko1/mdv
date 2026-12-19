'use strict';
const $ = s => document.querySelector(s);
const ed = $('#ed'), pv = $('#pv'), md = $('#md'), mir = $('#mirror'), body = document.body;
const wv = window.chrome && chrome.webview;
const send = (cmd, arg = '') => wv && wv.postMessage(cmd + '\n' + arg);
const pref = (k, v) => { try { if (v !== undefined) localStorage[k] = v; return localStorage[k]; } catch { } };
const DOC = 'https://doc.local/';

let saved = '', sent = '', dirty = false, timer = 0, map = { E: [0], P: [0] };

marked.setOptions({ gfm: true });

/* ---------------- modes ---------------- */

function setMode(m, remember = true) {
  body.dataset.mode = m;
  if (remember) pref('mode', m);
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  if (m !== 'raw') render();
  if (m !== 'view') ed.focus();
}
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.m));
setMode(pref('mode') || 'view', false);

/* ---------------- render ---------------- */

const ALERT = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:<br>)?\n?/i;

function render() {
  clearTimeout(timer);
  if (body.dataset.mode === 'raw') return;

  // render top-level blocks separately so each carries its source line (for scroll sync)
  const tokens = marked.lexer(ed.value);
  let html = '', line = 0;
  for (const t of tokens) {
    if (t.type !== 'space') html += `<i data-l="${line}"></i>` + marked.parser([t]);
    line += (t.raw.match(/\n/g) || []).length;
  }
  md.innerHTML = DOMPurify.sanitize(html);

  md.querySelectorAll(':scope > i[data-l]').forEach(i => {
    const n = i.nextElementSibling;
    if (n && !n.dataset.l) n.dataset.l = i.dataset.l;
    i.remove();
  });

  const slugs = {};
  md.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(h => {
    const s = h.textContent.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const n = slugs[s] = s in slugs ? slugs[s] + 1 : 0;
    h.id = n ? `${s}-${n}` : s;
  });

  md.querySelectorAll('img[src]').forEach(img => {
    const s = img.getAttribute('src');
    if (!/^([a-z][\w+.-]*:|\/\/)/i.test(s)) img.src = new URL(s, DOC).href;
  });

  md.querySelectorAll('pre code').forEach(c => {
    const lang = (c.className.match(/language-([\w+#-]+)/) || [])[1];
    if (lang && hljs.getLanguage(lang)) hljs.highlightElement(c);
  });

  md.querySelectorAll('blockquote').forEach(b => {
    const p = b.firstElementChild, m = p && p.tagName === 'P' && p.innerHTML.match(ALERT);
    if (!m) return;
    const kind = m[1].toLowerCase(), div = document.createElement('div');
    p.innerHTML = p.innerHTML.slice(m[0].length);
    if (!p.innerHTML.trim()) p.remove();
    div.className = 'markdown-alert markdown-alert-' + kind;
    div.innerHTML = `<p class="markdown-alert-title">${kind[0].toUpperCase() + kind.slice(1)}</p>`;
    div.dataset.l = b.dataset.l || '';
    div.append(...b.childNodes);
    b.replaceWith(div);
  });

  md.querySelectorAll('input[type=checkbox]').forEach((c, i) => { c.disabled = false; c.dataset.task = i; });

  measure();
}

/* ---------------- scroll sync (block-anchored) ---------------- */

function measure() {
  if (body.dataset.mode !== 'split') return;
  const v = ed.value, starts = [0];
  for (let i = 0; i < v.length; i++) if (v[i] === '\n') starts.push(i + 1);
  const anchors = [...md.querySelectorAll(':scope > [data-l]')];
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let html = '', at = 0;
  for (const a of anchors) {
    const off = starts[+a.dataset.l] ?? v.length;
    html += esc(v.slice(at, off)) + '<b></b>';
    at = off;
  }
  mir.style.width = ed.clientWidth + 'px';
  mir.innerHTML = html + esc(v.slice(at)) + '​';
  const marks = mir.querySelectorAll('b'), E = [0], P = [0];
  anchors.forEach((a, i) => {
    const e = marks[i].offsetTop - 40, p = a.offsetTop - 40;
    if (e > E[E.length - 1] && p > P[P.length - 1]) { E.push(e); P.push(p); }
  });
  const eMax = ed.scrollHeight - ed.clientHeight, pMax = pv.scrollHeight - pv.clientHeight;
  if (eMax > E[E.length - 1] && pMax > P[P.length - 1]) { E.push(eMax); P.push(pMax); }
  map = { E, P };
}

function interp(y, A, B) {
  let i = 1;
  while (i < A.length - 1 && A[i] <= y) i++;
  if (A.length < 2) return y;
  const a0 = A[i - 1], a1 = A[i], f = a1 > a0 ? Math.min(1, Math.max(0, (y - a0) / (a1 - a0))) : 0;
  return B[i - 1] + f * (B[i] - B[i - 1]);
}

let leader = null, leaderT = 0;
function follow(from) {
  if (body.dataset.mode !== 'split' || (leader && leader !== from)) return;
  leader = from; clearTimeout(leaderT); leaderT = setTimeout(() => leader = null, 120);
  if (from === ed) pv.scrollTop = interp(ed.scrollTop, map.E, map.P);
  else ed.scrollTop = interp(pv.scrollTop, map.P, map.E);
}
ed.addEventListener('scroll', () => follow(ed));
pv.addEventListener('scroll', () => follow(pv));
addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(measure, 100); });
md.addEventListener('load', () => { clearTimeout(timer); timer = setTimeout(measure, 50); }, true);

/* ---------------- split drag ---------------- */

$('#gutter').addEventListener('pointerdown', e => {
  const g = e.currentTarget;
  g.setPointerCapture(e.pointerId);
  body.classList.add('dragging');
  const move = ev => {
    const pct = Math.min(80, Math.max(20, ev.clientX / innerWidth * 100));
    document.documentElement.style.setProperty('--split', pct + '%');
    pref('split', pct.toFixed(1));
  };
  const up = () => { body.classList.remove('dragging'); g.removeEventListener('pointermove', move); measure(); };
  g.addEventListener('pointermove', move);
  g.addEventListener('pointerup', up, { once: true });
});

/* ---------------- preview interaction ---------------- */

md.addEventListener('click', e => {
  const box = e.target.closest('input[data-task]');
  if (box) return toggleTask(+box.dataset.task, box.checked);
  const a = e.target.closest('a[href]');
  if (!a) return;
  e.preventDefault();
  const h = a.getAttribute('href');
  if (h.startsWith('#')) {
    const t = md.querySelector(`[id="${CSS.escape(decodeURIComponent(h.slice(1)))}"]`);
    if (t) t.scrollIntoView({ behavior: 'smooth' });
  } else send('link', new URL(h, DOC).href);
});

function toggleTask(n, on) {
  const re = /^[ \t>]*(?:[-*+]|\d+[.)])[ \t]+\[([ xX])\]/gm;
  let m, i = 0;
  while ((m = re.exec(ed.value))) {
    if (i++ === n) {
      const at = m.index + m[0].length - 2;
      const s = ed.selectionStart, e = ed.selectionEnd;
      ed.setRangeText(on ? 'x' : ' ', at, at + 1);
      ed.setSelectionRange(s, e);
      changed();
      return;
    }
  }
}

/* ---------------- editing ---------------- */

function changed() {
  const d = ed.value !== saved;
  if (d !== dirty) { dirty = d; send('dirty', d ? 1 : 0); }
  clearTimeout(timer);
  timer = setTimeout(render, ed.value.length > 60000 ? 200 : 16);
}
ed.addEventListener('input', changed);

const insert = s => document.execCommand('insertText', false, s);

function wrap(mark) {
  const s = ed.selectionStart, e = ed.selectionEnd, v = ed.value;
  if (v.slice(s - mark.length, s) === mark && v.slice(e, e + mark.length) === mark) {
    ed.setSelectionRange(s - mark.length, e + mark.length);
    insert(v.slice(s, e));
    ed.setSelectionRange(s - mark.length, e - mark.length);
  } else {
    insert(mark + v.slice(s, e) + mark);
    ed.setSelectionRange(s + mark.length, e + mark.length);
  }
}

function indent(out) {
  const v = ed.value, s = ed.selectionStart;
  let e = ed.selectionEnd;
  if (!out && s === e) return insert('  ');
  if (e > s && v[e - 1] === '\n') e--;
  const a = v.lastIndexOf('\n', s - 1) + 1, block = v.slice(a, e);
  const nb = out ? block.replace(/^( {1,2}|\t)/gm, '') : block.replace(/^/gm, '  ');
  if (nb === block) return;
  ed.setSelectionRange(a, e);
  insert(nb);
  ed.setSelectionRange(s === e ? a + nb.length : a, a + nb.length);
}

const LIST = /^([ \t>]*)(?:([-*+])|(\d+)([.)]))([ \t]+)(\[[ xX]\][ \t]+)?/;

ed.addEventListener('keydown', e => {
  if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) { e.preventDefault(); indent(e.shiftKey); return; }
  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.isComposing) return;
  const v = ed.value, s = ed.selectionStart;
  if (s !== ed.selectionEnd) return;
  const ls = v.lastIndexOf('\n', s - 1) + 1, line = v.slice(ls, s), m = line.match(LIST);
  if (!m) return;
  e.preventDefault();
  if (line.length === m[0].length) {          // empty item: end the list
    ed.setSelectionRange(ls, s);
    if (m[1]) insert(m[1]); else document.execCommand('delete');
    return;
  }
  const bullet = m[2] || (+m[3] + 1) + m[4];
  insert('\n' + m[1] + bullet + m[5] + (m[6] ? '[ ] ' : ''));
});

/* ---------------- shortcuts ---------------- */

function save(as) { sent = ed.value; send(as ? 'saveas' : 'save', sent); }

addEventListener('keydown', e => {
  if (!e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase(), mode = body.dataset.mode;
  if (k === 's') save(e.shiftKey);
  else if (k === 'o') send('open');
  else if (k === 'n') send('new');
  else if (k === 'w') send('close');
  else if (k === '1' || k === '2' || k === '3') setMode(['raw', 'split', 'view'][k - 1]);
  else if (k === 'e') setMode(mode === 'view' ? 'split' : 'view');
  else if (e.target === ed && (k === 'b' || k === 'i')) wrap(k === 'b' ? '**' : '*');
  else if (e.target === ed && k === 'k') { const s = ed.selectionStart, t = ed.value.slice(s, ed.selectionEnd); insert(`[${t}]()`); ed.setSelectionRange(s + t.length + 3, s + t.length + 3); }
  else return;
  e.preventDefault();
}, true);

/* ---------------- host messages ---------------- */

function setText(t) { ed.value = saved = t; dirty = false; render(); }

wv && wv.addEventListener('message', e => {
  const m = e.data, i = m.indexOf('\n');
  const cmd = i < 0 ? m : m.slice(0, i), arg = i < 0 ? '' : m.slice(i + 1);
  if (cmd === 'load') {
    setText(arg);
    ed.setSelectionRange(0, 0);
    ed.scrollTop = pv.scrollTop = 0;
    setMode(pref('mode') || 'view', false);
  } else if (cmd === 'reload') {
    const st = [ed.scrollTop, pv.scrollTop], sel = [ed.selectionStart, ed.selectionEnd];
    setText(arg);
    ed.setSelectionRange(...sel);
    [ed.scrollTop, pv.scrollTop] = st;
  } else if (cmd === 'new') {
    setMode('split', false);
  } else if (cmd === 'saved') {
    saved = sent; dirty = ed.value !== saved;
    if (dirty) send('dirty', 1);
  } else if (cmd === 'save-close') {
    sent = ed.value; send('save-close', sent);
  }
});

send('ready');

// Traduction anglaise de la démo publique (demo/index.html). Chargé AVANT app.js, en script classique.
// 1. Les dates et nombres demandés en français (« fr-CA ») sortent en anglais (en-CA).
// 2. Le texte de l'interface est traduit à l'affichage : nœuds de texte et attributs (title, placeholder,
//    aria-label), d'après le dictionnaire EN (texte exact, puis sans les emojis autour, puis avec les
//    nombres et les « citations » remplacés par {n} et {q}).
// Le code de l'app reste en français ; rien ici ne change les données.
(() => {
  /* ---------- 1. Formats de date et de nombre ---------- */
  const fix = (l) => (Array.isArray(l) ? l.map(fix) : typeof l === 'string' && /^fr\b/i.test(l) ? 'en-CA' : l === undefined ? 'en-CA' : l);
  const wrapProto = (proto, name) => {
    const orig = proto[name];
    proto[name] = function (loc, opts) { return orig.call(this, fix(loc), opts); };
  };
  wrapProto(Date.prototype, 'toLocaleDateString');
  wrapProto(Date.prototype, 'toLocaleTimeString');
  wrapProto(Date.prototype, 'toLocaleString');
  wrapProto(Number.prototype, 'toLocaleString');
  for (const k of ['DateTimeFormat', 'NumberFormat', 'RelativeTimeFormat', 'PluralRules', 'ListFormat']) {
    const C = Intl[k];
    if (!C) continue;
    const W = function (loc, opts) { return new C(fix(loc), opts); };
    W.prototype = C.prototype;
    W.supportedLocalesOf = C.supportedLocalesOf;
    Intl[k] = W;
  }

  /* ---------- 2. Texte de l'interface ---------- */
  const EN = (window.LP_EN = window.LP_EN || {});
  const FRENCH = /[a-zàâçéèêëîïôûùüÿœæ]/i;
  const LEAD = /^[✎❝➜⤓︎＋⋯⚙−=\s\p{Extended_Pictographic}\p{Emoji_Component}‍️·•—–\-+×✓✔✕✗▸▾▴▶◀›‹←→↑↓⏏⟳↻★☆·:|()[\]]+/u;
  const TRAIL = /[\s\p{Extended_Pictographic}‍️·•—–\-:;.,!?…›→↗)\]]+$/u;
  const NUM = /\d+(?:[\s  .,]\d+)*/g;
  const QUOTE = /«\s?([^»]*?)\s?»|“([^”]*)”|"([^"]*)"/g;
  const miss = (window.__lpMiss = new Set());
  let harvest = false;
  try { harvest = !!localStorage.getItem('lp-harvest'); } catch { /* ignore */ }

  function viaTemplate(core) {
    const nums = [], quotes = [];
    let key = core.replace(QUOTE, (m, a, b, c) => { quotes.push(a ?? b ?? c); return '«{q}»'; });
    key = key.replace(NUM, (m) => { nums.push(m); return '{n}'; });
    if (key === core) return null;
    const t = EN[key];
    if (t === undefined) return null;
    return fill(t, nums, quotes);
  }
  /** Remet les nombres (format anglais) et les citations (traduites si possible) dans la traduction. */
  function fill(t, nums, quotes) {
    let i = 0, j = 0;
    return t.replace(/\{n\}/g, () => (nums[i++] ?? '').replace(/(\d)[\s  ](?=\d{3}\b)/g, '$1,').replace(/(\d),(\d{1,2})\b(?!\d)/, '$1.$2'))
      .replace(/«\{q\}»|\{q\}/g, (m) => { const q = quotes[j++] ?? ''; const v = tr(q) ?? q; return m === '{q}' ? v : `“${v}”`; });
  }
  // Règles avec un morceau variable (nom d'un marchand, d'une page…) : [expression, traduction avec $1, $2…]
  const RX = (window.LP_EN_RX = window.LP_EN_RX || []);
  function viaRules(core) {
    for (const [re, out] of RX) {
      const m = core.match(re);
      if (m) return out.replace(/\$(\d)/g, (x, k) => { const g = m[+k] ?? ''; return tr(g) ?? g; });
    }
    return null;
  }

  /** Traduction d'une chaîne, ou null si rien ne correspond. */
  function tr(s) {
    if (!s || !FRENCH.test(s)) return null;
    if (EN[s] !== undefined) return EN[s];
    const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    const [, a, mid, z] = m;
    if (EN[mid] !== undefined) return a + EN[mid] + z;
    const lead = (mid.match(LEAD) || [''])[0];
    const rest = mid.slice(lead.length);
    const trail = (rest.match(TRAIL) || [''])[0];
    const core = rest.slice(0, rest.length - trail.length);
    if (!core) return null;
    const tail = trail.replace(/^\s+(?=[:;!?])/, ''); // « Total : » -> « Total: »
    let t = EN[core] ?? viaTemplate(core) ?? viaRules(core);
    if (t != null) return a + lead + t + tail + z;
    t = viaTemplate(mid) ?? viaRules(mid);
    if (t != null) return a + t + z;
    if (harvest && /[a-zà-ÿ]{2}/i.test(core)) miss.add(core.replace(QUOTE, "«{q}»").replace(NUM, "{n}"));
    return null;
  }
  window.lpTr = tr;

  const done = new WeakMap(); // nœud -> dernier texte écrit par nous (évite de retraduire)
  const SKIP = 'script, style, textarea, [contenteditable], .no-tr, .ink-canvas, input, select option[data-raw]';
  function textNode(n) {
    const v = n.nodeValue;
    if (done.get(n) === v) return;
    const p = n.parentElement;
    if (!p || p.closest(SKIP)) return;
    const t = tr(v);
    if (t !== null && t !== v) { n.nodeValue = t; done.set(n, t); } else done.set(n, v);
  }
  const ATTRS = ['title', 'placeholder', 'aria-label', 'data-tip', 'label', 'alt'];
  function attrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const t = tr(v);
      if (t !== null && t !== v) el.setAttribute(a, t);
    }
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) { const t = tr(el.value); if (t) el.value = t; }
  }
  function walk(root) {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (root.matches('script, style')) return; attrs(root); }
    const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = it.nextNode())) {
      if (n.nodeType === 3) textNode(n);
      else attrs(n);
    }
  }
  const mo = new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === 'characterData') textNode(r.target);
      else if (r.type === 'attributes') { const v = r.target.getAttribute(r.attributeName); const t = v && tr(v); if (t && t !== v) r.target.setAttribute(r.attributeName, t); }
      else r.addedNodes.forEach(walk);
    }
    const t = tr(document.title);
    if (t && t !== document.title) document.title = t;
  });
  const go = () => {
    walk(document.body);
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  // Boîtes de dialogue du navigateur
  for (const k of ['alert', 'confirm', 'prompt']) {
    const f = window[k];
    window[k] = function (msg, ...rest) { return f.call(this, tr(String(msg ?? '')) ?? msg, ...rest); };
  }
})();

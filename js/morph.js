// Atualização por partes: compara a tela atual com a nova e muda só o que for diferente
// (em vez de apagar e redesenhar tudo). Mantém rolagem, foco, campos sendo digitados e animações.
const KEY_ATTRS = ['data-key', 'data-open-item', 'data-sel-item', 'data-toggle', 'data-kid', 'data-sec-swipe'];
const keyOf = (n) => {
  if (n.nodeType !== 1) return null;
  for (const a of KEY_ATTRS) { const v = n.getAttribute(a); if (v !== null) return a + '=' + v; }
  return null;
};

export function morphHTML(target, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  morphChildren(target, tpl.content);
}

function sameKind(a, b) {
  return a.nodeType === b.nodeType && (a.nodeType !== 1 || a.tagName === b.tagName);
}

function morphNode(from, to) {
  if (from.nodeType === 3 || from.nodeType === 8) { if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue; return; }
  if (from.nodeType !== 1) return;
  // atributos
  for (const { name } of [...from.attributes]) if (!to.hasAttribute(name)) from.removeAttribute(name);
  for (const { name, value } of [...to.attributes]) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  // campos de formulário: o valor só muda se a tela nova trouxer outro valor (o que a pessoa digitou é mantido)
  const tag = from.tagName;
  if (tag === 'INPUT') {
    if (from.type === 'checkbox' || from.type === 'radio') { const c = to.hasAttribute('checked'); if (from.checked !== c && document.activeElement !== from) from.checked = c; }
    return;
  }
  if (tag === 'TEXTAREA') { if (from.defaultValue !== to.defaultValue && document.activeElement !== from) { from.defaultValue = to.defaultValue; from.value = to.defaultValue; } return; }
  if (tag === 'SELECT') { morphChildren(from, to); const sel = [...to.options].findIndex(o => o.hasAttribute('selected')); if (sel >= 0 && from.selectedIndex !== sel && document.activeElement !== from) from.selectedIndex = sel; return; }
  morphChildren(from, to);
}

function morphChildren(from, to) {
  const keyed = new Map();
  for (let n = from.firstChild; n; n = n.nextSibling) { const k = keyOf(n); if (k && !keyed.has(k)) keyed.set(k, n); }
  let cur = from.firstChild;
  for (const nk of [...to.childNodes]) {
    const k = keyOf(nk);
    let match = null;
    if (k) { const m = keyed.get(k); if (m && sameKind(m, nk)) { match = m; keyed.delete(k); } }
    else if (cur && !keyOf(cur) && sameKind(cur, nk)) match = cur;
    if (match) {
      if (match === cur) cur = cur.nextSibling; else from.insertBefore(match, cur);
      morphNode(match, nk);
    } else {
      from.insertBefore(nk, cur);
    }
  }
  while (cur) { const nx = cur.nextSibling; from.removeChild(cur); cur = nx; }
}

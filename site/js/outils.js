// Outils communs des pages : construction du DOM, appels à l'API, messages, panneau latéral, dates, Markdown simple.

// replaceChildren et append écrivent « null » pour un enfant absent : les vues passent souvent `condition ? bloc : null`
for (const nom of ['replaceChildren', 'append']) {
  const natif = Element.prototype[nom];
  Element.prototype[nom] = function (...enfants) { return natif.apply(this, enfants.flat(Infinity).filter((e) => e !== null && e !== undefined && e !== false)); };
}

export function h(tag, attrs = {}, ...enfants) {
  const [nom, ...classes] = tag.split('.');
  const el = document.createElement(nom || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const e of enfants.flat(Infinity)) {
    if (e === null || e === undefined || e === false) continue;
    el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
  return el;
}

export async function api(chemin, corps, methode) {
  const r = await fetch('/api' + chemin, {
    method: methode || (corps === undefined ? 'GET' : 'POST'),
    headers: corps === undefined ? {} : { 'content-type': 'application/json' },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  let j = null;
  try { j = await r.json(); } catch {}
  if (!r.ok) throw new Error(j?.erreur || 'Erreur ' + r.status);
  return j;
}

export function toast(texte, erreur = false) {
  const t = h('div.toast' + (erreur ? '.erreur' : ''), {}, texte);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), erreur ? 9000 : 4500);
}

// Bouton qui lance une action asynchrone : désactivé pendant l'appel, erreur affichée en toast
export function action(libelle, f, attrs = {}) {
  const b = h('button', attrs, libelle);
  b.addEventListener('click', async (ev) => {
    ev.preventDefault();
    if (attrs.confirmer && !confirm(attrs.confirmer)) return;
    b.disabled = true;
    const avant = b.textContent;
    if (attrs.long) { b.classList.add('travail'); b.textContent = attrs.long; }
    try { await f(b); } catch (e) { toast(e.message, true); } finally { b.disabled = false; b.classList.remove('travail'); if (attrs.long) b.textContent = avant; }
  });
  return b;
}

export function panneau(contenu) {
  const p = document.getElementById('panneau');
  p.replaceChildren(h('div.contenu', {}, h('div.ligne.entre', { style: { marginBottom: '12px' } }, h('span'), h('button.icone', { onclick: fermerPanneau, 'aria-label': 'Fermer' }, '✕')), contenu));
  p.hidden = false;
  p.onclick = (e) => { if (e.target === p) fermerPanneau(); };
}
export function fermerPanneau() { document.getElementById('panneau').hidden = true; }

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export function date(s, { jour = false } = {}) {
  if (!s) return '—';
  const d = new Date(String(s).slice(0, 10) + 'T12:00:00');
  if (isNaN(d)) return s;
  return (jour ? d.toLocaleDateString('fr-FR', { weekday: 'short' }) + ' ' : '') + d.getDate() + ' ' + MOIS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
}
export const dateHeure = (s) => (s ? new Date(s).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const euros = (n) => (n === null || n === undefined || n === '' ? '—' : Math.round(Number(n)).toLocaleString('fr-FR') + ' €');
export const aujourdhui = () => new Date().toISOString().slice(0, 10);
export const joursAvant = (s) => (s ? Math.round((new Date(s + 'T12:00:00') - new Date(aujourdhui() + 'T12:00:00')) / 86400000) : null);

// Markdown simple (titres, listes, gras, liens) sans HTML injecté
export function markdown(texte) {
  const racine = h('div.md');
  let liste = null;
  const enLigne = (t) => {
    const frag = [];
    const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\((https?:[^)\s]+)\)|https?:\/\/[^\s)]+)/g;
    let i = 0, m;
    while ((m = re.exec(t))) {
      if (m.index > i) frag.push(t.slice(i, m.index));
      if (m[0].startsWith('**')) frag.push(h('b', {}, m[0].slice(2, -2)));
      else if (m[0].startsWith('[')) frag.push(h('a', { href: m[2], target: '_blank', rel: 'noopener' }, m[0].slice(1, m[0].indexOf(']'))));
      else frag.push(h('a', { href: m[0], target: '_blank', rel: 'noopener' }, m[0]));
      i = m.index + m[0].length;
    }
    frag.push(t.slice(i));
    return frag;
  };
  for (const ligne of String(texte || '').split('\n')) {
    const l = ligne.trimEnd();
    if (/^\s*[-*] /.test(l)) { if (!liste) { liste = h('ul'); racine.append(liste); } liste.append(h('li', {}, enLigne(l.replace(/^\s*[-*] /, '')))); continue; }
    liste = null;
    if (!l.trim()) continue;
    const t = l.match(/^(#{1,4}) (.*)/);
    if (t) racine.append(h(t[1].length <= 2 ? 'h2' : 'h3', {}, enLigne(t[2])));
    else racine.append(h('p', {}, enLigne(l)));
  }
  return racine;
}

export function pastille(texte, genre = '') { return h('span.pastille' + (genre ? '.' + genre : ''), {}, texte); }

// Champ lié à un objet : modifie obj[cle] à chaque saisie
export function champ(libelle, obj, cle, { type = 'text', options = null, attrs = {}, surChange = null } = {}) {
  let el;
  if (options) {
    el = h('select', attrs, options.map(([v, t]) => h('option', { value: v, selected: String(obj[cle] ?? '') === String(v) }, t)));
  } else if (type === 'textarea') el = h('textarea', attrs);
  else el = h('input', { type, ...attrs });
  if (!options) el.value = obj[cle] ?? '';
  if (type === 'checkbox') el.checked = !!obj[cle];
  el.addEventListener(type === 'checkbox' || options ? 'change' : 'input', () => {
    obj[cle] = type === 'checkbox' ? el.checked : type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
    surChange && surChange(obj[cle]);
  });
  return libelle ? h('label', {}, libelle, el) : el;
}

export const ETAPES_COULEURS = { brief: '#a3a3a3', lancement: '#6b4dff', preparation: '#2f9bff', tournage: '#eba120', postprod: '#e0559b', bilan: '#3cc27a', termine: '#5c5c5c' };

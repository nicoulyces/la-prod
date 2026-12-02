// Carte d'un mail préparé par Plateau : relire, corriger, puis le mettre en brouillon dans SA boîte Gmail (ou l'ouvrir
// dans sa messagerie). Plateau n'envoie jamais rien : on envoie soi-même, puis on clique « Marquer envoyé ».
import { h, api, action, toast, dateHeure, pastille } from './outils.js';
import { etat } from './app.js';

const STATUTS = { prepare: ['À relire', 'att'], brouillon: ['Dans mes brouillons', 'acc'], envoye: ['Envoyé', 'ok'], abandonne: ['Abandonné', ''] };

export function carteMail(m, { surChange } = {}) {
  const f = { a: m.a, cc: m.cc || '', objet: m.objet, texte: m.texte };
  const [lib, genre] = STATUTS[m.statut] || [m.statut, ''];
  const ouvert = m.statut === 'prepare';
  const corps = h('div.pile', { hidden: !ouvert },
    h('div.champs', {}, lab('À', f, 'a'), lab('Cc', f, 'cc')), lab('Objet', f, 'objet'),
    (() => { const t = h('textarea', { style: { minHeight: '180px' } }); t.value = f.texte; t.oninput = () => (f.texte = t.value); return t; })(),
    h('div.ligne', {},
      etat.moi.google
        ? action('Créer le brouillon dans ma boîte', async () => { const r = await api(`/envois/${m.id}/brouillon`, f); toast('Brouillon créé : relisez-le et envoyez-le depuis Gmail.'); window.open(r.brouillon?.lien || 'https://mail.google.com/mail/#drafts', '_blank'); surChange && surChange(r); }, { class: 'principal' })
        : h('a.bouton.principal', { href: '/api/google/connecter' }, 'Brancher ma boîte Google'),
      h('a.bouton', { href: lienMailto(f), onclick: (e) => { e.currentTarget.href = lienMailto(f); } , onmousedown: () => api(`/envois/${m.id}/statut`, { ...f, statut: 'brouillon' }).catch(() => {}) }, 'Ouvrir dans ma messagerie'),
      action('Marquer envoyé', async () => { const r = await api(`/envois/${m.id}/statut`, { ...f, statut: 'envoye' }); toast('Noté comme envoyé.'); surChange && surChange(r); }),
      action('Abandonner', async () => { const r = await api(`/envois/${m.id}/statut`, { statut: 'abandonne' }); surChange && surChange(r); }, { class: 'danger', confirmer: 'Abandonner ce mail ?' })));
  return h('div.carte', {},
    h('div.ligne.entre', { style: { cursor: 'pointer' }, onclick: () => (corps.hidden = !corps.hidden) },
      h('div', {}, h('b', {}, m.objet), h('br'), h('small', {}, 'À ', m.a || '(destinataire manquant)', ' · ', m.prod_titre || '', ' · préparé ', dateHeure(m.prepare_le))),
      pastille(lib, genre)),
    corps);
}
const lab = (t, f, k) => { const i = h('input', { value: f[k] }); i.oninput = () => (f[k] = i.value); return h('label', {}, t, i); };
const lienMailto = (m) => `mailto:${encodeURIComponent(m.a)}?` + new URLSearchParams({ ...(m.cc ? { cc: m.cc } : {}), subject: m.objet, body: m.texte }).toString().replace(/\+/g, '%20');

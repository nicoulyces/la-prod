// Inventaire du matériel d'Ulyces : sert à dire, dans chaque module, ce qu'on a et ce qu'il faut louer.
import { h, api, action, toast, champ } from '../outils.js';

export default async function (vue) {
  let l = await api('/materiel');
  const nouveau = { nom: '', categorie: '', quantite: 1, notes: '' };
  const corps = h('tbody');
  const dessiner = () => corps.replaceChildren(...l.sort((a, b) => String(a.categorie).localeCompare(String(b.categorie)) || a.nom.localeCompare(b.nom)).map((m) => {
    const f = { ...m };
    return h('tr', {}, h('td', {}, champ('', f, 'nom')), h('td', {}, champ('', f, 'categorie')), h('td', { style: { width: '90px' } }, champ('', f, 'quantite', { type: 'number' })), h('td', {}, champ('', f, 'notes')),
      h('td', {}, h('div.ligne', { style: { gap: '4px' } }, action('✓', async () => { await api('/materiel', f); toast('Enregistré.'); }, { class: 'petit' }),
        action('✕', async () => { await api('/materiel', { id: m.id }, 'DELETE'); l = await api('/materiel'); dessiner(); }, { class: 'petit danger', confirmer: 'Retirer ce matériel ?' }))));
  }));
  vue.replaceChildren(
    h('div.entete', {}, h('div', {}, h('h1', {}, 'Matériel'), h('p.doux', {}, 'Ce que possède Ulyces. Un module compare ses besoins à cette liste : le reste part en location.'))),
    h('div.carte', {}, h('h2', {}, 'Ajouter'), h('div.champs', {}, champ('Nom', nouveau, 'nom'), champ('Catégorie', nouveau, 'categorie', { attrs: { placeholder: 'caméra, son, lumière…' } }), champ('Quantité', nouveau, 'quantite', { type: 'number' })),
      action('Ajouter', async () => { await api('/materiel', nouveau); l = await api('/materiel'); nouveau.nom = ''; dessiner(); }, { class: 'principal', style: { marginTop: '8px' } })),
    h('div.carte.defile', {}, h('table.tableau', {}, h('thead', {}, h('tr', {}, ['Nom', 'Catégorie', 'Quantité', 'Notes', ''].map((t) => h('th', {}, t)))), corps)));
  dessiner();
}

// Modèles de modules : un par type de contenu connu (micro-trottoir, vlog…). Un module s'ouvre pré-rempli avec le
// modèle de son type ; un module d'un type nouveau s'enregistre comme modèle depuis la prod.
import { h, api, action, toast, panneau, fermerPanneau, champ, pastille } from '../outils.js';

export default async function (vue, _, etat) {
  let l = await api('/modeles');
  const dessiner = () => vue.replaceChildren(
    h('div.entete', {}, h('div', {}, h('h1', {}, 'Modèles de modules'), h('p.doux', {}, 'Matériel, équipe idéale, ressources et délais de chaque type de contenu.')),
      h('button.principal', { onclick: () => fiche({ nom: '', type: '', matos: [], equipe: [], ressources: [], delais: { ecriture: 4, preparation: 4, tournage: 1, derushage: 1, montage: 4, etalonnage: 1, retours: 3 }, reperages: [] }) }, '+ Modèle')),
    h('div.grille.g3', {}, l.map((m) => h('div.carte', { style: { cursor: 'pointer' }, onclick: () => fiche(m) },
      h('div.ligne.entre', {}, h('h2', { style: { margin: 0 } }, m.nom), pastille(m.type)), h('p.doux', {}, m.description || ''),
      h('small', {}, `${(m.equipe || []).reduce((s, e) => s + (Number(e.nombre) || 0), 0)} personnes · ${(m.matos || []).length} éléments de matériel · ${Object.values(m.delais || {}).reduce((s, x) => s + (Number(x) || 0), 0)} jours ouvrés`),
      h('div.ligne', { style: { marginTop: '6px', gap: '4px' } }, m.voyage ? pastille('voyage') : null, m.reunion_preprod ? pastille('pré-prod') : null)))));
  const fiche = (m) => {
    const f = structuredClone(m);
    const texte = (k, form) => ({ v: (f[k] || []).map(form).join('\n') });
    const matos = texte('matos', (x) => `${x.quantite || 1} × ${x.nom}`), equipe = texte('equipe', (x) => `${x.nombre || 1} × ${x.role}`), ressources = texte('ressources', (x) => `${x.nombre || 1} × ${x.role}`);
    const lire = (t, cle) => t.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const r = x.match(/^(\d+)\s*[×x*]\s*(.+)$/); return r ? { [cle]: r[2].trim(), [cle === 'nom' ? 'quantite' : 'nombre']: Number(r[1]) } : { [cle]: x, [cle === 'nom' ? 'quantite' : 'nombre']: 1 }; });
    const rep = { v: (f.reperages || []).join(', ') };
    panneau(h('div.pile', {}, h('h2', {}, m.id ? m.nom : 'Nouveau modèle'),
      h('div.champs', {}, champ('Nom', f, 'nom'), champ('Type', f, 'type'), champ('Voyage', f, 'voyage', { type: 'checkbox' }), champ('Réunion pré-prod', f, 'reunion_preprod', { type: 'checkbox' })),
      champ('Description', f, 'description', { type: 'textarea' }),
      champ('Matériel (un par ligne : « 2 × Micro HF »)', matos, 'v', { type: 'textarea' }),
      champ('Équipe (« 1 × Cadreur »)', equipe, 'v', { type: 'textarea' }), champ('Ressources (« 1 × Écriture »)', ressources, 'v', { type: 'textarea' }),
      champ('Repérages utiles (' + Object.keys(etat.moi.reperages).join(', ') + ')', rep, 'v'),
      h('h3', {}, 'Délais (jours ouvrés)'), h('div.champs', {}, Object.keys(f.delais || {}).map((k) => champ(k, f.delais, k, { type: 'number' }))),
      h('div.ligne', {}, action('Enregistrer', async () => {
        await api('/modeles', { ...f, matos: lire(matos.v, 'nom'), equipe: lire(equipe.v, 'role'), ressources: lire(ressources.v, 'role'), reperages: rep.v.split(',').map((x) => x.trim()).filter(Boolean) });
        l = await api('/modeles'); fermerPanneau(); toast('Modèle enregistré.'); dessiner();
      }, { class: 'principal' }),
      m.id ? action('Supprimer', async () => { await api('/modeles', { id: m.id }, 'DELETE'); l = await api('/modeles'); fermerPanneau(); dessiner(); }, { class: 'danger', confirmer: 'Supprimer ce modèle ? Les prods en cours gardent leur module.' }) : null)));
  };
  dessiner();
}

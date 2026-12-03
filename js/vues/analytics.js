// Analytics de la production : budgets (prévu, réel, marge sur le budget disponible), délais tenus, écritures retenues
// (écriture, Lia ou mélange) et résultats des vidéos lus dans le Hub, pour savoir ce qui a le mieux marché.
import { h, api, euros, date, pastille } from '../outils.js';

export default async function (vue, _, etat) {
  const l = await api('/analytics');
  const finies = l.filter((x) => x.etape === 'termine' || x.termine);
  const somme = (k) => l.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const parType = {};
  for (const x of l) for (const t of new Set(x.types)) { const o = (parType[t] ||= { n: 0, prevu: 0, reel: 0, retards: 0 }); o.n++; o.prevu += x.prevu; o.reel += x.reel; o.retards += x.retards; }
  const ecritures = l.reduce((o, x) => (x.ecriture ? { ...o, [x.ecriture]: (o[x.ecriture] || 0) + 1 } : o), {});
  const montants = etat.moi.role !== 'ecriture';
  vue.replaceChildren(
    h('div.entete', {}, h('div', {}, h('h1', {}, 'Analytics'), h('p.doux', {}, `${l.length} prods, dont ${finies.length} terminées`))),
    h('div.grille.g4', {},
      carte(l.filter((x) => x.etape !== 'termine').length, 'prods en cours'),
      montants ? carte(euros(somme('disponible')), 'budget disponible cumulé') : null,
      montants ? carte(euros(somme('reel')), 'dépensé (réel ou prévu)') : null,
      carte(l.reduce((s, x) => s + x.retards, 0), 'jalons tenus en retard')),
    h('div.grille.g2', { style: { marginTop: '14px', alignItems: 'start' } },
      h('div.carte', {}, h('h2', {}, 'Par type de contenu'), h('table.tableau', {}, h('thead', {}, h('tr', {}, ['Type', 'Prods', montants ? 'Coût moyen' : null, 'Jalons en retard'].filter(Boolean).map((t) => h('th', {}, t)))),
        h('tbody', {}, Object.entries(parType).sort((a, b) => b[1].n - a[1].n).map(([t, o]) => h('tr', {}, h('td', {}, t), h('td', {}, o.n), montants ? h('td', {}, euros(o.reel / o.n)) : null, h('td', {}, o.retards)))))),
      h('div.carte', {}, h('h2', {}, 'Écriture retenue'), h('p.doux', {}, 'Quelle version a servi de base au script final.'),
        Object.keys(ecritures).length ? Object.entries(ecritures).map(([k, n]) => h('div.ligne.entre', { style: { padding: '4px 0' } }, h('span', {}, { ecriture: 'Écriture', lia: 'Lia', mix: 'Mélange' }[k] || k), h('b', {}, n))) : h('p.doux', {}, '—'))),
    h('div.carte', { style: { marginTop: '14px' } }, h('h2', {}, 'Toutes les prods'),
      h('div.defile', {}, h('table.tableau', {}, h('thead', {}, h('tr', {}, ['Prod', 'Étape', 'Rendu', montants ? 'Disponible' : null, montants ? 'Prévu' : null, montants ? 'Réel' : null, 'Retards', 'Résultats (Hub)'].filter(Boolean).map((t) => h('th', {}, t)))),
        h('tbody', {}, l.map((x) => h('tr.cliquable', { onclick: () => (location.hash = '#/prod/' + x.id) },
          h('td', {}, h('b', {}, x.titre), h('br'), h('small', {}, x.client)), h('td', {}, x.etape), h('td', {}, date(x.rendu)),
          montants ? h('td', {}, euros(x.disponible)) : null, montants ? h('td', {}, euros(x.prevu)) : null,
          montants ? h('td', {}, x.disponible && x.reel > x.disponible ? pastille(euros(x.reel), 'mal') : euros(x.reel)) : null,
          h('td', {}, x.retards || ''), h('td', {}, x.resultats?.bilan?.message || (x.resultats?.objectif ? 'KPI ' + Number(x.resultats.objectif.kpi || 0).toLocaleString('fr-FR') : '—')))))))));
}
const carte = (v, t) => h('div.carte', {}, h('div.chiffre', {}, v), h('small', {}, t));

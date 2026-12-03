// Calendrier général de production : tous les jalons de toutes les prods, mois par mois, avec les indisponibilités de
// l'annuaire et les conflits (une même personne sur deux tournages qui se chevauchent).
import { h, api, ETAPES_COULEURS } from '../outils.js';

const COULEURS = ['#6b4dff', '#2f9bff', '#eba120', '#e0559b', '#3cc27a', '#ff7a45', '#18c6c6', '#c08bff'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default async function (vue) {
  const d = await api('/calendrier');
  const prods = [...new Set(d.evenements.map((e) => e.prod))];
  const couleur = Object.fromEntries(prods.map((p, i) => [p, COULEURS[i % COULEURS.length]]));
  let curseur = new Date(); curseur.setDate(1);
  let seulsImportants = true;
  const IMPORTANTS = new Set(['brief-valide', 'kickoff', 'tournage', 'reunion-preprod', 'ecriture-validee', 'v1-consolidee', 'rendu', 'montage', 'etalonnage']);
  const grille = h('div');
  const titre = h('h2', { style: { margin: 0, minWidth: '160px', textAlign: 'center' } });
  const dessiner = () => {
    titre.textContent = curseur.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    const debut = new Date(curseur); debut.setDate(1 - ((debut.getDay() + 6) % 7));
    const jours = [];
    for (let i = 0; i < 42; i++) { const x = new Date(debut); x.setDate(debut.getDate() + i); jours.push(x); }
    const ajd = iso(new Date());
    grille.replaceChildren(h('div.mois', {},
      ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map((j) => h('div.entete-jour', {}, j)),
      jours.map((x) => {
        const j = iso(x);
        const evts = d.evenements.filter((e) => (seulsImportants ? IMPORTANTS.has(e.id) || e.auto === false : true) && (e.date === j || (e.fin && e.date <= j && j <= e.fin)));
        const ind = d.indisponibilites.filter((i) => i.debut <= j && j <= (i.fin || i.debut));
        return h('div.jour', { class: [x.getMonth() !== curseur.getMonth() ? 'hors' : '', j === ajd ? 'ajd' : '', [0, 6].includes(x.getDay()) ? 'we' : ''].join(' ') },
          h('span.num', {}, x.getDate()),
          evts.map((e) => h('a.evt', { href: `#/prod/${e.prod}/planning`, class: e.fait ? 'fait' : '', style: { '--c': couleur[e.prod] }, title: `${e.prod_titre} · ${e.titre}` }, e.id === 'tournage' ? '🎬 ' : e.id === 'rendu' ? '🏁 ' : '', e.prod_titre, ' · ', e.titre)),
          ind.map((i) => h('span.evt', { style: { '--c': 'var(--doux)' }, title: i.motif || '' }, '⛔ ', i.nom)));
      })));
  };
  const nav = (n) => { curseur = new Date(curseur.getFullYear(), curseur.getMonth() + n, 1); dessiner(); };
  const bascule = h('label', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { seulsImportants = e.target.checked; dessiner(); } }), 'Jalons principaux seulement');
  vue.replaceChildren(
    h('div.entete', {}, h('div', {}, h('h1', {}, 'Calendrier de prod'), h('p.doux', {}, 'Toutes les prods, leurs tournages et leurs jalons. Cliquez un jalon pour ouvrir le chemin de fer de la prod.')),
      h('div.ligne', {}, bascule, h('button', { onclick: () => nav(-1) }, '←'), titre, h('button', { onclick: () => nav(1) }, '→'), h('button', { onclick: () => { curseur = new Date(); curseur.setDate(1); dessiner(); } }, 'Aujourd’hui'))),
    d.conflits.length ? h('div.carte', { style: { marginBottom: '14px', borderColor: 'var(--mal)' } }, h('h3', {}, 'Conflits'), d.conflits.map((c) => h('div.remarque.important', {}, c.detail))) : null,
    h('div.ligne', { style: { marginBottom: '10px' } }, prods.map((p) => h('span.pastille', {}, h('span', { style: { color: couleur[p] } }, '●'), ' ', d.evenements.find((e) => e.prod === p)?.prod_titre))),
    h('div.defile', {}, h('div', { style: { minWidth: '760px' } }, grille)));
  dessiner();
}

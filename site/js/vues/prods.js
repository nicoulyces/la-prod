// Liste des prods, filtrée par étape, et création d'une prod à la main (hors devis signé).
import { h, api, date, pastille, panneau, fermerPanneau, champ, action, toast, ETAPES_COULEURS } from '../outils.js';

export function nouvelleProd() {
  const f = { titre: '', client: '', agence: '', rendu: '' };
  panneau(h('div.pile', {}, h('h2', {}, 'Nouvelle prod'),
    h('p.doux', {}, 'Une prod s’ouvre seule quand un devis est signé. Ici, pour une prod hors devis (interne, marque blanche…).'),
    champ('Titre de l’opération', f, 'titre'), champ('Client (marque)', f, 'client'), champ('Agence', f, 'agence'), champ('Date de rendu', f, 'rendu', { type: 'date' }),
    action('Créer la prod', async () => { const p = await api('/prods', f); fermerPanneau(); toast('Prod créée.'); location.hash = '#/prod/' + p.id + '/brief'; }, { class: 'principal' })));
}

export default async function (vue, _, etat) {
  const liste = await api('/prods');
  const etapes = etat.moi.etapes;
  let filtre = 'encours';
  const corps = h('tbody');
  const dessiner = () => {
    const l = liste.filter((p) => filtre === 'toutes' || (filtre === 'encours' ? p.etape !== 'termine' : p.etape === filtre))
      .sort((a, b) => String(a.dates?.rendu || '9999').localeCompare(String(b.dates?.rendu || '9999')));
    corps.replaceChildren(...(l.length ? l.map((p) => h('tr.cliquable', { onclick: () => (location.hash = '#/prod/' + p.id) },
      h('td', {}, h('b', {}, p.titre), h('br'), h('small', {}, p.client, p.agence ? ' · ' + p.agence : '')),
      h('td', {}, h('span', { style: { color: ETAPES_COULEURS[p.etape] } }, '● '), etapes.find((e) => e.id === p.etape)?.titre),
      h('td', {}, p.brief_statut === 'valide' ? pastille('validé', 'ok') : p.brief_statut === 'a_valider' ? pastille('à valider', 'att') : pastille('à rédiger')),
      h('td', {}, p.contenus || '—'),
      h('td', {}, date(p.dates?.debut_ideal)),
      h('td', {}, date(p.dates?.rendu)),
      h('td', {}, p.prochain ? h('span', {}, p.prochain.titre, h('br'), h('small', {}, date(p.prochain.date))) : '—'),
      h('td', {}, p.a_faire ? pastille(String(p.a_faire), 'att') : '')))
      : [h('tr', {}, h('td', { colspan: 8 }, h('div.vide', {}, 'Aucune prod.')))]));
  };
  const filtres = h('div.ligne', {}, [['encours', 'En cours'], ...etapes.map((e) => [e.id, e.titre]), ['toutes', 'Toutes']].map(([id, t]) => {
    const b = h('button.petit', { onclick: () => { filtre = id; [...filtres.children].forEach((x) => x.classList.remove('principal')); b.classList.add('principal'); dessiner(); } }, t);
    if (id === filtre) b.classList.add('principal');
    return b;
  }));
  vue.replaceChildren(
    h('div.entete', {}, h('div', {}, h('h1', {}, 'Les prods'), h('p.doux', {}, liste.length + ' au total')),
      ['direction', 'production'].includes(etat.moi.role) ? h('button.principal', { onclick: nouvelleProd }, '+ Nouvelle prod') : null),
    filtres,
    h('div.carte.defile', { style: { marginTop: '12px', padding: '4px 8px' } }, h('table.tableau', {},
      h('thead', {}, h('tr', {}, ['Prod', 'Étape', 'Brief', 'Contenus', 'Début idéal', 'Rendu', 'Prochain jalon', 'À faire'].map((t) => h('th', {}, t)))), corps)));
  dessiner();
}

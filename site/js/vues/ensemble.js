// Vue d'ensemble : ce qui m'attend, les prods par étape, les tournages à venir, les conflits du calendrier, et les
// devis signés qui n'ont pas encore de prod.
import { h, api, action, date, euros, pastille, joursAvant, ETAPES_COULEURS, toast } from '../outils.js';
import { nouvelleProd } from './prods.js';

export default async function (vue, _, etat) {
  const d = await api('/vue-ensemble');
  const moi = etat.moi;
  const etapes = moi.etapes;
  const enCours = d.prods.filter((p) => p.etape !== 'termine');
  const tournages = enCours.filter((p) => p.prochain?.id === 'tournage' || (p.etape === 'tournage'));
  const brief = d.prods.filter((p) => p.brief_statut === 'a_valider');
  const heure = new Date().getHours();

  vue.replaceChildren(
    h('div.entete', {},
      h('div', {}, h('h1', {}, `${heure < 18 ? 'Bonjour' : 'Bonsoir'} ${moi.nom.split(' ')[0]}`), h('p.doux', {}, `${enCours.length} prod${enCours.length > 1 ? 's' : ''} en cours · ${d.a_faire.length} chose${d.a_faire.length > 1 ? 's' : ''} pour vous`)),
      ['direction', 'production'].includes(moi.role) ? h('button.principal', { onclick: () => nouvelleProd() }, '+ Nouvelle prod') : null),
    h('div.grille.g4', {},
      tuile(enCours.length, 'prods en cours'),
      tuile(brief.length, moi.role === 'direction' ? 'briefs à valider' : 'briefs en validation', brief.length ? 'att' : ''),
      tuile(d.a_faire.filter((t) => t.bloquant).length, 'actions bloquantes pour moi', d.a_faire.some((t) => t.bloquant) ? 'mal' : ''),
      tuile(d.conflits.length, 'conflits de planning', d.conflits.length ? 'mal' : '')),
    d.devis_sans_prod.length ? h('div.carte', { style: { marginTop: '14px', borderColor: 'var(--accent)' } },
      h('h2', {}, 'Devis signés sans prod'),
      h('p.doux', {}, 'Relevés par le Hub. Plateau ouvre la prod automatiquement pour chaque nouveau devis signé ; ceux-ci étaient signés avant sa mise en route.'),
      h('table.tableau', {}, h('tbody', {}, d.devis_sans_prod.map((x) => h('tr', {},
        h('td', {}, h('b', {}, x.operation || '—'), h('br'), h('small', {}, x.annonceur || '')),
        h('td', {}, 'Devis ', x.numero, h('br'), h('small', {}, date(x.date))),
        h('td', {}, x.montant_ht !== undefined ? euros(x.montant_ht) : ''),
        h('td', { style: { textAlign: 'right' } }, action('Ouvrir la prod', async () => { const p = await api('/prods', { devis_numero: x.numero }); toast('Prod ouverte.'); location.hash = '#/prod/' + p.id + '/brief'; }, { class: 'petit' }))))))) : null,
    h('div.grille.g2', { style: { marginTop: '14px', alignItems: 'start' } },
      h('div.carte', {}, h('h2', {}, 'À faire pour moi'),
        d.a_faire.length ? h('div', {}, d.a_faire.slice(0, 30).map((t) => h('div.ligne.entre', { style: { padding: '8px 0', borderBottom: '1px solid var(--ligne)' } },
          h('div', {}, h('a', { href: `#/prod/${t.prod}/${t.onglet || ''}` }, t.texte), h('br'), h('small', {}, t.titre)),
          h('div.ligne', { style: { gap: '4px' } }, t.qui !== moi.role ? pastille('attend ' + (moi.roles[t.qui]?.titre || t.qui).toLowerCase()) : null, t.bloquant ? pastille('bloquant', 'mal') : null)))) : h('div.vide', {}, 'Rien ne vous attend.')),
      h('div.carte', {}, h('h2', {}, 'Prochaines échéances'),
        echeances(enCours))),
    h('h2', { style: { margin: '26px 0 12px' } }, 'Les prods par étape'),
    h('div.defile', {}, h('div', { style: { display: 'grid', gridTemplateColumns: `repeat(${etapes.length - 1}, minmax(220px, 1fr))`, gap: '10px' } },
      etapes.filter((e) => e.id !== 'termine').map((e) => {
        const l = enCours.filter((p) => p.etape === e.id);
        return h('div', {}, h('div.ligne.entre', { style: { marginBottom: '8px' } }, h('b', { style: { color: ETAPES_COULEURS[e.id] } }, e.titre), h('small', {}, l.length)),
          l.map(carteProd), l.length ? null : h('div.vide', { style: { padding: '12px' } }, '—'));
      }))),
    d.conflits.length ? h('div.carte', { style: { marginTop: '18px' } }, h('h2', {}, 'Conflits du calendrier'), d.conflits.map((c) => h('div.remarque.important', {}, c.detail))) : null,
  );
}

function tuile(n, libelle, genre = '') {
  return h('div.carte', {}, h('div.chiffre', { style: genre === 'mal' ? { color: 'var(--mal)' } : genre === 'att' ? { color: 'var(--attention)' } : {} }, n), h('small', {}, libelle));
}

function carteProd(p) {
  const j = joursAvant(p.dates?.rendu);
  return h('a.carte', { href: '#/prod/' + p.id, style: { display: 'block', marginBottom: '8px', color: 'var(--texte)', padding: '12px' } },
    h('b', {}, p.titre), h('br'), h('small', {}, p.client || '—'),
    h('div.ligne', { style: { marginTop: '8px', gap: '6px' } },
      p.dates?.rendu ? pastille('Rendu ' + date(p.dates.rendu), j !== null && j < 7 ? 'mal' : '') : pastille('Rendu inconnu', 'att'),
      p.brief_statut === 'a_valider' ? pastille('Brief à valider', 'att') : null,
      p.a_faire ? pastille(p.a_faire + ' à faire') : null));
}

function echeances(prods) {
  const l = prods.filter((p) => p.prochain).map((p) => ({ ...p.prochain, prod: p })).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12);
  if (!l.length) return h('div.vide', {}, 'Aucune échéance : les rétroplannings se créent à la validation du brief.');
  return h('div', {}, l.map((j) => {
    const n = joursAvant(j.date);
    return h('div.ligne.entre', { style: { padding: '7px 0', borderBottom: '1px solid var(--ligne)' } },
      h('div', {}, h('a', { href: `#/prod/${j.prod.id}/planning` }, j.titre), h('br'), h('small', {}, j.prod.titre)),
      pastille(n < 0 ? `en retard de ${-n} j` : n === 0 ? 'aujourd’hui' : date(j.date), n < 0 ? 'mal' : n <= 2 ? 'att' : ''));
  }));
}

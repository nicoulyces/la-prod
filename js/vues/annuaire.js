// Annuaire : personnes ressources (par lieu, par compétence, par prix) et prestataires (location de matériel, studios…),
// avec recherche de Lia dans le monde entier et équivalents d'un prestataire parisien dans une autre ville.
import { h, api, action, toast, panneau, fermerPanneau, champ, pastille } from '../outils.js';

export default async function (vue, _, etat) {
  let personnes = await api('/annuaire');
  let prestataires = await api('/prestataires');
  let onglet = 'personnes';
  const filtres = { texte: '', lieu: '', competence: '' };
  const corps = h('div');
  const n = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const recharger = async () => { personnes = await api('/annuaire'); prestataires = await api('/prestataires'); dessiner(); };

  function dessiner() {
    if (onglet === 'personnes') {
      const l = personnes.filter((p) => (!filtres.texte || n(JSON.stringify(p)).includes(n(filtres.texte))) && (!filtres.lieu || (p.lieux || []).some((x) => n(x).includes(n(filtres.lieu)))) && (!filtres.competence || (p.competences || []).some((x) => n(x).includes(n(filtres.competence)))));
      corps.replaceChildren(h('div.carte.defile', { style: { padding: '4px 8px' } }, h('table.tableau', {}, h('thead', {}, h('tr', {}, ['Nom', 'Compétences', 'Lieux', 'Prix', 'Contact', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, l.map((p) => h('tr.cliquable', { onclick: () => fichePersonne(p, recharger) },
          h('td', {}, h('b', {}, p.nom), p.interne ? ' ' : '', p.interne ? pastille('Ulyces', 'acc') : null, p.compte ? h('small', {}, h('br'), p.compte, p.abonnes ? ` · ${Number(p.abonnes).toLocaleString('fr-FR')} abonnés` : '') : null),
          h('td', {}, (p.competences || []).join(', ')), h('td', {}, (p.lieux || []).join(', ')), h('td', {}, p.prix || '—'),
          h('td', {}, p.email || h('span.doux', {}, 'pas d’adresse')), h('td', {}, (p.indisponibilites || []).length ? pastille((p.indisponibilites || []).length + ' indispo.') : '')))))),
        l.length ? null : h('div.vide', {}, 'Personne ne correspond.'));
    } else {
      corps.replaceChildren(h('div.carte.defile', { style: { padding: '4px 8px' } }, h('table.tableau', {}, h('thead', {}, h('tr', {}, ['Prestataire', 'Type', 'Ville', 'Services', 'Prix', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, prestataires.filter((p) => !filtres.texte || n(JSON.stringify(p)).includes(n(filtres.texte))).map((p) => h('tr', {},
          h('td', {}, h('b', {}, p.nom), p.site ? h('small', {}, h('br'), h('a', { href: p.site, target: '_blank' }, p.site)) : null),
          h('td', {}, p.type || ''), h('td', {}, [p.ville, p.pays].filter(Boolean).join(', ')), h('td', {}, p.services || ''), h('td', {}, p.prix || ''),
          h('td', {}, h('div.ligne', { style: { gap: '4px' } }, h('button.petit', { onclick: () => fichePrestataire(p, recharger) }, 'Modifier'),
            etat.moi.ia ? h('button.petit.lia', { onclick: () => recherche({ besoin: `des équivalents de « ${p.nom} » (${p.type || 'prestataire'})`, equivalent_de: p.id, lieu: '' }, recharger) }, 'Équivalents ailleurs') : null))))))));
    }
  }
  const boutonsOnglets = h('div.ligne', {}, [['personnes', 'Personnes ressources'], ['prestataires', 'Prestataires']].map(([o, t]) => h('button', { class: o === onglet ? 'principal' : '', onclick: (e) => { onglet = o; [...boutonsOnglets.children].forEach((b) => b.classList.remove('principal')); e.target.classList.add('principal'); dessiner(); } }, t)));
  vue.replaceChildren(
    h('div.entete', {}, h('div', {}, h('h1', {}, 'Annuaire'), h('p.doux', {}, 'Par lieu, par compétence, par prix. Cadreurs, incarnants, fixeurs, créateurs locaux partout dans le monde, et prestataires.')),
      h('div.ligne', {}, h('button', { onclick: () => fichePersonne({ competences: [], lieux: [] }, recharger) }, '+ Personne'), h('button', { onclick: () => fichePrestataire({}, recharger) }, '+ Prestataire'),
        etat.moi.ia ? h('button.principal.lia', { onclick: () => recherche({ besoin: '', lieu: '' }, recharger) }, 'Chercher sur internet') : null)),
    boutonsOnglets,
    h('div.champs', { style: { margin: '12px 0' } }, champ('', filtres, 'texte', { attrs: { placeholder: 'Rechercher…' }, surChange: dessiner }), champ('', filtres, 'lieu', { attrs: { placeholder: 'Lieu (Paris, Tokyo…)' }, surChange: dessiner }), champ('', filtres, 'competence', { attrs: { placeholder: 'Compétence (cadreur…)' }, surChange: dessiner })),
    corps);
  dessiner();
}

const liste = (o, k) => ({ v: (o[k] || []).join(', ') });
function fichePersonne(p, apres) {
  const f = structuredClone(p);
  const comp = liste(f, 'competences'), lieux = liste(f, 'lieux');
  const ind = { debut: '', fin: '', motif: '' };
  panneau(h('div.pile', {}, h('h2', {}, p.id ? p.nom : 'Nouvelle personne'),
    h('div.champs', {}, champ('Nom', f, 'nom'), champ('Adresse mail', f, 'email'), champ('Téléphone', f, 'tel'), champ('Prix (jour, forfait)', f, 'prix'),
      champ('Compte (Instagram, TikTok)', f, 'compte'), champ('Abonnés', f, 'abonnes', { type: 'number' }), champ('Interne à Ulyces', f, 'interne', { type: 'checkbox' })),
    champ('Compétences (virgules : cadreur, incarnant, fixeur, écriture, monteur, étalonneur…)', comp, 'v'), champ('Lieux (virgules)', lieux, 'v'),
    champ('Notes (ce qu’on a fait ensemble, tarifs déjà payés…)', f, 'notes', { type: 'textarea' }),
    h('h3', {}, 'Indisponibilités'), (f.indisponibilites || []).map((i, k) => h('div.ligne', {}, `${i.debut} → ${i.fin || i.debut} ${i.motif || ''}`, h('button.petit.danger', { onclick: (e) => { f.indisponibilites.splice(k, 1); e.target.parentNode.remove(); } }, '✕'))),
    h('div.champs', {}, champ('Du', ind, 'debut', { type: 'date' }), champ('Au', ind, 'fin', { type: 'date' }), champ('Motif', ind, 'motif')),
    h('div.ligne', {},
      action('Enregistrer', async () => {
        if (ind.debut) f.indisponibilites = [...(f.indisponibilites || []), { ...ind }];
        await api('/annuaire', { ...f, competences: comp.v.split(',').map((x) => x.trim()).filter(Boolean), lieux: lieux.v.split(',').map((x) => x.trim()).filter(Boolean) });
        fermerPanneau(); toast('Enregistré.'); apres();
      }, { class: 'principal' }),
      p.id ? action('Supprimer', async () => { await api('/annuaire', { id: p.id }, 'DELETE'); fermerPanneau(); apres(); }, { class: 'danger', confirmer: 'Supprimer cette personne de l’annuaire ?' }) : null)));
}
function fichePrestataire(p, apres) {
  const f = structuredClone(p);
  panneau(h('div.pile', {}, h('h2', {}, p.id ? p.nom : 'Nouveau prestataire'),
    h('div.champs', {}, champ('Nom', f, 'nom'), champ('Type', f, 'type', { attrs: { placeholder: 'location matériel, studio, lumière…' } }), champ('Ville', f, 'ville'), champ('Pays', f, 'pays'),
      champ('Contact (adresse mail)', f, 'contact'), champ('Site', f, 'site'), champ('Prix', f, 'prix')),
    champ('Services', f, 'services', { type: 'textarea' }),
    h('div.ligne', {}, action('Enregistrer', async () => { await api('/prestataires', f); fermerPanneau(); toast('Enregistré.'); apres(); }, { class: 'principal' }),
      p.id ? action('Supprimer', async () => { await api('/prestataires', { id: p.id }, 'DELETE'); fermerPanneau(); apres(); }, { class: 'danger', confirmer: 'Supprimer ce prestataire ?' }) : null)));
}
function recherche(f, apres) {
  const res = h('div');
  panneau(h('div.pile', {}, h('h2', {}, 'Chercher sur internet'),
    h('p.doux', {}, 'Lia cherche des personnes ou des prestataires réels, avec leur source. Vous choisissez ce qui entre dans l’annuaire.'),
    champ('Ce qu’il faut', f, 'besoin', { attrs: { placeholder: 'un cadreur francophone, un loueur de caméras, une créatrice TikTok française…' } }), champ('Où', f, 'lieu', { attrs: { placeholder: 'Brooklyn, São Paulo, Tokyo…' } }),
    action('Chercher', async () => {
      const r = await api('/annuaire/rechercher', f);
      res.replaceChildren(...(r.items.length ? r.items.map((x) => h('div.carte', {}, h('div.ligne.entre', {}, h('b', {}, x.nom), pastille(x.type)),
        h('small', {}, [x.competences?.join(', '), [x.ville, x.pays].filter(Boolean).join(', '), x.prix, x.compte, x.abonnes ? x.abonnes + ' abonnés' : ''].filter(Boolean).join(' · ')), h('p', {}, x.pourquoi),
        h('div.ligne', {}, h('a', { href: x.source_url, target: '_blank' }, 'source'),
          action('Ajouter à l’annuaire', async (b) => {
            if (x.type === 'prestataire') await api('/prestataires', { nom: x.nom, type: (x.competences || []).join(', '), ville: x.ville, pays: x.pays, contact: x.contact, site: x.site || x.source_url, prix: x.prix, services: x.pourquoi, source: x.source_url });
            else await api('/annuaire', { nom: x.nom, competences: x.competences, lieux: [x.ville].filter(Boolean), prix: x.prix, email: x.contact.includes('@') ? x.contact : '', compte: x.compte, abonnes: x.abonnes, notes: `${x.pourquoi} (source : ${x.source_url})` });
            b.textContent = 'Ajouté ✓'; apres();
          }, { class: 'petit' })))) : [h('p.doux', {}, 'Rien de fiable trouvé.')]));
    }, { class: 'principal lia', long: 'Lia cherche' }), res));
}

// Une prod de A à Z : synthèse, brief, modules de production, équipe et sollicitations, chemin de fer, écriture,
// logistique, post-prod, budget, clientèle, Fathom, bilan, mails, journal. Les onglets dépendent du rôle ; le serveur
// n'envoie de toute façon que ce que le rôle a le droit de voir.
import { h, api, action, toast, date, dateHeure, euros, markdown, pastille, champ, panneau, fermerPanneau, joursAvant, aujourdhui, ETAPES_COULEURS } from '../outils.js';
import { fil } from '../app.js';
import { carteMail } from '../mail.js';

const ONGLETS = [
  ['', 'Synthèse', '*'], ['brief', 'Brief', '*'], ['modules', 'Modules de prod', ['direction', 'production']],
  ['equipe', 'Équipe', ['direction', 'production']], ['planning', 'Chemin de fer', '*'], ['ecriture', 'Écriture', ['direction', 'production', 'ecriture']],
  ['logistique', 'Logistique', ['direction', 'production']], ['postprod', 'Post-prod', ['direction', 'production', 'postprod']],
  ['budget', 'Budget', ['direction', 'production', 'compta']], ['clientele', 'Clientèle', ['direction', 'production', 'clientele']],
  ['fathom', 'Fathom', ['direction', 'production']], ['bilan', 'Bilan', ['direction', 'production', 'compta']],
  ['mails', 'Mails', ['direction', 'production']], ['journal', 'Journal', ['direction', 'production']],
];

export default async function (vue, [id, onglet = ''], etat) {
  const moi = etat.moi;
  let d = await api('/prods/' + id);
  const faire = async (nom, corps = {}) => { d = await api(`/prods/${id}/${nom}`, corps); dessiner(); return d; };
  const ctx = { id, moi, get d() { return d; }, faire, recharger: async () => { d = await api('/prods/' + id); dessiner(); } };

  function dessiner() {
    const p = d.prod;
    fil(h('a', { href: '#/prods' }, 'Les prods'), p.titre);
    const visibles = ONGLETS.filter(([, , r]) => r === '*' || r.includes(moi.role));
    if (!visibles.some(([o]) => o === onglet)) onglet = '';
    const nb = (o) => d.a_faire.filter((t) => (t.onglet || '') === o).length;
    const rang = moi.etapes.findIndex((e) => e.id === d.etape);
    vue.replaceChildren(
      h('div.entete', { style: { marginBottom: '6px' } },
        h('div', {}, h('h1', {}, p.titre), h('p.doux', {}, [p.client, p.agence].filter(Boolean).join(' · ') || 'Client inconnu',
          p.devis?.numero ? ' · devis ' + p.devis.numero : '', p.devis?.lien ? h('span', {}, ' (', h('a', { href: p.devis.lien, target: '_blank' }, 'PDF'), ')') : null)),
        h('div.ligne', {},
          h('div', { style: { textAlign: 'right' } }, h('small', {}, 'Début idéal'), h('div', {}, h('b', {}, date(p.dates?.debut_ideal)))),
          h('div', { style: { textAlign: 'right', marginLeft: '18px' } }, h('small', {}, 'Rendu'), h('div', {}, h('b', {}, date(p.dates?.rendu)))),
          h('span', { style: { marginLeft: '18px' } }, pastille(moi.etapes[rang]?.titre || d.etape, 'acc')))),
      h('div.etapes', {}, moi.etapes.slice(0, -1).map((e, i) => h('span', { class: i < rang ? 'fait' : i === rang ? 'encours' : '', title: e.titre }))),
      h('nav.onglets', {}, visibles.map(([o, t]) => h('a', { href: `#/prod/${id}/${o}`, class: o === onglet ? 'actif' : '', onclick: (e) => { e.preventDefault(); onglet = o; history.replaceState(null, '', `#/prod/${id}/${o}`); dessiner(); } }, t, nb(o) ? h('span.n', {}, nb(o)) : null))),
      (VUES[onglet] || VUES[''])(ctx));
  }
  dessiner();
}

// ---------- Synthèse ----------
function synthese({ d, moi }) {
  const p = d.prod;
  return h('div.grille.g2', { style: { alignItems: 'start' } },
    h('div.pile', {},
      h('div.carte', {}, h('h2', {}, 'À faire'),
        d.a_faire.length ? d.a_faire.map((t) => h('div.ligne.entre', { style: { padding: '7px 0', borderBottom: '1px solid var(--ligne)' } },
          h('a', { href: `#/prod/${p.id}/${t.onglet || ''}` }, t.texte), h('div.ligne', {}, t.bloquant ? pastille('bloquant', 'mal') : null, pastille(moi.roles[t.qui]?.titre || t.qui))))
          : h('div.vide', {}, 'Tout est à jour.')),
      d.resultats ? h('div.carte', {}, h('h2', {}, 'Résultats (Hub)'),
        d.resultats.objectif ? h('p', {}, 'KPI garanti : ', h('b', {}, Number(d.resultats.objectif.kpi || 0).toLocaleString('fr-FR')), ' ', d.resultats.objectif.kpi_type) : null,
        d.resultats.bilan ? h('p', {}, d.resultats.bilan.message || d.resultats.bilan.statut, d.resultats.bilan.deck_url ? h('span', {}, ' · ', h('a', { href: d.resultats.bilan.deck_url, target: '_blank' }, 'deck du bilan')) : null) : null) : null),
    h('div.pile', {},
      h('div.carte', {}, h('h2', {}, 'Contenus'), (p.contenus || []).length
        ? p.contenus.map((c) => h('div', { style: { marginBottom: '8px' } }, h('b', {}, c.titre), ' ', pastille(c.type), c.duree_secondes ? ' ' + c.duree_secondes + ' s' : '', h('br'), h('small', {}, c.description)))
        : h('p.doux', {}, p.brief?.verrouille ? 'Visibles une fois le brief validé.' : 'Pas encore de brief.')),
      h('div.carte', {}, h('h2', {}, 'Prochains jalons'), (p.planning || []).filter((j) => !j.fait).slice(0, 8).map((j) => h('div.ligne.entre', { style: { padding: '5px 0' } }, h('span', {}, j.titre), pastille(date(j.date), joursAvant(j.date) < 0 ? 'mal' : ''))),
        (p.planning || []).length ? null : h('p.doux', {}, 'Le rétroplanning se crée à la validation du brief.'))));
}

// ---------- Brief ----------
function brief(ctx) {
  const { d, moi, faire } = ctx;
  const p = d.prod, b = p.brief || {};
  if (b.verrouille) {
    return h('div.verrou', {}, h('div.cadenas', {}, '🔒'), h('h2', {}, b.statut === 'a_valider' ? 'Brief en validation par la direction' : 'Brief en préparation'),
      h('p.doux', {}, 'Vous verrez le brief dès que Nicolas l’aura relu et validé.'),
      h('div.grille.g2', { style: { margin: '16px 0', width: 'min(420px, 100%)' } },
        h('div.carte', {}, h('small', {}, 'Date de rendu'), h('div.chiffre', { style: { fontSize: '20px' } }, date(p.dates?.rendu))),
        h('div.carte', {}, h('small', {}, 'Début idéal de la prod'), h('div.chiffre', { style: { fontSize: '20px' } }, date(p.dates?.debut_ideal)))),
      moi.role === 'production' ? action('Relancer la direction', async () => { await faire('relancer-brief'); toast('Relance envoyée à la direction.'); }, { class: 'principal' }) : null,
      (b.relances || []).length ? h('small', { style: { marginTop: '8px' } }, 'Dernière relance : ', dateHeure(b.relances.at(-1).le)) : null);
  }
  const direction = moi.role === 'direction';
  const sources = p.brief?.sources || {};
  const f = { requete_gmail: sources.requete_gmail || '', notes: (sources.notes || []).join('\n\n'), reco_lien: p.reco?.lien || '', devis_lien: p.devis?.lien || '' };
  const blocSources = direction && b.statut !== 'valide' ? h('div.carte', {},
    h('h2', {}, 'Sources du brief'),
    h('p.doux', {}, 'Lia lit le devis signé, la reco, les échanges Gmail avec le client et les rendez-vous Fathom, puis ne garde que les contenus retenus par le client.'),
    h('div.champs', {}, champ('Lien de la reco (Google Slides)', f, 'reco_lien'), champ('Lien du devis (Drive)', f, 'devis_lien')),
    champ('Recherche Gmail (vide = nom du client et de l’opération, 6 derniers mois)', f, 'requete_gmail', { attrs: { placeholder: '"Violent Night" OR from:universal.com' } }),
    champ('Notes pour Lia (ce qui a été dit au téléphone…)', f, 'notes', { type: 'textarea' }),
    b.sources_lues ? h('p.doux', {}, `Lu au dernier passage : devis ${b.sources_lues.devis ? '✓' : '✗'}, reco ${b.sources_lues.reco ? '✓' : '✗'}, ${b.sources_lues.mails} mail(s), ${b.sources_lues.fathoms} rendez-vous Fathom.`, ...(b.sources_lues.erreurs || []).map((e) => h('div.remarque.attention', {}, e))) : null,
    h('div.ligne', {},
      action('Enregistrer les sources', () => faire('sources', { ...f, notes: f.notes.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean) })),
      moi.ia ? action(b.texte ? 'Faire réécrire le brief par Lia' : 'Faire rédiger le brief par Lia', async () => { await faire('sources', { ...f, notes: f.notes.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean) }); await faire('rediger-brief'); toast('Brief rédigé : relisez-le.'); }, { class: 'principal lia', long: 'Lia lit les sources et rédige', confirmer: b.texte ? 'Le brief actuel sera remplacé. Continuer ?' : null }) : h('small', {}, 'Clé API Claude absente (Back-office → Connexions)'))) : null;

  if (!b.texte) return h('div.pile', {}, blocSources, h('div.vide', {}, 'Pas encore de brief.'));

  const edit = { texte: b.texte, rendu: p.dates?.rendu || '', points: (b.points_obliges || []).join('\n'), contenus: structuredClone(p.contenus || []) };
  const valide = b.statut === 'valide';
  const editeur = direction && !valide ? h('div.carte', {}, h('h2', {}, 'Relire et corriger'),
    h('div.champs', {}, champ('Date de rendu', edit, 'rendu', { type: 'date' })),
    h('h3', { style: { marginTop: '12px' } }, 'Contenus retenus'),
    h('div', {}, edit.contenus.map((c, i) => h('div.carte', { style: { padding: '10px' } }, h('div.champs', {}, champ('Titre', c, 'titre'), champ('Type', c, 'type', { attrs: { list: 'types-contenu' } }), champ('Durée (s)', c, 'duree_secondes', { type: 'number' }), champ('Lieux (virgules)', { v: (c.lieux || []).join(', ') }, 'v', { surChange: (v) => (c.lieux = v.split(',').map((x) => x.trim()).filter(Boolean)) }), champ('Voyage', c, 'voyage', { type: 'checkbox' })),
      champ('Description', c, 'description', { type: 'textarea' }), h('button.petit.danger', { onclick: (e) => { e.preventDefault(); edit.contenus.splice(i, 1); e.target.closest('.carte').remove(); } }, 'Retirer ce contenu')))),
    h('datalist', { id: 'types-contenu' }, ['micro-trottoir', 'vlog', 'tournage', 'interview', 'caption'].map((t) => h('option', { value: t }))),
    h('button.petit', { onclick: (e) => { e.preventDefault(); edit.contenus.push({ titre: 'Nouveau contenu', type: '', description: '', lieux: [] }); ctx.recharger && faire('brief', { contenus: edit.contenus }); } }, '+ Ajouter un contenu'),
    champ('Points obligés (un par ligne)', edit, 'points', { type: 'textarea' }),
    champ('Texte du brief (Markdown)', edit, 'texte', { type: 'textarea', attrs: { class: 'long' } }),
    h('div.ligne', {},
      action('Enregistrer', async () => { await faire('brief', { texte: edit.texte, rendu: edit.rendu, contenus: edit.contenus, points_obliges: edit.points.split('\n').map((x) => x.trim()).filter(Boolean) }); toast('Brief enregistré.'); }),
      action('Valider le brief', async () => { await faire('brief', { texte: edit.texte, rendu: edit.rendu, contenus: edit.contenus, points_obliges: edit.points.split('\n').map((x) => x.trim()).filter(Boolean) }); await faire('valider-brief'); toast('Brief validé : Luna peut lancer la prod.'); }, { class: 'principal', confirmer: 'Valider ce brief et l’envoyer à la production ?' }))) : null;

  return h('div.grille.g2', { style: { alignItems: 'start' } },
    h('div.pile', {},
      h('div.carte', {}, h('div.ligne.entre', {}, h('h2', {}, 'Brief'), valide ? pastille('Validé ' + dateHeure(b.valide_le), 'ok') : pastille('En validation', 'att')),
        b.resume ? h('p', {}, h('b', {}, b.resume)) : null, markdown(b.texte)),
      (b.incarnants || []).length ? h('div.carte', {}, h('h2', {}, 'Incarnants et alternatives'),
        b.incarnants.map((x) => h('div', { style: { marginBottom: '10px' } }, h('b', {}, x.nom), h('small', {}, ' · cité dans ', x.cite_dans),
          h('ul', {}, x.alternatives.map((a) => h('li', {}, a.nom, a.compte ? ' (' + a.compte + ')' : '', a.abonnes ? ` · ${Number(a.abonnes).toLocaleString('fr-FR')} abonnés` : '', a.fourchette_prix ? ` · (${a.fourchette_prix})` : '', a.pourquoi ? h('small', {}, ' — ', a.pourquoi) : null)))))) : null),
    h('div.pile', {}, editeur, blocSources,
      h('div.carte', {}, h('h2', {}, 'Points obligés'), (b.points_obliges || []).length ? h('ul', {}, b.points_obliges.map((x) => h('li', {}, x))) : h('p.doux', {}, '—'),
        (b.contraintes || []).length ? [h('h3', {}, 'Contraintes'), h('ul', {}, b.contraintes.map((x) => h('li', {}, x)))] : null,
        p.dates?.rendu_source ? h('p.doux', {}, 'Date de rendu : ', p.dates.rendu_source) : null)));
}

// ---------- Modules de production ----------
function modules(ctx) {
  const { d, faire } = ctx;
  const p = d.prod;
  if (p.brief?.statut !== 'valide') return h('div.vide', {}, 'Les modules s’ouvrent quand la direction a validé le brief.');
  return h('div.pile', {},
    h('p.doux', {}, 'Un module par contenu, pré-rempli par le modèle de son type. Validez chaque module : La Prod constitue l’équipe, prépare les sollicitations et la location du matériel manquant, et recalcule le rétroplanning.'),
    ...(p.modules || []).map((m) => carteModule(ctx, m)),
    (p.modules || []).length && p.modules.every((m) => m.statut === 'valide')
      ? h('div.carte', {}, h('h2', {}, 'Tous les modules sont validés'), h('div.ligne', {},
        action('Préparer le brief de lancement pour toute l’équipe', async () => { const r = await api(`/prods/${p.id}/brief-equipe`, {}); toast(`${r.resultat?.length || 0} mail(s) préparé(s) : onglet Mails.`); ctx.recharger(); }, { class: 'principal' }),
        h('a.bouton', { href: `#/prod/${p.id}/equipe` }, 'Voir l’équipe et les sollicitations →')))
      : null);
}

function carteModule(ctx, m) {
  const { d, faire, moi } = ctx;
  const p = d.prod;
  const valide = m.statut === 'valide';
  const f = structuredClone(m);
  const sauver = () => faire('module', { module: m.id, ...f });
  const annuaireListe = ctx._annuaire;
  const liste = h('div');
  // Annuaire chargé une fois pour les menus déroulants de l'équipe
  (ctx._chargerAnnuaire ||= api('/annuaire')).then((a) => {
    ctx._annuaire = a;
    liste.replaceChildren(...['equipe', 'ressources'].map((g) => h('div', { style: { marginTop: '10px' } }, h('h3', {}, g === 'equipe' ? 'Équipe' : 'Personnes ressources (écriture…)'),
      h('table.tableau', {}, h('tbody', {}, (f[g] || []).map((r, i) => h('tr', {},
        h('td', { style: { width: '30%' } }, valide ? r.role : champ('', r, 'role')),
        h('td', { style: { width: '70px' } }, valide ? r.nombre : champ('', r, 'nombre', { type: 'number' })),
        h('td', {}, valide ? (r.personnes || []).map((id) => a.find((x) => x.id === id)?.nom || id).join(', ') || '—'
          : h('div', {}, Array.from({ length: Math.max(1, Number(r.nombre) || 1) }, (_, k) => {
            const sel = h('select', { onchange: () => { r.personnes = r.personnes || []; r.personnes[k] = sel.value; r.personnes = r.personnes.filter(Boolean); } },
              h('option', { value: '' }, '— choisir —'), ...trier(a, r.role, m.lieux).map((x) => h('option', { value: x.id, selected: (r.personnes || [])[k] === x.id }, `${x.nom}${x.prix ? ' · ' + x.prix : ''}${x.lieux?.length ? ' · ' + x.lieux.join('/') : ''}`)));
            return sel;
          }), r.pourquoi ? h('small', {}, '✦ ', r.pourquoi) : null)),
        valide ? null : h('td', {}, h('button.petit.danger', { onclick: (e) => { e.preventDefault(); f[g].splice(i, 1); sauver(); } }, '✕')))))),
      valide ? null : h('button.petit', { onclick: (e) => { e.preventDefault(); f[g] = [...(f[g] || []), { role: 'Nouveau rôle', nombre: 1, personnes: [] }]; sauver(); } }, '+ rôle'))));
  });
  const matos = h('div', {}, h('h3', { style: { marginTop: '10px' } }, 'Matériel'),
    h('table.tableau', {}, h('tbody', {}, (f.matos || []).map((x, i) => h('tr', {},
      h('td', {}, valide ? x.nom : champ('', x, 'nom')), h('td', { style: { width: '70px' } }, valide ? x.quantite : champ('', x, 'quantite', { type: 'number' })),
      h('td', {}, valide ? (x.possede ? pastille('on l’a', 'ok') : pastille('à louer', 'att')) : h('label', { style: { display: 'flex', gap: '6px', alignItems: 'center', color: 'var(--texte)' } }, h('input', { type: 'checkbox', checked: !!x.possede, onchange: (e) => { x.possede_force = e.target.checked; } }), 'on l’a')),
      valide ? null : h('td', {}, h('button.petit.danger', { onclick: (e) => { e.preventDefault(); f.matos.splice(i, 1); sauver(); } }, '✕')))))),
    valide ? null : h('button.petit', { onclick: (e) => { e.preventDefault(); f.matos = [...(f.matos || []), { nom: 'Nouveau matériel', quantite: 1 }]; sauver(); } }, '+ matériel'));
  const delais = h('div', {}, h('h3', { style: { marginTop: '10px' } }, 'Délais (jours ouvrés)'), h('div.champs', {}, Object.keys(f.delais || {}).map((k) => valide ? h('span', {}, k, ' : ', f.delais[k]) : champ(k, f.delais, k, { type: 'number' }))));
  return h('div.carte', {},
    h('div.ligne.entre', {}, h('div', {}, h('h2', { style: { margin: 0 } }, m.nom), h('small', {}, m.type, m.modele_id ? ' · modèle « ' + m.modele_id + ' »' : ' · nouveau type de contenu')),
      valide ? pastille('Validé', 'ok') : pastille('À valider', 'att')),
    m.remarques_lia ? h('div.remarque', {}, '✦ ', m.remarques_lia) : null,
    h('div.champs', { style: { marginTop: '10px' } },
      valide ? h('span', {}, 'Lieux : ', (m.lieux || []).join(', ') || '—') : champ('Lieux (virgules)', { v: (f.lieux || []).join(', ') }, 'v', { surChange: (v) => (f.lieux = v.split(',').map((x) => x.trim()).filter(Boolean)) }),
      valide ? h('span', {}, 'Tournage : ', date(m.dates?.tournage_debut), ' → ', date(m.dates?.tournage_fin)) : champ('Début du tournage', f.dates, 'tournage_debut', { type: 'date' }),
      valide ? null : champ('Fin du tournage', f.dates, 'tournage_fin', { type: 'date' }),
      valide ? h('span', {}, 'Réunion pré-prod : ', m.reunion_preprod ? 'oui' : 'non') : champ('Réunion pré-prod', f, 'reunion_preprod', { type: 'checkbox' }),
      valide ? h('span', {}, 'Voyage : ', m.voyage ? 'oui' : 'non') : champ('Voyage', f, 'voyage', { type: 'checkbox' })),
    liste, matos, delais,
    h('div.ligne', { style: { marginTop: '14px' } },
      valide ? action('Rouvrir le module', () => faire('module', { module: m.id, rouvrir: true }), { confirmer: 'Rouvrir ce module validé ?' }) : [
        action('Enregistrer', async () => { await sauver(); toast('Module enregistré.'); }),
        moi.ia ? action(m.nouveau_type ? 'Faire remplir par Lia' : 'Proposer l’équipe idéale (Lia)', () => faire('completer-module', { module: m.id }), { class: 'lia', long: 'Lia prépare le module' }) : null,
        action('Valider le module', async () => { await sauver(); await faire('valider-module', { module: m.id }); toast('Module validé.'); }, { class: 'principal' }),
      ],
      action(m.modele_enregistre ? 'Mettre à jour le modèle' : 'Enregistrer comme modèle', async () => { const nom = prompt('Nom du modèle', m.nom); if (nom) { await faire('enregistrer-modele', { module: m.id, nom }); toast('Modèle enregistré.'); } })));
}
// Personnes de l'annuaire, les plus adaptées au rôle et au lieu d'abord
function trier(annuaire, role, lieux = []) {
  const n = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const r = n(role);
  const score = (x) => ((x.competences || []).some((c) => r.includes(n(c)) || n(c).includes(r.split(' ')[0])) ? 2 : 0) + ((x.lieux || []).some((l) => lieux.some((y) => n(y).includes(n(l)) || n(l).includes(n(y)))) ? 1 : 0);
  return [...annuaire].filter((x) => x.type !== 'prestataire').sort((a, b) => score(b) - score(a) || a.nom.localeCompare(b.nom));
}

// ---------- Équipe et sollicitations ----------
function equipe(ctx) {
  const { d, faire } = ctx;
  const p = d.prod;
  const STATUTS = { a_envoyer: 'À envoyer', envoyee: 'Envoyée', acceptee: 'OK', refusee: 'Refus', contre_proposition: 'Demande plus', annulee: 'Annulée' };
  const genre = (s) => (s.statut === 'acceptee' ? 'ok' : s.statut === 'refusee' ? 'mal' : s.a_relancer || s.statut === 'contre_proposition' ? 'att' : '');
  const ajout = { nom: '', email: '', role: '', prix: '' };
  return h('div.pile', {},
    h('div.carte', {}, h('h2', {}, 'Équipe'), (p.equipe || []).length ? h('table.tableau', {}, h('thead', {}, h('tr', {}, ['Personne', 'Rôle', 'Module', 'Interne', 'Contact'].map((t) => h('th', {}, t)))),
      h('tbody', {}, p.equipe.map((e) => h('tr', {}, h('td', {}, e.nom), h('td', {}, e.role), h('td', {}, (p.modules || []).find((m) => m.id === e.module)?.nom || ''), h('td', {}, e.interne ? 'oui' : 'non'), h('td', {}, e.email || h('span.doux', {}, 'adresse absente de l’annuaire'))))))
      : h('p.doux', {}, 'L’équipe se constitue en validant les modules.')),
    h('div.carte', {}, h('h2', {}, 'Sollicitations'),
      h('p.doux', {}, 'Qui a répondu, qui ne répond pas depuis combien de jours, qui demande plus. La Prod prépare chaque mail ; vous l’envoyez depuis votre boîte puis vous notez la réponse.'),
      d.sollicitations.length ? h('div.defile', {}, h('table.tableau', {}, h('thead', {}, h('tr', {}, ['Qui', 'Rôle', 'Statut', 'Prix', 'Réponse', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, d.sollicitations.map((s) => {
          const r = { reponse: s.reponse || '', montant: s.montant || '' };
          return h('tr', {},
            h('td', {}, h('b', {}, s.nom), h('br'), h('small', {}, s.email || ''), s.type === 'location' ? h('small', {}, (s.materiel || []).map((m) => m.nom).join(', ')) : null),
            h('td', {}, s.role),
            h('td', {}, pastille(s.libelle || STATUTS[s.statut], genre(s))),
            h('td', {}, s.prix || ''),
            h('td', { style: { minWidth: '180px' } }, champ('', r, 'reponse', { attrs: { placeholder: 'Réponse, montant demandé…' } })),
            h('td', {}, h('div.ligne', { style: { gap: '4px' } },
              s.type === 'location' && !s.prestataire_id ? choixLoueur(ctx, s) : null,
              ['a_envoyer', 'envoyee'].includes(s.statut) ? action(s.statut === 'a_envoyer' ? 'Préparer le mail' : 'Préparer la relance', async () => { await api(`/prods/${p.id}/preparer-sollicitation`, { id: s.id }); toast('Mail préparé : onglet Mails.'); }, { class: 'petit' }) : null,
              h('select', { class: 'petit', style: { width: 'auto', padding: '3px' }, onchange: async (e) => { await faire('sollicitation', { id: s.id, statut: e.target.value, ...r }); } },
                Object.entries(STATUTS).map(([v, t]) => h('option', { value: v, selected: v === s.statut }, t))))));
        })))) : h('p.doux', {}, 'Aucune sollicitation pour l’instant.'),
      h('hr'), h('h3', {}, 'Ajouter une sollicitation'),
      h('div.champs', {}, champ('Nom', ajout, 'nom'), champ('Adresse', ajout, 'email'), champ('Rôle', ajout, 'role'), champ('Prix proposé', ajout, 'prix')),
      action('Ajouter', () => faire('sollicitation', ajout), { class: 'petit', style: { marginTop: '8px' } })));
}
function choixLoueur(ctx, s) {
  const sel = h('select', { style: { width: 'auto', padding: '3px' }, onchange: () => ctx.faire('sollicitation', { id: s.id, prestataire_id: sel.value }) }, h('option', { value: '' }, 'Choisir le loueur'));
  api('/prestataires').then((l) => sel.append(...l.map((x) => h('option', { value: x.id }, `${x.nom}${x.ville ? ' · ' + x.ville : ''}`))));
  return sel;
}

// ---------- Chemin de fer ----------
function cheminDeFer(ctx) {
  const { d, faire, moi } = ctx;
  const p = d.prod;
  const peut = ['direction', 'production'].includes(moi.role);
  const reu = { preprod: { oui: p.reunions?.preprod?.oui ?? (p.modules || []).some((m) => m.reunion_preprod), date: p.reunions?.preprod?.date || '' }, kickoff: { date: p.reunions?.kickoff?.date || '' } };
  const ajd = aujourdhui();
  return h('div.grille.g21', { style: { alignItems: 'start' } },
    h('div.carte', {}, h('div.ligne.entre', {}, h('h2', {}, 'Rétroplanning et chemin de fer'), peut ? action('Recalculer depuis la date de rendu', () => faire('planning'), { class: 'petit', confirmer: 'Les jalons modifiés à la main ou cochés sont gardés. Continuer ?' }) : null),
      (p.planning || []).length ? h('table.tableau', {}, h('tbody', {}, p.planning.map((j) => {
        const retard = !j.fait && (j.fin || j.date) < ajd;
        const peutCocher = peut || j.role === moi.role;
        return h('tr', { style: j.fait ? { opacity: .55 } : {} },
          h('td', { style: { width: '28px' } }, h('input', { type: 'checkbox', checked: !!j.fait, disabled: !peutCocher, onchange: (e) => faire('jalon', { id: j.id, fait: e.target.checked }) })),
          h('td', {}, h('b', { style: { fontWeight: 500 } }, j.titre), h('br'), h('small', {}, moi.roles[j.role]?.titre || j.role || '', j.auto === false ? ' · modifié à la main' : '')),
          h('td', { style: { whiteSpace: 'nowrap' } }, peut ? h('input', { type: 'date', value: j.date, style: { width: '150px', maxWidth: '100%' }, onchange: (e) => faire('jalon', { id: j.id, date: e.target.value }) }) : date(j.date, { jour: true }), j.fin ? h('small', {}, ' → ', date(j.fin)) : null),
          h('td', {}, retard ? pastille('en retard', 'mal') : j.fait ? pastille('fait', 'ok') : ''));
      }))) : h('div.vide', {}, 'Le rétroplanning se crée à la validation du brief.'),
      peut ? action('+ Ajouter un jalon', async () => { const titre = prompt('Jalon'); const quand = titre && prompt('Date (AAAA-MM-JJ)', ajd); if (titre && quand) await faire('jalon', { id: 'nouveau', nouveau: true, titre, date: quand }); }, { class: 'petit', style: { marginTop: '10px' } }) : null),
    h('div.pile', {},
      peut ? h('div.carte', {}, h('h2', {}, 'Réunions'),
        h('h3', {}, 'Réunion pré-prod'), h('p.doux', {}, 'Direction, production, écriture, avant l’écriture. Selon le contenu.'),
        h('div.champs', {}, champ('Oui', reu.preprod, 'oui', { type: 'checkbox' }), champ('Date', reu.preprod, 'date', { type: 'date' })),
        h('h3', { style: { marginTop: '10px' } }, 'Kickoff'), h('p.doux', {}, 'Obligatoire, avec toutes les personnes du tournage.'),
        champ('Date', reu.kickoff, 'date', { type: 'date' }),
        h('div.ligne', { style: { marginTop: '10px' } },
          action('Enregistrer', () => faire('reunions', reu)),
          reu.preprod.oui ? action('Préparer l’invitation pré-prod', async () => { await api(`/prods/${p.id}/invitation`, { type: 'preprod' }); toast('Invitation préparée : onglet Mails.'); }, { class: 'petit' }) : null,
          action('Préparer l’invitation kickoff', async () => { await api(`/prods/${p.id}/invitation`, { type: 'kickoff' }); toast('Invitation préparée : onglet Mails.'); }, { class: 'petit' }))) : null));
}

// ---------- Écriture ----------
function ecriture(ctx) {
  const { d, faire, moi } = ctx;
  const p = d.prod, e = p.ecriture || {};
  const prod = ['direction', 'production'].includes(moi.role);
  if (moi.role === 'ecriture') {
    if (e.attente) return h('div.vide', {}, 'Le brief étendu arrive dès que la production a validé les modules.');
    const f = { texte: e.script_ecriture?.texte || '' };
    return h('div.grille.g2', { style: { alignItems: 'start' } },
      h('div.pile', {}, h('div.carte', {}, h('h2', {}, 'Brief étendu'), markdown(e.brief_etendu)), reperages(ctx)),
      h('div.pile', {}, h('div.carte', {}, h('h2', {}, 'Mon script'),
        h('p.doux', {}, 'Écrivez ou collez votre script. Lia le relit (attribution, passages obligés, longueur, risques) : ce sont des conseils, rien n’est bloquant.'),
        champ('', f, 'texte', { type: 'textarea', attrs: { class: 'long' } }),
        e.validation_production?.statut === 'refuse' ? h('div.remarque.important', {}, 'À reprendre : ', e.validation_production.commentaire) : null,
        action(e.script_ecriture ? 'Déposer la nouvelle version' : 'Déposer le script', async () => { await faire('script', f); toast('Script déposé.'); }, { class: 'principal', long: 'Lia relit' })),
        e.script_ecriture ? analyse(e.script_ecriture) : null));
  }
  if ((p.modules || []).some((m) => m.statut !== 'valide') || !(p.modules || []).length) return h('div.vide', {}, 'L’écriture démarre quand les modules sont validés.');
  const be = { texte: e.brief_etendu || briefEtenduDefaut(p) };
  return h('div.pile', {},
    h('div.grille.g2', { style: { alignItems: 'start' } },
      h('div.carte', {}, h('div.ligne.entre', {}, h('h2', {}, 'Brief étendu pour l’écriture'), e.brief_envoye_le ? pastille('Envoyé ' + dateHeure(e.brief_envoye_le), 'ok') : pastille('À envoyer', 'att')),
        champ('', be, 'texte', { type: 'textarea', attrs: { class: 'long' } }),
        action(e.brief_envoye_le ? 'Renvoyer le brief étendu' : 'Envoyer à l’écriture', async () => { await faire('brief-ecriture', be); toast('Brief étendu envoyé (mail préparé).'); }, { class: 'principal' })),
      reperages(ctx)),
    h('div.carte', {}, h('h2', {}, 'Les deux versions'),
      h('p.doux', {}, 'Lia écrit en aveugle : son script se rédige avant le dépôt de l’écriture, sans jamais voir le sien, et l’écriture ne voit jamais celui de Lia.'),
      h('div.compare', {},
        version('Écriture', e.script_ecriture?.texte, 'ecriture', ctx, e.script_ecriture ? analyse(e.script_ecriture) : null),
        version('Lia', e.script_lia?.texte, 'lia', ctx, !e.script_lia && moi.ia
          ? (e.script_ecriture ? h('div.remarque.attention', {}, 'Le script de l’écriture est déjà déposé : Lia ne peut plus écrire en aveugle.') : action('Faire écrire Lia (en aveugle)', () => faire('script-lia'), { class: 'principal lia', long: 'Lia écrit' }))
          : null))),
    e.script_ecriture ? composition(ctx, 'script') : null);
}
function briefEtenduDefaut(p) {
  const r = (p.ecriture?.reperages || []).filter((x) => x.retenu);
  return `${p.brief?.texte || ''}\n\n## Points obligés\n${(p.brief?.points_obliges || []).map((x) => '- ' + x).join('\n')}\n\n## Contenus\n${(p.contenus || []).map((c) => `- ${c.titre} (${c.type}${c.duree_secondes ? ', ' + c.duree_secondes + ' s' : ''})`).join('\n')}${r.length ? '\n\n## Repérages retenus\n' + r.map((x) => `- ${x.nom} : ${x.description}`).join('\n') : ''}`;
}
function analyse(s) {
  const rem = [...(s.controles?.remarques || []).map((r) => ({ ...r, gravite: r.type === 'sensible' ? 'important' : 'attention' })), ...(s.analyse?.remarques || [])];
  return h('div.carte', {}, h('h3', {}, 'Relecture de Lia ', h('small', {}, `(${s.controles?.mots || 0} mots, ≈ ${s.controles?.duree_estimee || 0} s)`)),
    s.analyse?.resume ? h('p', {}, s.analyse.resume) : null,
    rem.length ? rem.map((r) => h('div.remarque', { class: r.gravite }, r.texte, r.extrait ? h('div', {}, h('small', {}, '« ', r.extrait, ' »')) : null)) : h('p.doux', {}, 'Rien à signaler.'));
}
function version(titre, texte, source, ctx, pied) {
  return h('div.carte', {}, h('h3', {}, titre),
    texte ? h('div.version', { 'data-source': source }, texte.split(/\n\s*\n/).map((t) => h('p', {}, t.trim()))) : h('p.doux', {}, 'Pas encore déposé.'), pied);
}
// Version principale, puis passages surlignés de l'autre version ajoutés au final (en jaune)
function composition(ctx, quoi) {
  const { d, faire, moi } = ctx;
  const p = d.prod;
  const bloc = quoi === 'script' ? p.ecriture : p.postprod;
  const choix = bloc?.choix;
  const valProd = bloc?.validation_production, valDir = bloc?.validation_direction;
  const A = quoi === 'script' ? 'choisir-script' : 'choisir-decoupage', P = quoi === 'script' ? 'passage-script' : 'passage-decoupage', V = quoi === 'script' ? 'valider-script' : 'valider-decoupage';
  const autre = choix && (choix.principal === 'lia' ? (quoi === 'script' ? bloc.script_ecriture?.texte : bloc.decoupage_ecriture) : (quoi === 'script' ? bloc.script_lia?.texte : bloc.decoupage_lia?.texte));
  const sourceAutre = choix?.principal === 'lia' ? 'ecriture' : 'lia';
  const final = h('div.final', {}, (choix?.final || []).map((b, i) => h('p', { class: [b.ajout ? 'ajout' : '', b.source === 'lia' ? 'lia' : ''].join(' '), title: b.ajout ? 'Ajouté depuis la version ' + b.source : '' }, b.texte)));
  const barre = h('div.carte', {},
    h('h2', {}, quoi === 'script' ? 'Script final' : 'Découpage final'),
    h('div.ligne', {}, h('span.doux', {}, 'Version principale :'),
      action('Écriture', () => faire(A, { principal: 'ecriture' }), { class: 'petit' + (choix?.principal === 'ecriture' ? ' principal' : '') }),
      (quoi === 'script' ? bloc.script_lia : bloc.decoupage_lia) ? action('Lia', () => faire(A, { principal: 'lia' }), { class: 'petit' + (choix?.principal === 'lia' ? ' principal' : '') }) : null,
      quoi === 'script' && bloc.script_lia && moi.ia ? action('Mélange des deux (Lia)', () => faire(A, { principal: 'mix' }), { class: 'petit lia' + (choix?.principal === 'mix' ? ' principal' : ''), long: 'Lia mélange' }) : null),
    choix ? h('div.compare', { style: { marginTop: '12px' } },
      h('div', {}, h('h3', {}, 'Final'), final),
      autre ? h('div', {}, h('h3', {}, 'Autre version (', sourceAutre === 'lia' ? 'Lia' : 'écriture', ')'), h('p.doux', {}, 'Surlignez un passage à la souris puis « Ajouter au final », ou cliquez sur un paragraphe.'),
        (() => {
          const zone = h('div.version', {}, autre.split(/\n\s*\n/).map((t) => h('p', { onclick: async (e) => { if (String(getSelection()).trim()) return; if (confirm('Ajouter ce paragraphe au final ?')) await faire(P, { passage: t.trim(), source: sourceAutre }); } }, t.trim())));
          const bouton = action('Ajouter la sélection au final', async () => { const s = String(getSelection()).trim(); if (!s) throw new Error('Surlignez d’abord un passage'); await faire(P, { passage: s, source: sourceAutre }); }, { class: 'petit' });
          return h('div', {}, zone, h('div', { style: { marginTop: '8px' } }, bouton));
        })()) : null) : null,
    choix ? h('div', { style: { marginTop: '14px' } },
      h('div.ligne', {}, h('span.doux', {}, 'Validation :'),
        valProd ? pastille(`Production : ${valProd.statut === 'valide' ? 'validé' : 'à reprendre'}`, valProd.statut === 'valide' ? 'ok' : 'mal') : pastille('Production : en attente', 'att'),
        valDir ? pastille(`Direction : ${valDir.statut === 'valide' ? 'validé' : 'à reprendre'}`, valDir.statut === 'valide' ? 'ok' : 'mal') : pastille('Direction : en attente', 'att')),
      h('div.ligne', { style: { marginTop: '8px' } },
        valProd?.statut !== 'valide' ? [
          action('Valider (production)', () => faire(V, { niveau: 'production', statut: 'valide' }), { class: 'principal' }),
          action('Renvoyer à l’écriture', async () => { const c = prompt('Ce qu’il faut reprendre'); if (c) await faire(V, { niveau: 'production', statut: 'refuse', commentaire: c }); }),
        ] : null,
        moi.role === 'direction' && valProd?.statut === 'valide' && valDir?.statut !== 'valide' ? [
          action('Valider (direction)', () => faire(V, { niveau: 'direction', statut: 'valide' }), { class: 'principal' }),
          action('Demander des changements', async () => { const c = prompt('Retours'); if (c) await faire(V, { niveau: 'direction', statut: 'refuse', commentaire: c }); }),
        ] : null)) : null);
  return barre;
}
function reperages(ctx) {
  const { d, faire, moi } = ctx;
  const p = d.prod;
  const l = p.ecriture?.reperages || [];
  const mod = (p.modules || [])[0];
  const choix = { module: mod?.id || '', categorie: (mod?.reperages || [])[0] || 'lieux', precision: '' };
  const parCat = {};
  for (const r of l) (parCat[r.categorie] ||= []).push(r);
  return h('div.carte', {}, h('h2', {}, 'Repérages sourcés'),
    h('p.doux', {}, 'Lieux, activités, restaurants, communautés, légendes du coin, questions… Chaque proposition a sa source. Cochez ce qui est retenu.'),
    Object.entries(parCat).map(([cat, items]) => h('div', { style: { marginBottom: '10px' } }, h('h3', {}, moi.reperages[cat] || cat),
      items.map((r) => h('div.ligne', { style: { alignItems: 'flex-start', padding: '4px 0', flexWrap: 'nowrap' } },
        h('input', { type: 'checkbox', checked: !!r.retenu, onchange: (e) => faire('reperage', { id: r.id, retenu: e.target.checked }) }),
        h('div', {}, h('b', {}, r.nom), r.quand ? h('small', {}, ' · ', r.quand) : null, h('br'), h('small', {}, r.description, ' — ', r.pourquoi, ' '), r.source_url ? h('a', { href: r.source_url, target: '_blank', rel: 'noopener' }, 'voir') : null))))),
    moi.ia && mod ? h('div', {}, h('hr'), h('div.champs', {},
      champ('Contenu', choix, 'module', { options: (p.modules || []).map((m) => [m.id, m.nom]) }),
      champ('Catégorie', choix, 'categorie', { options: Object.entries(moi.reperages) }),
      champ('Précision (facultatif)', choix, 'precision', { attrs: { placeholder: 'plus de street food, près de Shibuya…' } })),
    action('Demander des repérages à Lia', () => faire('reperages', choix), { class: 'lia', long: 'Lia cherche', style: { marginTop: '8px' } })) : null);
}

// ---------- Logistique ----------
function logistique(ctx) {
  const { d, faire, moi } = ctx;
  const p = d.prod;
  const res = p.logistique?.reservations || [];
  const nouvelle = { type: 'transport', libelle: '', numero: '', debut: '', horaires: '', cout: '', offert: false };
  const dem = { a: '', objet: '', texte: '', type: 'activite' };
  return h('div.pile', {},
    h('div.carte', {}, h('h2', {}, 'Réservations'),
      h('p.doux', {}, 'Billets, hôtels, activités : numéro de réservation, horaires, coût (ou offert).'),
      res.length ? h('table.tableau', {}, h('thead', {}, h('tr', {}, ['Type', 'Quoi', 'N° de réservation', 'Quand', 'Coût', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, res.map((r) => h('tr', {}, h('td', {}, r.type), h('td', {}, r.libelle, r.adresse ? h('small', {}, h('br'), r.adresse) : null), h('td', {}, h('code', {}, r.numero || '—')), h('td', {}, date(r.debut), r.horaires ? ' · ' + r.horaires : ''), h('td', {}, r.offert ? pastille('offert', 'ok') : euros(r.cout)),
          h('td', {}, action('✕', () => faire('reservation', { id: r.id, supprimer: true }), { class: 'petit danger', confirmer: 'Supprimer cette réservation ?' })))))) : null,
      h('div.champs', { style: { marginTop: '10px' } }, champ('Type', nouvelle, 'type', { options: [['transport', 'Transport'], ['hotel', 'Hôtel'], ['activite', 'Activité'], ['lieu', 'Lieu de tournage'], ['autre', 'Autre']] }),
        champ('Quoi', nouvelle, 'libelle'), champ('N° de réservation', nouvelle, 'numero'), champ('Date', nouvelle, 'debut', { type: 'date' }), champ('Horaires', nouvelle, 'horaires'), champ('Coût (€)', nouvelle, 'cout', { type: 'number' }), champ('Nuits (hôtel)', nouvelle, 'nuits', { type: 'number' }), champ('Offert', nouvelle, 'offert', { type: 'checkbox' })),
      action('Ajouter', () => faire('reservation', nouvelle), { class: 'petit', style: { marginTop: '8px' } })),
    ...(p.modules || []).filter((m) => m.voyage || (m.delais?.tournage || 0) > 0).map((m) => h('div.carte', {}, h('h2', {}, m.nom, ' ', h('small', {}, (m.lieux || []).join(', '))),
      m.voyage ? h('div', {}, h('h3', {}, 'Voyage'),
        m.voyage_propositions ? h('div', {},
          h('b', {}, 'Vols'), h('ul', {}, m.voyage_propositions.vols.map((v) => h('li', {}, `${v.trajet} · ${v.date} · ${v.compagnie} ${v.horaires} · ${v.prix_indicatif} `, v.source_url ? h('a', { href: v.source_url, target: '_blank' }, 'source') : null, h('small', {}, ' — ', v.pourquoi)))),
          h('b', {}, 'Hébergement'), h('ul', {}, m.voyage_propositions.hebergements.map((v) => h('li', {}, `${v.nom} (${v.quartier}) · ${v.prix_nuit} `, v.source_url ? h('a', { href: v.source_url, target: '_blank' }, 'source') : null, h('small', {}, ' — ', v.pourquoi)))),
          h('p.doux', {}, m.voyage_propositions.partenariats.length + ' demande(s) de partenariat préparée(s) dans l’onglet Mails (hôtels, compagnie, office de tourisme…).')) : null,
        moi.ia ? action(m.voyage_propositions ? 'Refaire les propositions' : 'Préparer vols, hôtels et demandes de partenariat (Lia)', () => faire('voyage', { module: m.id }), { class: 'lia', long: 'Lia cherche' }) : null) : null,
      h('h3', { style: { marginTop: '12px' } }, 'Brief de tournage et précap des risques'),
      p.precap?.[m.id] ? h('div', {}, markdown(p.precap[m.id].texte), h('small', {}, 'Préparé ', dateHeure(p.precap[m.id].le), ' · mail à l’équipe dans l’onglet Mails')) : h('p.doux', {}, 'Météo, conseils du ministère des Affaires étrangères, arnaques connues, temps de trajet réels, consignes du programme.'),
      moi.ia ? action(p.precap?.[m.id] ? 'Refaire le brief de tournage' : 'Préparer le brief de tournage (Lia)', () => faire('precap', { module: m.id }), { class: 'lia', long: 'Lia prépare' }) : null)),
    h('div.carte', {}, h('h2', {}, 'Demande de réservation (activité, lieu…)'),
      d.avertissement_activite ? h('div.remarque.attention', {}, d.avertissement_activite) : null,
      h('div.champs', {}, champ('À', dem, 'a'), champ('Objet', dem, 'objet'), champ('Type', dem, 'type', { options: [['activite', 'Activité'], ['reservation', 'Transport ou hôtel']] })),
      champ('Message', dem, 'texte', { type: 'textarea' }),
      action('Préparer le mail', async () => {
        let r = await api(`/prods/${p.id}/demande`, dem);
        if (r.resultat?.avertissement) { if (!confirm(r.resultat.avertissement + '\n\nPréparer la demande quand même ?')) return; r = await api(`/prods/${p.id}/demande`, { ...dem, confirme: true }); }
        toast('Mail préparé : onglet Mails.');
      }, { class: 'principal', style: { marginTop: '8px' } })));
}

// ---------- Post-prod ----------
function postprod(ctx) {
  const { d, faire, moi } = ctx;
  const p = d.prod, pp = p.postprod || {};
  const f = { frame_lien: pp.frame_lien || '', transcripts: pp.transcripts || '', decoupage_ecriture: pp.decoupage_ecriture || '', monteur: pp.monteur || '', etalonneur: pp.etalonneur || '', v1_lien: pp.v1_lien || '' };
  const prod = ['direction', 'production'].includes(moi.role);
  return h('div.pile', {},
    h('div.carte', {}, h('h2', {}, 'Rushes et intervenants'),
      h('div.champs', {}, champ('Lien Frame.io des rushes', f, 'frame_lien'), champ('Monteur', f, 'monteur'), champ('Étalonneur', f, 'etalonneur'), champ('Lien de la V1 (Frame.io)', f, 'v1_lien')),
      champ('Transcripts des rushes (dérushage)', f, 'transcripts', { type: 'textarea', attrs: { placeholder: 'Collez les transcripts (traduits si besoin), rush par rush.' } }),
      action('Enregistrer', () => faire('postprod', f), { style: { marginTop: '8px' } })),
    prod ? h('div.carte', {}, h('h2', {}, 'Découpage'),
      h('p.doux', {}, 'Même principe que le script : Lia propose son découpage en aveugle à partir des transcripts, l’écriture dépose le sien, on garde le meilleur.'),
      h('div.compare', {},
        h('div.carte', {}, h('h3', {}, 'Écriture'), champ('', f, 'decoupage_ecriture', { type: 'textarea', attrs: { class: 'long' } }), action('Enregistrer le découpage de l’écriture', () => faire('postprod', { decoupage_ecriture: f.decoupage_ecriture }), { class: 'petit' })),
        version('Lia', pp.decoupage_lia?.texte, 'lia', ctx, !pp.decoupage_lia && moi.ia ? (pp.decoupage_ecriture ? h('div.remarque.attention', {}, 'Le découpage de l’écriture est déjà là : Lia ne peut plus travailler en aveugle.') : action('Découpage de Lia (en aveugle)', () => faire('decoupage-lia'), { class: 'principal lia', long: 'Lia découpe' })) : null)),
      pp.decoupage_ecriture || pp.decoupage_lia ? composition(ctx, 'decoupage') : null) : null,
    h('div.carte', {}, h('h2', {}, 'V1'),
      pp.v1_consolidee_le ? h('p', {}, 'V1 consolidée envoyée à la direction le ', dateHeure(pp.v1_consolidee_le)) : null,
      pp.v1_validee_le ? h('p', {}, pastille('V1 validée ' + dateHeure(pp.v1_validee_le), 'ok')) : null,
      h('div.ligne', {},
        prod && !pp.v1_consolidee_le ? action('V1 consolidée', () => faire('v1-consolidee', { lien: f.v1_lien }), { class: 'principal', confirmer: 'Envoyer la V1 consolidée à la direction ?' }) : null,
        moi.role === 'direction' && pp.v1_consolidee_le && !pp.v1_validee_le ? action('Valider la V1 (fin de post-prod)', () => faire('v1-validee'), { class: 'principal' }) : null)));
}

// ---------- Budget ----------
function budget(ctx) {
  const { d, faire, moi } = ctx;
  const p = d.prod, b = p.budget || {};
  const lignes = structuredClone(b.lignes || []);
  const f = { disponible: b.disponible ?? '' };
  const prevu = lignes.filter((l) => !l.offert).reduce((s, l) => s + (Number(l.prevu) || 0), 0);
  const reel = lignes.filter((l) => !l.offert).reduce((s, l) => s + (Number(l.reel ?? l.prevu) || 0), 0);
  const modif = ['direction', 'production'].includes(moi.role);
  const corps = h('tbody');
  const dessiner = () => corps.replaceChildren(...lignes.map((l, i) => h('tr', {},
    h('td', {}, modif ? champ('', l, 'poste') : l.poste), h('td', {}, modif ? champ('', l, 'categorie', { options: [['', '—'], ['equipe', 'Équipe'], ['materiel', 'Matériel'], ['transport', 'Transport'], ['hebergement', 'Hébergement'], ['activites', 'Activités'], ['postprod', 'Post-prod'], ['autre', 'Autre']] }) : l.categorie),
    h('td', {}, modif ? champ('', l, 'prevu', { type: 'number' }) : euros(l.prevu)), h('td', {}, modif ? champ('', l, 'reel', { type: 'number' }) : euros(l.reel)),
    h('td', {}, modif ? champ('', l, 'offert', { type: 'checkbox' }) : l.offert ? 'offert' : ''),
    modif ? h('td', {}, h('button.petit.danger', { onclick: () => { lignes.splice(i, 1); dessiner(); } }, '✕')) : null)));
  dessiner();
  const v = b.validation || {};
  const depasse = b.disponible && reel > b.disponible;
  return h('div.pile', {},
    h('div.grille.g4', {},
      h('div.carte', {}, h('div.chiffre', {}, euros(b.disponible)), h('small', {}, 'disponible pour la prod')),
      h('div.carte', {}, h('div.chiffre', {}, euros(prevu)), h('small', {}, 'prévu')),
      h('div.carte', {}, h('div.chiffre', { style: depasse ? { color: 'var(--mal)' } : {} }, euros(reel)), h('small', {}, 'réel (ou prévu)')),
      h('div.carte', {}, h('div.chiffre', { style: { fontSize: '18px' } }, v.valide_le ? '✓ validé' : v.demandee_le ? 'en attente' : 'à demander'), h('small', {}, 'validation comptabilité'))),
    h('div.carte', {}, h('h2', {}, 'Coûts de la prod'),
      modif ? champ('Budget disponible (€ HT)', f, 'disponible', { type: 'number' }) : null,
      h('table.tableau', { style: { marginTop: '10px' } }, h('thead', {}, h('tr', {}, ['Poste', 'Catégorie', 'Prévu (€)', 'Réel (€)', 'Offert', ''].map((t) => h('th', {}, t)))), corps),
      modif ? h('div.ligne', { style: { marginTop: '10px' } },
        h('button.petit', { onclick: () => { lignes.push({ poste: '', categorie: '', prevu: 0 }); dessiner(); } }, '+ ligne'),
        h('button.petit', { onclick: () => { for (const e of p.equipe || []) if (!lignes.some((l) => l.poste.includes(e.nom))) lignes.push({ poste: `${e.role} – ${e.nom}`, categorie: 'equipe', prevu: Number(String(e.prix || '').replace(/[^\d]/g, '')) || 0 }); for (const r of p.logistique?.reservations || []) if (!lignes.some((l) => l.poste === r.libelle)) lignes.push({ poste: r.libelle, categorie: r.type === 'hotel' ? 'hebergement' : r.type === 'activite' ? 'activites' : 'transport', prevu: Number(r.cout) || 0, offert: !!r.offert }); dessiner(); } }, 'Reprendre l’équipe et les réservations'),
        action('Enregistrer', () => faire('budget', { disponible: f.disponible, lignes }), { class: 'principal' }),
        action('Demander la validation (comptabilité)', async () => { await faire('budget', { disponible: f.disponible, lignes }); await faire('demander-budget'); toast('Demande préparée (onglet Mails) et notifiée à la comptabilité.'); })) : null),
    ['direction', 'compta'].includes(moi.role) && v.demandee_le && !v.valide_le ? h('div.carte', {}, h('h2', {}, 'Validation'),
      h('div.ligne', {}, action('Valider le budget', () => faire('valider-budget', { statut: 'valide' }), { class: 'principal' }),
        action('Refuser', async () => { const c = prompt('Pourquoi ?'); if (c) await faire('valider-budget', { statut: 'refuse', commentaire: c }); }))) : null);
}

// ---------- Clientèle ----------
function clientele(ctx) {
  const { d, faire, moi } = ctx;
  const p = d.prod;
  return h('div.pile', {},
    h('p.doux', {}, 'Trois mails d’étape au client. La Prod rappelle le moment venu et Lia prépare un premier jet, à partir des faits donnés par la production, qui varie d’un mail à l’autre. La direction clientèle relit, corrige et envoie (direction en copie).'),
    h('div.carte', {}, h('h3', {}, 'Contact client'), h('p', {}, [p.contact_client?.nom, p.contact_client?.role, p.contact_client?.email].filter(Boolean).join(' · ') || 'inconnu')),
    ...(p.clientele?.mails || []).map((m) => {
      const f = { faits: '' };
      const du = m.du && m.du <= aujourdhui() && !m.envoye_le;
      return h('div.carte', {}, h('div.ligne.entre', {}, h('h2', { style: { margin: 0 } }, m.titre), m.envoye_le ? pastille('Envoyé ' + dateHeure(m.envoye_le), 'ok') : du ? pastille('À envoyer', 'att') : pastille('Prévu ' + date(m.du))),
        !m.envoye_le ? h('div', { style: { marginTop: '10px' } }, champ('Faits saillants (un ou deux moments cool)', f, 'faits', { type: 'textarea' }),
          h('div.ligne', { style: { marginTop: '8px' } }, moi.ia ? action(m.envoi ? 'Refaire le premier jet' : 'Préparer le mail (Lia)', async () => { await api(`/prods/${p.id}/mail-client`, { moment: m.id, faits: f.faits }); toast('Mail préparé : onglet Mails ou Mails préparés.'); ctx.recharger(); }, { class: 'lia', long: 'Lia rédige' }) : null)) : null);
    }),
    ...d.envois.filter((m) => m.type === 'clientele').map((m) => carteMail(m, { surChange: () => ctx.recharger() })));
}

// ---------- Fathom ----------
function fathomVue(ctx) {
  const { d, faire, moi } = ctx;
  const p = d.prod;
  const manuel = { titre: '', date: aujourdhui(), transcript: '' };
  const zone = h('div');
  return h('div.pile', {},
    h('div.carte', {}, h('h2', {}, 'Ajouter un rendez-vous'),
      h('p.doux', {}, 'Lia compare ce qui a été dit avec le projet et propose des modifications, une par une : vous acceptez ou refusez.'),
      h('div.ligne', {}, action('Chercher dans Fathom', async () => {
        const r = await api(`/prods/${p.id}/fathom-chercher`, {});
        const l = r.resultat || [];
        zone.replaceChildren(...(l.length ? l.map((x) => h('div.ligne.entre', { style: { padding: '6px 0', borderBottom: '1px solid var(--ligne)' } }, h('span', {}, h('b', {}, x.titre), ' · ', date(x.date)), action('Ajouter', () => faire('fathom', { id: x.id }), { class: 'petit lia', long: 'Lia analyse' }))) : [h('p.doux', {}, 'Aucun rendez-vous trouvé pour ce client.')]));
      })), zone,
      h('hr'), h('h3', {}, 'Ou coller un transcript'),
      h('div.champs', {}, champ('Titre', manuel, 'titre'), champ('Date', manuel, 'date', { type: 'date' })), champ('Transcript ou notes', manuel, 'transcript', { type: 'textarea' }),
      moi.ia ? action('Analyser', () => faire('fathom', manuel), { class: 'lia', long: 'Lia analyse', style: { marginTop: '8px' } }) : null),
    ...(p.fathoms || []).slice().reverse().map((f) => h('div.carte', {}, h('div.ligne.entre', {}, h('h2', { style: { margin: 0 } }, f.titre), h('small', {}, date(f.date))), h('p', {}, f.resume),
      f.propositions.length ? f.propositions.map((x) => h('div.remarque', { class: x.statut === 'proposee' ? 'attention' : '' },
        h('div.ligne.entre', {}, h('b', {}, x.libelle), x.statut === 'proposee'
          ? h('div.ligne', {}, action('Accepter', () => faire('fathom-trancher', { fathom: f.id, proposition: x.id, accepte: true }), { class: 'petit principal' }), action('Refuser', () => faire('fathom-trancher', { fathom: f.id, proposition: x.id, accepte: false }), { class: 'petit' }))
          : pastille(x.statut === 'acceptee' ? (x.applique ? 'appliquée' : 'acceptée · à reporter') : 'refusée', x.statut === 'acceptee' ? 'ok' : '')),
        h('div', {}, h('small', {}, 'Avant : '), h('s', {}, x.avant || '—'), h('br'), h('small', {}, 'Après : '), h('b', {}, x.apres)), h('small', {}, x.raison)))
        : h('p.doux', {}, 'Rien à changer dans le projet.'))));
}

// ---------- Bilan ----------
function bilan(ctx) {
  const { d, faire, moi } = ctx;
  const b = d.prod.bilan;
  return h('div.pile', {},
    b ? h('div.carte', {}, h('div.ligne.entre', {}, h('h2', {}, 'Bilan de prod'), h('small', {}, 'Généré ', dateHeure(b.genere_le))),
      h('div.grille.g3', { style: { marginBottom: '12px' } }, h('div', {}, h('small', {}, 'Prévu'), h('div.chiffre', {}, euros(b.prevu))), h('div', {}, h('small', {}, 'Réel'), h('div.chiffre', {}, euros(b.reel))), h('div', {}, h('small', {}, 'Écart'), h('div.chiffre', { style: { color: b.reel > b.prevu ? 'var(--mal)' : 'var(--ok)' } }, euros(b.reel - b.prevu)))),
      markdown(b.texte), (b.apprentissages || []).length ? [h('h3', {}, 'À réutiliser'), h('ul', {}, b.apprentissages.map((x) => h('li', {}, x)))] : null)
      : h('div.vide', {}, 'Le bilan se génère une fois la V1 validée : déroulé, budget prévu et réel, apprentissages. Il est préparé pour la comptabilité et la direction.'),
    ['direction', 'production'].includes(moi.role) && moi.ia ? action(b ? 'Regénérer le bilan' : 'Générer le bilan (Lia)', () => faire('bilan'), { class: 'principal lia', long: 'Lia rédige' }) : null);
}

// ---------- Mails et journal ----------
function mailsVue(ctx) {
  const l = ctx.d.envois.slice().sort((a, b) => String(b.prepare_le).localeCompare(String(a.prepare_le)));
  return h('div.pile', {}, h('p.doux', {}, 'Tous les mails préparés pour cette prod. La Prod n’envoie rien : « Créer le brouillon » le dépose dans votre boîte Gmail, vous l’envoyez vous-même.'),
    l.length ? l.map((m) => carteMail(m, { surChange: () => ctx.recharger() })) : h('div.vide', {}, 'Aucun mail préparé.'));
}
function journal({ d }) {
  return h('div.carte', {}, h('table.tableau', {}, h('tbody', {}, d.journal.map((j) => h('tr', {}, h('td', { style: { whiteSpace: 'nowrap' } }, dateHeure(j.le)), h('td', {}, j.par), h('td', {}, j.action, j.detail ? h('small', {}, ' · ', j.detail) : null))))));
}

const VUES = { '': synthese, brief, modules, equipe, planning: cheminDeFer, ecriture, logistique, postprod, budget, clientele, fathom: fathomVue, bilan, mails: mailsVue, journal };

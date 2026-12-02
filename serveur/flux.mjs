// Déroulé d'une prod, de l'arrivée du brief au bilan. L'étape se déduit de l'état de la prod (jamais saisie à la
// main), et chaque étape donne la liste des choses à faire et de qui elles attendent : c'est ce qui remplit la vue
// d'ensemble, les alertes et l'onglet « À faire » de chaque prod.
import { ouvresEntre } from './planning.mjs';

export const ETAPES = [
  { id: 'brief', titre: 'Brief', detail: 'Rédigé par Plateau, en validation par la direction' },
  { id: 'lancement', titre: 'Lancement', detail: 'Modules de production, équipe, matériel, rétroplanning' },
  { id: 'preparation', titre: 'Préparation', detail: 'Écriture, sollicitations, réservations, budget' },
  { id: 'tournage', titre: 'Tournage', detail: 'Kickoff, précap, tournage' },
  { id: 'postprod', titre: 'Post-prod', detail: 'Rushes, découpage, montage, étalonnage, V1' },
  { id: 'bilan', titre: 'Bilan', detail: 'Rendu, bilan financier et déroulé' },
  { id: 'termine', titre: 'Terminée', detail: '' },
];
const RANG = Object.fromEntries(ETAPES.map((e, i) => [e.id, i]));
export const rangEtape = (id) => RANG[id] ?? 0;

const fait = (prod, id) => !!(prod.planning || []).find((x) => x.id === id)?.fait;
const aDesTournages = (prod) => (prod.modules || []).some((m) => (Number(m.delais?.tournage) || 0) > 0);

export function etape(prod) {
  if (prod.abandonnee) return 'termine';
  if (prod.brief?.statut !== 'valide') return 'brief';
  const modules = prod.modules || [];
  if (!modules.length || modules.some((m) => m.statut !== 'valide')) return 'lancement';
  if (prod.ecriture?.validation_direction?.statut !== 'valide') return 'preparation';
  if (aDesTournages(prod) && !fait(prod, 'tournage')) return 'tournage';
  if (!prod.postprod?.v1_validee_le) return 'postprod';
  if (!prod.bilan?.genere_le) return 'bilan';
  return 'termine';
}

// Sollicitation (cadreur, incarnant, prestataire, hôtel…) : statut affiché et « à relancer » après 3 jours ouvrés sans
// réponse
export const STATUTS_SOLLICITATION = {
  a_envoyer: 'À envoyer', envoyee: 'Envoyée', acceptee: 'OK', refusee: 'Refus', contre_proposition: 'Demande plus', annulee: 'Annulée',
};
export function etatSollicitation(s, aujourdhui = new Date().toISOString().slice(0, 10)) {
  if (s.statut !== 'envoyee' || !s.envoyee_le) return { ...s, libelle: STATUTS_SOLLICITATION[s.statut] || s.statut, a_relancer: false };
  const jours = ouvresEntre(s.relancee_le || s.envoyee_le, aujourdhui);
  return { ...s, jours_sans_reponse: jours, a_relancer: jours >= 3, libelle: jours >= 1 ? `Sans réponse depuis ${jours} j` : 'Envoyée' };
}

// Ce qu'il reste à faire sur la prod, et pour quel rôle. `qui` : rôle ; `bloquant` : empêche de passer à l'étape suivante.
export function aFaire(prod, aujourdhui = new Date().toISOString().slice(0, 10)) {
  const t = [];
  const add = (qui, texte, extra = {}) => t.push({ qui, texte, ...extra });
  const b = prod.brief || {};
  if (!b.statut || b.statut === 'a_rediger') add('direction', 'Faire rédiger le brief (reco, devis, mails, Fathom)', { onglet: 'brief', bloquant: true });
  if (b.statut === 'a_valider') add('direction', 'Relire et valider le brief', { onglet: 'brief', bloquant: true });
  if (b.statut !== 'valide') return t;

  for (const m of prod.modules || []) if (m.statut !== 'valide') add('production', `Valider le module « ${m.nom} »`, { onglet: 'modules', bloquant: true });
  for (const m of prod.modules || []) if (m.nouveau_type && !m.modele_enregistre) add('production', `Enregistrer « ${m.nom} » comme modèle (nouveau type de contenu)`, { onglet: 'modules' });

  const sol = (prod.sollicitations || []).map((s) => etatSollicitation(s, aujourdhui));
  const aEnvoyer = sol.filter((s) => s.statut === 'a_envoyer');
  if (aEnvoyer.length) add('production', `${aEnvoyer.length} sollicitation(s) à envoyer`, { onglet: 'equipe' });
  for (const s of sol.filter((x) => x.a_relancer)) add('production', `Relancer ${s.nom} (${s.role}) : ${s.libelle.toLowerCase()}`, { onglet: 'equipe' });
  for (const s of sol.filter((x) => x.statut === 'contre_proposition')) add('production', `${s.nom} demande plus (${s.role}) : trancher`, { onglet: 'equipe' });
  for (const s of sol.filter((x) => x.statut === 'refusee' && !x.remplacee)) add('production', `${s.nom} a refusé (${s.role}) : trouver une alternative`, { onglet: 'equipe' });

  const e = prod.ecriture || {};
  if ((prod.modules || []).every((m) => m.statut === 'valide')) {
    if (!e.brief_envoye_le) add('production', 'Envoyer le brief étendu à l’écriture', { onglet: 'ecriture' });
    if (!e.script_lia) add('production', 'Faire écrire le script de Lia (avant celui de l’écriture)', { onglet: 'ecriture' });
    if (e.brief_envoye_le && !e.script_ecriture) add('ecriture', 'Déposer le script', { onglet: 'ecriture' });
    if (e.script_ecriture && !e.choix?.final) add('production', 'Comparer les scripts et composer le script final', { onglet: 'ecriture' });
    if (e.choix?.final && e.validation_production?.statut !== 'valide') add('production', 'Valider le script final', { onglet: 'ecriture', bloquant: true });
    if (e.validation_production?.statut === 'valide' && e.validation_direction?.statut !== 'valide') add('direction', 'Valider le script final', { onglet: 'ecriture', bloquant: true });
  }

  const bud = prod.budget || {};
  if ((prod.modules || []).every((m) => m.statut === 'valide') && !bud.validation?.valide_le) {
    add(bud.validation?.demandee_le ? 'compta' : 'production', bud.validation?.demandee_le ? 'Valider le budget prévisionnel' : 'Demander la validation du budget prévisionnel', { onglet: 'budget' });
  }
  const depasse = (bud.lignes || []).reduce((s, l) => s + (Number(l.reel ?? l.prevu) || 0), 0) - (Number(bud.disponible) || 0);
  if (bud.disponible && depasse > 0) add('production', `Budget dépassé de ${Math.round(depasse).toLocaleString('fr-FR')} €`, { onglet: 'budget' });

  for (const j of (prod.planning || []).filter((x) => !x.fait && (x.fin || x.date) < aujourdhui)) add(j.role || 'production', `En retard : ${j.titre} (prévu le ${j.date})`, { onglet: 'planning' });

  const pp = prod.postprod || {};
  if (fait(prod, 'tournage') || !aDesTournages(prod)) {
    if (!pp.frame_lien) add('postprod', 'Mettre le lien Frame.io des rushes', { onglet: 'postprod' });
    if (pp.frame_lien && !pp.decoupage_lia) add('production', 'Faire proposer le découpage de Lia', { onglet: 'postprod' });
    if (pp.decoupage_final && pp.validation_direction?.statut !== 'valide') add('direction', 'Valider le découpage', { onglet: 'postprod' });
    if (pp.v1_consolidee_le && !pp.v1_validee_le) add('direction', 'Regarder la V1 consolidée et faire les retours', { onglet: 'postprod' });
  }
  for (const m of prod.clientele?.mails || []) if (m.du && m.du <= aujourdhui && !m.envoye_le) add('clientele', `Mail client : ${m.titre}`, { onglet: 'clientele' });
  for (const f of prod.fathoms || []) {
    const n = (f.propositions || []).filter((x) => x.statut === 'proposee').length;
    if (n) add('production', `${n} modification(s) proposée(s) après « ${f.titre} »`, { onglet: 'fathom' });
  }
  if (etape(prod) === 'bilan') add('production', 'Générer le bilan de prod', { onglet: 'bilan' });
  return t;
}

// Résumé d'une prod pour les listes (vue d'ensemble, calendrier) : jamais le contenu du brief
export function resume(prod, aujourdhui) {
  const prochains = (prod.planning || []).filter((x) => !x.fait).sort((a, b) => a.date.localeCompare(b.date));
  return {
    id: prod.id, titre: prod.titre, client: prod.client, agence: prod.agence || '', etape: etape(prod),
    dates: prod.dates || {}, brief_statut: prod.brief?.statut || 'a_rediger', prochain: prochains[0] || null,
    a_faire: aFaire(prod, aujourdhui).length, contenus: (prod.contenus || []).length,
  };
}

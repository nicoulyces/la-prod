// Rôles et droits de La Prod. Chaque personne a un rôle (réglage `acces`, Back-office → Accès) ; tout est vérifié ici,
// côté serveur : une prod est envoyée au navigateur déjà filtrée pour le rôle (`vuePour`), et chaque action passe par
// `peut`.
//
// Règles dures (brainstorm production) :
//   1. Tant que Nicolas (direction) n'a pas validé le brief, la production voit la prod (client, date de rendu, date idéale
//      de début) mais pas le contenu du brief.
//   2. L'écriture ne voit JAMAIS le script de Lia ni le découpage de Lia (« ça doit être une règle dure ») : ils sont
//      retirés de la prod avant l'envoi, pour l'écriture et pour tout rôle qui n'est ni direction ni production.
//   3. Lia rédige son script avant d'avoir vu celui de l'écriture (ecriture.mjs, `scriptLiaPossible`).
import * as base from './base.mjs';

export const ROLES = {
  direction: { titre: 'Direction', detail: 'Valide le brief, l’écriture, le découpage et la V1. Voit tout.' },
  production: { titre: 'Direction de production', detail: 'Conduit les prods de A à Z (modules, équipe, réservations, chemin de fer, post-prod, bilan).' },
  ecriture: { titre: 'Écriture', detail: 'Reçoit le brief étendu et les repérages, dépose son script et son découpage. Ne voit jamais les versions de Lia.' },
  postprod: { titre: 'Post-production', detail: 'Montage et étalonnage : lien des rushes, découpage final, V1.' },
  clientele: { titre: 'Direction clientèle', detail: 'Mails d’étape au client (prêt pour le tournage, tournage terminé, V1).' },
  compta: { titre: 'Comptabilité', detail: 'Validation du budget prévisionnel et bilan financier.' },
};

// Propriétaire(s) : adresses de PROPRIETAIRE (.env), toujours en direction, jamais rétrogradés
export const proprietaires = () => (process.env.PROPRIETAIRE || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

export function reglageAcces(db) {
  return base.reglage(db, 'acces', { personnes: {} });
}

// { email, nom, role } ou null si la personne n'a pas de rôle
export function personne(db, email) {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return null;
  const fiche = reglageAcces(db).personnes?.[e];
  const nomParDefaut = e.split('@')[0].split(/[._-]+/).filter(Boolean).map((m) => m[0].toUpperCase() + m.slice(1)).join(' ');
  if (proprietaires().includes(e)) return { email: e, nom: fiche?.nom || nomParDefaut, role: 'direction', proprietaire: true };
  if (!fiche || !ROLES[fiche.role]) return null;
  return { email: e, nom: fiche.nom || nomParDefaut, role: fiche.role, proprietaire: false };
}

export const personnesDuRole = (db, role) => Object.entries(reglageAcces(db).personnes || {})
  .filter(([, p]) => p.role === role).map(([email, p]) => ({ email, nom: p.nom || email }))
  .concat(role === 'direction' ? proprietaires().filter((e) => !reglageAcces(db).personnes?.[e]).map((email) => ({ email, nom: email.split('@')[0] })) : []);

// Actions et rôles autorisés
const ACTIONS = {
  'prod.creer': ['direction', 'production'],
  'brief.rediger': ['direction'],
  'brief.valider': ['direction'],
  'brief.relancer': ['production'],
  'module.modifier': ['direction', 'production'],
  'module.valider': ['direction', 'production'],
  'modele.enregistrer': ['direction', 'production'],
  'equipe.modifier': ['direction', 'production'],
  'sollicitation.modifier': ['direction', 'production'],
  'planning.modifier': ['direction', 'production'],
  'reperages.demander': ['direction', 'production', 'ecriture'],
  'ecriture.deposer': ['ecriture', 'direction', 'production'],
  'ecriture.lia': ['direction', 'production'],
  'ecriture.choisir': ['direction', 'production'],
  'ecriture.valider_prod': ['production', 'direction'],
  'ecriture.valider_direction': ['direction'],
  'logistique.modifier': ['direction', 'production'],
  'postprod.modifier': ['direction', 'production', 'postprod'],
  'postprod.decoupage_lia': ['direction', 'production'],
  'postprod.valider_direction': ['direction'],
  'budget.modifier': ['direction', 'production'],
  'budget.valider': ['direction', 'compta'],
  'clientele.rediger': ['direction', 'production', 'clientele'],
  'fathom.ajouter': ['direction', 'production'],
  'fathom.trancher': ['direction', 'production'],
  'bilan.generer': ['direction', 'production'],
  'annuaire.modifier': ['direction', 'production'],
  'annuaire.rechercher': ['direction', 'production'],
  'materiel.modifier': ['direction', 'production'],
  'admin': ['direction'],
};

export function peut(p, action) {
  if (!p) return false;
  const roles = ACTIONS[action];
  if (!roles) throw new Error('Action inconnue : ' + action);
  return roles.includes(p.role);
}

// Brief visible : direction toujours ; les autres seulement une fois validé
export const briefVisible = (prod, p) => p?.role === 'direction' || prod?.brief?.statut === 'valide';

// Sections d'une prod envoyées à chaque rôle (le reste est retiré)
const SECTIONS = {
  direction: null, // tout
  production: null, // tout, sauf le brief tant qu'il n'est pas validé
  ecriture: ['titre', 'client', 'agence', 'etape', 'dates', 'contenus', 'brief', 'ecriture', 'planning', 'equipe', 'modules'],
  postprod: ['titre', 'client', 'etape', 'dates', 'contenus', 'brief', 'planning', 'postprod', 'equipe'],
  clientele: ['titre', 'client', 'agence', 'etape', 'dates', 'contenus', 'brief', 'planning', 'clientele', 'contact_client'],
  compta: ['titre', 'client', 'agence', 'etape', 'dates', 'devis', 'budget', 'bilan'],
};

// Prod filtrée pour la personne. Les versions de Lia (script, découpage) ne sortent que pour direction et production.
export function vuePour(prod, p) {
  if (!prod || !p) return null;
  const garder = SECTIONS[p.role];
  let v = garder ? Object.fromEntries(Object.entries(prod).filter(([k]) => garder.includes(k) || k === 'id' || k.startsWith('_'))) : structuredClone(prod);
  if (garder) v = structuredClone(v);
  if (!['direction', 'production'].includes(p.role)) {
    if (v.ecriture) {
      delete v.ecriture.script_lia;
      delete v.ecriture.choix;
      delete v.ecriture.analyse_comparee;
    }
    if (v.postprod) {
      delete v.postprod.decoupage_lia;
      delete v.postprod.choix;
    }
    if (v.modules) v.modules = v.modules.map((m) => ({ id: m.id, nom: m.nom, type: m.type, statut: m.statut, lieux: m.lieux, dates: m.dates }));
  }
  if (!briefVisible(prod, p) && v.brief) {
    // Brief en validation : la production voit seulement qu'il existe, son statut et les dates
    v.brief = { statut: v.brief.statut, verrouille: true, genere_le: v.brief.genere_le || null, relances: v.brief.relances || [] };
    delete v.contenus;
    delete v.modules;
  }
  // L'écriture ne voit le brief qu'à travers son brief étendu, une fois les modules validés
  if (p.role === 'ecriture' && v.ecriture && !v.ecriture.brief_envoye_le) {
    v.ecriture = { attente: true, script_ecriture: v.ecriture.script_ecriture || null };
  }
  return v;
}

// L'écriture et la post-prod ne voient que les prods où elles sont dans l'équipe ; la direction clientèle et la
// comptabilité suivent toutes les prods
export function prodVisible(prod, p) {
  if (!p) return false;
  if (['direction', 'production', 'compta', 'clientele'].includes(p.role)) return true;
  return (prod.equipe || []).some((m) => String(m.email || '').toLowerCase() === p.email);
}

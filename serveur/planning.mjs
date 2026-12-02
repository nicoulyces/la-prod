// Rétroplanning et calendrier de production, en code : à partir de la date de rendu et des délais des modules, Plateau
// propose la date idéale de début et le chemin de fer complet (jalons datés, qui fait quoi). La production le modifie
// ensuite à la main ; une modification n'est jamais écrasée par un nouveau calcul (`fusionnerPlanning`).
// Jours ouvrés : du lundi au vendredi, hors jours fériés français.

const JOUR = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const date = (s) => new Date(String(s).slice(0, 10) + 'T12:00:00Z');

function paques(annee) {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(annee, mois - 1, jour, 12));
}
const feries = new Map();
export function joursFeries(annee) {
  if (feries.has(annee)) return feries.get(annee);
  const p = paques(annee);
  const plus = (n) => iso(new Date(p.getTime() + n * JOUR));
  const s = new Set([`${annee}-01-01`, plus(1), `${annee}-05-01`, `${annee}-05-08`, plus(39), plus(50), `${annee}-07-14`, `${annee}-08-15`, `${annee}-11-01`, `${annee}-11-11`, `${annee}-12-25`]);
  feries.set(annee, s);
  return s;
}
export const ouvre = (d) => { const j = d.getUTCDay(); return j !== 0 && j !== 6 && !joursFeries(d.getUTCFullYear()).has(iso(d)); };

// Ajoute (ou retire, n négatif) n jours ouvrés ; 0 ramène au jour ouvré précédent si la date tombe un jour chômé
export function ajouterOuvres(s, n) {
  let d = date(s);
  const pas = n < 0 ? -1 : 1;
  if (n === 0) { while (!ouvre(d)) d = new Date(d.getTime() - JOUR); return iso(d); }
  let reste = Math.abs(n);
  while (reste > 0) { d = new Date(d.getTime() + pas * JOUR); if (ouvre(d)) reste--; }
  return iso(d);
}
export function ouvresEntre(a, b) {
  let n = 0;
  for (let d = date(a); d < date(b); d = new Date(d.getTime() + JOUR)) if (ouvre(d)) n++;
  return n;
}

const DELAIS_DEFAUT = { ecriture: 4, preparation: 4, tournage: 1, derushage: 1, montage: 4, etalonnage: 1, retours: 3 };
// Délais de la prod : pour chaque étape, le module le plus long (les modules avancent en parallèle)
export function delaisProd(modules = []) {
  if (!modules.length) return { ...DELAIS_DEFAUT };
  const d = {};
  for (const k of Object.keys(DELAIS_DEFAUT)) d[k] = Math.max(0, ...modules.map((m) => Number(m.delais?.[k]) || 0));
  return d;
}
// Validation du brief, lancement des modules et staffing avant l'écriture
const AVANT_ECRITURE = 3;

// Date idéale de début de la prod, pour une date de rendu et des délais
export function debutIdeal(rendu, modules = []) {
  if (!rendu) return null;
  const d = delaisProd(modules);
  const total = AVANT_ECRITURE + d.ecriture + d.preparation + d.tournage + d.derushage + d.montage + d.etalonnage + d.retours;
  return ajouterOuvres(ajouterOuvres(rendu, 0), -total);
}

// Rétroplanning proposé : jalons du chemin de fer, du brief au bilan. `voyage` et `preprod` ajoutent leurs jalons.
export function retroplanning({ rendu, modules = [], debut = null }) {
  const d = delaisProd(modules);
  const voyage = modules.some((m) => m.voyage);
  const preprod = modules.some((m) => m.reunion_preprod);
  const tournage = d.tournage > 0;
  // À rebours depuis le rendu
  const fin = ajouterOuvres(rendu, 0);
  const retours = ajouterOuvres(fin, -d.retours);
  const v1 = retours;
  const etalonnage = ajouterOuvres(v1, -d.etalonnage);
  const montage = ajouterOuvres(etalonnage, -d.montage);
  const derush = ajouterOuvres(montage, -d.derushage);
  const tournageFin = ajouterOuvres(derush, -1);
  const tournageDebut = tournage ? ajouterOuvres(tournageFin, -(d.tournage - 1)) : tournageFin;
  const prep = ajouterOuvres(tournageDebut, -Math.max(d.preparation, 1));
  const ecriture = ajouterOuvres(prep, -Math.max(d.ecriture, 1));
  const lancement = debut || ajouterOuvres(ecriture, -AVANT_ECRITURE);
  const j = (id, titre, quand, role, extra = {}) => ({ id, titre, date: quand, role, fait: false, auto: true, ...extra });
  const jalons = [
    j('brief-valide', 'Brief validé par la direction', lancement, 'direction'),
    j('modules-valides', 'Modules de production validés', ajouterOuvres(lancement, 1), 'production'),
    j('budget-valide', 'Budget prévisionnel validé (comptabilité)', ajouterOuvres(lancement, 2), 'compta'),
    j('equipe-confirmee', 'Équipe confirmée (sollicitations)', ajouterOuvres(lancement, 3), 'production'),
    j('brief-ecriture', 'Brief étendu envoyé à l’écriture', ajouterOuvres(lancement, 1), 'production'),
    j('script-lia', 'Script de Lia (en aveugle)', ajouterOuvres(lancement, 2), 'production'),
    j('script-ecriture', 'Script de l’écriture déposé', ajouterOuvres(ecriture, Math.max(d.ecriture, 1) - 1), 'ecriture'),
    j('ecriture-validee', 'Écriture validée (production puis direction)', prep, 'direction'),
    ...(preprod ? [j('reunion-preprod', 'Réunion pré-prod (direction, production, écriture)', ajouterOuvres(ecriture, -1), 'production')] : []),
    ...(voyage ? [
      j('transport', 'Transports et hébergement réservés', ajouterOuvres(lancement, 4), 'production'),
      j('activites', 'Demandes de réservation des activités', ajouterOuvres(prep, 1), 'production'),
    ] : []),
    ...(tournage ? [
      j('kickoff', 'Réunion kickoff (toute l’équipe du tournage)', ajouterOuvres(tournageDebut, -2), 'production'),
      j('precap', 'Brief de tournage et précap risques envoyés', ajouterOuvres(tournageDebut, -2), 'production'),
      j('client-pret', 'Mail client : tout est prêt pour le tournage', ajouterOuvres(tournageDebut, -1), 'clientele'),
      j('tournage', 'Tournage', tournageDebut, 'production', { fin: tournageFin, periode: true }),
      j('client-tournage', 'Mail client : le tournage s’est bien passé', ajouterOuvres(tournageFin, 1), 'clientele'),
      j('rushes', 'Rushes sur Frame.io, transcripts et dérushage', derush, 'postprod'),
    ] : []),
    j('decoupage', 'Découpage validé (production puis direction)', ajouterOuvres(montage, 0), 'production'),
    j('montage', 'Montage', montage, 'postprod', { fin: ajouterOuvres(etalonnage, -1), periode: true }),
    ...(d.etalonnage ? [j('etalonnage', 'Étalonnage', etalonnage, 'postprod', { fin: ajouterOuvres(v1, -1), periode: true })] : []),
    j('v1-consolidee', 'V1 consolidée envoyée à la direction', v1, 'production'),
    j('client-v1', 'Mail client : V1 livrée', v1, 'clientele'),
    j('rendu', 'Rendu au client', fin, 'production'),
    j('bilan', 'Bilan de prod (financier et déroulé)', ajouterOuvres(fin, 2), 'production'),
  ];
  return {
    debut_ideal: lancement,
    tournage: tournage ? { debut: tournageDebut, fin: tournageFin } : null,
    jalons: jalons.sort((a, b) => a.date.localeCompare(b.date)),
    serre: debut ? ouvresEntre(debut, ajouterOuvres(ecriture, -AVANT_ECRITURE)) < 0 : false,
  };
}

// Nouveau calcul sans écraser la main de la production : un jalon modifié (auto: false) ou coché est gardé tel quel
export function fusionnerPlanning(ancien = [], nouveau = []) {
  const parId = new Map(ancien.map((x) => [x.id, x]));
  const res = nouveau.map((n) => {
    const a = parId.get(n.id);
    parId.delete(n.id);
    if (!a) return n;
    if (a.auto === false || a.fait) return a;
    return { ...n, fait: a.fait };
  });
  // Jalons ajoutés à la main
  for (const a of parId.values()) if (a.auto === false) res.push(a);
  return res.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

// Calendrier global : une personne réservée sur deux prods dont les tournages se chevauchent, ou un tournage pendant
// une indisponibilité notée dans l'annuaire
export function conflits(prods = [], annuaire = []) {
  const occupations = [];
  for (const p of prods) {
    if (['termine', 'abandonne'].includes(p.etape)) continue;
    const t = (p.planning || []).find((x) => x.id === 'tournage');
    if (!t?.date) continue;
    const debut = t.date, fin = t.fin || t.date;
    for (const m of p.equipe || []) if (m.personne_id) occupations.push({ personne_id: m.personne_id, nom: m.nom, prod: p.id, titre: p.titre, debut, fin });
  }
  const res = [];
  for (let i = 0; i < occupations.length; i++) {
    for (let k = i + 1; k < occupations.length; k++) {
      const a = occupations[i], b = occupations[k];
      if (a.personne_id === b.personne_id && a.prod !== b.prod && a.debut <= b.fin && b.debut <= a.fin) {
        res.push({ type: 'double-reservation', personne_id: a.personne_id, nom: a.nom, prods: [a.prod, b.prod], detail: `${a.nom} est sur « ${a.titre} » (${a.debut} → ${a.fin}) et sur « ${b.titre} » (${b.debut} → ${b.fin})` });
      }
    }
  }
  const parId = new Map(annuaire.map((x) => [x.id, x]));
  for (const o of occupations) {
    for (const ind of parId.get(o.personne_id)?.indisponibilites || []) {
      if (ind.debut <= o.fin && o.debut <= (ind.fin || ind.debut)) res.push({ type: 'indisponible', personne_id: o.personne_id, nom: o.nom, prods: [o.prod], detail: `${o.nom} est indisponible du ${ind.debut} au ${ind.fin || ind.debut}${ind.motif ? ' (' + ind.motif + ')' : ''} pendant le tournage de « ${o.titre} »` });
    }
  }
  return res;
}

// Jalons en retard (date passée, non faits) et jalons des 7 prochains jours
export function echeances(prod, aujourdhui = iso(new Date())) {
  const dans7 = ajouterOuvres(aujourdhui, 5);
  const ouverts = (prod.planning || []).filter((x) => !x.fait);
  return {
    retard: ouverts.filter((x) => (x.fin || x.date) < aujourdhui),
    bientot: ouverts.filter((x) => x.date >= aujourdhui && x.date <= dans7),
  };
}

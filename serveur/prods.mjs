// Actions sur une prod, de l'arrivée du devis signé au bilan. Chaque action vérifie le droit de la personne (acces.mjs),
// écrit la prod dans une transaction (base.modifier), note l'action au journal et prévient les personnes concernées
// (notifications, et alerte mail au propriétaire quand une validation l'attend).
import * as base from './base.mjs';
import * as acces from './acces.mjs';
import * as ia from './ia.mjs';
import * as C from './consignes.mjs';
import * as mails from './mails.mjs';
import * as planning from './planning.mjs';
import * as ecriture from './ecriture.mjs';
import * as flux from './flux.mjs';
import { moduleDepuisModele, modeleDepuisModule, modelePour } from './modeles.mjs';

export class Refus extends Error { constructor(m, statut = 403) { super(m); this.statut = statut; } }
const maintenant = () => new Date().toISOString();
const lien = (id, onglet = '') => `https://${process.env.DOMAINE || 'production.carapacebleue.net'}/#/prod/${id}/${onglet}`;
const aujourdhui = () => maintenant().slice(0, 10);

function exiger(p, action) { if (!acces.peut(p, action)) throw new Refus('Action réservée : ' + action); }

// ---------- Notifications ----------
export function notifier(db, { role = null, email = null, prod = null, texte, onglet = '' }) {
  const id = base.nouvelId('n');
  base.ecrire(db, 'notifications', id, { role, email, prod: prod?.id || null, prod_titre: prod?.titre || '', texte, onglet, le: maintenant(), lue_par: [] }, 'plateau', 'notification');
}
export function notificationsPour(db, p) {
  return base.lireTout(db, 'notifications')
    .filter((n) => (n.email && n.email === p.email) || (n.role && n.role === p.role))
    .map((n) => ({ ...n, lue: (n.lue_par || []).includes(p.email) }))
    .sort((a, b) => b.le.localeCompare(a.le)).slice(0, 100);
}
export function marquerLues(db, p) {
  for (const n of notificationsPour(db, p).filter((x) => !x.lue)) base.modifier(db, 'notifications', n.id, (x) => ({ ...x, lue_par: [...(x.lue_par || []), p.email] }), p.email, 'lue');
}

// ---------- Création ----------
export function creer(db, p, data) {
  exiger(p, 'prod.creer');
  const titre = String(data.titre || '').trim();
  if (!titre) throw new Refus('Titre manquant', 400);
  const id = base.idDepuisNom(db, 'prods', titre);
  const prod = {
    titre, client: String(data.client || '').trim(), agence: String(data.agence || '').trim(), origine: data.origine || 'manuelle',
    devis: data.devis || null, reco: data.reco || null,
    dates: { rendu: data.rendu || null, debut_ideal: data.rendu ? planning.debutIdeal(data.rendu) : null },
    brief: { statut: 'a_rediger', sources: { mails: [], fathoms: [], notes: [], requete_gmail: '' } },
    contenus: [], modules: [], equipe: [], sollicitations: [], planning: [], ecriture: {}, postprod: {},
    logistique: { reservations: [] }, budget: { disponible: data.budget ?? null, lignes: [] }, clientele: { mails: [] }, fathoms: [],
  };
  const r = base.ecrire(db, 'prods', id, prod, p.email, 'créée', data.origine === 'devis' ? 'devis signé ' + (data.devis?.numero || '') : '');
  notifier(db, { role: 'production', prod: r, texte: `Nouvelle prod : ${titre} (${prod.client}). Le brief est en préparation.`, onglet: 'brief' });
  return r;
}

// ---------- Brief ----------
// Sources du brief choisies par la direction : requête Gmail, rendez-vous Fathom, notes, lien de la reco ou du devis
export function sourcesBrief(db, p, id, { requete_gmail, fathoms, notes, reco_lien, devis_lien }) {
  exiger(p, 'brief.rediger');
  return base.modifier(db, 'prods', id, (prod) => {
    const s = prod.brief.sources || {};
    if (requete_gmail !== undefined) s.requete_gmail = String(requete_gmail);
    if (Array.isArray(fathoms)) s.fathoms = fathoms.map(String);
    if (Array.isArray(notes)) s.notes = notes.map(String).filter(Boolean);
    if (reco_lien !== undefined) prod.reco = { ...(prod.reco || {}), lien: reco_lien };
    if (devis_lien !== undefined) prod.devis = { ...(prod.devis || {}), lien: devis_lien };
    prod.brief.sources = s;
    return prod;
  }, p.email, 'sources du brief');
}

// Rédaction par Lia. `charger` lit les sources (Drive, Gmail, Fathom) avec les connexions de la personne (serveur.mjs).
export async function redigerBrief(db, p, id, { cle, charger }) {
  exiger(p, 'brief.rediger');
  const prod = base.lireUne(db, 'prods', id);
  if (!prod) throw new Refus('Prod introuvable', 404);
  if (prod.brief?.statut === 'valide') throw new Refus('Brief déjà validé', 409);
  const sources = await charger(prod);
  const pdfs = [sources.devis, sources.reco].filter((x) => x?.pdf).map((x) => ({ titre: x.titre, base64: x.pdf }));
  const { resultat: b, cout } = await ia.demander(cle, { consigne: C.consigneBrief({ prod, sources }), schema: ia.SCHEMAS.brief, pdfs, effort: 'high' });
  const modeles = base.lireTout(db, 'modeles');
  return base.modifier(db, 'prods', id, (x) => {
    x.client = x.client || b.client;
    x.agence = x.agence || b.agence;
    x.contenus = b.contenus.map((c, i) => ({ id: 'c' + (i + 1), ...c, modele_id: modelePour(c.type, modeles)?.id || null }));
    x.contact_client = { ...(x.contact_client || {}), ...b.contact_client };
    x.dates = { ...x.dates, rendu: x.dates?.rendu_force ? x.dates.rendu : (b.dates.rendu || x.dates?.rendu || null), rendu_source: b.dates.rendu_source, tournage_souhaite: b.dates.tournage_souhaite };
    const modulesPrevus = x.contenus.map((c) => moduleDepuisModele(c, modeles.find((m) => m.id === c.modele_id)));
    x.dates.debut_ideal = planning.debutIdeal(x.dates.rendu, modulesPrevus);
    if (b.budget_production && !x.budget?.disponible) x.budget = { ...(x.budget || {}), disponible: b.budget_production };
    x.brief = {
      ...x.brief, statut: 'a_valider', genere_le: maintenant(), cout_ia: cout,
      texte: b.texte, resume: b.resume, objectifs: b.objectifs, cible: b.cible, messages_cles: b.messages_cles,
      points_obliges: b.points_obliges, contraintes: b.contraintes, incarnants: b.incarnants, kpi: b.kpi,
      sources_lues: { devis: !!sources.devis, reco: !!sources.reco, mails: (sources.mails || []).length, fathoms: (sources.fathoms || []).length, notes: (sources.notes || []).length, erreurs: sources.erreurs || [] },
    };
    return x;
  }, p.email, 'brief rédigé par Lia');
}

export function modifierBrief(db, p, id, champs) {
  exiger(p, 'brief.rediger');
  const permis = ['texte', 'resume', 'points_obliges', 'contraintes', 'objectifs', 'cible', 'messages_cles', 'kpi', 'incarnants'];
  return base.modifier(db, 'prods', id, (x) => {
    for (const k of permis) if (champs[k] !== undefined) x.brief[k] = champs[k];
    if (Array.isArray(champs.contenus)) {
      const modeles = base.lireTout(db, 'modeles');
      x.contenus = champs.contenus.map((c, i) => ({ ...c, id: c.id || 'c' + (Date.now() % 100000) + i, modele_id: c.modele_id || modelePour(c.type, modeles)?.id || null }));
    }
    if (champs.rendu !== undefined) { x.dates = { ...x.dates, rendu: champs.rendu || null, rendu_force: !!champs.rendu }; }
    if (x.brief.statut === 'a_rediger') x.brief.statut = 'a_valider';
    const modeles = base.lireTout(db, 'modeles');
    x.dates.debut_ideal = planning.debutIdeal(x.dates.rendu, (x.contenus || []).map((c) => moduleDepuisModele(c, modeles.find((m) => m.id === c.modele_id))));
    return x;
  }, p.email, 'brief modifié');
}

// Validation par la direction : ouvre un module par contenu (pré-rempli par son modèle) et propose le rétroplanning
export function validerBrief(db, p, id) {
  exiger(p, 'brief.valider');
  const modeles = base.lireTout(db, 'modeles');
  const r = base.modifier(db, 'prods', id, (x) => {
    if (x.brief.statut === 'valide') throw new Refus('Brief déjà validé', 409);
    if (!x.brief.texte) throw new Refus('Brief vide : le faire rédiger d’abord', 400);
    if (!(x.contenus || []).length) throw new Refus('Aucun contenu retenu dans le brief', 400);
    if (!x.dates?.rendu) throw new Refus('Date de rendu manquante', 400);
    x.brief.statut = 'valide';
    x.brief.valide_par = p.email;
    x.brief.valide_le = maintenant();
    x.modules = x.contenus.map((c) => moduleDepuisModele(c, modeles.find((m) => m.id === c.modele_id)));
    const rp = planning.retroplanning({ rendu: x.dates.rendu, modules: x.modules });
    x.planning = planning.fusionnerPlanning(x.planning, rp.jalons);
    x.dates.debut_ideal = rp.debut_ideal;
    if (rp.tournage) for (const m of x.modules) if ((m.delais?.tournage || 0) > 0) m.dates = { tournage_debut: rp.tournage.debut, tournage_fin: rp.tournage.fin };
    x.clientele = { mails: [
      { id: 'pret', titre: C.MOMENTS_CLIENTELE.pret, du: x.planning.find((j) => j.id === 'client-pret')?.date || null },
      { id: 'tournage', titre: C.MOMENTS_CLIENTELE.tournage, du: x.planning.find((j) => j.id === 'client-tournage')?.date || null },
      { id: 'v1', titre: C.MOMENTS_CLIENTELE.v1, du: x.planning.find((j) => j.id === 'client-v1')?.date || null },
    ] };
    cocher(x, 'brief-valide');
    return x;
  }, p.email, 'brief validé');
  notifier(db, { role: 'production', prod: r, texte: `Brief validé : ${r.titre}. ${r.modules.length} module(s) de production à préparer.`, onglet: 'modules' });
  return r;
}

export async function relancerBrief(db, p, id, { alerter }) {
  exiger(p, 'brief.relancer');
  const r = base.modifier(db, 'prods', id, (x) => {
    if (x.brief.statut === 'valide') throw new Refus('Brief déjà validé', 409);
    const derniere = (x.brief.relances || []).at(-1);
    if (derniere && Date.now() - new Date(derniere.le).getTime() < 4 * 3600 * 1000) throw new Refus('Déjà relancé il y a moins de 4 h', 429);
    x.brief.relances = [...(x.brief.relances || []), { par: p.email, le: maintenant() }];
    return x;
  }, p.email, 'relance du brief');
  notifier(db, { role: 'direction', prod: r, texte: `${p.nom} attend le brief de « ${r.titre} » pour démarrer.`, onglet: 'brief' });
  const m = mails.relanceBrief(r, p);
  await alerter(m.objet, m.texte).catch(() => false);
  return r;
}

// ---------- Modules de production ----------
const trouverModule = (x, mid) => { const m = (x.modules || []).find((y) => y.id === mid); if (!m) throw new Refus('Module introuvable', 404); return m; };
const norme = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Matériel possédé ou à louer : rapproché de l'inventaire par le nom
export function rapprocherMateriel(matos = [], inventaire = []) {
  return matos.map((m) => {
    const n = norme(m.nom);
    const trouve = inventaire.find((i) => { const k = norme(i.nom); return k && (n.includes(k) || k.includes(n)); });
    // `possede_force` : la production a corrigé à la main (« on l'a » / « à louer »)
    return { ...m, possede: typeof m.possede_force === 'boolean' ? m.possede_force : !!trouve && (Number(trouve.quantite) || 1) >= (Number(m.quantite) || 1), inventaire_id: trouve?.id || null };
  });
}

export function modifierModule(db, p, id, mid, champs) {
  exiger(p, 'module.modifier');
  const permis = ['nom', 'description', 'lieux', 'dates', 'matos', 'equipe', 'ressources', 'reunion_preprod', 'voyage', 'reperages', 'delais', 'duree_video', 'notes'];
  return base.modifier(db, 'prods', id, (x) => {
    const m = trouverModule(x, mid);
    if (m.statut === 'valide' && !champs.rouvrir) throw new Refus('Module déjà validé : le rouvrir pour le modifier', 409);
    if (champs.rouvrir) m.statut = 'brouillon';
    for (const k of permis) if (champs[k] !== undefined) m[k] = champs[k];
    m.matos = rapprocherMateriel(m.matos, base.lireTout(db, 'materiel'));
    return x;
  }, p.email, 'module modifié', mid);
}

// Lia complète le module (nouveau type de contenu, ou équipe idéale à proposer)
export async function completerModule(db, p, id, mid, { cle }) {
  exiger(p, 'module.modifier');
  const prod = base.lireUne(db, 'prods', id);
  const module = trouverModule(prod, mid);
  const annuaire = base.lireTout(db, 'annuaire');
  const { resultat: r } = await ia.demander(cle, { consigne: C.consigneModule({ prod, module, annuaire, materiel: base.lireTout(db, 'materiel'), modele: module.modele_id ? base.lireUne(db, 'modeles', module.modele_id) : null }), schema: ia.SCHEMAS.module, effort: 'medium' });
  const ids = new Set(annuaire.map((a) => a.id));
  return base.modifier(db, 'prods', id, (x) => {
    const m = trouverModule(x, mid);
    if (m.statut === 'valide') throw new Refus('Module déjà validé', 409);
    const personnes = (pid) => (pid && ids.has(pid) ? [pid] : []);
    m.matos = rapprocherMateriel(r.matos.map((y) => ({ ...y, location: null })), base.lireTout(db, 'materiel'));
    m.equipe = r.equipe.map((e) => ({ role: e.role, nombre: e.nombre, personnes: personnes(e.personne_ideale_id), pourquoi: e.pourquoi }));
    m.ressources = r.ressources.map((e) => ({ role: e.role, nombre: e.nombre, personnes: personnes(e.personne_ideale_id) }));
    m.delais = r.delais;
    m.reunion_preprod = r.reunion_preprod;
    m.voyage = r.voyage;
    m.reperages = r.reperages;
    m.remarques_lia = r.remarques;
    return x;
  }, p.email, 'module complété par Lia', mid);
}

export function enregistrerModele(db, p, id, mid, nom) {
  exiger(p, 'modele.enregistrer');
  const prod = base.lireUne(db, 'prods', id);
  const m = trouverModule(prod, mid);
  const mid2 = base.idDepuisNom(db, 'modeles', nom || m.nom);
  base.ecrire(db, 'modeles', mid2, modeleDepuisModule(m, nom), p.email, 'modèle enregistré', prod.titre);
  return base.modifier(db, 'prods', id, (x) => { const y = trouverModule(x, mid); y.modele_id = mid2; y.modele_enregistre = true; return x; }, p.email, 'module enregistré comme modèle', mid2);
}

// Équipe de la prod : toutes les personnes des modules, avec leur rôle
export function equipeDepuisModules(modules = [], annuaire = []) {
  const parId = new Map(annuaire.map((a) => [a.id, a]));
  const res = [];
  for (const m of modules) for (const groupe of [...(m.equipe || []), ...(m.ressources || [])]) for (const pid of groupe.personnes || []) {
    const a = parId.get(pid);
    if (!a || res.some((r) => r.personne_id === pid && r.role === groupe.role && r.module === m.id)) continue;
    res.push({ personne_id: pid, nom: a.nom, email: a.email || '', role: groupe.role, module: m.id, interne: !!a.interne, prix: a.prix || '' });
  }
  return res;
}

// Validation d'un module par la production : équipe, sollicitations à envoyer, location du matériel manquant ; quand tous
// les modules sont validés, rétroplanning recalculé et brief prêt pour toute l'équipe
export function validerModule(db, p, id, mid) {
  exiger(p, 'module.valider');
  const annuaire = base.lireTout(db, 'annuaire');
  const r = base.modifier(db, 'prods', id, (x) => {
    const m = trouverModule(x, mid);
    m.statut = 'valide';
    m.valide_par = p.email;
    m.valide_le = maintenant();
    x.equipe = equipeDepuisModules(x.modules, annuaire);
    const sol = x.sollicitations || [];
    for (const e of x.equipe.filter((y) => y.module === mid && !y.interne)) {
      if (!sol.some((s) => s.personne_id === e.personne_id && s.role === e.role && s.module === mid)) sol.push({ id: base.nouvelId('s'), type: 'personne', module: mid, personne_id: e.personne_id, nom: e.nom, email: e.email, role: e.role, prix: e.prix, statut: 'a_envoyer', cree_le: maintenant() });
    }
    const manquant = (m.matos || []).filter((y) => !y.possede);
    if (manquant.length && !sol.some((s) => s.type === 'location' && s.module === mid)) sol.push({ id: base.nouvelId('s'), type: 'location', module: mid, nom: 'Location matériel', role: 'Location', materiel: manquant, statut: 'a_envoyer', cree_le: maintenant() });
    x.sollicitations = sol;
    if (x.modules.every((y) => y.statut === 'valide')) {
      const rp = planning.retroplanning({ rendu: x.dates.rendu, modules: x.modules });
      x.planning = planning.fusionnerPlanning(x.planning, rp.jalons);
      x.dates.debut_ideal = rp.debut_ideal;
      cocher(x, 'modules-valides');
    }
    return x;
  }, p.email, 'module validé', mid);
  if (r.modules.every((y) => y.statut === 'valide')) notifier(db, { role: 'production', prod: r, texte: `Tous les modules de « ${r.titre} » sont validés : brief d’équipe, sollicitations et budget à envoyer.`, onglet: 'equipe' });
  return r;
}

// ---------- Sollicitations (équipe externe, location, hôtels, activités) ----------
export function preparerSollicitation(db, p, id, sid) {
  exiger(p, 'sollicitation.modifier');
  const prod = base.lireUne(db, 'prods', id);
  const s = (prod.sollicitations || []).find((y) => y.id === sid);
  if (!s) throw new Refus('Sollicitation introuvable', 404);
  const module = (prod.modules || []).find((m) => m.id === s.module);
  let a = s.email, m;
  if (s.type === 'location') {
    const presta = s.prestataire_id ? base.lireUne(db, 'prestataires', s.prestataire_id) : null;
    if (!presta) throw new Refus('Choisir d’abord le loueur', 400);
    a = presta.contact;
    m = mails.location(prod, module, presta, s.materiel || [], p);
  } else {
    m = s.relancee_le || s.envoyee_le ? mails.relanceSollicitation(prod, s, p) : mails.sollicitation(prod, s, module, p);
  }
  if (!a) throw new Refus(`Pas d’adresse pour ${s.nom} dans l’annuaire`, 400);
  return mails.preparer(db, { prod, type: 'sollicitation', a, objet: m.objet, texte: m.texte, lie_a: { prod: id, sollicitation: sid } }, p.email);
}

export function majSollicitation(db, p, id, sid, champs) {
  exiger(p, 'sollicitation.modifier');
  return base.modifier(db, 'prods', id, (x) => {
    const s = (x.sollicitations || []).find((y) => y.id === sid);
    if (!s) throw new Refus('Sollicitation introuvable', 404);
    const statut = champs.statut;
    if (statut && !flux.STATUTS_SOLLICITATION[statut]) throw new Refus('Statut inconnu', 400);
    if (statut === 'envoyee' && s.statut === 'envoyee') s.relancee_le = aujourdhui();
    else if (statut === 'envoyee') s.envoyee_le = aujourdhui();
    if (statut) s.statut = statut;
    for (const k of ['reponse', 'montant', 'prix', 'proposition', 'prestataire_id', 'remplacee', 'email']) if (champs[k] !== undefined) s[k] = champs[k];
    s.maj_le = maintenant();
    if ((x.sollicitations || []).filter((y) => y.type === 'personne' && y.statut !== 'annulee').every((y) => y.statut === 'acceptee')) cocher(x, 'equipe-confirmee');
    return x;
  }, p.email, 'sollicitation ' + (champs.statut || 'modifiée'), sid);
}

export function ajouterSollicitation(db, p, id, data) {
  exiger(p, 'sollicitation.modifier');
  return base.modifier(db, 'prods', id, (x) => {
    x.sollicitations = [...(x.sollicitations || []), { id: base.nouvelId('s'), type: data.type || 'personne', module: data.module || null, personne_id: data.personne_id || null, nom: data.nom, email: data.email || '', role: data.role || '', prix: data.prix || '', statut: 'a_envoyer', cree_le: maintenant() }];
    return x;
  }, p.email, 'sollicitation ajoutée');
}

// Brief de lancement à toute l'équipe (un brouillon par personne) une fois les modules validés
export function preparerBriefEquipe(db, p, id) {
  exiger(p, 'module.valider');
  const prod = base.lireUne(db, 'prods', id);
  if (!(prod.modules || []).length || prod.modules.some((m) => m.statut !== 'valide')) throw new Refus('Valider d’abord tous les modules', 409);
  return (prod.equipe || []).filter((e) => e.email).map((e) => { const m = mails.briefEquipe(prod, e, p); return mails.preparer(db, { prod, type: 'lancement', a: e.email, objet: m.objet, texte: m.texte }, p.email); });
}

// ---------- Planning ----------
function cocher(x, jid) { const j = (x.planning || []).find((y) => y.id === jid); if (j && !j.fait) { j.fait = true; j.fait_le = maintenant(); } }

export function recalculerPlanning(db, p, id) {
  exiger(p, 'planning.modifier');
  return base.modifier(db, 'prods', id, (x) => {
    if (!x.dates?.rendu) throw new Refus('Date de rendu manquante', 400);
    const rp = planning.retroplanning({ rendu: x.dates.rendu, modules: x.modules || [] });
    x.planning = planning.fusionnerPlanning(x.planning, rp.jalons);
    x.dates.debut_ideal = rp.debut_ideal;
    return x;
  }, p.email, 'rétroplanning recalculé');
}

export function majJalon(db, p, id, jid, champs) {
  const prod = base.lireUne(db, 'prods', id);
  const j = (prod?.planning || []).find((y) => y.id === jid);
  // Chacun coche ce qui le concerne ; seules la direction et la production déplacent les dates
  if (!(acces.peut(p, 'planning.modifier') || (j && j.role === p.role && Object.keys(champs).every((k) => k === 'fait')))) throw new Refus('Action réservée : planning.modifier');
  return base.modifier(db, 'prods', id, (x) => {
    let y = (x.planning || []).find((z) => z.id === jid);
    if (!y && champs.nouveau) { y = { id: base.nouvelId('j'), auto: false, fait: false, role: 'production' }; x.planning.push(y); }
    if (!y) throw new Refus('Jalon introuvable', 404);
    for (const k of ['titre', 'date', 'fin', 'role', 'responsable']) if (champs[k] !== undefined) { y[k] = champs[k]; y.auto = false; }
    if (champs.fait !== undefined) { y.fait = !!champs.fait; y.fait_le = champs.fait ? maintenant() : null; }
    if (y.id === 'tournage' && champs.date) for (const m of x.modules || []) if ((m.delais?.tournage || 0) > 0) m.dates = { tournage_debut: y.date, tournage_fin: y.fin || y.date };
    x.planning.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return x;
  }, p.email, 'jalon modifié', jid);
}

export function majReunions(db, p, id, { preprod, kickoff }) {
  exiger(p, 'planning.modifier');
  return base.modifier(db, 'prods', id, (x) => {
    x.reunions = { ...(x.reunions || {}) };
    if (preprod !== undefined) x.reunions.preprod = { oui: !!preprod.oui, date: preprod.date || null };
    if (kickoff !== undefined) x.reunions.kickoff = { date: kickoff.date || null };
    const pp = (x.planning || []).find((j) => j.id === 'reunion-preprod');
    if (preprod?.oui === false && pp) x.planning = x.planning.filter((j) => j.id !== 'reunion-preprod');
    if (preprod?.date && pp) { pp.date = preprod.date; pp.auto = false; }
    const ko = (x.planning || []).find((j) => j.id === 'kickoff');
    if (kickoff?.date && ko) { ko.date = kickoff.date; ko.auto = false; }
    return x;
  }, p.email, 'réunions');
}

export function preparerInvitation(db, p, id, type) {
  exiger(p, 'planning.modifier');
  const prod = base.lireUne(db, 'prods', id);
  const quand = type === 'kickoff' ? prod.reunions?.kickoff?.date || prod.planning?.find((j) => j.id === 'kickoff')?.date : prod.reunions?.preprod?.date || prod.planning?.find((j) => j.id === 'reunion-preprod')?.date;
  // Kickoff : tous les gens impliqués dans le tournage ; pré-prod : direction, production, écriture
  const a = type === 'kickoff'
    ? (prod.equipe || []).map((e) => e.email).filter(Boolean)
    : [...acces.personnesDuRole(db, 'direction'), ...acces.personnesDuRole(db, 'production')].map((x) => x.email).concat((prod.equipe || []).filter((e) => /ecriture|écriture/i.test(e.role)).map((e) => e.email)).filter(Boolean);
  if (!a.length) throw new Refus('Personne à inviter (adresses manquantes dans l’annuaire)', 400);
  const m = mails.invitationReunion(prod, type, quand, p);
  return mails.preparer(db, { prod, type: 'reunion', a: [...new Set(a)].join(', '), objet: m.objet, texte: m.texte }, p.email);
}

// ---------- Repérages ----------
export async function demanderReperages(db, p, id, mid, { categorie, precision, cle }) {
  exiger(p, 'reperages.demander');
  const prod = base.lireUne(db, 'prods', id);
  const module = trouverModule(prod, mid);
  const deja = (prod.ecriture?.reperages || []).filter((r) => r.module === mid && r.categorie === categorie).map((r) => r.nom);
  const { resultat, sources } = await ia.demander(cle, { consigne: C.consigneReperages({ prod, module, categorie, deja, precision }), schema: ia.SCHEMAS.reperages, rechercheWeb: true, effort: 'medium' });
  return base.modifier(db, 'prods', id, (x) => {
    x.ecriture = x.ecriture || {};
    x.ecriture.reperages = [...(x.ecriture.reperages || []), ...resultat.items.filter((i) => i.source_url).map((i) => ({ id: base.nouvelId('r'), module: mid, ...i, categorie, retenu: false, demande_par: p.email, le: maintenant() }))];
    x.ecriture.sources_web = [...(x.ecriture.sources_web || []), ...sources].slice(-200);
    return x;
  }, p.email, 'repérages demandés', categorie);
}
export function retenirReperage(db, p, id, rid, retenu) {
  exiger(p, 'reperages.demander');
  return base.modifier(db, 'prods', id, (x) => { const r = (x.ecriture?.reperages || []).find((y) => y.id === rid); if (!r) throw new Refus('Repérage introuvable', 404); r.retenu = !!retenu; r.retenu_par = p.email; return x; }, p.email, retenu ? 'repérage retenu' : 'repérage écarté', rid);
}

// ---------- Écriture ----------
export function envoyerBriefEcriture(db, p, id, { texte }) {
  exiger(p, 'module.valider');
  const r = base.modifier(db, 'prods', id, (x) => {
    if ((x.modules || []).some((m) => m.statut !== 'valide')) throw new Refus('Valider d’abord les modules', 409);
    x.ecriture = { ...(x.ecriture || {}), brief_etendu: String(texte || x.brief.texte || ''), brief_envoye_le: maintenant(), brief_envoye_par: p.email };
    cocher(x, 'brief-ecriture');
    return x;
  }, p.email, 'brief étendu envoyé à l’écriture');
  for (const e of (r.equipe || []).filter((y) => /ecriture|écriture/i.test(y.role) && y.email)) {
    notifier(db, { email: e.email, prod: r, texte: `Brief écriture reçu : ${r.titre}`, onglet: 'ecriture' });
    const m = mails.briefEcriture(r, r.ecriture.brief_etendu, p);
    mails.preparer(db, { prod: r, type: 'ecriture', a: e.email, objet: m.objet, texte: m.texte }, p.email);
  }
  return r;
}

// Script de Lia, en aveugle (refusé si l'écriture a déjà déposé le sien)
export async function scriptLia(db, p, id, { cle }) {
  exiger(p, 'ecriture.lia');
  const prod = base.lireUne(db, 'prods', id);
  const ok = ecriture.scriptLiaPossible(prod.ecriture);
  if (!ok.ok) throw new Refus(ok.raison, 409);
  const exemples = base.lireTout(db, 'prods').filter((x) => x.id !== id && x.ecriture?.validation_direction?.statut === 'valide' && x.ecriture?.final_texte).slice(0, 3).map((x) => x.ecriture.final_texte);
  const { resultat, cout } = await ia.demander(cle, { consigne: C.consigneScriptLia({ prod, briefEtendu: prod.ecriture?.brief_etendu || prod.brief?.texte, reperages: prod.ecriture?.reperages || [], exemples }), schema: ia.SCHEMAS.script, effort: 'high' });
  return base.modifier(db, 'prods', id, (x) => {
    // Re-contrôle dans la transaction : l'écriture a pu déposer pendant que Lia écrivait
    if (x.ecriture?.script_ecriture) throw new Refus('L’écriture a déposé son script pendant que Lia écrivait : script de Lia abandonné', 409);
    x.ecriture.script_lia = { texte: resultat.script, titre: resultat.titre, duree: resultat.duree_estimee_secondes, intentions: resultat.intentions, le: maintenant(), cout_ia: cout };
    cocher(x, 'script-lia');
    return x;
  }, p.email, 'script de Lia');
}

// Dépôt du script de l'écriture : contrôles en code, puis analyse de Lia (conseils, jamais bloquants)
export async function deposerScript(db, p, id, { texte, cle, analyser = true }) {
  exiger(p, 'ecriture.deposer');
  const prod = base.lireUne(db, 'prods', id);
  if (!acces.prodVisible(prod, p)) throw new Refus('Prod hors de votre équipe');
  if (!String(texte || '').trim()) throw new Refus('Script vide', 400);
  const controles = ecriture.controlesScript(texte, { marque: prod.client, obligatoires: prod.brief?.points_obliges || [], duree_cible: prod.contenus?.[0]?.duree_secondes || null });
  let analyse = null;
  if (analyser && cle) {
    try { analyse = (await ia.demander(cle, { consigne: C.consigneAnalyse({ prod, script: texte, controles }), schema: ia.SCHEMAS.analyse, effort: 'medium' })).resultat; } catch (e) { analyse = { resume: 'Analyse de Lia indisponible : ' + e.message, remarques: [] }; }
  }
  const r = base.modifier(db, 'prods', id, (x) => {
    if (x.ecriture?.validation_production?.statut === 'valide') throw new Refus('Script final déjà validé', 409);
    const versions = [...(x.ecriture.versions_ecriture || [])];
    if (x.ecriture.script_ecriture) versions.push(x.ecriture.script_ecriture);
    x.ecriture.versions_ecriture = versions.slice(-10);
    x.ecriture.script_ecriture = { texte, le: maintenant(), par: p.email, controles, analyse };
    cocher(x, 'script-ecriture');
    return x;
  }, p.email, 'script de l’écriture déposé');
  notifier(db, { role: 'production', prod: r, texte: `Script déposé par ${p.nom} : ${r.titre}${(controles.remarques.length + (analyse?.remarques?.length || 0)) ? ' (avec remarques de Lia)' : ''}`, onglet: 'ecriture' });
  return r;
}

// Choix de la version principale ; « mix » : Lia mélange les deux (les deux versions existent déjà, plus d'aveugle à tenir)
export async function choisirScript(db, p, id, { principal, cle }) {
  exiger(p, 'ecriture.choisir');
  const prod = base.lireUne(db, 'prods', id);
  const e = prod.ecriture || {};
  if (!e.script_ecriture) throw new Refus('Le script de l’écriture n’est pas encore déposé', 409);
  let texte, source;
  if (principal === 'ecriture') { texte = e.script_ecriture.texte; source = 'ecriture'; }
  else if (principal === 'lia') { if (!e.script_lia) throw new Refus('Pas de script de Lia', 409); texte = e.script_lia.texte; source = 'lia'; }
  else if (principal === 'mix') {
    if (!e.script_lia) throw new Refus('Pas de script de Lia', 409);
    const { resultat } = await ia.demander(cle, { consigne: `Fais un seul script qui garde le meilleur de ces deux versions pour « ${prod.titre} ». Garde la structure de la version A, et prends dans la version B les idées, répliques et passages plus forts. Paragraphes séparés par une ligne vide.\n\nPoints obligés : ${ia.json(prod.brief?.points_obliges || [])}\n\nVersion A (écriture) :\n${e.script_ecriture.texte}\n\nVersion B (Lia) :\n${e.script_lia.texte}`, schema: ia.SCHEMAS.script, effort: 'high' });
    texte = resultat.script; source = 'mix';
  } else throw new Refus('Version inconnue', 400);
  return base.modifier(db, 'prods', id, (x) => {
    x.ecriture.choix = { principal, final: ecriture.finalDepuis(texte, source), le: maintenant(), par: p.email };
    x.ecriture.final_texte = ecriture.texteFinal(x.ecriture.choix.final);
    x.ecriture.validation_production = null;
    x.ecriture.validation_direction = null;
    return x;
  }, p.email, 'version principale choisie', principal);
}

export function ajouterPassageScript(db, p, id, { passage, source, apres }) {
  exiger(p, 'ecriture.choisir');
  return base.modifier(db, 'prods', id, (x) => {
    if (!x.ecriture?.choix) throw new Refus('Choisir d’abord la version principale', 409);
    if (x.ecriture.validation_production?.statut === 'valide') throw new Refus('Script final déjà validé', 409);
    x.ecriture.choix.final = ecriture.ajouterPassage(x.ecriture.choix.final, passage, source, apres);
    x.ecriture.final_texte = ecriture.texteFinal(x.ecriture.choix.final);
    return x;
  }, p.email, 'passage ajouté au script final', source);
}
export function modifierFinal(db, p, id, { final }) {
  exiger(p, 'ecriture.choisir');
  return base.modifier(db, 'prods', id, (x) => {
    if (!x.ecriture?.choix) throw new Refus('Choisir d’abord la version principale', 409);
    if (x.ecriture.validation_production?.statut === 'valide') throw new Refus('Script final déjà validé', 409);
    x.ecriture.choix.final = final.map((b) => ({ texte: String(b.texte || '').trim(), source: b.source || 'edition', ajout: !!b.ajout })).filter((b) => b.texte);
    x.ecriture.final_texte = ecriture.texteFinal(x.ecriture.choix.final);
    return x;
  }, p.email, 'script final modifié');
}

// Validation : production d'abord, puis direction (Nicolas ou Arthur). Un refus renvoie avec un commentaire.
export async function validerScript(db, p, id, { niveau, statut, commentaire = '', alerter }) {
  exiger(p, niveau === 'direction' ? 'ecriture.valider_direction' : 'ecriture.valider_prod');
  if (!['valide', 'refuse'].includes(statut)) throw new Refus('Statut inconnu', 400);
  const r = base.modifier(db, 'prods', id, (x) => {
    if (!x.ecriture?.choix?.final?.length) throw new Refus('Pas de script final', 409);
    if (niveau === 'direction' && x.ecriture.validation_production?.statut !== 'valide') throw new Refus('La production doit valider d’abord', 409);
    x.ecriture[niveau === 'direction' ? 'validation_direction' : 'validation_production'] = { statut, par: p.email, le: maintenant(), commentaire };
    if (statut === 'refuse') { x.ecriture.validation_production = niveau === 'direction' ? null : x.ecriture.validation_production; }
    if (niveau === 'direction' && statut === 'valide') cocher(x, 'ecriture-validee');
    return x;
  }, p.email, `script ${statut === 'valide' ? 'validé' : 'refusé'} (${niveau})`, commentaire);
  if (niveau !== 'direction' && statut === 'valide') {
    notifier(db, { role: 'direction', prod: r, texte: `Script final de « ${r.titre} » validé par la production : à valider.`, onglet: 'ecriture' });
    await alerter(`Script à valider : ${r.titre}`, `Le script final de « ${r.titre} » (${r.client}) est validé par la production et attend ta validation (ou celle d’Arthur).\n\n${lien(r.id, 'ecriture')}\n\n${r.ecriture.final_texte.slice(0, 6000)}`).catch(() => false);
  }
  if (statut === 'refuse') notifier(db, { role: niveau === 'direction' ? 'production' : 'ecriture', prod: r, texte: `Script de « ${r.titre} » à reprendre : ${commentaire}`, onglet: 'ecriture' });
  if (niveau === 'direction' && statut === 'valide') notifier(db, { role: 'production', prod: r, texte: `Écriture validée : ${r.titre}. Les demandes d’activités peuvent partir.`, onglet: 'logistique' });
  return r;
}

// ---------- Logistique ----------
export function majReservation(db, p, id, data) {
  exiger(p, 'logistique.modifier');
  return base.modifier(db, 'prods', id, (x) => {
    x.logistique = x.logistique || { reservations: [] };
    const l = x.logistique.reservations;
    let r = data.id ? l.find((y) => y.id === data.id) : null;
    if (data.supprimer) { x.logistique.reservations = l.filter((y) => y.id !== data.id); return x; }
    if (!r) { r = { id: base.nouvelId('b'), cree_le: maintenant() }; l.push(r); }
    for (const k of ['type', 'libelle', 'qui', 'numero', 'debut', 'fin', 'horaires', 'adresse', 'cout', 'offert', 'statut', 'lien', 'notes']) if (data[k] !== undefined) r[k] = data[k];
    return x;
  }, p.email, 'réservation', data.libelle || '');
}

// Demande d'activité avant que l'écriture soit validée : possible, mais avec un avertissement à confirmer
export function avertissementActivite(prod) {
  return prod.ecriture?.validation_direction?.statut === 'valide' ? null : 'Attention : l’écriture n’est pas terminée. Une activité réservée maintenant risque de ne pas servir au script final.';
}
export function preparerDemande(db, p, id, { a, objet, texte, type = 'reservation', confirme = false }) {
  exiger(p, 'logistique.modifier');
  const prod = base.lireUne(db, 'prods', id);
  const av = type === 'activite' ? avertissementActivite(prod) : null;
  if (av && !confirme) return { avertissement: av };
  if (!a || !objet) throw new Refus('Destinataire et objet requis', 400);
  return mails.preparer(db, { prod, type, a, objet, texte }, p.email);
}

export async function preparerVoyage(db, p, id, mid, { cle }) {
  exiger(p, 'logistique.modifier');
  const prod = base.lireUne(db, 'prods', id);
  const module = trouverModule(prod, mid);
  const hotels = base.lireTout(db, 'prods').flatMap((x) => (x.logistique?.reservations || []).filter((r) => r.type === 'hotel' && Number(r.cout) > 0 && r.nuits).map((r) => Number(r.cout) / Number(r.nuits)));
  const budgetHabituel = hotels.length ? Math.round(hotels.reduce((a, b) => a + b, 0) / hotels.length) : null;
  const { resultat, sources } = await ia.demander(cle, { consigne: C.consigneVoyage({ prod, module, equipe: (prod.equipe || []).filter((e) => e.module === mid), budgetHabituel }), schema: ia.SCHEMAS.voyage, rechercheWeb: true, effort: 'medium' });
  for (const part of resultat.partenariats) if (part.contact.includes('@')) mails.preparer(db, { prod, type: 'partenariat', a: part.contact, objet: part.objet, texte: part.corps }, p.email);
  return base.modifier(db, 'prods', id, (x) => { trouverModule(x, mid).voyage_propositions = { ...resultat, sources, le: maintenant() }; return x; }, p.email, 'voyage préparé par Lia', mid);
}

export async function preparerPrecap(db, p, id, mid, { cle }) {
  exiger(p, 'logistique.modifier');
  const prod = base.lireUne(db, 'prods', id);
  const module = trouverModule(prod, mid);
  const equipe = (prod.equipe || []).filter((e) => e.module === mid).map(({ nom, role, email }) => ({ nom, role, email }));
  const { resultat, sources } = await ia.demander(cle, { consigne: C.consignePrecap({ prod, module, equipe }), schema: ia.SCHEMAS.precap, rechercheWeb: true, effort: 'high' });
  const r = base.modifier(db, 'prods', id, (x) => { x.precap = { ...(x.precap || {}), [mid]: { texte: resultat.texte, risques: resultat.risques, sources, le: maintenant() } }; return x; }, p.email, 'brief de tournage et précap', mid);
  const a = equipe.map((e) => e.email).filter(Boolean);
  if (a.length) mails.preparer(db, { prod: r, type: 'precap', a: a.join(', '), objet: `Brief de tournage : ${prod.titre} – ${module.nom}`, texte: resultat.texte }, p.email);
  return r;
}

// ---------- Post-prod ----------
export function majPostprod(db, p, id, champs) {
  exiger(p, 'postprod.modifier');
  const permis = ['frame_lien', 'transcripts', 'decoupage_ecriture', 'monteur', 'etalonneur', 'v1_lien', 'notes'];
  return base.modifier(db, 'prods', id, (x) => {
    x.postprod = x.postprod || {};
    for (const k of permis) if (champs[k] !== undefined) x.postprod[k] = champs[k];
    if (champs.decoupage_ecriture) x.postprod.decoupage_ecriture_le = maintenant();
    if (champs.frame_lien) cocher(x, 'rushes');
    return x;
  }, p.email, 'post-prod');
}
export async function decoupageLia(db, p, id, { cle }) {
  exiger(p, 'postprod.decoupage_lia');
  const prod = base.lireUne(db, 'prods', id);
  const ok = ecriture.decoupageLiaPossible(prod.postprod);
  if (!ok.ok) throw new Refus(ok.raison, 409);
  if (!prod.postprod?.transcripts) throw new Refus('Ajouter d’abord les transcripts des rushes', 409);
  const { resultat } = await ia.demander(cle, { consigne: C.consigneDecoupageLia({ prod, transcripts: prod.postprod.transcripts, scriptFinal: prod.ecriture?.final_texte }), schema: ia.SCHEMAS.decoupage, effort: 'high' });
  return base.modifier(db, 'prods', id, (x) => {
    if (x.postprod?.decoupage_ecriture) throw new Refus('Le découpage de l’écriture est arrivé pendant que Lia travaillait : découpage de Lia abandonné', 409);
    x.postprod.decoupage_lia = { texte: resultat.decoupage, le: maintenant() };
    return x;
  }, p.email, 'découpage de Lia');
}
export function choisirDecoupage(db, p, id, { principal }) {
  exiger(p, 'ecriture.choisir');
  return base.modifier(db, 'prods', id, (x) => {
    const pp = x.postprod || {};
    const texte = principal === 'lia' ? pp.decoupage_lia?.texte : pp.decoupage_ecriture;
    if (!texte) throw new Refus('Version absente', 409);
    pp.choix = { principal, final: ecriture.finalDepuis(texte, principal), le: maintenant() };
    pp.decoupage_final_texte = ecriture.texteFinal(pp.choix.final);
    pp.validation_production = null; pp.validation_direction = null;
    x.postprod = pp;
    return x;
  }, p.email, 'découpage principal choisi', principal);
}
export function ajouterPassageDecoupage(db, p, id, { passage, source, apres }) {
  exiger(p, 'ecriture.choisir');
  return base.modifier(db, 'prods', id, (x) => {
    if (!x.postprod?.choix) throw new Refus('Choisir d’abord le découpage principal', 409);
    x.postprod.choix.final = ecriture.ajouterPassage(x.postprod.choix.final, passage, source, apres);
    x.postprod.decoupage_final_texte = ecriture.texteFinal(x.postprod.choix.final);
    return x;
  }, p.email, 'passage ajouté au découpage');
}
export async function validerDecoupage(db, p, id, { niveau, statut, commentaire = '', alerter }) {
  exiger(p, niveau === 'direction' ? 'postprod.valider_direction' : 'ecriture.valider_prod');
  const r = base.modifier(db, 'prods', id, (x) => {
    if (!x.postprod?.choix) throw new Refus('Pas de découpage final', 409);
    if (niveau === 'direction' && x.postprod.validation_production?.statut !== 'valide') throw new Refus('La production doit valider d’abord', 409);
    x.postprod[niveau === 'direction' ? 'validation_direction' : 'validation_production'] = { statut, par: p.email, le: maintenant(), commentaire };
    if (niveau === 'direction' && statut === 'valide') { x.postprod.decoupage_final = true; cocher(x, 'decoupage'); }
    return x;
  }, p.email, `découpage ${statut} (${niveau})`);
  if (niveau !== 'direction' && statut === 'valide') await alerter(`Découpage à valider : ${r.titre}`, `Le découpage de « ${r.titre} » attend ta validation sur Plateau : ${lien(r.id, 'postprod')}`).catch(() => false);
  if (niveau === 'direction' && statut === 'valide') {
    const m = mails.envoiMontage(r, p);
    const a = (r.equipe || []).filter((e) => /mont|post/i.test(e.role) && e.email).map((e) => e.email);
    const dest = a.length ? a : acces.personnesDuRole(db, 'postprod').map((y) => y.email);
    if (dest.length) mails.preparer(db, { prod: r, type: 'montage', a: dest.join(', '), objet: m.objet, texte: m.texte }, p.email);
    notifier(db, { role: 'postprod', prod: r, texte: `Découpage validé : ${r.titre}. Lien des rushes et découpage envoyés.`, onglet: 'postprod' });
  }
  return r;
}
export async function v1Consolidee(db, p, id, { lien, alerter }) {
  exiger(p, 'module.valider');
  const r = base.modifier(db, 'prods', id, (x) => { x.postprod = { ...(x.postprod || {}), v1_lien: lien || x.postprod?.v1_lien, v1_consolidee_le: maintenant() }; cocher(x, 'v1-consolidee'); return x; }, p.email, 'V1 consolidée');
  notifier(db, { role: 'direction', prod: r, texte: `V1 consolidée de « ${r.titre} » : à regarder sur Frame.io.`, onglet: 'postprod' });
  await alerter(`V1 consolidée : ${r.titre}`, `La V1 consolidée de « ${r.titre} » est prête : ${r.postprod.v1_lien || '(lien Frame.io sur Plateau)'}\n\n${lien(r.id, 'postprod')}`).catch(() => false);
  return r;
}
export function v1Validee(db, p, id) {
  exiger(p, 'postprod.valider_direction');
  return base.modifier(db, 'prods', id, (x) => { x.postprod = { ...(x.postprod || {}), v1_validee_le: maintenant(), v1_validee_par: p.email }; cocher(x, 'rendu'); return x; }, p.email, 'V1 validée');
}

// ---------- Budget ----------
export function majBudget(db, p, id, { disponible, lignes }) {
  exiger(p, 'budget.modifier');
  return base.modifier(db, 'prods', id, (x) => {
    x.budget = x.budget || { lignes: [] };
    if (disponible !== undefined) x.budget.disponible = disponible === '' || disponible === null ? null : Number(disponible);
    if (Array.isArray(lignes)) x.budget.lignes = lignes.map((l) => ({ id: l.id || base.nouvelId('l'), poste: String(l.poste || ''), categorie: l.categorie || '', prevu: l.prevu === '' ? null : Number(l.prevu) || 0, reel: l.reel === '' || l.reel == null ? null : Number(l.reel), offert: !!l.offert, statut: l.statut || '' }));
    return x;
  }, p.email, 'budget');
}
export const totalBudget = (b, champ = 'prevu') => (b?.lignes || []).filter((l) => !l.offert).reduce((s, l) => s + (Number(champ === 'reel' ? (l.reel ?? l.prevu) : l.prevu) || 0), 0);

export function demanderValidationBudget(db, p, id) {
  exiger(p, 'budget.modifier');
  const r = base.modifier(db, 'prods', id, (x) => { x.budget.validation = { ...(x.budget.validation || {}), demandee_le: maintenant(), demandee_par: p.email, valide_le: null }; return x; }, p.email, 'validation du budget demandée');
  const a = acces.personnesDuRole(db, 'compta').map((y) => y.email);
  notifier(db, { role: 'compta', prod: r, texte: `Budget prévisionnel de « ${r.titre} » à valider : ${Math.round(totalBudget(r.budget)).toLocaleString('fr-FR')} €`, onglet: 'budget' });
  if (a.length) { const m = mails.validationBudget(r, totalBudget(r.budget), p); mails.preparer(db, { prod: r, type: 'budget', a: a.join(', '), objet: m.objet, texte: m.texte }, p.email); }
  return r;
}
export function validerBudget(db, p, id, { statut = 'valide', commentaire = '' }) {
  exiger(p, 'budget.valider');
  const r = base.modifier(db, 'prods', id, (x) => {
    x.budget.validation = { ...(x.budget.validation || {}), statut, commentaire, [statut === 'valide' ? 'valide_le' : 'refuse_le']: maintenant(), par: p.email, montant: totalBudget(x.budget) };
    if (statut === 'valide') cocher(x, 'budget-valide');
    return x;
  }, p.email, 'budget ' + statut, commentaire);
  notifier(db, { role: 'production', prod: r, texte: `Budget de « ${r.titre} » ${statut === 'valide' ? 'validé' : 'refusé'}${commentaire ? ' : ' + commentaire : ''}`, onglet: 'budget' });
  return r;
}

// ---------- Direction clientèle ----------
export async function mailClient(db, p, id, { moment, faits, cle }) {
  exiger(p, 'clientele.rediger');
  if (!C.MOMENTS_CLIENTELE[moment]) throw new Refus('Moment inconnu', 400);
  const prod = base.lireUne(db, 'prods', id);
  const precedents = base.lireTout(db, 'envois').filter((m) => m.type === 'clientele').slice(0, 6).map((m) => m.texte);
  const { resultat } = await ia.demander(cle, { consigne: C.consigneMailClient({ prod, moment, faits, precedents }), schema: ia.SCHEMAS.mail, effort: 'medium' });
  const direction = acces.personnesDuRole(db, 'direction').map((y) => y.email).join(', ');
  const de = acces.personnesDuRole(db, 'clientele')[0]?.email || p.email;
  const m = mails.preparer(db, { prod, type: 'clientele', a: prod.contact_client?.email || '', cc: direction, objet: resultat.objet, texte: resultat.corps, de, lie_a: { prod: id, moment } }, p.email);
  base.modifier(db, 'prods', id, (x) => { const y = (x.clientele?.mails || []).find((z) => z.id === moment); if (y) { y.envoi = m.id; y.prepare_le = maintenant(); } return x; }, p.email, 'mail client préparé', moment);
  notifier(db, { role: 'clientele', prod, texte: `Mail client prêt à relire : « ${C.MOMENTS_CLIENTELE[moment]} » (${prod.titre})`, onglet: 'clientele' });
  return m;
}
export function mailClientEnvoye(db, p, id, moment) {
  exiger(p, 'clientele.rediger');
  return base.modifier(db, 'prods', id, (x) => { const y = (x.clientele?.mails || []).find((z) => z.id === moment); if (y) y.envoye_le = maintenant(); cocher(x, { pret: 'client-pret', tournage: 'client-tournage', v1: 'client-v1' }[moment]); return x; }, p.email, 'mail client envoyé', moment);
}

// ---------- Fathom ----------
export async function ajouterFathom(db, p, id, { reunion, cle }) {
  exiger(p, 'fathom.ajouter');
  const prod = base.lireUne(db, 'prods', id);
  const { resultat } = await ia.demander(cle, { consigne: C.consigneFathom({ prod, reunion }), schema: ia.SCHEMAS.fathom, effort: 'high' });
  return base.modifier(db, 'prods', id, (x) => {
    x.fathoms = [...(x.fathoms || []), { id: base.nouvelId('f'), titre: reunion.titre, date: reunion.date, url: reunion.url || '', resume: resultat.resume, ajoute_par: p.email, le: maintenant(),
      propositions: resultat.propositions.map((y) => ({ ...y, id: base.nouvelId('p'), statut: 'proposee' })) }];
    return x;
  }, p.email, 'Fathom ajouté', reunion.titre);
}
// Accepter une proposition l'applique quand c'est une date ; les autres sont notées acceptées et à reporter à la main
export function trancherFathom(db, p, id, fid, pid, accepte) {
  exiger(p, 'fathom.trancher');
  return base.modifier(db, 'prods', id, (x) => {
    const f = (x.fathoms || []).find((y) => y.id === fid);
    const pr = f?.propositions.find((y) => y.id === pid);
    if (!pr) throw new Refus('Proposition introuvable', 404);
    pr.statut = accepte ? 'acceptee' : 'refusee';
    pr.par = p.email; pr.le = maintenant();
    if (accepte) {
      const d = String(pr.apres).match(/\d{4}-\d{2}-\d{2}/)?.[0];
      if (pr.champ === 'dates.rendu' && d) { x.dates.rendu = d; x.dates.rendu_force = true; pr.applique = true; if (x.modules?.length) x.planning = planning.fusionnerPlanning(x.planning, planning.retroplanning({ rendu: d, modules: x.modules }).jalons); }
      else if (pr.champ === 'dates.tournage_souhaite' && d) { x.dates.tournage_souhaite = d; pr.applique = true; }
      else if (pr.champ === 'points_obliges' && x.brief) { x.brief.points_obliges = [...(x.brief.points_obliges || []), pr.apres]; pr.applique = true; }
      else if (pr.champ === 'contraintes' && x.brief) { x.brief.contraintes = [...(x.brief.contraintes || []), pr.apres]; pr.applique = true; }
      else pr.applique = false;
    }
    return x;
  }, p.email, accepte ? 'modification Fathom acceptée' : 'modification Fathom refusée', pid);
}

// ---------- Bilan ----------
export async function genererBilan(db, p, id, { cle }) {
  exiger(p, 'bilan.generer');
  const prod = base.lireUne(db, 'prods', id);
  const { resultat } = await ia.demander(cle, { consigne: C.consigneBilan({ prod }), schema: ia.SCHEMAS.bilan, effort: 'medium' });
  const r = base.modifier(db, 'prods', id, (x) => { x.bilan = { texte: resultat.texte, apprentissages: resultat.apprentissages, genere_le: maintenant(), prevu: totalBudget(x.budget), reel: totalBudget(x.budget, 'reel') }; cocher(x, 'bilan'); return x; }, p.email, 'bilan de prod');
  const a = [...acces.personnesDuRole(db, 'compta'), ...acces.personnesDuRole(db, 'direction')].map((y) => y.email);
  if (a.length) { const m = mails.bilan(r, resultat.texte, p); mails.preparer(db, { prod: r, type: 'bilan', a: [...new Set(a)].join(', '), objet: m.objet, texte: m.texte }, p.email); }
  return r;
}

export function abandonner(db, p, id, motif) {
  exiger(p, 'brief.valider');
  return base.modifier(db, 'prods', id, (x) => { x.abandonnee = { le: maintenant(), par: p.email, motif }; return x; }, p.email, 'prod abandonnée', motif);
}

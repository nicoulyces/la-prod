// Serveur de Plateau : pages, API, tâches. Il tourne derrière oauth2-proxy (connexion Google), qui transmet l'adresse de
// la personne (X-Forwarded-Email) ; le rôle vient du réglage d'accès (acces.mjs). Node 24, aucune dépendance npm.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import * as base from './base.mjs';
import * as acces from './acces.mjs';
import * as secrets from './secrets.mjs';
import * as prods from './prods.mjs';
import * as flux from './flux.mjs';
import * as planning from './planning.mjs';
import * as hub from './hub.mjs';
import * as ia from './ia.mjs';
import * as C from './consignes.mjs';
import * as google from './google.mjs';
import * as fathom from './fathom.mjs';
import * as mails from './mails.mjs';
import * as taches from './taches.mjs';
import { chargerSources } from './sources.mjs';
import { MODELES_DEPART, REPERAGES } from './modeles.mjs';

const DEPOT = path.resolve(import.meta.dirname, '..');
const SITE = path.join(DEPOT, 'site');
const PORT = Number(process.env.PORT) || 8080;
// Tests en local sans oauth2-proxy : ignoré dès que le domaine de production est réglé
const EMAIL_DEV = process.env.DOMAINE ? '' : process.env.EMAIL_DEV || '';
const DOMAINES = (process.env.DOMAINES_AUTORISES || 'ulyces.co').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

export function ouvrirBase(fichier) {
  const db = base.ouvrir(fichier);
  if (!base.reglage(db, 'demarrage')) {
    for (const m of MODELES_DEPART) base.ecrire(db, 'modeles', m.id, m, 'plateau', 'modèle de départ');
    try {
      const annuaire = JSON.parse(fs.readFileSync(path.join(DEPOT, 'data', 'annuaire-depart.json'), 'utf8'));
      for (const a of annuaire) base.ecrire(db, 'annuaire', a.id, a, 'plateau', 'annuaire de départ');
    } catch {}
    base.ecrire(db, 'reglages', 'demarrage', { le: new Date().toISOString() }, 'plateau', 'premier démarrage');
  }
  return db;
}

class ErreurHttp extends Error { constructor(m, statut = 400) { super(m); this.statut = statut; } }

function personne(db, req) {
  const email = String(req.headers['x-forwarded-email'] || EMAIL_DEV).trim().toLowerCase();
  if (!email.includes('@')) return null;
  const p = acces.personne(db, email);
  if (p) return p;
  return DOMAINES.includes(email.split('@')[1]) ? { email, nom: email.split('@')[0], role: null } : null;
}

const envoyerJson = (res, statut, data) => { const c = JSON.stringify(data); res.writeHead(statut, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(c); };
async function lireCorps(req) {
  const morceaux = [];
  let taille = 0;
  for await (const c of req) { taille += c.length; if (taille > 8 * 1024 * 1024) throw new ErreurHttp('Envoi trop lourd', 413); morceaux.push(c); }
  if (!taille) return {};
  try { return JSON.parse(Buffer.concat(morceaux).toString('utf8')); } catch { throw new ErreurHttp('JSON illisible'); }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
function fichierStatique(res, chemin) {
  const f = path.normalize(path.join(SITE, chemin));
  if (!f.startsWith(SITE)) return false;
  try {
    const st = fs.statSync(f);
    if (!st.isFile()) return false;
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
    return true;
  } catch { return false; }
}

// ---------- Contexte des actions qui appellent Lia, Google ou Fathom ----------
const ctxIA = (db) => ({ cle: secrets.lire(db, 'ANTHROPIC_API_KEY') });
const alerter = (db) => (objet, texte) => google.alerterProprietaire(db, objet, texte);
const lienPlateau = (chemin) => `https://${process.env.DOMAINE || 'production.carapacebleue.net'}${chemin}`;

// Actions POST /api/prods/:id/:action
const ACTIONS = {
  'sources': (db, p, id, b) => prods.sourcesBrief(db, p, id, b),
  'rediger-brief': (db, p, id) => prods.redigerBrief(db, p, id, { ...ctxIA(db), charger: (prod) => chargerSources(db, prod, { email: p.email, cleFathom: secrets.lire(db, 'FATHOM_API_KEY') }) }),
  'brief': (db, p, id, b) => prods.modifierBrief(db, p, id, b),
  'valider-brief': (db, p, id) => prods.validerBrief(db, p, id),
  'relancer-brief': (db, p, id) => prods.relancerBrief(db, p, id, { alerter: alerter(db) }),
  'module': (db, p, id, b) => prods.modifierModule(db, p, id, b.module, b),
  'completer-module': (db, p, id, b) => prods.completerModule(db, p, id, b.module, ctxIA(db)),
  'valider-module': (db, p, id, b) => prods.validerModule(db, p, id, b.module),
  'enregistrer-modele': (db, p, id, b) => prods.enregistrerModele(db, p, id, b.module, b.nom),
  'brief-equipe': (db, p, id) => prods.preparerBriefEquipe(db, p, id),
  'sollicitation': (db, p, id, b) => (b.id ? prods.majSollicitation(db, p, id, b.id, b) : prods.ajouterSollicitation(db, p, id, b)),
  'preparer-sollicitation': (db, p, id, b) => prods.preparerSollicitation(db, p, id, b.id),
  'planning': (db, p, id) => prods.recalculerPlanning(db, p, id),
  'jalon': (db, p, id, b) => prods.majJalon(db, p, id, b.id, b),
  'reunions': (db, p, id, b) => prods.majReunions(db, p, id, b),
  'invitation': (db, p, id, b) => prods.preparerInvitation(db, p, id, b.type),
  'reperages': (db, p, id, b) => prods.demanderReperages(db, p, id, b.module, { ...ctxIA(db), categorie: b.categorie, precision: b.precision }),
  'reperage': (db, p, id, b) => prods.retenirReperage(db, p, id, b.id, b.retenu),
  'brief-ecriture': (db, p, id, b) => prods.envoyerBriefEcriture(db, p, id, b),
  'script-lia': (db, p, id) => prods.scriptLia(db, p, id, ctxIA(db)),
  'script': (db, p, id, b) => prods.deposerScript(db, p, id, { ...ctxIA(db), texte: b.texte }),
  'choisir-script': (db, p, id, b) => prods.choisirScript(db, p, id, { ...ctxIA(db), principal: b.principal }),
  'passage-script': (db, p, id, b) => prods.ajouterPassageScript(db, p, id, b),
  'final-script': (db, p, id, b) => prods.modifierFinal(db, p, id, b),
  'valider-script': (db, p, id, b) => prods.validerScript(db, p, id, { ...b, alerter: alerter(db) }),
  'reservation': (db, p, id, b) => prods.majReservation(db, p, id, b),
  'demande': (db, p, id, b) => prods.preparerDemande(db, p, id, b),
  'voyage': (db, p, id, b) => prods.preparerVoyage(db, p, id, b.module, ctxIA(db)),
  'precap': (db, p, id, b) => prods.preparerPrecap(db, p, id, b.module, ctxIA(db)),
  'postprod': (db, p, id, b) => prods.majPostprod(db, p, id, b),
  'decoupage-lia': (db, p, id) => prods.decoupageLia(db, p, id, ctxIA(db)),
  'choisir-decoupage': (db, p, id, b) => prods.choisirDecoupage(db, p, id, b),
  'passage-decoupage': (db, p, id, b) => prods.ajouterPassageDecoupage(db, p, id, b),
  'valider-decoupage': (db, p, id, b) => prods.validerDecoupage(db, p, id, { ...b, alerter: alerter(db) }),
  'v1-consolidee': (db, p, id, b) => prods.v1Consolidee(db, p, id, { lien: b.lien, alerter: alerter(db) }),
  'v1-validee': (db, p, id) => prods.v1Validee(db, p, id),
  'budget': (db, p, id, b) => prods.majBudget(db, p, id, b),
  'demander-budget': (db, p, id) => prods.demanderValidationBudget(db, p, id),
  'valider-budget': (db, p, id, b) => prods.validerBudget(db, p, id, b),
  'mail-client': (db, p, id, b) => prods.mailClient(db, p, id, { ...ctxIA(db), moment: b.moment, faits: b.faits }),
  'mail-client-envoye': (db, p, id, b) => prods.mailClientEnvoye(db, p, id, b.moment),
  'fathom-chercher': async (db, p, id) => {
    if (!acces.peut(p, 'fathom.ajouter')) throw new prods.Refus('Action réservée');
    const prod = base.lireUne(db, 'prods', id);
    return fathom.chercher(secrets.lire(db, 'FATHOM_API_KEY'), { client: prod.client, domaine: String(prod.contact_client?.email || '').split('@')[1] || '' });
  },
  'fathom': async (db, p, id, b) => {
    const reunion = b.id ? await fathom.lire(secrets.lire(db, 'FATHOM_API_KEY'), b.id) : { titre: b.titre || 'Rendez-vous', date: b.date || '', resume: '', transcript: String(b.transcript || '') };
    if (!reunion.transcript && !reunion.resume) throw new prods.Refus('Rendez-vous vide', 400);
    return prods.ajouterFathom(db, p, id, { ...ctxIA(db), reunion });
  },
  'fathom-trancher': (db, p, id, b) => prods.trancherFathom(db, p, id, b.fathom, b.proposition, b.accepte),
  'bilan': (db, p, id) => prods.genererBilan(db, p, id, ctxIA(db)),
  'abandonner': (db, p, id, b) => prods.abandonner(db, p, id, b.motif || ''),
};

function detailProd(db, p, prod) {
  return {
    prod: acces.vuePour(prod, p),
    etape: flux.etape(prod),
    a_faire: flux.aFaire(prod).filter((t) => ['direction', 'production'].includes(p.role) || t.qui === p.role),
    sollicitations: ['direction', 'production'].includes(p.role) ? (prod.sollicitations || []).map((s) => flux.etatSollicitation(s)) : [],
    journal: ['direction', 'production'].includes(p.role) ? base.journal(db, { collection: 'prods', id: prod.id, limite: 60 }) : [],
    envois: base.lireTout(db, 'envois').filter((m) => m.prod === prod.id && (['direction', 'production'].includes(p.role) || m.de === p.email || m._maj_par === p.email)),
    resultats: hub.resultats(prod),
    avertissement_activite: prods.avertissementActivite(prod),
  };
}

const COLLECTIONS_LIBRES = { annuaire: 'annuaire.modifier', prestataires: 'annuaire.modifier', materiel: 'materiel.modifier', modeles: 'modele.enregistrer' };

export function creerServeur(db) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const chemin = decodeURIComponent(url.pathname);
    try {
      if (chemin === '/sante') return envoyerJson(res, 200, { ok: true });
      if (!chemin.startsWith('/api/')) {
        if (chemin !== '/' && fichierStatique(res, chemin)) return;
        return fichierStatique(res, '/index.html') || envoyerJson(res, 404, { erreur: 'Page introuvable' });
      }
      const p = personne(db, req);
      if (!p) throw new ErreurHttp('Connexion requise (adresse Ulyces)', 401);
      if (chemin === '/api/moi') return envoyerJson(res, 200, { ...p, roles: acces.ROLES, google: google.connecte(db, p.email), reperages: REPERAGES, etapes: flux.ETAPES, ia: !!secrets.lire(db, 'ANTHROPIC_API_KEY') });
      if (!p.role) throw new ErreurHttp('Accès en attente : la direction doit vous donner un rôle (Back-office → Accès)', 403);
      const methode = req.method;
      const corps = methode === 'POST' || methode === 'DELETE' ? await lireCorps(req) : {};
      const seg = chemin.split('/').filter(Boolean).slice(1);

      // Google
      if (seg[0] === 'google') {
        if (seg[1] === 'connecter') { res.writeHead(302, { location: google.urlConnexion(p.email) }); return res.end(); }
        if (seg[1] === 'retour') { await google.terminerConnexion(db, Object.fromEntries(url.searchParams), p.email); res.writeHead(302, { location: '/?google=ok' }); return res.end(); }
        if (seg[1] === 'deconnecter' && methode === 'POST') { google.deconnecter(db, p.email); return envoyerJson(res, 200, { ok: true }); }
      }

      const toutes = () => base.lireTout(db, 'prods').filter((x) => acces.prodVisible(x, p));
      if (seg[0] === 'vue-ensemble') {
        const liste = toutes();
        const devisLibres = ['direction', 'production'].includes(p.role) ? hub.devisSignes().filter((d) => !liste.some((x) => x.devis?.numero === String(d.numero || d.id))).slice(0, 10) : [];
        return envoyerJson(res, 200, {
          prods: liste.map((x) => flux.resume(x)),
          a_faire: liste.flatMap((x) => flux.aFaire(x).filter((t) => t.qui === p.role || (p.role === 'direction' && t.bloquant)).map((t) => ({ ...t, prod: x.id, titre: x.titre }))),
          conflits: ['direction', 'production'].includes(p.role) ? planning.conflits(liste, base.lireTout(db, 'annuaire')) : [],
          devis_sans_prod: devisLibres.map((d) => ({ numero: String(d.numero || d.id), operation: d.operation, annonceur: d.annonceur, montant_ht: p.role === 'direction' ? d.montant_ht : undefined, date: d.date, lien: d.lien })),
          notifications: prods.notificationsPour(db, p).filter((n) => !n.lue).length,
        });
      }
      if (seg[0] === 'prods' && !seg[1]) {
        if (methode === 'POST') {
          if (corps.devis_numero) {
            const d = hub.devis().find((x) => String(x.numero || x.id) === String(corps.devis_numero));
            if (!d) throw new ErreurHttp('Devis introuvable dans le Hub', 404);
            const f = hub.prodDepuisDevis(d);
            return envoyerJson(res, 200, prods.creer(db, p, { titre: f.titre, client: f.client, agence: f.agence, origine: 'devis', devis: f.devis, reco: f.reco }));
          }
          return envoyerJson(res, 200, prods.creer(db, p, corps));
        }
        return envoyerJson(res, 200, toutes().map((x) => flux.resume(x)));
      }
      if (seg[0] === 'prods' && seg[1]) {
        const prod = base.lireUne(db, 'prods', seg[1]);
        if (!prod || !acces.prodVisible(prod, p)) throw new ErreurHttp('Prod introuvable', 404);
        if (methode === 'GET' && !seg[2]) return envoyerJson(res, 200, detailProd(db, p, prod));
        if (methode === 'POST' && ACTIONS[seg[2]]) {
          const r = await ACTIONS[seg[2]](db, p, seg[1], corps);
          const apres = base.lireUne(db, 'prods', seg[1]);
          return envoyerJson(res, 200, { resultat: r && r.titre && r.brief ? null : r, ...detailProd(db, p, apres) });
        }
        throw new ErreurHttp('Action inconnue', 404);
      }

      if (seg[0] === 'calendrier') {
        const liste = toutes();
        const evenements = liste.flatMap((x) => (x.planning || []).map((j) => ({ ...j, prod: x.id, prod_titre: x.titre, client: x.client })));
        const indispo = ['direction', 'production'].includes(p.role) ? base.lireTout(db, 'annuaire').flatMap((a) => (a.indisponibilites || []).map((i) => ({ ...i, nom: a.nom, personne_id: a.id }))) : [];
        return envoyerJson(res, 200, { evenements, indisponibilites: indispo, conflits: ['direction', 'production'].includes(p.role) ? planning.conflits(liste, base.lireTout(db, 'annuaire')) : [] });
      }

      if (COLLECTIONS_LIBRES[seg[0]]) {
        const col = seg[0];
        if (methode === 'GET') {
          if (!['direction', 'production'].includes(p.role) && col !== 'modeles') throw new ErreurHttp('Réservé à la production', 403);
          return envoyerJson(res, 200, base.lireTout(db, col));
        }
        if (!acces.peut(p, COLLECTIONS_LIBRES[col])) throw new ErreurHttp('Action réservée', 403);
        if (col === 'annuaire' && seg[1] === 'rechercher') {
          const { resultat, sources } = await ia.demander(secrets.lire(db, 'ANTHROPIC_API_KEY'), { consigne: C.consigneAnnuaire({ besoin: corps.besoin, lieu: corps.lieu, equivalentDe: corps.equivalent_de ? base.lireUne(db, 'prestataires', corps.equivalent_de) : null }), schema: ia.SCHEMAS.annuaire, rechercheWeb: true, effort: 'medium' });
          return envoyerJson(res, 200, { items: resultat.items.filter((i) => i.source_url), sources });
        }
        if (methode === 'DELETE') return envoyerJson(res, 200, { ok: base.supprimer(db, col, String(corps.id), p.email) });
        const id = corps.id || base.idDepuisNom(db, col, corps.nom);
        return envoyerJson(res, 200, base.ecrire(db, col, id, { ...(base.lireUne(db, col, id) || {}), ...corps }, p.email, corps.id ? 'modifiée' : 'ajoutée', corps.nom || ''));
      }

      if (seg[0] === 'envois') {
        const visibles = base.lireTout(db, 'envois').filter((m) => ['direction', 'production'].includes(p.role) || m.de === p.email || m._maj_par === p.email);
        if (methode === 'GET') return envoyerJson(res, 200, visibles.map((m) => ({ ...m, mailto: mails.lienMailto(m) })));
        const m = visibles.find((x) => x.id === seg[1]);
        if (!m) throw new ErreurHttp('Mail introuvable', 404);
        if (seg[2] === 'brouillon') {
          const champs = { a: corps.a ?? m.a, cc: corps.cc ?? m.cc, objet: corps.objet ?? m.objet, texte: corps.texte ?? m.texte };
          const b = await google.creerBrouillon(db, p.email, champs);
          return envoyerJson(res, 200, base.ecrire(db, 'envois', m.id, { ...m, ...champs, statut: 'brouillon', brouillon: b, brouillon_par: p.email, brouillon_le: new Date().toISOString() }, p.email, 'brouillon Gmail créé'));
        }
        if (seg[2] === 'statut') {
          const r = base.ecrire(db, 'envois', m.id, { ...m, ...(corps.a !== undefined ? { a: corps.a, cc: corps.cc, objet: corps.objet, texte: corps.texte } : {}), statut: corps.statut || m.statut }, p.email, 'mail ' + (corps.statut || 'modifié'));
          // Un mail de sollicitation marqué envoyé passe la sollicitation en « envoyée »
          if (corps.statut === 'envoye' && m.lie_a?.sollicitation) prods.majSollicitation(db, p, m.lie_a.prod, m.lie_a.sollicitation, { statut: 'envoyee' });
          if (corps.statut === 'envoye' && m.type === 'clientele' && m.lie_a?.moment) prods.mailClientEnvoye(db, p, m.lie_a.prod, m.lie_a.moment);
          return envoyerJson(res, 200, r);
        }
      }

      if (seg[0] === 'notifications') {
        if (methode === 'POST') { prods.marquerLues(db, p); return envoyerJson(res, 200, { ok: true }); }
        return envoyerJson(res, 200, prods.notificationsPour(db, p));
      }

      if (seg[0] === 'analytics') {
        if (!['direction', 'production', 'compta'].includes(p.role)) throw new ErreurHttp('Réservé', 403);
        const liste = base.lireTout(db, 'prods');
        return envoyerJson(res, 200, liste.map((x) => ({
          id: x.id, titre: x.titre, client: x.client, etape: flux.etape(x), types: (x.modules || x.contenus || []).map((m) => m.type),
          disponible: x.budget?.disponible ?? null, prevu: prods.totalBudget(x.budget), reel: prods.totalBudget(x.budget, 'reel'),
          debut: x.brief?.valide_le?.slice(0, 10) || null, rendu: x.dates?.rendu || null, termine: x.postprod?.v1_validee_le?.slice(0, 10) || null,
          retards: (x.planning || []).filter((j) => j.fait && j.fait_le && j.fait_le.slice(0, 10) > (j.fin || j.date)).length,
          ecriture: x.ecriture?.choix?.principal || null, resultats: hub.resultats(x),
        })));
      }

      if (seg[0] === 'admin') {
        if (!acces.peut(p, 'admin')) throw new ErreurHttp('Réservé à la direction', 403);
        if (methode === 'GET') return envoyerJson(res, 200, { acces: acces.reglageAcces(db), proprietaires: acces.proprietaires(), roles: acces.ROLES, cles: secrets.etat(db), journal: base.journal(db, { limite: 150 }), hub: !!process.env.HUB_EXPORT, google_serveur: !!process.env.GOOGLE_CLIENT_ID });
        if (seg[1] === 'acces') {
          const email = String(corps.email || '').trim().toLowerCase();
          if (!email.includes('@')) throw new ErreurHttp('Adresse invalide');
          if (acces.proprietaires().includes(email)) throw new ErreurHttp('Le propriétaire reste toujours en direction');
          const r = acces.reglageAcces(db);
          const personnes = { ...(r.personnes || {}) };
          if (corps.supprimer) delete personnes[email];
          else { if (!acces.ROLES[corps.role]) throw new ErreurHttp('Rôle inconnu'); personnes[email] = { nom: String(corps.nom || '').trim(), role: corps.role }; }
          return envoyerJson(res, 200, base.ecrire(db, 'reglages', 'acces', { ...r, personnes }, p.email, 'accès', email));
        }
        if (seg[1] === 'cle') { secrets.definir(db, corps.nom, corps.valeur, p.email); return envoyerJson(res, 200, { ok: true, cles: secrets.etat(db) }); }
        if (seg[1] === 'devis') return envoyerJson(res, 200, await taches.devisSignes(db));
      }
      throw new ErreurHttp('Route inconnue', 404);
    } catch (e) {
      const statut = e.statut || (e instanceof ia.ErreurIA || e instanceof google.ErreurGoogle || e instanceof fathom.ErreurFathom ? 502 : 500);
      if (statut >= 500) console.error(req.method, chemin, e);
      if (!res.headersSent) envoyerJson(res, statut, { erreur: e.message });
    }
  });
}

if (process.argv[1] === import.meta.filename) {
  const db = ouvrirBase(process.env.BASE || '/donnees/base.sqlite');
  creerServeur(db).listen(PORT, () => console.log(`Plateau sur le port ${PORT}`));
  if (process.env.TACHES !== '0') taches.demarrer(db);
}
export { lienPlateau };

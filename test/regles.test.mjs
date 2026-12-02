// Règles dures de Plateau : écriture en aveugle, brief verrouillé pour la production, aucun envoi de mail hors alerte au
// propriétaire, rétroplanning, déroulé.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as acces from '../serveur/acces.mjs';
import * as ecriture from '../serveur/ecriture.mjs';
import * as C from '../serveur/consignes.mjs';
import * as planning from '../serveur/planning.mjs';
import * as flux from '../serveur/flux.mjs';
import { modelePour, MODELES_DEPART, moduleDepuisModele } from '../serveur/modeles.mjs';
import { recoPourDevis, prodDepuisDevis } from '../serveur/hub.mjs';

const prodTest = () => ({
  id: 'x', titre: 'Opé', client: 'Marque', brief: { statut: 'a_valider', texte: 'SECRET BRIEF', points_obliges: ['a'] },
  contenus: [{ id: 'c1', titre: 'MT' }], modules: [{ id: 'c1', nom: 'MT', type: 'micro-trottoir', statut: 'valide', matos: [{ nom: 'cam' }] }],
  dates: { rendu: '2027-02-01', debut_ideal: '2027-01-04' },
  ecriture: { brief_envoye_le: '2027-01-05', script_lia: { texte: 'SCRIPT DE LIA' }, script_ecriture: { texte: 'SCRIPT ECRITURE' }, choix: { final: [] } },
  postprod: { decoupage_lia: { texte: 'DECOUPAGE LIA' }, decoupage_ecriture: 'DEC ECR' },
  equipe: [{ email: 'ecrivain@ulyces.co', role: 'Écriture' }],
  budget: { disponible: 1000 },
});

test('la production ne voit pas le brief tant que la direction ne l’a pas validé, mais voit les dates', () => {
  const v = acces.vuePour(prodTest(), { email: 'luna@ulyces.co', role: 'production' });
  assert.equal(v.brief.verrouille, true);
  assert.equal(v.brief.texte, undefined);
  assert.equal(v.contenus, undefined);
  assert.equal(v.dates.rendu, '2027-02-01');
  assert.equal(v.dates.debut_ideal, '2027-01-04');
  const d = acces.vuePour(prodTest(), { email: 'n@ulyces.co', role: 'direction' });
  assert.equal(d.brief.texte, 'SECRET BRIEF');
});

test('l’écriture ne reçoit jamais le script ni le découpage de Lia', () => {
  const p = prodTest();
  p.brief.statut = 'valide';
  const v = acces.vuePour(p, { email: 'ecrivain@ulyces.co', role: 'ecriture' });
  const tout = JSON.stringify(v);
  assert.ok(!tout.includes('SCRIPT DE LIA'));
  assert.ok(!tout.includes('DECOUPAGE LIA'));
  assert.ok(tout.includes('SCRIPT ECRITURE'));
  for (const role of ['postprod', 'clientele', 'compta']) assert.ok(!JSON.stringify(acces.vuePour(p, { email: 'z@ulyces.co', role })).includes('SCRIPT DE LIA'), role);
  // La production, elle, voit les deux
  assert.ok(JSON.stringify(acces.vuePour(p, { email: 'l@ulyces.co', role: 'production' })).includes('SCRIPT DE LIA'));
});

test('Lia écrit en aveugle : refus si l’écriture a déjà déposé, et sa consigne ne contient jamais le script de l’écriture', () => {
  assert.equal(ecriture.scriptLiaPossible({ script_ecriture: { texte: 'x' } }).ok, false);
  assert.equal(ecriture.scriptLiaPossible({}).ok, true);
  assert.equal(ecriture.decoupageLiaPossible({ decoupage_ecriture: 'x' }).ok, false);
  const p = prodTest();
  const consigne = C.consigneScriptLia({ prod: p, briefEtendu: 'brief', reperages: [] });
  assert.ok(!consigne.includes('SCRIPT ECRITURE'));
  const dec = C.consigneDecoupageLia({ prod: p, transcripts: 't', scriptFinal: 'final' });
  assert.ok(!dec.includes('DEC ECR'));
  // Les fonctions de consigne de Lia n'acceptent pas le texte de l'écriture
  assert.ok(!/script_ecriture|decoupage_ecriture/.test(C.consigneScriptLia.toString()));
  assert.ok(!/script_ecriture|decoupage_ecriture/.test(C.consigneDecoupageLia.toString()));
});

test('aucun envoi de mail hors de l’alerte au propriétaire', () => {
  const dir = path.join(import.meta.dirname, '..', 'serveur');
  const sources = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
  const envois = sources.flatMap(([f, s]) => (s.match(/messages\/send/g) || []).map(() => f));
  assert.deepEqual(envois, ['google.mjs']);
  const g = sources.find(([f]) => f === 'google.mjs')[1];
  const fn = g.slice(g.indexOf('export async function alerterProprietaire'));
  assert.ok(/const dest = proprietaires\(\)\[0\]/.test(fn), 'destinataire fixé en code');
  assert.ok(!sources.some(([, s]) => /smtp|nodemailer|sendmail/i.test(s)));
});

test('composition du script final : passages surlignés de l’autre version, sans doublon', () => {
  let f = ecriture.finalDepuis('A\n\nB', 'ecriture');
  f = ecriture.ajouterPassage(f, 'X', 'lia', 0);
  assert.deepEqual(f.map((b) => b.texte), ['A', 'X', 'B']);
  assert.equal(f[1].ajout, true);
  f = ecriture.ajouterPassage(f, 'X', 'lia');
  assert.equal(f.length, 3);
  assert.equal(ecriture.texteFinal(f), 'A\n\nX\n\nB');
  assert.deepEqual(ecriture.passagesAbsents('A\n\nUn paragraphe entièrement différent avec beaucoup de mots nouveaux', f).length, 1);
});

test('contrôles du script : marque tardive, passage obligé absent, alcool', () => {
  const r = ecriture.controlesScript('Bonjour à tous, ce soir on boit une bière au bar. '.repeat(10) + 'Merci Marque.', { marque: 'Marque', obligatoires: ['date de sortie au cinéma'], duree_cible: 10 });
  const types = r.remarques.map((x) => x.type);
  assert.ok(types.includes('attribution'));
  assert.ok(types.includes('obligatoire'));
  assert.ok(types.includes('sensible'));
  assert.ok(types.includes('longueur'));
});

test('rétroplanning : jours ouvrés, fériés, début idéal avant le rendu, jalons dans l’ordre', () => {
  assert.equal(planning.ajouterOuvres('2026-12-24', 1), '2026-12-28'); // 25 décembre férié, puis week-end
  assert.equal(planning.ajouterOuvres('2027-01-04', -1), '2026-12-31');
  const modules = [moduleDepuisModele({ id: 'c1', titre: 'MT' }, MODELES_DEPART[0]), moduleDepuisModele({ id: 'c2', titre: 'Vlog' }, MODELES_DEPART[1])];
  const r = planning.retroplanning({ rendu: '2027-03-01', modules });
  assert.ok(r.debut_ideal < '2027-03-01');
  assert.ok(r.tournage.debut <= r.tournage.fin);
  const ids = r.jalons.map((j) => j.id);
  for (const id of ['brief-valide', 'kickoff', 'tournage', 'v1-consolidee', 'rendu', 'bilan', 'reunion-preprod', 'transport']) assert.ok(ids.includes(id), id);
  const d = Object.fromEntries(r.jalons.map((j) => [j.id, j.date]));
  assert.ok(d['brief-valide'] < d['ecriture-validee'] && d['ecriture-validee'] < d.tournage && d.tournage < d['v1-consolidee'] && d['v1-consolidee'] <= d.rendu);
  for (const j of r.jalons) assert.ok(planning.ouvre(new Date(j.date + 'T12:00:00Z')), j.id + ' tombe un jour chômé');
  assert.equal(planning.debutIdeal('2027-03-01', modules), r.debut_ideal);
});

test('un recalcul garde les jalons modifiés à la main ou cochés', () => {
  const ancien = [{ id: 'kickoff', date: '2027-01-02', auto: false }, { id: 'rendu', date: '2027-01-10', fait: true, auto: true }, { id: 'perso', titre: 'Essai costumes', date: '2027-01-05', auto: false }];
  const nouveau = [{ id: 'kickoff', date: '2027-01-08', auto: true }, { id: 'rendu', date: '2027-01-20', auto: true }];
  const f = planning.fusionnerPlanning(ancien, nouveau);
  assert.equal(f.find((j) => j.id === 'kickoff').date, '2027-01-02');
  assert.equal(f.find((j) => j.id === 'rendu').date, '2027-01-10');
  assert.ok(f.find((j) => j.id === 'perso'));
});

test('calendrier : une personne sur deux tournages qui se chevauchent', () => {
  const p = (id, debut, fin) => ({ id, titre: id, etape: 'tournage', planning: [{ id: 'tournage', date: debut, fin }], equipe: [{ personne_id: 'antoine', nom: 'Antoine' }] });
  const c = planning.conflits([p('a', '2027-01-10', '2027-01-12'), p('b', '2027-01-12', '2027-01-13')], [{ id: 'antoine', indisponibilites: [{ debut: '2027-01-13', fin: '2027-01-20', motif: 'vacances' }] }]);
  assert.equal(c.filter((x) => x.type === 'double-reservation').length, 1);
  assert.equal(c.filter((x) => x.type === 'indisponible').length, 1);
});

test('déroulé : étape déduite de l’état, sollicitation à relancer après 3 jours ouvrés', () => {
  const p = prodTest();
  assert.equal(flux.etape(p), 'brief');
  p.brief.statut = 'valide';
  assert.equal(flux.etape(p), 'preparation');
  const s = flux.etatSollicitation({ statut: 'envoyee', envoyee_le: '2027-01-04' }, '2027-01-08');
  assert.equal(s.a_relancer, true);
  assert.match(s.libelle, /Sans réponse depuis 4 j/);
});

test('modèles : type du brief rapproché du bon modèle', () => {
  assert.equal(modelePour('Micro trottoir', MODELES_DEPART)?.id, 'micro-trottoir');
  assert.equal(modelePour('vlog', MODELES_DEPART)?.id, 'vlog-voyage');
  assert.equal(modelePour('podcast vidéo', MODELES_DEPART), null);
});

test('Hub : devis signé rapproché de sa reco, fiche de prod de départ', () => {
  const recos = [{ marque: 'Universal', intitule: 'opé Violent Night 2', lien: 'https://docs.google.com/presentation/d/abc', genere_le: '2026-11-01' }, { marque: 'Duolingo', intitule: 'Halloween', lien: 'l2' }];
  const d = { numero: '1075', operation: 'Violent Night 2', fichier: 'Devis_001075_ULYCES_UNIVERSAL_PICTURES_INTERNATIONAL_FRANCE_SAS.pdf', montant_ht: 18000, signe: true };
  assert.equal(recoPourDevis(d, recos).intitule, 'opé Violent Night 2');
  const f = prodDepuisDevis(d, recos[0]);
  assert.equal(f.titre, 'Violent Night 2');
  assert.equal(f.devis.numero, '1075');
  assert.equal(f.brief.statut, 'a_rediger');
});

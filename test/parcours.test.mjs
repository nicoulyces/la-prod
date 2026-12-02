// Parcours complet d'une prod par l'API HTTP, avec une fausse API Claude : devis signé → brief rédigé par Lia → brief
// verrouillé pour la production → validation → modules → équipe → écriture en aveugle → composition → validations →
// post-prod → budget → clientèle → Fathom → bilan. Vérifie les droits à chaque étape.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'la-prod-'));
const hubExport = path.join(dossier, 'hub');
fs.mkdirSync(path.join(hubExport, 'donnees'), { recursive: true });
fs.writeFileSync(path.join(hubExport, 'donnees', 'devis.json'), JSON.stringify([{ id: '1075', numero: '1075', operation: 'Violent Night 2', fichier: 'Devis_001075_ULYCES_UNIVERSAL.pdf', montant_ht: 18000, signe: true, date: '2026-11-19' }]));
fs.writeFileSync(path.join(hubExport, 'recos_demandes.json'), JSON.stringify({ r1: { marque: 'Universal', intitule: 'opé Violent Night 2', lien: 'https://docs.google.com/presentation/d/abcdefghijklmnopqrstuvwxyz', contenus: [{ type: 'Micro-trottoir', description: 'Pires cadeaux' }] } }));
Object.assign(process.env, { BASE: path.join(dossier, 'base.sqlite'), PROPRIETAIRE: 'direction@ulyces.co', HUB_EXPORT: hubExport, ANTHROPIC_API_KEY: 'sk-ant-test-0000000000000000000000' });
delete process.env.DOMAINE;

const { ouvrirBase, creerServeur } = await import('../serveur/server.mjs');
const ia = await import('../serveur/ia.mjs');
const faux = await import('./faux-ia.mjs');
const taches = await import('../serveur/taches.mjs');
const base = await import('../serveur/base.mjs');
ia.remplacerTransport(faux.transport);

const db = ouvrirBase(process.env.BASE);
const serveur = creerServeur(db).listen(0);
const port = await new Promise((ok) => serveur.on('listening', () => ok(serveur.address().port)));
test.after(() => serveur.close());

async function appel(email, chemin, corps, methode) {
  const r = await fetch(`http://127.0.0.1:${port}/api${chemin}`, { method: methode || (corps ? 'POST' : 'GET'), headers: { 'x-forwarded-email': email, 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined });
  const j = await r.json();
  return { statut: r.status, ...j, _corps: j };
}
const DIR = 'direction@ulyces.co', LUNA = 'luna@ulyces.co', ECR = 'servan@ulyces.co', COMPTA = 'compta@ulyces.co', EVA = 'eva@ulyces.co';

test('parcours complet d’une prod', async () => {
  // Accès
  for (const [email, nom, role] of [[LUNA, 'Luna', 'production'], [ECR, 'Servan', 'ecriture'], [COMPTA, 'Compta', 'compta'], [EVA, 'Eva', 'clientele']]) assert.equal((await appel(DIR, '/admin/acces', { email, nom, role })).statut, 200);
  assert.equal((await appel('inconnu@ulyces.co', '/vue-ensemble')).statut, 403);
  base.modifier(db, 'annuaire', 'servan', (a) => ({ ...a, email: ECR }), 'test');

  // 1. Devis signé : premier passage = historique noté, puis un nouveau devis ouvre une prod et Lia rédige le brief
  await taches.devisSignes(db, { journal: { log() {}, error() {} } });
  assert.equal(base.lireTout(db, 'prods').length, 0);
  base.ecrire(db, 'reglages', 'devis_vus', { numeros: [] }, 'test');
  const { crees } = await taches.devisSignes(db, { journal: { log() {}, error() {} } });
  assert.equal(crees.length, 1);
  const id = crees[0];
  let d = await appel(DIR, '/prods/' + id);
  assert.equal(d.prod.brief.statut, 'a_valider');
  assert.equal(d.prod.contenus.length, 2);
  assert.equal(d.prod.dates.rendu, '2027-01-29');
  assert.ok(d.prod.dates.debut_ideal < '2027-01-29');
  assert.equal(d.prod.reco.lien.includes('presentation'), true);

  // 2. La production voit la prod et les dates, pas le brief ; elle peut relancer
  let l = await appel(LUNA, '/prods/' + id);
  assert.equal(l.prod.brief.verrouille, true);
  assert.equal(l.prod.brief.texte, undefined);
  assert.equal(l.prod.dates.rendu, '2027-01-29');
  assert.equal((await appel(LUNA, `/prods/${id}/relancer-brief`, {})).statut, 200);
  assert.equal((await appel(LUNA, `/prods/${id}/relancer-brief`, {})).statut, 429);
  assert.equal((await appel(LUNA, `/prods/${id}/valider-brief`, {})).statut, 403);

  // 3. La direction valide : modules et rétroplanning
  d = await appel(DIR, `/prods/${id}/valider-brief`, {});
  assert.equal(d.statut, 200);
  assert.equal(d.prod.modules.length, 2);
  assert.ok(d.prod.planning.some((j) => j.id === 'kickoff'));
  assert.equal(d.etape, 'lancement');
  const [mt, vlog] = d.prod.modules;
  assert.equal(mt.modele_id, 'micro-trottoir');

  // 4. Modules : Lia propose l'équipe, la production valide, sollicitations créées
  d = await appel(LUNA, `/prods/${id}/completer-module`, { module: vlog.id });
  assert.equal(d.prod.modules[1].equipe[0].personnes[0], 'antoine');
  d = await appel(LUNA, `/prods/${id}/module`, { module: mt.id, equipe: [{ role: 'Cadreur', nombre: 1, personnes: ['antoine'] }], ressources: [{ role: 'Écriture', nombre: 1, personnes: ['servan'] }] });
  await appel(LUNA, `/prods/${id}/valider-module`, { module: mt.id });
  d = await appel(LUNA, `/prods/${id}/valider-module`, { module: vlog.id });
  assert.equal(d.etape, 'preparation');
  assert.ok(d.sollicitations.some((s) => s.nom === 'Antoine'));
  assert.ok(d.sollicitations.some((s) => s.type === 'location'));
  assert.ok(d.prod.equipe.some((e) => e.email === ECR));

  // 5. Écriture : brief étendu, Lia en aveugle, puis l'écriture dépose ; l'écriture ne voit jamais la version de Lia
  let e = await appel(ECR, '/prods/' + id);
  assert.equal(e.prod.ecriture.attente, true);
  await appel(LUNA, `/prods/${id}/brief-ecriture`, { texte: 'Brief étendu' });
  await appel(LUNA, `/prods/${id}/reperages`, { module: vlog.id, categorie: 'sites' });
  d = await appel(LUNA, `/prods/${id}/script-lia`, {});
  assert.ok(d.prod.ecriture.script_lia.texte);
  e = await appel(ECR, `/prods/${id}/script`, { texte: 'Mon script.\n\nViolent Night 2 au cinéma le 4 décembre.' });
  assert.equal(e.statut, 200);
  assert.ok(!JSON.stringify(e._corps).includes(d.prod.ecriture.script_lia.texte));
  assert.ok(e.prod.ecriture.script_ecriture.analyse.remarques.length);
  // Lia n'a jamais reçu le script de l'écriture
  assert.ok(!faux.recues.some((c) => c.includes('Mon script.')) || faux.recues.findIndex((c) => c.includes('Mon script.')) > faux.recues.findIndex((c) => c.includes('Écris le script')));
  assert.equal((await appel(LUNA, `/prods/${id}/script-lia`, {})).statut, 409);

  // 6. Composition et validations (production puis direction)
  d = await appel(LUNA, `/prods/${id}/choisir-script`, { principal: 'ecriture' });
  d = await appel(LUNA, `/prods/${id}/passage-script`, { passage: 'Un pull qui gratte, une plante morte, un abonnement à la salle…', source: 'lia', apres: 0 });
  assert.equal(d.prod.ecriture.choix.final[1].ajout, true);
  assert.equal((await appel(DIR, `/prods/${id}/valider-script`, { niveau: 'direction', statut: 'valide' })).statut, 409);
  await appel(LUNA, `/prods/${id}/valider-script`, { niveau: 'production', statut: 'valide' });
  assert.equal((await appel(LUNA, `/prods/${id}/valider-script`, { niveau: 'direction', statut: 'valide' })).statut, 403);
  d = await appel(DIR, `/prods/${id}/valider-script`, { niveau: 'direction', statut: 'valide' });
  assert.equal(d.etape, 'tournage');

  // 7. Activités : avertissement levé, logistique, voyage, précap
  assert.equal(d.avertissement_activite, null);
  await appel(LUNA, `/prods/${id}/voyage`, { module: vlog.id });
  d = await appel(LUNA, `/prods/${id}/precap`, { module: vlog.id });
  assert.ok(d.prod.precap[vlog.id].texte.includes('Risques'));
  await appel(LUNA, `/prods/${id}/reservation`, { type: 'hotel', libelle: 'Hôtel Y', numero: 'BK-123', cout: 420, nuits: 3 });

  // 8. Budget : demande puis validation par la comptabilité
  await appel(LUNA, `/prods/${id}/budget`, { disponible: 9000, lignes: [{ poste: 'Cadreur', prevu: 1500 }, { poste: 'Hôtel', prevu: 420 }] });
  await appel(LUNA, `/prods/${id}/demander-budget`, {});
  assert.equal((await appel(COMPTA, `/prods/${id}/valider-budget`, { statut: 'valide' })).statut, 200);
  assert.equal((await appel(COMPTA, '/prods/' + id)).prod.ecriture, undefined);

  // 9. Tournage fait, post-prod : découpage de Lia en aveugle, choix, validations, V1
  await appel(LUNA, `/prods/${id}/jalon`, { id: 'tournage', fait: true });
  await appel(LUNA, `/prods/${id}/postprod`, { frame_lien: 'https://app.frame.io/x', transcripts: 'A001 : bonjour…' });
  d = await appel(LUNA, `/prods/${id}/decoupage-lia`, {});
  assert.ok(d.prod.postprod.decoupage_lia.texte);
  await appel(LUNA, `/prods/${id}/postprod`, { decoupage_ecriture: 'Séquence 1\n\nSéquence 2' });
  await appel(LUNA, `/prods/${id}/choisir-decoupage`, { principal: 'lia' });
  await appel(LUNA, `/prods/${id}/valider-decoupage`, { niveau: 'production', statut: 'valide' });
  await appel(DIR, `/prods/${id}/valider-decoupage`, { niveau: 'direction', statut: 'valide' });
  await appel(LUNA, `/prods/${id}/v1-consolidee`, { lien: 'https://app.frame.io/v1' });
  d = await appel(DIR, `/prods/${id}/v1-validee`, {});
  assert.equal(d.etape, 'bilan');

  // 10. Clientèle, Fathom, bilan
  const m = await appel(EVA, `/prods/${id}/mail-client`, { moment: 'pret', faits: 'pulls lumineux' });
  assert.equal(m.statut, 200);
  d = await appel(LUNA, `/prods/${id}/fathom`, { titre: 'Point client', transcript: 'on peut vous laisser une semaine de plus' });
  const f = d.prod.fathoms[0];
  d = await appel(LUNA, `/prods/${id}/fathom-trancher`, { fathom: f.id, proposition: f.propositions[0].id, accepte: true });
  assert.equal(d.prod.dates.rendu, '2027-02-05');
  d = await appel(LUNA, `/prods/${id}/bilan`, {});
  assert.equal(d.etape, 'termine');

  // Mails : tous préparés, aucun envoyé par La Prod
  const envois = await appel(LUNA, '/envois');
  assert.ok(envois._corps.length >= 5);
  assert.ok(envois._corps.every((x) => ['prepare'].includes(x.statut)));

  // Vue d'ensemble et calendrier
  const v = await appel(DIR, '/vue-ensemble');
  assert.equal(v.prods.length, 1);
  const cal = await appel(LUNA, '/calendrier');
  assert.ok(cal.evenements.length > 10);
  const an = await appel(DIR, '/analytics');
  assert.equal(an._corps[0].prevu, 1920);
});

// Démo locale de Plateau, sans clé ni connexion : une fausse API Claude (test/faux-ia.mjs) et trois prods à des étapes
// différentes. Ouvrir http://localhost:8080 ; changer de personne avec ?en=production, ?en=ecriture… n'est pas prévu :
// lancer avec EMAIL_DEV=luna.demo@ulyces.co pour voir Plateau comme la production.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'plateau-demo-'));
const hub = path.join(dossier, 'hub');
fs.mkdirSync(path.join(hub, 'donnees'), { recursive: true });
fs.writeFileSync(path.join(hub, 'donnees', 'devis.json'), JSON.stringify([
  { id: '1075', numero: '1075', operation: 'Violent Night 2', fichier: 'Devis_001075_ULYCES_UNIVERSAL.pdf', montant_ht: 18000, signe: true, date: '2026-11-19' },
  { id: '1080', numero: '1080', operation: 'Journées mondiales', fichier: 'Devis_001080_ULYCES_INSTITUT.pdf', montant_ht: 10000, signe: true, date: '2026-11-27' },
]));
fs.writeFileSync(path.join(hub, 'recos_demandes.json'), '{}');
const DIR = 'direction.demo@ulyces.co', LUNA = 'luna.demo@ulyces.co';
Object.assign(process.env, { BASE: path.join(dossier, 'base.sqlite'), PROPRIETAIRE: DIR, HUB_EXPORT: hub, ANTHROPIC_API_KEY: 'sk-ant-demo-0000000000000000000000', TACHES: '0', EMAIL_DEV: process.env.EMAIL_DEV || DIR });
delete process.env.DOMAINE;

const faux = await import('../test/faux-ia.mjs');
const ia = await import('../serveur/ia.mjs');
ia.remplacerTransport(faux.transport);
const { ouvrirBase, creerServeur } = await import('../serveur/server.mjs');
const base = await import('../serveur/base.mjs');
const db = ouvrirBase(process.env.BASE);
const port = Number(process.env.PORT) || 8080;
const s = creerServeur(db).listen(port);
await new Promise((ok) => s.on('listening', ok));

const appel = async (email, chemin, corps) => {
  const r = await fetch(`http://127.0.0.1:${port}/api${chemin}`, { method: corps ? 'POST' : 'GET', headers: { 'x-forwarded-email': email, 'content-type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined });
  const j = await r.json();
  if (!r.ok) throw new Error(chemin + ' : ' + j.erreur);
  return j;
};
for (const [email, nom, role] of [[LUNA, 'Luna', 'production'], ['servan.demo@ulyces.co', 'Servan', 'ecriture'], ['caro.demo@ulyces.co', 'Caro', 'compta'], ['eva.demo@ulyces.co', 'Eva', 'clientele'], ['thibault.demo@ulyces.co', 'Thibault', 'postprod']]) await appel(DIR, '/admin/acces', { email, nom, role });
for (const [id, email] of [['servan', 'servan.demo@ulyces.co'], ['thibault', 'thibault.demo@ulyces.co'], ['antoine', 'antoine@exemple.test']]) base.modifier(db, 'annuaire', id, (a) => ({ ...a, email }), 'demo');
for (const m of [['Caméra principale', 'caméra', 2], ['Micro main HF + capsule', 'son', 2], ['Batteries caméra', 'énergie', 8], ['Cartes mémoire', 'stockage', 10], ['Stabilisateur', 'machinerie', 1]]) await appel(DIR, '/materiel', { nom: m[0], categorie: m[1], quantite: m[2] });
await appel(DIR, '/prestataires', { nom: 'Loueur Paris Ciné', type: 'location matériel', ville: 'Paris', pays: 'France', contact: 'location@exemple.test', prix: 'selon devis' });

// Prod 1 : avancée jusqu'à l'écriture
const p1 = await appel(DIR, '/prods', { devis_numero: '1075' });
await appel(DIR, `/prods/${p1.id}/rediger-brief`, {});
let d = await appel(DIR, `/prods/${p1.id}/valider-brief`, {});
const [mt, vlog] = d.prod.modules;
await appel(LUNA, `/prods/${p1.id}/completer-module`, { module: vlog.id });
await appel(LUNA, `/prods/${p1.id}/module`, { module: mt.id, equipe: [{ role: 'Incarnant / intervieweur', nombre: 1, personnes: ['francois'] }, { role: 'Cadreur', nombre: 1, personnes: ['antoine'] }], ressources: [{ role: 'Écriture', nombre: 1, personnes: ['servan'] }] });
await appel(LUNA, `/prods/${p1.id}/valider-module`, { module: mt.id });
await appel(LUNA, `/prods/${p1.id}/valider-module`, { module: vlog.id });
await appel(LUNA, `/prods/${p1.id}/brief-ecriture`, { texte: d.prod.brief.texte });
await appel(LUNA, `/prods/${p1.id}/reperages`, { module: vlog.id, categorie: 'sites' });
await appel(LUNA, `/prods/${p1.id}/script-lia`, {});
await appel('servan.demo@ulyces.co', `/prods/${p1.id}/script`, { texte: 'On arrête des passants à Châtelet : « C’est quoi le pire cadeau qu’on vous ait fait ? »\n\nRéponses en rafale : la chaussette orpheline, le livre de recettes vegan pour un boucher…\n\nEt vous, si le Père Noël vous gâchait la fête ? Dans Violent Night 2, il riposte. Au cinéma le 4 décembre.' });
await appel(LUNA, `/prods/${p1.id}/choisir-script`, { principal: 'ecriture' });
await appel(LUNA, `/prods/${p1.id}/passage-script`, { passage: 'Un pull qui gratte, une plante morte, un abonnement à la salle…', source: 'lia', apres: 0 });
await appel(LUNA, `/prods/${p1.id}/budget`, { disponible: 9000, lignes: [{ poste: 'Cadreur – Antoine', categorie: 'equipe', prevu: 1200 }, { poste: 'Vols Paris – Tokyo ×3', categorie: 'transport', prevu: 2340 }, { poste: 'Hôtel Shibuya, 4 nuits', categorie: 'hebergement', prevu: 1680 }] });
await appel(LUNA, `/prods/${p1.id}/fathom`, { titre: 'Point d’avancement Universal', date: '2026-12-01', transcript: 'on peut vous laisser une semaine de plus' });

// Prod 2 : brief en validation
const p2 = await appel(DIR, '/prods', { devis_numero: '1080' });
await appel(DIR, `/prods/${p2.id}/rediger-brief`, {});
await appel(DIR, `/prods/${p2.id}/brief`, { rendu: '2027-02-12' });
// Prod 3 : brief à rédiger
await appel(DIR, '/prods', { titre: 'Capsule marque blanche', client: 'Marque Z', rendu: '2027-03-06' });

console.log(`Démo de Plateau sur http://localhost:${port} (connecté en ${process.env.EMAIL_DEV})`);

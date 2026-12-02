// Clés API et jetons de connexion : chiffrés en base (AES-256-GCM) avec une clé propre au serveur, rangée à côté de la
// base (secrets-cle, droits 600), jamais dans le dépôt. Une valeur n'est jamais renvoyée au navigateur : le
// back-office ne voit que « enregistrée le … par … ». Même mécanisme que le Hub.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const CATALOGUE = {
  ANTHROPIC_API_KEY: { titre: 'API Claude (Anthropic)', usage: 'Rédaction du brief, modules de prod, repérages, script et découpage de Lia, analyse du script, Fathom, brief sécurité, mails clientèle, bilans', ou: 'console.anthropic.com → API keys (compte d’Ulyces, plafond mensuel conseillé)', env: 'ANTHROPIC_API_KEY', forme: /^sk-ant-[A-Za-z0-9_-]{20,}$/ },
  FATHOM_API_KEY: { titre: 'Fathom', usage: 'Rendez-vous client du projet : résumés et transcripts (lecture seule)', ou: 'Fathom → Settings → API Access', env: 'FATHOM_API_KEY', forme: /^[A-Za-z0-9_.-]{16,}$/ },
  FRAME_TOKEN: { titre: 'Frame.io', usage: 'Rushes et V1 : liens, transcripts des rushes (lecture seule)', ou: 'developer.frame.io → Tokens (lecture seule)', env: 'FRAME_TOKEN', forme: /^[A-Za-z0-9_.-]{20,}$/ },
};

let cle = null;
function cleServeur() {
  if (cle) return cle;
  const f = path.join(path.dirname(process.env.BASE || '/donnees/base.sqlite'), 'secrets-cle');
  try { cle = fs.readFileSync(f); } catch {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    try { fs.writeFileSync(f, crypto.randomBytes(32), { mode: 0o600, flag: 'wx' }); } catch {}
    cle = fs.readFileSync(f);
  }
  if (cle.length !== 32) throw new Error('Clé de chiffrement du serveur illisible (' + f + ')');
  return cle;
}

function chiffrer(nom, texte) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', cleServeur(), iv);
  c.setAAD(Buffer.from(nom));
  const corps = Buffer.concat([c.update(texte, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), corps.toString('base64url')].join('.');
}

function dechiffrer(nom, valeur) {
  const [v, iv, tag, corps] = valeur.split('.');
  if (v !== 'v1') throw new Error('Format inconnu');
  const d = crypto.createDecipheriv('aes-256-gcm', cleServeur(), Buffer.from(iv, 'base64url'));
  d.setAAD(Buffer.from(nom));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(corps, 'base64url')), d.final()]).toString('utf8');
}

const ecrire = (db, nom, v, par) => db.prepare(`INSERT INTO secrets (nom, valeur, maj_le, maj_par) VALUES (?, ?, ?, ?)
  ON CONFLICT (nom) DO UPDATE SET valeur = excluded.valeur, maj_le = excluded.maj_le, maj_par = excluded.maj_par`)
  .run(nom, chiffrer(nom, v), new Date().toISOString(), par);

export function definir(db, nom, valeur, par) {
  const def = CATALOGUE[nom];
  if (!def) throw new Error('Clé inconnue : ' + nom);
  const v = String(valeur || '').trim();
  if (!def.forme.test(v)) throw new Error('Ce n’est pas une clé ' + def.titre + ' (forme inattendue)');
  ecrire(db, nom, v, par);
}

// Valeurs écrites par le serveur lui-même (jetons Google de chaque personne), jamais saisies à la main
export const definirInterne = (db, nom, valeur, par) => ecrire(db, nom, String(valeur), par);
export const supprimer = (db, nom) => db.prepare('DELETE FROM secrets WHERE nom = ?').run(nom);

export function lire(db, nom) {
  const l = db.prepare('SELECT valeur FROM secrets WHERE nom = ?').get(nom);
  if (l) {
    try { return dechiffrer(nom, l.valeur); } catch { throw new Error('Clé ' + nom + ' indéchiffrable (clé du serveur changée ?) : la saisir à nouveau'); }
  }
  const env = CATALOGUE[nom]?.env;
  return (env && process.env[env]) || '';
}

export function etat(db) {
  const lignes = Object.fromEntries(db.prepare('SELECT nom, maj_le, maj_par FROM secrets').all().map((l) => [l.nom, l]));
  return Object.entries(CATALOGUE).map(([nom, d]) => ({
    nom, titre: d.titre, usage: d.usage, ou: d.ou,
    enregistree: !!lignes[nom] || !!(d.env && process.env[d.env]), maj_le: lignes[nom]?.maj_le || null, maj_par: lignes[nom]?.maj_par || null,
  }));
}

// Base SQLite de La Prod : des fiches JSON rangées par collection (prods, annuaire, prestataires, matériel, modèles…),
// un journal de chaque écriture (qui, quand, quoi) et les clés chiffrées (secrets.mjs). Même principe que le Hub : une
// fiche = un document JSON, écrit en entier ou fusionné, jamais supprimé sans trace.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const COLLECTIONS = ['prods', 'annuaire', 'prestataires', 'materiel', 'modeles', 'notifications', 'envois', 'reglages'];
const ID_OK = /^[A-Za-z0-9_.@-]{1,128}$/;
const TAILLE_MAX = 2 * 1024 * 1024; // une prod porte scripts, découpages et transcripts

export class ErreurBase extends Error {
  constructor(message, statut = 400) { super(message); this.statut = statut; }
}

export function ouvrir(fichier) {
  if (fichier !== ':memory:') fs.mkdirSync(path.dirname(fichier), { recursive: true });
  const db = new DatabaseSync(fichier);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 10000; PRAGMA synchronous = NORMAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS docs (
      collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, supprime INTEGER NOT NULL DEFAULT 0,
      cree_le TEXT NOT NULL, maj_le TEXT NOT NULL, maj_par TEXT NOT NULL, PRIMARY KEY (collection, id));
    CREATE TABLE IF NOT EXISTS journal (
      n INTEGER PRIMARY KEY AUTOINCREMENT, le TEXT NOT NULL, par TEXT NOT NULL, collection TEXT NOT NULL,
      id TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS journal_fiche ON journal (collection, id);
    CREATE TABLE IF NOT EXISTS secrets (nom TEXT PRIMARY KEY, valeur TEXT NOT NULL, maj_le TEXT NOT NULL, maj_par TEXT NOT NULL);
  `);
  return db;
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

function verifier(collection, id, data) {
  if (!COLLECTIONS.includes(collection)) throw new ErreurBase('Collection inconnue : ' + collection, 404);
  if (typeof id !== 'string' || !ID_OK.test(id)) throw new ErreurBase('Identifiant refusé : ' + id);
  if (data !== undefined) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ErreurBase('Fiche illisible');
    if (JSON.stringify(data).length > TAILLE_MAX) throw new ErreurBase('Fiche trop lourde', 413);
  }
}

export function lireUne(db, collection, id) {
  const l = db.prepare('SELECT data, cree_le, maj_le, maj_par FROM docs WHERE collection = ? AND id = ? AND supprime = 0').get(collection, id);
  return l ? { ...JSON.parse(l.data), id, _cree_le: l.cree_le, _maj_le: l.maj_le, _maj_par: l.maj_par } : null;
}

export function lireTout(db, collection) {
  return db.prepare('SELECT id, data, cree_le, maj_le, maj_par FROM docs WHERE collection = ? AND supprime = 0 ORDER BY maj_le DESC')
    .all(collection).map((l) => ({ ...JSON.parse(l.data), id: l.id, _cree_le: l.cree_le, _maj_le: l.maj_le, _maj_par: l.maj_par }));
}

const propre = (data) => Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_') && k !== 'id'));

// Écrit une fiche entière (remplace). `action` : libellé lisible pour le journal (« brief validé »…)
export function ecrire(db, collection, id, data, par, action = 'modifiée', detail = '') {
  verifier(collection, id, data);
  const le = new Date().toISOString();
  const avant = db.prepare('SELECT cree_le FROM docs WHERE collection = ? AND id = ?').get(collection, id);
  db.prepare(`INSERT INTO docs (collection, id, data, supprime, cree_le, maj_le, maj_par) VALUES (?, ?, ?, 0, ?, ?, ?)
    ON CONFLICT (collection, id) DO UPDATE SET data = excluded.data, supprime = 0, maj_le = excluded.maj_le, maj_par = excluded.maj_par`)
    .run(collection, id, JSON.stringify(propre(data)), avant?.cree_le || le, le, par);
  db.prepare('INSERT INTO journal (le, par, collection, id, action, detail) VALUES (?, ?, ?, ?, ?, ?)')
    .run(le, par, collection, id, avant ? action : 'créée', String(detail).slice(0, 500));
  return lireUne(db, collection, id);
}

// Modifie une fiche par une fonction (lecture et écriture dans la même transaction : deux personnes qui valident en même
// temps ne s'écrasent pas)
export function modifier(db, collection, id, fn, par, action = 'modifiée', detail = '') {
  return transaction(db, () => {
    const avant = lireUne(db, collection, id);
    if (!avant) throw new ErreurBase('Fiche introuvable : ' + collection + '/' + id, 404);
    const apres = fn(structuredClone(avant));
    return ecrire(db, collection, id, apres || avant, par, action, detail);
  });
}

export function supprimer(db, collection, id, par) {
  verifier(collection, id);
  const le = new Date().toISOString();
  const r = db.prepare('UPDATE docs SET supprime = 1, maj_le = ?, maj_par = ? WHERE collection = ? AND id = ? AND supprime = 0').run(le, par, collection, id);
  if (r.changes) db.prepare('INSERT INTO journal (le, par, collection, id, action, detail) VALUES (?, ?, ?, ?, ?, ?)').run(le, par, collection, id, 'supprimée', '');
  return r.changes > 0;
}

export function journal(db, { collection, id, limite = 200 } = {}) {
  if (collection && id) return db.prepare('SELECT * FROM journal WHERE collection = ? AND id = ? ORDER BY n DESC LIMIT ?').all(collection, id, limite);
  return db.prepare('SELECT * FROM journal ORDER BY n DESC LIMIT ?').all(limite);
}

export const nouvelId = (prefixe = '') => prefixe + crypto.randomBytes(6).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x');

// Identifiant lisible tiré d'un nom (« Violent Night 2 » → violent-night-2), unique dans la collection
export function idDepuisNom(db, collection, nom) {
  const base = String(nom || 'fiche').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'fiche';
  let id = base;
  for (let i = 2; db.prepare('SELECT 1 FROM docs WHERE collection = ? AND id = ?').get(collection, id); i++) id = base + '-' + i;
  return id;
}

export const reglage = (db, nom, defaut = null) => lireUne(db, 'reglages', nom) ?? defaut;

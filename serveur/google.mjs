// Connexion Google de chaque personne (« Brancher ma boîte » dans La Prod) : lecture du Drive (reco, devis) et de
// Gmail (échanges avec le client), et création de BROUILLONS dans la boîte de la personne.
//
// Règle du Hub, reprise telle quelle : aucun mail ne part seul. La Prod prépare les mails et les dépose en brouillon dans
// la boîte de la personne qui clique ; c'est elle qui appuie sur Envoyer dans Gmail. Seule exception : l'alerte de
// validation adressée au(x) propriétaire(s) (PROPRIETAIRE), depuis leur propre boîte, destinataire fixé en code
// (`alerterProprietaire`). Aucune autre fonction d'envoi n'existe (test/regles.test.mjs).
import crypto from 'node:crypto';
import * as secrets from './secrets.mjs';
import { proprietaires } from './acces.mjs';

export class ErreurGoogle extends Error {}

const PORTEES = [
  'openid', 'email',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
];
// L'envoi n'est demandé qu'au propriétaire (alerte à lui-même)
const PORTEE_ENVOI = 'https://www.googleapis.com/auth/gmail.send';
const retour = () => `https://${process.env.DOMAINE || 'production.carapacebleue.net'}/api/google/retour`;
const nomSecret = (email) => 'GOOGLE_' + email.toLowerCase();

function signer(valeur) {
  const cle = process.env.COOKIE_SECRET || 'local';
  return crypto.createHmac('sha256', cle).update(valeur).digest('base64url');
}

export function urlConnexion(email) {
  if (!process.env.GOOGLE_CLIENT_ID) throw new ErreurGoogle('Identifiants Google du serveur absents (GOOGLE_CLIENT_ID)');
  const etat = Buffer.from(JSON.stringify({ email, t: Date.now() })).toString('base64url');
  const portees = proprietaires().includes(email) ? [...PORTEES, PORTEE_ENVOI] : PORTEES;
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: retour(), response_type: 'code', access_type: 'offline', prompt: 'consent',
    scope: portees.join(' '), login_hint: email, state: etat + '.' + signer(etat),
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}

// Retour de Google : le jeton est rangé sous l'adresse de la personne connectée à La Prod, et seulement si le compte
// Google choisi est bien le sien
export async function terminerConnexion(db, { code, state }, emailSession) {
  const [etat, sig] = String(state || '').split('.');
  if (!etat || signer(etat) !== sig) throw new ErreurGoogle('Retour Google refusé (état invalide)');
  const { email, t } = JSON.parse(Buffer.from(etat, 'base64url').toString());
  if (email !== emailSession || Date.now() - t > 15 * 60 * 1000) throw new ErreurGoogle('Retour Google refusé (session différente ou expirée)');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: retour(), grant_type: 'authorization_code' }) });
  const j = await r.json();
  if (!r.ok || !j.refresh_token) throw new ErreurGoogle('Google n’a pas donné d’accès durable (' + (j.error_description || j.error || r.status) + ')');
  const info = JSON.parse(Buffer.from(String(j.id_token || '').split('.')[1] || 'e30', 'base64url').toString());
  if (String(info.email || '').toLowerCase() !== email) throw new ErreurGoogle(`Compte Google choisi (${info.email || '?'}) différent de votre adresse sur La Prod`);
  secrets.definirInterne(db, nomSecret(email), JSON.stringify({ refresh: j.refresh_token, portees: j.scope }), email);
}

export const connecte = (db, email) => !!db.prepare('SELECT 1 FROM secrets WHERE nom = ?').get(nomSecret(email));
export const deconnecter = (db, email) => secrets.supprimer(db, nomSecret(email));

const caches = new Map();
async function jeton(db, email) {
  const c = caches.get(email);
  if (c && c.fin > Date.now() + 60000) return c.acces;
  const brut = secrets.lire(db, nomSecret(email));
  if (!brut) throw new ErreurGoogle('Boîte Google non branchée : « Brancher ma boîte » dans La Prod');
  const { refresh } = JSON.parse(brut);
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: refresh, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, grant_type: 'refresh_token' }) });
  const j = await r.json();
  if (!r.ok) throw new ErreurGoogle('Connexion Google expirée : rebrancher la boîte (' + (j.error || r.status) + ')');
  caches.set(email, { acces: j.access_token, fin: Date.now() + (j.expires_in || 3000) * 1000 });
  return j.access_token;
}

async function api(db, email, url, options = {}) {
  const r = await fetch(url, { ...options, headers: { authorization: 'Bearer ' + await jeton(db, email), ...(options.headers || {}) } });
  if (!r.ok) throw new ErreurGoogle(`Google ${r.status} : ${(await r.text()).slice(0, 200)}`);
  return options.brut ? r : r.json();
}

// ---------- Drive (lecture seule) ----------
export async function driveChercher(db, email, texte, max = 10) {
  const q = `fullText contains '${String(texte).replace(/'/g, "\\'")}' and trashed = false`;
  const j = await api(db, email, 'https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({ q, pageSize: String(max), orderBy: 'modifiedTime desc', fields: 'files(id,name,mimeType,modifiedTime,webViewLink)', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', corpora: 'allDrives' }));
  return j.files || [];
}
export const idDrive = (lien) => (String(lien || '').match(/\/d\/([A-Za-z0-9_-]{20,})/) || String(lien || '').match(/[?&]id=([A-Za-z0-9_-]{20,})/) || [])[1] || (/^[A-Za-z0-9_-]{20,}$/.test(lien) ? lien : null);

// Contenu d'un fichier : texte pour Slides et Docs, PDF en base64 (lu par Lia comme document)
export async function driveContenu(db, email, lienOuId) {
  const id = idDrive(lienOuId);
  if (!id) throw new ErreurGoogle('Lien Drive illisible');
  const meta = await api(db, email, `https://www.googleapis.com/drive/v3/files/${id}?fields=id,name,mimeType,webViewLink&supportsAllDrives=true`);
  if (meta.mimeType.startsWith('application/vnd.google-apps.')) {
    const r = await api(db, email, `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text/plain`, { brut: true });
    return { titre: meta.name, lien: meta.webViewLink, texte: (await r.text()).slice(0, 200000) };
  }
  if (meta.mimeType === 'application/pdf') {
    const r = await api(db, email, `https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { brut: true });
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 25 * 1024 * 1024) throw new ErreurGoogle('PDF trop lourd');
    return { titre: meta.name, lien: meta.webViewLink, pdf: buf.toString('base64') };
  }
  throw new ErreurGoogle('Type de fichier non lu : ' + meta.mimeType);
}

// ---------- Gmail (lecture) ----------
const entete = (m, nom) => (m.payload?.headers || []).find((h) => h.name.toLowerCase() === nom)?.value || '';
function corps(partie) {
  if (!partie) return '';
  if (partie.mimeType === 'text/plain' && partie.body?.data) return Buffer.from(partie.body.data, 'base64url').toString('utf8');
  for (const p of partie.parts || []) { const t = corps(p); if (t) return t; }
  if (partie.mimeType === 'text/html' && partie.body?.data) return Buffer.from(partie.body.data, 'base64url').toString('utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  return '';
}
// Mails d'une recherche Gmail (ex. le domaine du client, le nom de l'opération), du plus ancien au plus récent
export async function gmailChercher(db, email, q, max = 30) {
  const l = await api(db, email, 'https://gmail.googleapis.com/gmail/v1/users/me/messages?' + new URLSearchParams({ q, maxResults: String(max) }));
  const res = [];
  for (const { id } of l.messages || []) {
    const m = await api(db, email, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`);
    // Citations des réponses précédentes retirées : chaque mail ne garde que son propre texte
    const texte = corps(m.payload).split(/\n(?:Le .{5,80} a écrit|On .{5,80} wrote)\s*:/)[0].trim();
    res.push({ id, fil: m.threadId, date: new Date(Number(m.internalDate)).toISOString().slice(0, 10), de: entete(m, 'from'), a: entete(m, 'to'), objet: entete(m, 'subject'), texte: texte.slice(0, 8000) });
  }
  return res.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Brouillons ----------
const encoderEntete = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + Buffer.from(s).toString('base64') + '?=');
function mime({ a, cc, objet, texte }) {
  const lignes = [`To: ${a}`, ...(cc ? [`Cc: ${cc}`] : []), `Subject: ${encoderEntete(objet)}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', Buffer.from(texte).toString('base64')];
  return Buffer.from(lignes.join('\r\n')).toString('base64url');
}
// Brouillon dans la boîte de la personne qui clique. Renvoie le lien pour l'ouvrir dans Gmail.
export async function creerBrouillon(db, email, mail) {
  if (!mail.a || !mail.objet) throw new ErreurGoogle('Brouillon sans destinataire ou sans objet');
  const j = await api(db, email, 'https://gmail.googleapis.com/gmail/v1/users/me/drafts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: { raw: mime(mail) } }) });
  return { id: j.id, lien: `https://mail.google.com/mail/u/${encodeURIComponent(email)}/#drafts?compose=${j.message?.id || ''}` };
}

// ---------- Seul envoi : alerte au propriétaire, depuis sa boîte, vers sa boîte ----------
export async function alerterProprietaire(db, objet, texte) {
  const dest = proprietaires()[0];
  if (!dest || !connecte(db, dest)) return false;
  await api(db, dest, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ raw: mime({ a: dest, objet: '[La Prod] ' + objet, texte }) }) });
  return true;
}

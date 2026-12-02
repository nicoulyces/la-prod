// Lecture des sources du brief : devis et reco (Drive), échanges avec le client (Gmail), rendez-vous (Fathom), notes de
// la direction. Chaque source manquante ou en erreur est notée (le brief dit ce qui a été lu), jamais bloquante.
import * as google from './google.mjs';
import * as fathom from './fathom.mjs';

export async function chargerSources(db, prod, { email, cleFathom }) {
  const s = { mails: [], fathoms: [], notes: prod.brief?.sources?.notes || [], erreurs: [] };
  const essai = async (nom, f) => { try { return await f(); } catch (e) { s.erreurs.push(`${nom} : ${e.message}`); return null; } };
  const branche = email && google.connecte(db, email);
  if (!branche) s.erreurs.push('Boîte Google non branchée : devis, reco et mails non lus');
  if (branche && prod.devis?.lien) s.devis = await essai('Devis', () => google.driveContenu(db, email, prod.devis.lien));
  if (branche && prod.reco?.lien) s.reco = await essai('Reco', () => google.driveContenu(db, email, prod.reco.lien));
  if (!s.reco && prod.reco?.contenus?.length) s.reco = { titre: prod.reco.titre, texte: prod.reco.contenus.map((c) => `- ${c.type} : ${c.description}`).join('\n') };
  if (branche) {
    const q = prod.brief?.sources?.requete_gmail || requeteParDefaut(prod);
    if (q) s.mails = (await essai('Gmail', () => google.gmailChercher(db, email, q, 30))) || [];
  }
  if (cleFathom) {
    const ids = prod.brief?.sources?.fathoms || [];
    const choisis = ids.length ? ids : ((await essai('Fathom', () => fathom.chercher(cleFathom, { client: prod.client, domaine: domaineClient(prod) }))) || []).slice(0, 3).map((r) => r.id);
    for (const id of choisis) { const r = await essai('Fathom ' + id, () => fathom.lire(cleFathom, id)); if (r) s.fathoms.push(r); }
  } else s.erreurs.push('Clé Fathom absente : rendez-vous non lus');
  return s;
}

const domaineClient = (prod) => (String(prod.contact_client?.email || '').split('@')[1] || '').toLowerCase();
export function requeteParDefaut(prod) {
  const termes = [prod.client, prod.titre].map((t) => String(t || '').replace(/"/g, '').trim()).filter((t) => t.length >= 3);
  if (!termes.length) return '';
  return `(${termes.map((t) => `"${t}"`).join(' OR ')}) newer_than:180d -in:chats`;
}

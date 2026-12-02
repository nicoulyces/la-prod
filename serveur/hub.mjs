// Lien avec le Hub brand content (même serveur) : Plateau lit, en lecture seule, les exports du Hub
// (HUB_EXPORT = dossier export/ du dépôt du Hub, monté en lecture seule) :
//   - donnees/devis.json : devis du Drive relevés par la tâche `devis` du Hub, avec `signe` ;
//   - recos_demandes.json : recos générées (lien Google Slides, marque, contenus proposés) ;
//   - donnees/objectifs.json et donnees/bilans.json : KPI et résultats des campagnes livrées (Analytics).
// Un devis signé qui n'a pas encore de prod en crée une (taches.mjs).
import fs from 'node:fs';
import path from 'node:path';

const dossier = () => process.env.HUB_EXPORT || '';
function lireJson(rel) {
  const d = dossier();
  if (!d) return null;
  try { const j = JSON.parse(fs.readFileSync(path.join(d, rel), 'utf8')); return Array.isArray(j) ? j : (j.lignes || j); } catch { return null; }
}

export const devis = () => lireJson('donnees/devis.json') || [];
export const devisSignes = () => devis().filter((d) => d.signe);
export const objectifs = () => lireJson('donnees/objectifs.json') || [];
export const bilans = () => lireJson('donnees/bilans.json') || [];
export function recos() {
  const r = lireJson('recos_demandes.json');
  if (!r) return [];
  return (Array.isArray(r) ? r : Object.entries(r).map(([id, v]) => ({ id, ...v }))).filter((x) => x.lien);
}

const compact = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const mots = (s) => new Set(String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z0-9]{3,}/g) || []);
const IGNORES = new Set(['ulyces', 'devis', 'sas', 'france', 'international', 'ope', 'operation', 'reco', 'brouillon', 'the']);

// Reco qui correspond à un devis : même marque ou même opération (mots en commun), la plus récente
export function recoPourDevis(d, liste = recos()) {
  const cible = new Set([...mots(d.operation), ...mots(d.annonceur), ...mots(d.fichier?.replace(/^Devis_\d+_ULYCES_/i, '').replace(/\.pdf$/i, ''))].filter((m) => !IGNORES.has(m)));
  let meilleure = null, score = 0;
  for (const r of liste) {
    const m = [...new Set([...mots(r.marque), ...mots(r.marque_affichee), ...mots(r.intitule), ...mots(r.titre_fichier)])].filter((x) => !IGNORES.has(x));
    const s = m.filter((x) => cible.has(x)).length;
    if (s > score || (s === score && s > 0 && String(r.genere_le || '') > String(meilleure?.genere_le || ''))) { meilleure = r; score = s; }
  }
  return score > 0 ? meilleure : null;
}

// Fiche de prod de départ à partir d'un devis signé (le brief est ensuite rédigé par Lia)
export function prodDepuisDevis(d, reco = recoPourDevis(d)) {
  const titre = String(d.operation || reco?.intitule || d.fichier || 'Nouvelle prod').replace(/^op[ée]\s+/i, '').trim();
  const client = d.annonceur || reco?.marque_affichee || reco?.marque || String(d.fichier || '').replace(/^Devis_\d+_ULYCES_/i, '').replace(/\.pdf$/i, '').replace(/_/g, ' ');
  return {
    titre, client, agence: d.agence || '',
    origine: 'devis',
    devis: { numero: String(d.numero || d.id), lien: d.lien || '', montant_ht: d.montant_ht ?? null, date: d.date || null, kpi: d.kpi_garanti || null, kpi_detail: d.kpi_detail || '', objectif_id: d.objectif_id || '' },
    reco: reco ? { titre: reco.titre_fichier || reco.intitule, lien: reco.lien, contenus: (reco.contenus || []).map((c) => ({ type: c.type, description: c.description })) } : null,
    dates: { rendu: null, debut_ideal: null },
    brief: { statut: 'a_rediger', sources: { mails: [], fathoms: [], notes: [] } },
    contenus: [], modules: [], equipe: [], sollicitations: [], planning: [],
    ecriture: {}, postprod: {}, logistique: { reservations: [] }, budget: { disponible: null, lignes: [] }, clientele: { mails: [] }, fathoms: [],
  };
}

// Résultats d'une prod livrée, lus dans le Hub (objectif lié au devis) : vues, KPI, bilan de campagne
export function resultats(prod) {
  const id = prod.devis?.objectif_id;
  const o = id ? objectifs().find((x) => x.id === id) : null;
  const b = id ? bilans().find((x) => x.id === id) : null;
  if (!o && !b) return null;
  return { objectif: o ? { label: o.label, kpi: o.kpi, kpi_type: o.kpi_type } : null, bilan: b ? { statut: b.statut, message: b.message, deck_url: b.deck_url } : null };
}
export const identique = (a, b) => compact(a) === compact(b);

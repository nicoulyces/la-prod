// Tâches du serveur (minuterie interne, pas de session Claude) :
//   - devis signés : toutes les 10 minutes, un devis signé du Hub sans prod ouvre une nouvelle prod et Lia rédige le brief
//     (avec la boîte Google et la clé Fathom du propriétaire), qui part en validation chez la direction ;
//   - alerte du matin (8 h 30, jours ouvrés) : ce qui attend la direction, envoyée au propriétaire seulement.
import * as base from './base.mjs';
import * as hub from './hub.mjs';
import * as prods from './prods.mjs';
import * as acces from './acces.mjs';
import * as secrets from './secrets.mjs';
import * as google from './google.mjs';
import * as flux from './flux.mjs';
import { chargerSources } from './sources.mjs';

const SYSTEME = () => ({ email: acces.proprietaires()[0] || 'la-prod', nom: 'La Prod', role: 'direction', proprietaire: true });

// Devis signés sans prod. Le premier passage (réglage absent) ne crée rien : il note les devis déjà signés pour ne pas
// ouvrir d'un coup une prod par devis de l'historique.
export async function devisSignes(db, { journal = console } = {}) {
  const vus = base.reglage(db, 'devis_vus');
  const signes = hub.devisSignes();
  if (!vus) {
    base.ecrire(db, 'reglages', 'devis_vus', { numeros: signes.map((d) => String(d.numero || d.id)), depuis: new Date().toISOString() }, 'la-prod', 'devis déjà signés notés');
    return { crees: [] };
  }
  const deja = new Set([...(vus.numeros || []), ...base.lireTout(db, 'prods').map((p) => p.devis?.numero).filter(Boolean)]);
  const crees = [];
  for (const d of signes) {
    const n = String(d.numero || d.id);
    if (deja.has(n)) continue;
    const fiche = hub.prodDepuisDevis(d);
    const p = prods.creer(db, SYSTEME(), { titre: fiche.titre, client: fiche.client, agence: fiche.agence, origine: 'devis', devis: fiche.devis, reco: fiche.reco });
    base.modifier(db, 'reglages', 'devis_vus', (v) => ({ ...v, numeros: [...(v.numeros || []), n] }), 'la-prod', 'devis vu', n);
    crees.push(p.id);
    journal.log(`Devis ${n} signé : prod « ${p.titre} » ouverte`);
    const cle = secrets.lire(db, 'ANTHROPIC_API_KEY');
    if (cle) {
      try {
        await prods.redigerBrief(db, SYSTEME(), p.id, { cle, charger: (x) => chargerSources(db, x, { email: SYSTEME().email, cleFathom: secrets.lire(db, 'FATHOM_API_KEY') }) });
        await google.alerterProprietaire(db, `Brief à valider : ${p.titre}`, `Le devis ${n} de « ${p.titre} » (${p.client}) est signé. Lia a rédigé le brief : il attend ta validation sur La Prod.`).catch(() => false);
      } catch (e) { journal.error(`Brief de « ${p.titre} » : ${e.message}`); }
    }
  }
  return { crees };
}

export async function alerteDuMatin(db) {
  const p = SYSTEME();
  const lignes = [];
  for (const prod of base.lireTout(db, 'prods')) {
    for (const t of flux.aFaire(prod).filter((x) => x.qui === 'direction')) lignes.push(`- ${prod.titre} : ${t.texte}`);
  }
  if (!lignes.length) return false;
  return google.alerterProprietaire(db, `${lignes.length} validation(s) en attente`, `Bonjour ${p.nom === 'La Prod' ? '' : p.nom},\n\nCe qui attend la direction sur La Prod :\n\n${lignes.join('\n')}`).catch(() => false);
}

export function demarrer(db) {
  let enCours = false;
  const passage = async () => {
    if (enCours) return;
    enCours = true;
    try { await devisSignes(db); } catch (e) { console.error('Devis signés :', e.message); } finally { enCours = false; }
  };
  setTimeout(passage, 20 * 1000);
  setInterval(passage, 10 * 60 * 1000);
  let dernierMatin = '';
  setInterval(() => {
    const paris = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const jour = paris.toISOString().slice(0, 10);
    if (paris.getDay() >= 1 && paris.getDay() <= 5 && paris.getHours() === 8 && paris.getMinutes() >= 30 && dernierMatin !== jour) {
      dernierMatin = jour;
      alerteDuMatin(db).catch((e) => console.error('Alerte du matin :', e.message));
    }
  }, 60 * 1000);
}

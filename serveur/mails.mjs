// Mails préparés par Plateau (boîte d'envoi). Chaque mail est une fiche `envois` : destinataires, objet, texte. La
// personne qui clique « Créer le brouillon » le retrouve dans les brouillons de SA boîte Gmail et l'envoie elle-même
// (ou « Ouvrir dans ma messagerie » sans connexion Google). Plateau n'envoie jamais un mail tout seul.
import * as base from './base.mjs';

const signature = (p) => `\n\n${p?.nom || ''}`.trimEnd();
const date = (s) => (s ? new Date(s + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'date inconnue');

export function preparer(db, { prod, type, a, cc = '', objet, texte, de, lie_a = null }, par) {
  const id = base.nouvelId('m');
  return base.ecrire(db, 'envois', id, { prod: prod?.id || null, prod_titre: prod?.titre || '', type, a, cc, objet, texte, de: de || par, lie_a, statut: 'prepare', prepare_le: new Date().toISOString() }, par, 'mail préparé', objet);
}

export const lienMailto = (m) => `mailto:${encodeURIComponent(m.a)}?` + new URLSearchParams({ ...(m.cc ? { cc: m.cc } : {}), subject: m.objet, body: m.texte }).toString().replace(/\+/g, '%20');

// ---------- Modèles de mails en code ----------
export function sollicitation(prod, s, module, auteur) {
  const dates = module?.dates?.tournage_debut ? `du ${date(module.dates.tournage_debut)} au ${date(module.dates.tournage_fin || module.dates.tournage_debut)}` : 'aux dates que nous te confirmerons très vite';
  return {
    objet: `${prod.titre} – ${s.role} ${module?.dates?.tournage_debut ? '(' + module.dates.tournage_debut + ')' : ''}`.trim(),
    texte: `Bonjour ${String(s.nom || '').split(' ')[0]},\n\nNous préparons « ${prod.titre} » pour ${prod.client} et nous aimerions t’avoir comme ${s.role.toLowerCase()} ${dates}${module?.lieux?.length ? ', à ' + module.lieux.join(', ') : ''}.\n\n${s.proposition ? 'Notre proposition : ' + s.proposition + '\n\n' : ''}${s.prix ? 'Rémunération proposée : ' + s.prix + '\n\n' : ''}Tu es disponible ? Dis-moi vite, on boucle l’équipe cette semaine.${signature(auteur)}`,
  };
}
export function relanceSollicitation(prod, s, auteur) {
  return { objet: `Re: ${prod.titre} – ${s.role}`, texte: `Bonjour ${String(s.nom || '').split(' ')[0]},\n\nPetite relance pour « ${prod.titre} » : tu serais disponible ? Il nous faut ta réponse pour boucler l’équipe.${signature(auteur)}` };
}
export function location(prod, module, prestataire, manquant, auteur) {
  return {
    objet: `Location matériel – ${prod.titre} (${module?.dates?.tournage_debut || 'dates à venir'})`,
    texte: `Bonjour,\n\nNous tournons « ${prod.titre} »${module?.dates?.tournage_debut ? ' du ' + date(module.dates.tournage_debut) + ' au ' + date(module.dates.tournage_fin || module.dates.tournage_debut) : ''}${module?.lieux?.length ? ' à ' + module.lieux.join(', ') : ''}. Pourriez-vous nous faire un devis de location pour :\n\n${manquant.map((m) => `- ${m.quantite || 1} × ${m.nom}`).join('\n')}\n\nMerci !${signature(auteur)}`,
  };
}
export function relanceBrief(prod, auteur) {
  return { objet: `Brief à valider : ${prod.titre}`, texte: `Le brief de « ${prod.titre} » (${prod.client}) attend ta validation sur Plateau pour que la prod démarre : https://${process.env.DOMAINE || 'production.carapacebleue.net'}/#/prod/${prod.id}/brief\nDate de rendu : ${prod.dates?.rendu || 'inconnue'} · début idéal : ${prod.dates?.debut_ideal || 'inconnu'}.${signature(auteur)}` };
}
export function briefEquipe(prod, membre, auteur) {
  const jalons = (prod.planning || []).filter((j) => !j.fait).slice(0, 12).map((j) => `- ${j.date}${j.fin ? ' → ' + j.fin : ''} : ${j.titre}`).join('\n');
  return {
    objet: `Lancement : ${prod.titre} (${prod.client})`,
    texte: `Bonjour ${String(membre.nom || '').split(' ')[0]},\n\nLa prod « ${prod.titre} » pour ${prod.client} est lancée. Ton rôle : ${membre.role}.\n\n${prod.brief?.resume || ''}\n\nRétroplanning :\n${jalons || '(à venir)'}\n\nLe détail est sur Plateau.${signature(auteur)}`,
  };
}
export function briefEcriture(prod, texte, auteur) {
  return { objet: `Brief écriture : ${prod.titre}`, texte: `${texte}\n\nLes repérages et les sources sont sur Plateau : tu peux en demander d’autres.${signature(auteur)}` };
}
export function validationBudget(prod, total, auteur) {
  const lignes = (prod.budget?.lignes || []).map((l) => `- ${l.poste} : ${Number(l.prevu || 0).toLocaleString('fr-FR')} €`).join('\n');
  return {
    objet: `Budget prévisionnel à valider : ${prod.titre}`,
    texte: `Bonjour,\n\nBudget prévisionnel de « ${prod.titre} » (${prod.client}) : ${Math.round(total).toLocaleString('fr-FR')} € HT${prod.budget?.disponible ? ' pour ' + Number(prod.budget.disponible).toLocaleString('fr-FR') + ' € disponibles' : ''}.\n\n${lignes}\n\nC’est OK pour vous ? La validation se fait aussi en un clic sur Plateau.${signature(auteur)}`,
  };
}
export function invitationReunion(prod, type, quand, auteur) {
  const titre = type === 'kickoff' ? 'Kickoff' : 'Réunion pré-prod';
  return { objet: `${titre} – ${prod.titre} – ${quand || 'date à fixer'}`, texte: `Bonjour à tous,\n\n${titre} de « ${prod.titre} » le ${quand || '(date à fixer)'}.\n${type === 'kickoff' ? 'Toute l’équipe du tournage est conviée : planning, rôles, matériel, logistique, risques.' : 'Direction, production et écriture : on cale l’angle avant l’écriture.'}${signature(auteur)}` };
}
export function envoiMontage(prod, auteur) {
  return { objet: `Montage : ${prod.titre}`, texte: `Bonjour,\n\nTout est prêt pour le montage de « ${prod.titre} » :\n- Rushes : ${prod.postprod?.frame_lien || '(lien Frame.io)'}\n- Rendu V1 prévu le ${(prod.planning || []).find((j) => j.id === 'v1-consolidee')?.date || '?'}\n\nDécoupage validé :\n\n${prod.postprod?.decoupage_final_texte || ''}${signature(auteur)}` };
}
export function bilan(prod, texte, auteur) {
  return { objet: `Bilan de prod : ${prod.titre}`, texte: `${texte}${signature(auteur)}` };
}

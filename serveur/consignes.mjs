// Consignes de Lia pour chaque étape d'une prod. Fonctions pures : elles reçoivent exactement ce que Lia a le droit de
// voir. En particulier `consigneScriptLia` et `consigneDecoupageLia` ne reçoivent JAMAIS le texte de l'écriture
// (écriture en aveugle, test/regles.test.mjs).
import { json } from './ia.mjs';
import { REPERAGES } from './modeles.mjs';

const borne = (t, n) => String(t || '').slice(0, n);

// 1. Brief à partir de la reco, du devis, des mails et des rendez-vous Fathom
export function consigneBrief({ prod, sources }) {
  const blocs = [];
  if (sources.devis) blocs.push(`## Devis signé (${sources.devis.titre || 'devis'})\n${borne(sources.devis.texte, 40000)}`);
  if (sources.reco) blocs.push(`## Reco envoyée au client (${sources.reco.titre || 'reco'})\n${borne(sources.reco.texte, 60000)}`);
  for (const m of sources.mails || []) blocs.push(`## Mail du ${m.date || '?'} — ${m.de || '?'} → ${m.a || '?'} — ${m.objet || ''}\n${borne(m.texte, 8000)}`);
  for (const f of sources.fathoms || []) blocs.push(`## Rendez-vous Fathom « ${f.titre} » (${f.date || '?'})\n${borne(f.resume, 6000)}\n${borne(f.transcript, 40000)}`);
  for (const n of sources.notes || []) blocs.push(`## Note ajoutée par la direction\n${borne(n, 10000)}`);
  return `Rédige le brief de production de « ${prod.titre} » (client : ${prod.client || 'inconnu'}${prod.agence ? ', agence : ' + prod.agence : ''}) pour Luna, la directrice de production.

Le brief ne garde QUE les contenus retenus par le client : la reco proposait souvent plusieurs idées ou formules, le devis
signé et les échanges disent lesquelles ont été choisies (et combien de contenus). Si un échange plus récent contredit la
reco (un seul contenu au lieu de deux, une date déplacée), c'est l'échange le plus récent qui gagne : dis-le dans le texte.

Pour chaque contenu : type (reprends exactement « micro-trottoir », « vlog », « tournage », « interview » ou « caption »
quand ça colle, sinon nomme le nouveau type), durée recommandée, plateformes, lieux, voyage ou non, incarnants cités.
Pour chaque incarnant cité dans la reco ou les mails : propose 2 ou 3 alternatives crédibles avec leur compte, leur nombre
d'abonnés Instagram s'il est connu, et une fourchette de prix entre parenthèses fondée sur ce nombre d'abonnés (et sur
les prix déjà payés s'ils apparaissent dans les échanges). Laisse les champs inconnus vides.
Dates : la date de rendu (et d'où tu la tiens), la date de tournage souhaitée si elle est dite.
Points obligés : ce que le client exige d'entendre ou de voir (attribution, points forts du produit, mentions légales,
interdits). Le texte complet en Markdown reprend tout, dans cet ordre : Contexte, Contenus retenus, Points obligés, Cible
et ton, Incarnants et alternatives, Dates, Budget, Contacts.

Fiche de la prod :
${json({ titre: prod.titre, client: prod.client, agence: prod.agence, devis: prod.devis })}

Sources :
${blocs.join('\n\n') || '(aucune source : écris un brief minimal à partir de la fiche)'}`;
}

// 2. Module de production d'un contenu : équipe, matériel, délais, avec l'annuaire et l'inventaire
export function consigneModule({ prod, module, annuaire, materiel, modele }) {
  return `Prépare le module de production du contenu « ${module.nom} » (type : ${module.type}) de la prod « ${prod.titre} ».
${modele ? 'Un modèle existe pour ce type : garde sa structure et ajuste-la au brief.\n' + json(modele) : 'Aucun modèle n’existe pour ce type : propose tout (matériel, équipe idéale, ressources, délais en jours ouvrés).'}

Pour chaque rôle de l'équipe et des ressources, choisis dans l'annuaire la personne la plus adaptée (personne_ideale_id =
son id, vide si personne ne convient) : compétence, lieu de tournage, prix, et ce qu'on a déjà fait avec elle (ex. pour un
tournage du type déjà fait avec un cadreur attitré, propose d'abord ce cadreur). Indique « reunion_preprod » à true si le
contenu demande une réunion entre direction, production et écriture avant l'écriture (sujet complexe, voyage, format
nouveau). Liste les catégories de repérage utiles parmi : ${Object.keys(REPERAGES).join(', ')}.

Contenu (extrait du brief) :
${json(prod.contenus?.find((c) => c.id === module.contenu_id) || module)}

Points obligés du brief : ${json(prod.brief?.points_obliges || [])}

Annuaire (personnes ressources) :
${json((annuaire || []).map((p) => ({ id: p.id, nom: p.nom, competences: p.competences, lieux: p.lieux, prix: p.prix, interne: p.interne, notes: borne(p.notes, 200) })))}

Matériel possédé par Ulyces :
${json((materiel || []).map((m) => ({ nom: m.nom, categorie: m.categorie, quantite: m.quantite })))}`;
}

// 3. Repérages (lieux, activités, restaurants, questions…) : sourcés, pertinents pour le brief
export function consigneReperages({ prod, module, categorie, deja = [], precision = '' }) {
  const lieux = (module.lieux || []).join(', ') || 'Paris';
  const quoi = REPERAGES[categorie] || categorie;
  const cas = {
    lieux: `Pour un micro-trottoir, choisis les lieux selon le public visé par le sujet (pas seulement Châtelet : devant une
grande école, une université, un lieu thématique — un sujet manga mène vers les boutiques et quartiers manga) et donne
pour chacun les jours et heures où passe ce public (jamais le dimanche à 8 h pour des étudiants).`,
    questions: 'Propose des questions drôles, simples et ouvertes, qui font réagir les 18-34 et servent le message de la marque.',
    communautes: 'Cherche des communautés, des groupes de gens qui font des choses ensemble, des traditions locales.',
    personnalites: 'Cherche les figures connues du coin, pas des stars : le commerçant mythique, la légende du quartier.',
    restaurants: 'Varie : adresses étoilées, street food, institutions locales, lieux insolites.',
  }[categorie] || '';
  return `Repérages « ${quoi} » pour le contenu « ${module.nom} » de la prod « ${prod.titre} », à ${lieux}.
${cas}
Chaque proposition doit être réelle et sourcée (source_url = la page où tu l'as trouvée), et dire en une phrase pourquoi
elle sert le brief. Propose 8 éléments nouveaux${deja.length ? ', différents de ceux déjà proposés : ' + deja.join(' ; ') : ''}.
${precision ? 'Demande précise : ' + precision : ''}

Brief : ${borne(prod.brief?.texte, 12000)}`;
}

// 4. Script de Lia, EN AVEUGLE : ni le script ni le découpage de l'écriture ne sont passés à cette fonction
export function consigneScriptLia({ prod, briefEtendu, reperages = [], exemples = [] }) {
  return `Écris le script du contenu de la prod « ${prod.titre} » (client : ${prod.client}).
Respecte la durée recommandée, place la marque tôt, couvre tous les points obligés, garde le ton d'Ulyces (direct, drôle,
incarné, pour les 18-34). Paragraphes séparés par une ligne vide (une séquence par paragraphe).

Brief étendu :
${borne(briefEtendu, 30000)}

Repérages retenus :
${json(reperages.filter((r) => r.retenu).map(({ nom, categorie, description, quand }) => ({ nom, categorie, description, quand })))}
${exemples.length ? '\nScripts validés d’anciennes prods (pour le ton, ne pas copier) :\n' + exemples.map((e) => '---\n' + borne(e, 4000)).join('\n') : ''}`;
}

// 5. Analyse d'un script (jamais bloquante) : attribution, passages obligés, longueur, marque, risques
export function consigneAnalyse({ prod, script, controles }) {
  return `Analyse ce script de la prod « ${prod.titre} » (client : ${prod.client}) avant envoi à la directrice de production.
Dis ce qui manque (attribution, points obligés, marque qui arrive trop tard, longueur par rapport à la durée recommandée)
et repère tout passage qui peut poser problème au client ou qui sort de ce qu'Ulyces fait d'habitude (allégation,
concurrent, sujet sensible, loi Évin). Rien n'est bloquant : ce sont des conseils. Sois bref et concret, cite l'extrait.

Points obligés : ${json(prod.brief?.points_obliges || [])}
Durée recommandée : ${prod.contenus?.[0]?.duree_secondes || 'inconnue'} s
Contrôles déjà faits en code : ${json(controles)}

Script :
${borne(script, 30000)}`;
}

// 6. Rendez-vous Fathom : modifications proposées au projet, que la production accepte ou refuse une par une
export function consigneFathom({ prod, reunion }) {
  return `Un rendez-vous vient d'avoir lieu sur la prod « ${prod.titre} ». Compare ce qui y a été dit avec l'état du projet
et propose les modifications à faire (dates, contenus, points obligés, contraintes, planning, budget, équipe). Une
proposition par changement, avec « avant » (l'état actuel) et « après », et la raison (ce qui a été dit). Ne propose rien
qui n'a pas été dit.

État du projet :
${json({ dates: prod.dates, contenus: prod.contenus, points_obliges: prod.brief?.points_obliges, contraintes: prod.brief?.contraintes, planning: (prod.planning || []).map(({ id, titre, date, fin }) => ({ id, titre, date, fin })), budget: prod.budget?.disponible })}

Rendez-vous « ${reunion.titre} » (${reunion.date || ''}) :
${borne(reunion.resume, 6000)}
${borne(reunion.transcript, 60000)}`;
}

// 7. Brief de tournage et précap des risques (météo, conseils aux voyageurs, arnaques, distances, consignes)
export function consignePrecap({ prod, module, equipe }) {
  return `Rédige le brief de tournage de « ${module.nom} » (prod « ${prod.titre} ») pour toute l'équipe, et la précap des risques.
Lieux : ${(module.lieux || []).join(', ') || 'inconnu'} ; dates : ${module.dates?.tournage_debut || '?'} → ${module.dates?.tournage_fin || '?'}.
Cherche sur le web : la météo prévue (ou les normales de saison), les conseils aux voyageurs du ministère des Affaires
étrangères pour le pays, les arnaques connues (taxis…), les temps de trajet réels entre les lieux (une distance qui paraît
courte peut faire 2 h de voiture), les autorisations de tournage et de drone. Ajoute les consignes de bon sens propres au
programme (scène en boîte de nuit : pas d'alcool, lever à 6 h le lendemain). Résume tout le tournage : planning, équipe,
contacts, adresses, réservations.

Module : ${json({ nom: module.nom, type: module.type, lieux: module.lieux, dates: module.dates, voyage: module.voyage })}
Équipe : ${json(equipe)}
Réservations : ${json(prod.logistique?.reservations || [])}
Programme (script final) : ${borne(prod.ecriture?.final_texte, 12000)}`;
}

// 8. Mail d'étape au client, préparé pour la direction clientèle (qui le relit et l'envoie elle-même)
export const MOMENTS_CLIENTELE = {
  pret: 'Tout est prêt pour le tournage',
  tournage: 'Le tournage s’est très bien passé',
  v1: 'La V1 arrive',
};
export function consigneMailClient({ prod, moment, faits, precedents = [] }) {
  return `Prépare le mail que la direction clientèle enverra au client de « ${prod.titre} » (${prod.client}) : « ${MOMENTS_CLIENTELE[moment]} ».
Court, chaleureux, concret : un ou deux faits saillants qui donnent envie (${moment === 'pret' ? 'un élément cool de la préparation' : moment === 'tournage' ? 'un ou deux moments forts du tournage' : 'ce qui va plaire dans le montage'}).
Varie la forme : ne reprends ni la structure ni les tournures des mails précédents ci-dessous.
Contact client : ${json(prod.contact_client || {})}
Faits bruts donnés par la production : ${faits || '(aucun)'}
Mails précédents de cette prod et d'autres prods :
${precedents.map((p) => '---\n' + borne(p, 1500)).join('\n') || '(aucun)'}`;
}

// 9. Découpage de Lia, EN AVEUGLE (ni le découpage de l'écriture)
export function consigneDecoupageLia({ prod, transcripts, scriptFinal }) {
  return `Propose le découpage du montage de « ${prod.titre} » à partir des transcripts des rushes et du script validé.
Pour chaque séquence : rush et timecodes, contenu, intention, durée. Garde les meilleurs moments, respecte la durée
recommandée et les points obligés : ${json(prod.brief?.points_obliges || [])}.

Script validé :
${borne(scriptFinal, 15000)}

Transcripts des rushes :
${borne(transcripts, 120000)}`;
}

// 10. Recherche dans le monde entier : personnes ressources (cadreurs, fixeurs, tiktokeurs locaux…) et prestataires
export function consigneAnnuaire({ besoin, lieu, equivalentDe }) {
  return `Cherche ${besoin} à ${lieu || 'Paris'}.
${equivalentDe ? `Il nous faut des équivalents de ce que nous utilisons à Paris (prix et services comparables) : ${json(equivalentDe)}.` : ''}
Pour des personnes (cadreurs, fixeurs, créateurs francophones sur place qui peuvent servir de fixeur ou d'incarnant) :
leur compte, leur nombre d'abonnés si connu, leur prix si publié. Pour des prestataires (location de matériel, studios) :
services, prix publiés. Tout doit être réel et sourcé. Propose 3 à 6 résultats.`;
}

// 11. Vols, hébergement et demandes de partenariat (« comment se faire offrir le maximum pour que la prod coûte peu »)
export function consigneVoyage({ prod, module, equipe, budgetHabituel }) {
  return `Prépare le voyage du tournage « ${module.nom} » (prod « ${prod.titre} ») : ${(module.lieux || []).join(', ')}, du ${module.dates?.tournage_debut || '?'} au ${module.dates?.tournage_fin || '?'}, pour ${equipe.length || '?'} personnes au départ de Paris.
Vols : le meilleur compromis prix et horaires compatibles avec le planning de tournage (arriver la veille, repartir le
lendemain). Hébergement : proche des lieux de tournage, au prix habituel d'Ulyces (${budgetHabituel || 'inconnu'} € la nuit en moyenne).
Partenariats : prépare les mails de demande (hôtels, compagnie aérienne, office de tourisme, activités) qui proposent de la
visibilité auprès des 18-34 d'Ulyces en échange de nuits, billets ou activités offerts. Les mails partent de la
directrice de production, qui les relit et les envoie elle-même.
Équipe : ${json(equipe)}
Brief : ${borne(prod.brief?.resume || prod.brief?.texte, 4000)}`;
}

// 12. Bilan de prod
export function consigneBilan({ prod }) {
  return `Rédige le bilan de la prod « ${prod.titre} » (${prod.client}) pour la direction et la comptabilité : déroulé (dates
prévues et réelles), budget (prévu, réel, écarts poste par poste), équipe, ce qui a bien marché, ce qui a coincé, et les
apprentissages à réutiliser (prestataires, lieux, délais).
${json({ dates: prod.dates, planning: prod.planning, budget: prod.budget, equipe: prod.equipe, sollicitations: prod.sollicitations, logistique: prod.logistique, modules: (prod.modules || []).map(({ nom, type, delais }) => ({ nom, type, delais })) })}`;
}

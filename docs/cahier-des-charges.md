# Plateau : cahier des charges (brainstorm production)

Tiré du brainstorm audio de Nicolas et Luna (3 parties) et des notes de Nicolas. Les digressions sont écartées ; seul ce
qui parle de la production est gardé. Chaque besoin renvoie à ce que fait Plateau.

## 1. Arrivée d'une prod

| Besoin | Dans Plateau |
|---|---|
| Quand un devis est signé, le hub prod le voit et lance une nouvelle prod | Tâche `devis` (toutes les 10 min) : lit les devis signés relevés par le Hub (`export/donnees/devis.json`), ouvre la prod, rapproche la reco (`recos_demandes.json`) |
| Il prend la reco, le devis, les mails, les Fathom et rédige un brief pour Luna, sur les seuls contenus retenus par le client | Lia lit le PDF du devis et la reco (Drive), les échanges Gmail avec le client et les rendez-vous Fathom ; consigne : ne garder que ce que le client a choisi, l'échange le plus récent gagne |
| Le brief reste en validation jusqu'à la relecture de Nicolas | Statut « en validation » ; la direction relit, corrige (texte, contenus, date de rendu, points obligés) et valide |
| Luna voit les briefs en validation sans y accéder, mais voit la date de rendu et la date idéale de début | Brief verrouillé côté serveur pour la production ; dates calculées par le rétroplanning |
| Luna a un bouton pour relancer Nicolas quand le brief n'est pas validé | « Relancer la direction » : notification + alerte mail au propriétaire (une relance toutes les 4 h au plus) |
| Incarnants cités : alternatives avec fourchette de prix fondée sur les abonnés Instagram et les prix déjà payés | Section « Incarnants et alternatives » du brief |

## 2. Lancement : modules de production

| Besoin | Dans Plateau |
|---|---|
| Un onglet par contenu à produire, déjà prêt quand le type est connu (micro-trottoir…) : tournage, matériel, équipe | Un module par contenu, pré-rempli par le modèle de son type (5 modèles de départ) |
| Type nouveau : le remplir de zéro, le nommer, « enregistrer le template » | « Faire remplir par Lia », puis « Enregistrer comme modèle » ; page Modèles |
| Nombre de personnes idéal modifiable, personnes ressources (écriture…) | Rôles et nombres modifiables ; menus déroulants triés par compétence et lieu ; Lia propose la personne idéale (ex. le cadreur déjà utilisé sur ce type de tournage) |
| Le matériel qu'on a, celui qu'on n'a pas, mail de location du manquant | Rapprochement avec l'inventaire (page Matériel), correction à la main, sollicitation « Location » avec mail au loueur choisi |
| Luna valide le module, le brief part pour tout le monde | « Valider le module » → équipe, sollicitations, rétroplanning ; « Préparer le brief de lancement pour toute l'équipe » |
| Réunion pré-prod (Luna, Nicolas, écriture) oui ou non ; kickoff obligatoire avec tous les gens du tournage | Onglet Chemin de fer → Réunions, invitations préparées |
| Rétroplanning proposé dans le module de lancement, modifiable | Calcul à rebours depuis le rendu (jours ouvrés, fériés) ; chaque jalon modifiable, jamais écrasé par un recalcul |
| Voyage : vol idéal (prix et dates), logement au prix habituel, demandes pour se faire offrir le maximum (hôtels, compagnies) | « Préparer vols, hôtels et demandes de partenariat (Lia) » : propositions sourcées + mails de partenariat préparés |

## 3. Équipe et sollicitations

| Besoin | Dans Plateau |
|---|---|
| Mails prêts à partir avec proposition, dates, prix | Mail de sollicitation préparé par personne |
| Savoir où on en est : OK, sans réponse depuis 3 jours, refus, demande plus | Statuts de sollicitation, « sans réponse depuis N j », « à relancer » après 3 jours ouvrés, alertes dans « À faire » |
| Annuaire par lieu, par compétence, par prix ; partout dans le monde (créateurs locaux comme fixeurs ou incarnants) | Page Annuaire, filtres, indisponibilités, « Chercher sur internet » (Lia, résultats sourcés) |
| Prestataires : 3 à 5 équivalents d'un loueur parisien à New York, São Paulo… | « Équivalents ailleurs » sur chaque prestataire |

## 4. Écriture

| Besoin | Dans Plateau |
|---|---|
| L'écriture reçoit un brief étendu avec propositions d'activités, lieux, etc., sourcées, et peut en demander plus | Brief étendu, repérages par catégorie (lieux, activités, restaurants, sites, insolite, communautés, personnalités du coin, questions), « Demander des repérages à Lia » |
| Micro-trottoirs : lieux selon le sujet et heures de passage pertinentes | Consigne dédiée des repérages « lieux » |
| Analyse du script (attribution, points obligés, marque trop tard, longueur, passages à risque), non bloquante, visible aussi par Luna | Contrôles en code + relecture de Lia au dépôt |
| Lia écrit en aveugle, avant l'écriture, sans jamais voir son script ; l'écriture ne voit jamais celui de Lia | Règle dure, vérifiée par les tests |
| Choisir l'un, l'autre ou un mélange ; surligner des passages de l'autre version et les ajouter au final (en jaune) | Composition du script final |
| Validation par Luna, puis par Nicolas ou Arthur, sur la plateforme et par mail | Validations en deux temps ; alerte mail au propriétaire |

## 5. Logistique et tournage

| Besoin | Dans Plateau |
|---|---|
| Transport et hôtel : demandes possibles tout de suite ; activités : attendre l'écriture, avec un avertissement si on n'attend pas | Avertissement à confirmer tant que l'écriture n'est pas validée |
| Billets et hôtels : horaires, numéro de réservation dans le module | Onglet Logistique → Réservations |
| Brief de tournage et précap des risques : météo, ministère des Affaires étrangères, arnaques, distances réelles, consignes (pas d'alcool en boîte de nuit) | « Préparer le brief de tournage (Lia) », mail à l'équipe préparé |

## 6. Post-prod

| Besoin | Dans Plateau |
|---|---|
| Transcripts des rushes, traduction, dérushage organisé | Champ transcripts (Frame.io à brancher, voir « Ce qui reste ») |
| Découpage de Lia en aveugle, découpage de l'écriture, même système de choix et de surlignage | Onglet Post-prod |
| Envoyer à Thibault le lien Frame.io et le découpage validé | Mail préparé à la validation du découpage par la direction |
| Proposer l'étalonneur | Champ étalonneur, Fred dans l'annuaire de départ |
| « V1 consolidée » : Luna valide la V1, la direction la reçoit | Bouton V1 consolidée → alerte ; validation de la V1 par la direction |

## 7. Budget, clientèle, bilan

| Besoin | Dans Plateau |
|---|---|
| Coûts détaillés de la prod et budget disponible | Onglet Budget (disponible, prévu, réel, offert) |
| Validation du budget prévisionnel par la compta et Caro | Demande préparée par mail + validation en un clic |
| Trois mails de direction clientèle (prêt pour le tournage, tournage terminé, V1), rappel automatique, premier jet varié par Lia à partir des faits bruts | Onglet Clientèle |
| Fathom ajouté au projet → modifications proposées, mises en exergue, validées ou non | Onglet Fathom |
| Bilan de prod final (financier) à la compta, Caro, Nicolas, Arthur | Onglet Bilan, mail préparé |

## 8. Big picture

| Besoin | Dans Plateau |
|---|---|
| Calendrier de prod global, cohérent (un tel n'est pas disponible à tel moment) | Page Calendrier, conflits (double réservation, indisponibilité) |
| Annuaire, les prods, analytics | Pages dédiées |
| Voir ce qui a le mieux marché (coûts, résultats des vidéos) pour favoriser des écritures | Analytics : coûts par type, écriture retenue, résultats lus dans le Hub |

## Ce qui reste (v2)

- Frame.io : lecture des rushes et transcripts automatiques (clé `FRAME_TOKEN` déjà prévue dans le back-office).
- Entraîner Lia sur les scripts, découpages et transcripts validés : aujourd'hui elle reçoit 3 scripts validés comme
  exemples de ton.
- Envoi en un clic (« elle appuie sur un bouton et tous les mails sont partis ») : Plateau dépose les brouillons ; l'envoi
  direct demande une décision de Nicolas (règle du Hub : aucun envoi par l'IA).
- Chat par projet : écarté pendant le brainstorm (« on ne va pas rajouter une plateforme pour se parler »).

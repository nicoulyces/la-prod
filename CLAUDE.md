# Plateau : instructions pour Claude

Plateau est le hub production d'Ulyces, frère du Hub brand content (`Ulyces-IT/brand-content-ulyces`), dont il reprend
la stack, la charte et les règles. Le cahier des charges est dans `docs/cahier-des-charges.md`.

## 1. Règles dures (testées dans `test/regles.test.mjs`)

1. **Aucun envoi de mail par Plateau ni par l'IA.** Plateau prépare les mails (fiches `envois`) ; la personne crée le
   brouillon dans SA boîte Gmail et l'envoie elle-même. Seule exception : l'alerte au propriétaire (`PROPRIETAIRE`),
   envoyée depuis sa boîte vers sa boîte (`alerterProprietaire`, `serveur/google.mjs`). Aucune autre fonction d'envoi.
2. **Brief verrouillé** : tant que la direction n'a pas validé le brief, les autres rôles voient la prod, la date de rendu
   et la date idéale de début, jamais le contenu du brief (`acces.vuePour`).
3. **Lia écrit en aveugle** : son script et son découpage se rédigent avant le dépôt de l'écriture, et leurs consignes ne
   reçoivent jamais le texte de l'écriture. L'écriture (et tout rôle hors direction et production) ne reçoit jamais les
   versions de Lia.
4. **L'IA ne fait que proposer** : tout passe par une validation humaine (brief, modules, script, découpage, V1, budget,
   modifications Fathom).
5. Jamais « à vérifier », « à confirmer », « à compléter » : l'IA tranche avec ses sources ou écrit « inconnu »
   (`ia.contientReport`) ; un repérage, un prestataire ou un prix vient avec sa source.

## 2. Travail sur le dépôt

- Toute modification passe par une branche et une pull request, CI verte (`npm run ci`).
- Aucune dépendance npm (`outils/verifier.mjs` le refuse). L'API Claude est appelée en HTTP direct (`serveur/ia.mjs`).
- Un secret ne passe jamais par la conversation : les clés se saisissent dans le Back-office de Plateau, les identifiants
  Google dans le `.env` du serveur, tapés par la personne.
- Les mêmes règles de cloisonnement que les autres projets Claude d'Ulyces s'appliquent (pas de sous-agent, de tâche
  planifiée ni de tâche en arrière-plan sans l'accord explicite de Nicolas).

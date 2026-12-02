# La Prod : le hub production d'Ulyces

Du devis signé au bilan de prod. La Prod voit chaque devis signé (relevé par le Hub brand content), ouvre la prod, fait
rédiger le brief par Lia (l'IA de prod) à partir du devis, de la reco, des mails et des rendez-vous Fathom, et conduit
la prod de A à Z : modules de production, équipe et sollicitations, rétroplanning et chemin de fer, écriture (avec le
script de Lia écrit en aveugle), logistique, précap des risques, post-prod, budget, mails client, bilan.

Servi sur https://production.carapacebleue.net, réservé aux adresses @ulyces.co (connexion Google). Même stack que le
Hub : serveur Node 24 **sans aucune dépendance npm**, base SQLite, pages statiques, Docker Compose sur le serveur Netcup.

- Cahier des charges issu du brainstorm : [docs/cahier-des-charges.md](docs/cahier-des-charges.md)
- Règles du projet (pour Claude et pour l'équipe) : [CLAUDE.md](CLAUDE.md)

## Arborescence

| Dossier | Contenu |
| --- | --- |
| `serveur/` | `server.mjs` (pages et API), `prods.mjs` (toutes les actions d'une prod), `acces.mjs` (rôles, règles dures), `flux.mjs` (étapes, à faire), `planning.mjs` (rétroplanning, calendrier), `ecriture.mjs` (versions et script final), `ia.mjs` + `consignes.mjs` (Lia), `google.mjs`, `fathom.mjs`, `hub.mjs`, `mails.mjs`, `taches.mjs` |
| `site/` | Interface : `js/app.js` (routeur), `js/vues/*.js` (une page par fichier), `style.css` (charte du Hub) |
| `data/` | Annuaire de départ (écrit une fois en base au premier démarrage) |
| `deploiement/` | Docker Compose (app + oauth2-proxy), `.env` d'exemple |
| `test/` | Tests `node:test` : règles dures et parcours complet d'une prod avec une fausse API Claude |

## Travailler sur le code

```bash
npm run ci      # vérifications + tests
npm run demo    # démo locale sur http://localhost:8080 : fausse IA, trois prods à des étapes différentes
```

Voir la démo avec un autre rôle : `EMAIL_DEV=luna.demo@ulyces.co npm run demo` (production), `servan.demo@ulyces.co`
(écriture), `caro.demo@ulyces.co` (comptabilité), `eva.demo@ulyces.co` (clientèle).

## Mise en ligne (Inès)

1. DNS : `production.carapacebleue.net` vers le serveur Netcup.
2. `git clone` du dépôt dans `/opt/la-prod-ulyces/depot`, `mkdir -p /opt/la-prod-ulyces/base && chown 10102:10102 /opt/la-prod-ulyces/base`.
3. `cp deploiement/env.exemple deploiement/.env` et remplir (identifiants Google, `COOKIE_SECRET`, `PROPRIETAIRE`).
   Ajouter au client OAuth Google les adresses de retour de La Prod (voir `env.exemple`).
4. Publication HTTPS : même mécanisme que le Hub (labels Traefik du `docker-compose.yml`, ou un bloc `production` dans le
   Caddy qui publie déjà le Hub, vers `connexion:4180`).
5. `cd deploiement && docker compose up -d`.
6. Dans La Prod, Back-office : enregistrer la clé API Claude et la clé Fathom, donner un rôle à chaque personne ; le
   propriétaire branche sa boîte Google (lecture Drive et Gmail, brouillons, alertes à lui-même).

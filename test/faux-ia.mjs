// Fausse API Claude pour les tests et la démo locale : répond au schéma demandé avec des données plausibles, et note
// chaque consigne reçue (pour vérifier ce que Lia a vu). Utilisable comme transport (remplacerTransport) ou comme
// serveur HTTP (IA_URL=http://127.0.0.1:<port>).
import http from 'node:http';

export const recues = [];

function reponse(schema, consigne) {
  const p = schema?.properties || {};
  if (p.contenus && p.texte) return {
    titre: 'Violent Night 2', client: 'Universal Pictures', agence: '', resume: 'Deux contenus pour la sortie de Violent Night 2 en salles : un micro-trottoir drôle sur les pires cadeaux de Noël et un vlog à Tokyo sur Noël au Japon.',
    objectifs: ['Faire connaître la sortie du film aux 18-34', '2 M de vues garanties'], cible: '18-34, amateurs de comédie d’action', messages_cles: ['En salles le 4 décembre'],
    points_obliges: ['Citer « Violent Night 2, au cinéma le 4 décembre »', 'Montrer l’affiche du film', 'Pas de spoiler de la fin'], contraintes: ['Pas de violence explicite à l’image'],
    contenus: [
      { titre: 'Micro-trottoir « Le pire cadeau de Noël »', type: 'micro-trottoir', description: 'Questions aux passants sur leurs pires cadeaux, chute sur le film.', duree_secondes: 75, plateformes: ['TikTok', 'Instagram'], lieux: ['Paris'], voyage: false, incarnants: ['François'] },
      { titre: 'Vlog « Noël à Tokyo »', type: 'vlog', description: 'Noël au Japon : KFC, illuminations, love hotels décorés, avec un incarnant.', duree_secondes: 180, plateformes: ['YouTube', 'Instagram'], lieux: ['Tokyo'], voyage: true, incarnants: ['Adam'] },
    ],
    incarnants: [{ nom: 'François', cite_dans: 'reco', alternatives: [{ nom: 'Créateur A', compte: '@createur_a', abonnes: 250000, fourchette_prix: '3 000 – 5 000 €', pourquoi: 'humour de rue' }] }],
    dates: { rendu: '2027-01-29', rendu_source: 'mail du client du 20/11', tournage_souhaite: null, autres: [] },
    budget_production: 9000, kpi: '2 000 000 vues', contact_client: { nom: 'Julie Martin', email: 'julie.martin@exemple.test', role: 'Chef de produit' },
    texte: '## Contexte\nSortie de Violent Night 2 le 4 décembre.\n\n## Contenus retenus\n- Micro-trottoir « Le pire cadeau de Noël » (75 s)\n- Vlog « Noël à Tokyo » (3 min)\n\n## Points obligés\n- Citer la date de sortie\n- Montrer l’affiche\n\n## Dates\nRendu le 29 janvier.',
  };
  if (p.equipe && p.delais) return { matos: [{ nom: 'Caméra principale', quantite: 1 }, { nom: 'Drone', quantite: 1 }], equipe: [{ role: 'Cadreur', nombre: 1, personne_ideale_id: 'antoine', pourquoi: 'déjà fait ce format' }], ressources: [{ role: 'Écriture', nombre: 1, personne_ideale_id: 'servan' }], delais: { ecriture: 5, preparation: 8, tournage: 3, derushage: 2, montage: 5, etalonnage: 2, retours: 4 }, reunion_preprod: true, voyage: true, reperages: ['activites', 'restaurants'], remarques: 'Prévoir les autorisations de drone au Japon.' };
  if (p.items && p.items.items?.properties?.quand) return { items: [
    { nom: 'Illuminations de Roppongi Hills', categorie: 'sites', description: 'Allée illuminée en décembre', pourquoi: 'Décor de Noël spectaculaire', adresse: 'Roppongi, Tokyo', quand: 'de 17 h à 23 h', contact: '', source_url: 'https://exemple.test/roppongi' },
    { nom: 'KFC de Shibuya', categorie: 'restaurants', description: 'File d’attente du repas de Noël', pourquoi: 'La tradition KFC à Noël au Japon', adresse: 'Shibuya', quand: '24 décembre au soir', contact: '', source_url: 'https://exemple.test/kfc' },
  ] };
  if (p.script) return { titre: 'Version Lia', duree_estimee_secondes: 80, script: 'On demande aux Parisiens leur pire cadeau de Noël.\n\nUn pull qui gratte, une plante morte, un abonnement à la salle…\n\nViolent Night 2, au cinéma le 4 décembre : là au moins, le Père Noël sait se défendre.', intentions: 'Chute sur le film' };
  if (p.remarques && p.resume && !p.propositions) return { resume: 'Bon rythme, la marque arrive un peu tard.', remarques: [{ type: 'attribution', gravite: 'attention', texte: 'La date de sortie n’est dite qu’à la fin', extrait: 'au cinéma le 4 décembre' }] };
  if (p.propositions) return { resume: 'Le client décale le rendu d’une semaine.', propositions: [{ champ: 'dates.rendu', libelle: 'Rendu décalé', avant: '2027-01-29', apres: '2027-02-05', raison: '« on peut vous laisser une semaine de plus »' }] };
  if (p.risques) return { texte: '## Brief de tournage\nTokyo, 3 jours.\n\n## Risques\n- Météo : 5 °C, prévoir des batteries de rechange (le froid les vide)\n- Drone interdit dans les 23 arrondissements sans autorisation', risques: [{ type: 'drone', texte: 'Autorisation obligatoire', source_url: 'https://exemple.test/drone' }] };
  if (p.objet && p.corps) return { objet: 'Violent Night 2 : on est prêts !', corps: 'Bonjour Julie,\n\nTout est prêt pour le tournage : on a trouvé une boutique qui vend des pulls de Noël lumineux.\n\nÀ très vite,' };
  if (p.decoupage) return { decoupage: 'Séquence 1 — rush A001, 00:12 → 00:25 : accroche « pire cadeau »\n\nSéquence 2 — rush A004 : le pull qui gratte\n\nSéquence 3 — chute sur le film' };
  if (p.vols) return { vols: [{ trajet: 'Paris → Tokyo', date: '2027-01-10', compagnie: 'Compagnie X', horaires: '11 h 05 → 07 h 10', prix_indicatif: '780 €', source_url: 'https://exemple.test/vol', pourquoi: 'arrivée le matin' }], hebergements: [{ nom: 'Hôtel Y', quartier: 'Shibuya', prix_nuit: '140 €', pourquoi: 'à 5 min des lieux', source_url: 'https://exemple.test/hotel', contact: 'contact@hotel-y.exemple.test' }], partenariats: [{ cible: 'Hôtel Y', type: 'hotel', contact: 'contact@hotel-y.exemple.test', objet: 'Partenariat Ulyces x Hôtel Y', corps: 'Bonjour,\n\nNous tournons à Tokyo…' }] };
  if (p.apprentissages) return { texte: '## Déroulé\nRendu à l’heure.\n\n## Budget\nDans le budget.', apprentissages: ['Le fixeur de Shibuya est excellent'] };
  if (p.items) return { items: [{ nom: 'Loueur Z', type: 'prestataire', competences: ['location caméra'], ville: 'Tokyo', pays: 'Japon', prix: '200 €/jour', contact: 'loc@z.exemple.test', site: 'https://exemple.test/z', compte: '', abonnes: null, pourquoi: 'équivalent de notre loueur parisien', source_url: 'https://exemple.test/z' }] };
  return {};
}

export function transport(_url, _entetes, corps) {
  const consigne = typeof corps.messages[0].content === 'string' ? corps.messages[0].content : corps.messages[0].content.map((b) => b.text || '').join('\n');
  recues.push(consigne);
  const r = reponse(corps.output_config?.format?.schema, consigne);
  return Promise.resolve({ statut: 200, entetes: {}, texte: JSON.stringify({ model: corps.model, stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 500 }, content: [{ type: 'text', text: JSON.stringify(r) }] }) });
}

export function serveur(port = 0) {
  return new Promise((ok) => {
    const s = http.createServer(async (req, res) => {
      const morceaux = [];
      for await (const c of req) morceaux.push(c);
      const r = await transport('', {}, JSON.parse(Buffer.concat(morceaux).toString()));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(r.texte);
    }).listen(port, '127.0.0.1', () => ok(s));
  });
}

if (process.argv[1] === import.meta.filename) serveur(Number(process.argv[2]) || 8099).then((s) => console.log('Fausse IA sur le port', s.address().port));

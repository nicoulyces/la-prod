// IA de La Prod (« Lia ») : API Messages d'Anthropic, appelée en HTTP direct (le serveur n'a aucune dépendance npm,
// comme le Hub). Chaque usage a sa consigne et un schéma JSON : la réponse est contrainte au schéma (structured outputs),
// donc lisible en code sans deviner.
//
// Règles (Hub, reprises ici) :
//   - jamais « à vérifier », « à confirmer »… : l'IA tranche avec ses sources ou écrit « inconnu » ;
//   - jamais rien d'inventé (nom, prix, date, adresse) : un repérage, un prestataire ou un prix vient avec sa source ;
//   - l'IA ne fait que proposer : tout passe par une validation humaine dans La Prod, et elle n'envoie aucun mail.
import https from 'node:https';
import http from 'node:http';

export class ErreurIA extends Error {}

export const MODELE = process.env.IA_MODELE || 'claude-opus-5-5';
const VERSION_API = '2026-10-21';
const PRIX = { 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5], 'claude-fable-5-2': [8, 40] };

export const REGLE_TRANCHER = 'RÈGLE ABSOLUE : n’écris jamais « à vérifier », « à confirmer », « à contrôler », « à identifier », « à classer », ' +
  '« à compléter » ni « non vérifié ». Tranche avec tes sources. Si aucune source ne permet de savoir, écris « inconnu » ou laisse le champ ' +
  'vide : n’invente jamais un nom, un chiffre, un prix, une date, une adresse ni un lien.';
const REPORT_INTERDIT = /(?:^|[^\p{L}])(?:(?:à|a)\s+(?:v[ée]rifier|confirmer|contr[ôo]ler|identifier|classer|compl[ée]ter)|non\s+v[ée]rifi[ée]e?s?)(?![\p{L}])/iu;
export const contientReport = (v) => REPORT_INTERDIT.test(typeof v === 'string' ? v : JSON.stringify(v ?? ''));

export const MAISON = `Tu es Lia, l’IA de production d’Ulyces, média digital français qui touche les 18-34 ans (Instagram, TikTok, YouTube).
Ulyces produit pour des marques des contenus originaux (micro-trottoirs, vlogs et reportages en déplacement, formats écrits
joués par des incarnants, interviews, captions à partir des images de la marque). L’équipe : la direction (Nicolas, Arthur),
la directrice de production (Luna), l’écriture, la post-production (montage, étalonnage), la direction clientèle et la
comptabilité. Tu écris en français, de façon directe et concrète, sans formules creuses. ${REGLE_TRANCHER}`;

// Transport HTTP sans délai d'attente des en-têtes (une réponse longue de l'IA peut dépasser 5 minutes)
function poster(url, entetes, corps, { delaiMs = 15 * 60 * 1000 } = {}) {
  return new Promise((ok, ko) => {
    const u = new URL(url);
    const donnees = Buffer.from(JSON.stringify(corps));
    const req = (u.protocol === 'http:' ? http : https).request({ hostname: u.hostname, port: u.port || (u.protocol === 'http:' ? 80 : 443), path: u.pathname, method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': donnees.length, ...entetes } }, (res) => {
      const morceaux = [];
      res.on('data', (c) => morceaux.push(c));
      res.on('end', () => ok({ statut: res.statusCode, entetes: res.headers, texte: Buffer.concat(morceaux).toString('utf8') }));
    });
    req.setTimeout(delaiMs, () => req.destroy(new ErreurIA('IA : pas de réponse après ' + Math.round(delaiMs / 60000) + ' min')));
    req.on('error', ko);
    req.end(donnees);
  });
}

let transport = poster;
// Pour les tests : remplacer l'appel réseau
export const remplacerTransport = (f) => { transport = f || poster; };

async function appeler(cle, corps) {
  const entetes = { 'x-api-key': cle, 'anthropic-version': VERSION_API, 'anthropic-beta': 'server-side-fallback-2026-07-01' };
  for (let essai = 1; ; essai++) {
    const r = await transport((process.env.IA_URL || 'https://api.anthropic.com') + '/v1/messages', entetes, corps);
    if ((r.statut === 429 || r.statut >= 500) && essai < 4) {
      await new Promise((ok) => setTimeout(ok, (Number(r.entetes?.['retry-after']) || 5 * essai) * 1000));
      continue;
    }
    let j;
    try { j = JSON.parse(r.texte); } catch { throw new ErreurIA(`IA ${r.statut} : réponse illisible`); }
    if (r.statut >= 400) throw new ErreurIA(`IA ${r.statut} : ${j.error?.message || 'erreur'}`.split(cle).join('…'));
    return j;
  }
}

// Un appel : consigne + schéma → objet JSON conforme. `rechercheWeb` : l'IA peut chercher sur le web (repérages,
// prestataires, précap des risques). Renvoie { resultat, cout, sources }.
// `pdfs` : documents PDF joints (devis, reco exportée), [{ titre, base64 }]
export async function demander(cle, { systeme = MAISON, consigne, schema, pdfs = [], rechercheWeb = false, recherchesMax = 8, effort = 'high', maxJetons = 32000 }) {
  if (!cle) throw new ErreurIA('Clé API Claude absente : à enregistrer dans Back-office → Connexions');
  const outils = rechercheWeb ? [{ type: 'web_search_20260209', name: 'web_search', max_uses: recherchesMax }] : [];
  const contenu = pdfs.length
    ? [...pdfs.map((p) => ({ type: 'document', title: p.titre || 'document', source: { type: 'base64', media_type: 'application/pdf', data: p.base64 } })), { type: 'text', text: consigne }]
    : consigne;
  const messages = [{ role: 'user', content: contenu }];
  let cout = 0;
  const sources = [];
  for (let tour = 0; tour < 6; tour++) {
    const corps = {
      model: MODELE, max_tokens: maxJetons, fallbacks: 'default',
      system: [{ type: 'text', text: systeme, cache_control: { type: 'ephemeral' } }],
      messages,
      output_config: { effort, format: { type: 'json_schema', schema } },
      ...(outils.length ? { tools: outils } : {}),
    };
    const r = await appeler(cle, corps);
    const [pe, ps] = PRIX[r.model] || PRIX[MODELE] || [5, 25];
    cout += ((r.usage?.input_tokens || 0) + (r.usage?.cache_creation_input_tokens || 0) * 1.25 + (r.usage?.cache_read_input_tokens || 0) * 0.1) * pe / 1e6 + (r.usage?.output_tokens || 0) * ps / 1e6;
    for (const b of r.content || []) {
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const s of b.content) if (s.url) sources.push({ titre: s.title || '', url: s.url });
    }
    if (r.stop_reason === 'refusal') throw new ErreurIA('Lia a refusé la demande (' + (r.stop_details?.category || 'sans motif') + ')');
    if (r.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: r.content }); continue; }
    if (r.stop_reason === 'max_tokens') throw new ErreurIA('Réponse de Lia coupée (trop longue)');
    const texte = (r.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    let resultat;
    try { resultat = JSON.parse(texte); } catch {
      const m = texte.match(/\{[\s\S]*\}$/);
      try { resultat = JSON.parse(m ? m[0] : ''); } catch { throw new ErreurIA('Réponse de Lia illisible'); }
    }
    if (contientReport(resultat) && tour < 5) {
      messages.push({ role: 'assistant', content: r.content }, { role: 'user', content: 'Refusé : ta réponse contient « à vérifier », « à confirmer » ou un équivalent. Tranche avec tes sources ou écris « inconnu », puis renvoie la réponse complète.' });
      continue;
    }
    return { resultat, cout: Math.round(cout * 10000) / 10000, sources: dedoublonner(sources) };
  }
  throw new ErreurIA('Lia n’a pas abouti');
}
const dedoublonner = (l) => [...new Map(l.map((s) => [s.url, s])).values()].slice(0, 40);

// ---------- Schémas ----------
// Structured outputs : objets fermés, tous les champs requis (une valeur inconnue est une chaîne vide ou null)
const S = (proprietes, requis = Object.keys(proprietes)) => ({ type: 'object', additionalProperties: false, properties: proprietes, required: requis });
const txt = { type: 'string' };
const nb = { type: ['number', 'null'] };
const liste = (items) => ({ type: 'array', items });
const dateOuNull = { type: ['string', 'null'], description: 'AAAA-MM-JJ ou null si inconnue' };
const SOURCE = S({ titre: txt, url: txt });

export const SCHEMAS = {
  brief: S({
    titre: txt, client: txt, agence: txt,
    resume: { type: 'string', description: 'Le projet en 3 à 5 phrases' },
    objectifs: liste(txt), cible: txt, messages_cles: liste(txt),
    points_obliges: { ...liste(txt), description: 'Éléments que le client exige : attribution, produit, film, mentions, interdits' },
    contraintes: liste(txt),
    contenus: liste(S({ titre: txt, type: { type: 'string', description: 'micro-trottoir, vlog, tournage, interview, caption ou nouveau type' }, description: txt,
      duree_secondes: nb, plateformes: liste(txt), lieux: liste(txt), voyage: { type: 'boolean' }, incarnants: liste(txt) })),
    incarnants: liste(S({ nom: txt, cite_dans: txt, alternatives: liste(S({ nom: txt, compte: txt, abonnes: nb, fourchette_prix: txt, pourquoi: txt })) })),
    dates: S({ rendu: dateOuNull, rendu_source: txt, tournage_souhaite: dateOuNull, autres: liste(txt) }),
    budget_production: { ...nb, description: 'Budget de production en euros HT si le devis ou les échanges le disent, sinon null' },
    kpi: txt,
    contact_client: S({ nom: txt, email: txt, role: txt }),
    texte: { type: 'string', description: 'Le brief complet pour la directrice de production, en Markdown (titres ##)' },
  }),
  module: S({
    matos: liste(S({ nom: txt, quantite: { type: 'number' } })),
    equipe: liste(S({ role: txt, nombre: { type: 'number' }, personne_ideale_id: txt, pourquoi: txt })),
    ressources: liste(S({ role: txt, nombre: { type: 'number' }, personne_ideale_id: txt })),
    delais: S({ ecriture: { type: 'number' }, preparation: { type: 'number' }, tournage: { type: 'number' }, derushage: { type: 'number' }, montage: { type: 'number' }, etalonnage: { type: 'number' }, retours: { type: 'number' } }),
    reunion_preprod: { type: 'boolean' }, voyage: { type: 'boolean' },
    reperages: liste(txt),
    remarques: txt,
  }),
  reperages: S({ items: liste(S({ nom: txt, categorie: txt, description: txt, pourquoi: { type: 'string', description: 'Lien avec le brief' },
    adresse: txt, quand: { type: 'string', description: 'Jours et heures pertinents (heures de passage, ouverture)' }, contact: txt, source_url: txt })) }),
  script: S({ titre: txt, duree_estimee_secondes: { type: 'number' }, script: { type: 'string', description: 'Le script complet, paragraphes séparés par une ligne vide' }, intentions: txt }),
  analyse: S({ resume: txt, remarques: liste(S({ type: { type: 'string', enum: ['attribution', 'obligatoire', 'longueur', 'marque', 'risque', 'ton', 'autre'] }, gravite: { type: 'string', enum: ['info', 'attention', 'important'] }, texte: txt, extrait: txt })) }),
  fathom: S({ resume: txt, propositions: liste(S({ champ: { type: 'string', enum: ['dates.rendu', 'dates.tournage_souhaite', 'contenus', 'points_obliges', 'contraintes', 'planning', 'budget', 'equipe', 'autre'] }, libelle: txt, avant: txt, apres: txt, raison: { type: 'string', description: 'Citation ou paraphrase du rendez-vous' } })) }),
  precap: S({ texte: { type: 'string', description: 'Brief de tournage et précap des risques, en Markdown' }, risques: liste(S({ type: txt, texte: txt, source_url: txt })) }),
  mail: S({ objet: txt, corps: { type: 'string', description: 'Corps du mail en texte brut, sans signature' } }),
  decoupage: S({ decoupage: { type: 'string', description: 'Découpage séquence par séquence : timecodes ou rushes, contenu, intention, durée' } }),
  annuaire: S({ items: liste(S({ nom: txt, type: { type: 'string', enum: ['personne', 'prestataire'] }, competences: liste(txt), ville: txt, pays: txt,
    prix: txt, contact: txt, site: txt, compte: txt, abonnes: nb, pourquoi: txt, source_url: txt })) }),
  voyage: S({ vols: liste(S({ trajet: txt, date: txt, compagnie: txt, horaires: txt, prix_indicatif: txt, source_url: txt, pourquoi: txt })),
    hebergements: liste(S({ nom: txt, quartier: txt, prix_nuit: txt, pourquoi: txt, source_url: txt, contact: txt })),
    partenariats: liste(S({ cible: txt, type: { type: 'string', enum: ['hotel', 'compagnie', 'activite', 'office-tourisme', 'autre'] }, contact: txt, objet: txt, corps: txt })) }),
  bilan: S({ texte: { type: 'string', description: 'Bilan de prod en Markdown : déroulé, ce qui a marché, ce qui a coincé, chiffres' }, apprentissages: liste(txt) }),
};

// Texte JSON compact d'un objet pour une consigne (retire ce qui ne sert pas à l'IA)
export const json = (o) => JSON.stringify(o, (k, v) => (k.startsWith('_') ? undefined : v), 1);

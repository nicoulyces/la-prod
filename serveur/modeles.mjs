// Modèles de modules de production (« templates ») : pour chaque type de contenu déjà connu, ce qu'il faut en tournage,
// en matériel, en équipe et en délais. Quand le brief arrive, chaque contenu retenu par le client ouvre un module
// pré-rempli avec le modèle de son type ; un type nouveau ouvre un module vide que La Prod remplit comme il peut, et la
// production l'enregistre comme nouveau modèle (Modèles, ou « Enregistrer comme modèle » dans le module).
// Ces modèles de départ sont écrits dans la base au premier démarrage ; ensuite, c'est la base qui fait foi.

// Délais en jours ouvrés, du plus tôt au plus tard (rétroplanning, planning.mjs) :
//   ecriture : brief étendu → script validé ; preparation : script validé → tournage (réservations, kickoff, précap) ;
//   tournage : jours de tournage ; derushage, montage, etalonnage, retours : post-prod jusqu'au rendu.
export const MODELES_DEPART = [
  {
    id: 'micro-trottoir', nom: 'Micro-trottoir', type: 'micro-trottoir',
    description: 'Questions à des passants, dans des lieux choisis selon le public visé, aux heures de passage utiles.',
    matos: [
      { nom: 'Caméra (boîtier + objectif zoom)', quantite: 1 }, { nom: 'Micro main HF + capsule', quantite: 2 },
      { nom: 'Bonnette / dead cat', quantite: 2 }, { nom: 'Batteries caméra', quantite: 4 }, { nom: 'Cartes mémoire', quantite: 4 },
      { nom: 'Formulaires de droit à l’image', quantite: 40 },
    ],
    equipe: [{ role: 'Incarnant / intervieweur', nombre: 1 }, { role: 'Cadreur', nombre: 1 }, { role: 'Assistant (droits à l’image)', nombre: 1 }],
    ressources: [{ role: 'Écriture', nombre: 1 }],
    reunion_preprod: false,
    voyage: false,
    reperages: ['lieux', 'questions'],
    delais: { ecriture: 3, preparation: 3, tournage: 1, derushage: 1, montage: 3, etalonnage: 1, retours: 3 },
  },
  {
    id: 'vlog-voyage', nom: 'Vlog / reportage en déplacement', type: 'vlog',
    description: 'Tournage sur place (ville ou pays) avec incarnant : activités, rencontres, lieux, communautés, légendes du coin.',
    matos: [
      { nom: 'Caméra principale', quantite: 1 }, { nom: 'Caméra secondaire / action cam', quantite: 1 }, { nom: 'Stabilisateur', quantite: 1 },
      { nom: 'Micro HF (2 émetteurs)', quantite: 1 }, { nom: 'Drone (si autorisé sur place)', quantite: 1 }, { nom: 'Batteries', quantite: 6 },
      { nom: 'Cartes mémoire', quantite: 6 }, { nom: 'Disque de sauvegarde', quantite: 2 },
    ],
    equipe: [{ role: 'Incarnant', nombre: 1 }, { role: 'Cadreur', nombre: 1 }, { role: 'Fixeur local', nombre: 1 }],
    ressources: [{ role: 'Écriture', nombre: 1 }],
    reunion_preprod: true,
    voyage: true,
    reperages: ['activites', 'restaurants', 'sites', 'insolite', 'communautes', 'personnalites', 'questions'],
    delais: { ecriture: 5, preparation: 8, tournage: 3, derushage: 2, montage: 5, etalonnage: 2, retours: 4 },
  },
  {
    id: 'tournage-incarne', nom: 'Tournage incarné (format écrit)', type: 'tournage',
    description: 'Contenu écrit et joué par des incarnants, tourné en une ou deux journées, cadreur attitré.',
    matos: [
      { nom: 'Caméra cinéma', quantite: 1 }, { nom: 'Jeu d’optiques', quantite: 1 }, { nom: 'Kit lumière (3 points)', quantite: 1 },
      { nom: 'Perche + micro canon', quantite: 1 }, { nom: 'Micro HF', quantite: 2 }, { nom: 'Moniteur de retour', quantite: 1 },
      { nom: 'Batteries', quantite: 6 }, { nom: 'Cartes mémoire', quantite: 4 },
    ],
    equipe: [{ role: 'Incarnant', nombre: 2 }, { role: 'Cadreur', nombre: 1 }, { role: 'Preneur de son', nombre: 1 }, { role: 'Assistant de production', nombre: 1 }],
    ressources: [{ role: 'Écriture', nombre: 1 }],
    reunion_preprod: true,
    voyage: false,
    reperages: ['lieux'],
    delais: { ecriture: 5, preparation: 5, tournage: 1, derushage: 1, montage: 4, etalonnage: 1, retours: 3 },
  },
  {
    id: 'interview', nom: 'Interview / face caméra', type: 'interview',
    description: 'Entretien assis avec un invité ou un porte-parole de la marque.',
    matos: [
      { nom: 'Caméras (plan large + serré)', quantite: 2 }, { nom: 'Kit lumière', quantite: 1 }, { nom: 'Micro cravate HF', quantite: 2 },
      { nom: 'Enregistreur audio', quantite: 1 }, { nom: 'Cartes mémoire', quantite: 4 },
    ],
    equipe: [{ role: 'Intervieweur', nombre: 1 }, { role: 'Cadreur', nombre: 1 }, { role: 'Preneur de son', nombre: 1 }],
    ressources: [{ role: 'Écriture', nombre: 1 }],
    reunion_preprod: false,
    voyage: false,
    reperages: ['questions'],
    delais: { ecriture: 3, preparation: 3, tournage: 1, derushage: 1, montage: 3, etalonnage: 1, retours: 3 },
  },
  {
    id: 'caption', nom: 'Caption (vidéo de la marque, sans tournage)', type: 'caption',
    description: 'Montage et habillage à partir des images fournies par la marque (trailer, visuels).',
    matos: [],
    equipe: [{ role: 'Monteur', nombre: 1 }],
    ressources: [{ role: 'Écriture', nombre: 1 }],
    reunion_preprod: false,
    voyage: false,
    reperages: [],
    delais: { ecriture: 2, preparation: 0, tournage: 0, derushage: 0, montage: 2, etalonnage: 0, retours: 2 },
  },
];

export const REPERAGES = {
  lieux: 'Lieux de tournage',
  questions: 'Questions (micro-trottoir, interview)',
  activites: 'Activités',
  restaurants: 'Restaurants (étoilés, street food…)',
  sites: 'Sites à visiter',
  insolite: 'Trucs insolites',
  communautes: 'Communautés et traditions',
  personnalites: 'Personnalités et légendes du coin',
};

// Module de production ouvert pour un contenu à partir d'un modèle (copie : modifier le module ne touche pas le modèle)
export function moduleDepuisModele(contenu, modele) {
  const m = modele || { id: '', nom: contenu.type || 'Nouveau type', type: contenu.type || 'nouveau', matos: [], equipe: [], ressources: [], reunion_preprod: false, voyage: false, reperages: [], delais: { ecriture: 4, preparation: 4, tournage: 1, derushage: 1, montage: 4, etalonnage: 1, retours: 3 } };
  return {
    id: contenu.id,
    contenu_id: contenu.id,
    nom: contenu.titre,
    type: m.type,
    modele_id: m.id || null,
    nouveau_type: !modele,
    statut: 'brouillon',
    description: contenu.description || m.description || '',
    lieux: contenu.lieux || [],
    dates: { tournage_debut: null, tournage_fin: null },
    matos: m.matos.map((x) => ({ ...x, possede: null, location: null })),
    equipe: m.equipe.map((x) => ({ ...x, personnes: [] })),
    ressources: m.ressources.map((x) => ({ ...x, personnes: [] })),
    reunion_preprod: !!m.reunion_preprod,
    voyage: contenu.voyage ?? !!m.voyage,
    reperages: [...(m.reperages || [])],
    delais: { ...m.delais },
    duree_video: contenu.duree || null,
  };
}

// Modèle enregistré à partir d'un module (bouton « Enregistrer comme modèle »)
export function modeleDepuisModule(module, nom) {
  return {
    nom: nom || module.nom, type: module.type, description: module.description || '',
    matos: (module.matos || []).map(({ nom: n, quantite }) => ({ nom: n, quantite })),
    equipe: (module.equipe || []).map(({ role, nombre }) => ({ role, nombre })),
    ressources: (module.ressources || []).map(({ role, nombre }) => ({ role, nombre })),
    reunion_preprod: !!module.reunion_preprod, voyage: !!module.voyage, reperages: module.reperages || [], delais: module.delais || {},
  };
}

// Modèle le plus proche d'un type de contenu donné par le brief (« micro trottoir », « Vlog Japon »…)
export function modelePour(type, modeles) {
  const t = String(type || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!t) return null;
  const compact = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return modeles.find((m) => compact(m.type) === t || compact(m.nom) === t)
    || modeles.find((m) => t.includes(compact(m.type)) || compact(m.nom).includes(t) || t.includes(compact(m.nom)))
    || null;
}

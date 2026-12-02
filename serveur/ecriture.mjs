// Écriture et découpage : deux versions (l'écriture et Lia), comparées, puis un texte final.
//
// Règle dure : Lia écrit EN AVEUGLE. Son script (et son découpage) se rédige avant que celui de l'écriture soit déposé,
// et la consigne envoyée à l'IA ne contient jamais le texte de l'écriture (`consigneLia` n'en reçoit pas). L'écriture ne
// voit jamais la version de Lia (acces.mjs, `vuePour`).
//
// Le texte final se compose ainsi : on choisit une version principale (écriture, Lia, ou un mélange demandé à Lia une
// fois les deux versions déposées), puis on surligne des passages de l'autre version et on les ajoute au final. Les
// ajouts gardent leur origine (`source`), affichée en jaune.

export function scriptLiaPossible(bloc = {}) {
  if (bloc.script_lia) return { ok: false, raison: 'Lia a déjà rédigé son script' };
  if (bloc.script_ecriture) return { ok: false, raison: 'Le script de l’écriture est déjà déposé : celui de Lia ne serait plus en aveugle' };
  return { ok: true };
}
export function decoupageLiaPossible(bloc = {}) {
  if (bloc.decoupage_lia) return { ok: false, raison: 'Lia a déjà proposé son découpage' };
  if (bloc.decoupage_ecriture) return { ok: false, raison: 'Le découpage de l’écriture est déjà déposé : celui de Lia ne serait plus en aveugle' };
  return { ok: true };
}

// Paragraphes d'un texte (blocs séparés par une ligne vide)
export const paragraphes = (t) => String(t || '').replace(/\r/g, '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);

// Texte final de départ à partir de la version principale choisie
export function finalDepuis(principal, source) {
  return paragraphes(principal).map((texte) => ({ texte, source }));
}

// Ajoute un passage surligné de l'autre version, après le bloc `apres` (index ; -1 = au début ; absent = à la fin)
export function ajouterPassage(final = [], passage, source, apres) {
  const texte = String(passage || '').trim();
  if (!texte) throw new Error('Passage vide');
  if (final.some((b) => b.texte === texte)) return final;
  const bloc = { texte, source, ajout: true };
  const i = apres === undefined || apres === null ? final.length : Math.max(-1, Math.min(final.length - 1, Number(apres))) + 1;
  return [...final.slice(0, i), bloc, ...final.slice(i)];
}

export const texteFinal = (final = []) => final.map((b) => b.texte).join('\n\n');

// Passages de l'autre version absents du final (aide à « on ne sait jamais s'il a tout pris ») : paragraphes dont la
// plupart des mots significatifs n'apparaissent pas dans le final
export function passagesAbsents(autre, final = []) {
  const mots = (t) => new Set(String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]{4,}/g) || []);
  const dansFinal = mots(texteFinal(final));
  return paragraphes(autre).filter((p) => {
    const m = [...mots(p)];
    if (m.length < 4) return false;
    const presents = m.filter((x) => dansFinal.has(x)).length;
    return presents / m.length < 0.6;
  });
}

// Contrôles en code d'un script, avant l'analyse de l'IA (jamais bloquants) : durée estimée, arrivée de la marque,
// passages obligés, mots sensibles
const MOTS_PAR_SECONDE = 2.6; // débit parlé moyen en français
const SENSIBLES = [
  [/\b(alcool|biere|bière|vin|whisky|vodka|rhum|champagne|cocktail|ivre|bourré)\b/i, 'Alcool (loi Évin)'],
  [/\b(drogue|cannabis|joint|cocaïne|coke)\b/i, 'Drogue'],
  [/\b(gratuit|meilleur du monde|numéro 1|n°1|garanti)\b/i, 'Allégation commerciale à faire valider par la marque'],
  [/\b(concurrent|vs\.?|contrairement à)\b/i, 'Comparaison avec un concurrent'],
];
export function controlesScript(script, { marque = '', obligatoires = [], duree_cible = null } = {}) {
  const t = String(script || '');
  const mots = (t.match(/\S+/g) || []).length;
  const duree = Math.round(mots / MOTS_PAR_SECONDE);
  const remarques = [];
  if (duree_cible && duree > duree_cible * 1.2) remarques.push({ type: 'longueur', texte: `Environ ${duree} s pour ${duree_cible} s recommandées : à resserrer` });
  if (duree_cible && duree < duree_cible * 0.6) remarques.push({ type: 'longueur', texte: `Environ ${duree} s pour ${duree_cible} s recommandées : un peu court` });
  const norme = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const tn = norme(t);
  if (marque) {
    const i = tn.indexOf(norme(marque));
    if (i < 0) remarques.push({ type: 'attribution', texte: `La marque « ${marque} » n’est jamais citée` });
    else if (i / Math.max(tn.length, 1) > 0.35) remarques.push({ type: 'attribution', texte: `La marque arrive tard (à ${Math.round((100 * i) / tn.length)} % du script)` });
  }
  for (const o of obligatoires) {
    const cles = norme(o).match(/[a-z0-9]{4,}/g) || [];
    if (cles.length && !cles.some((c) => tn.includes(c))) remarques.push({ type: 'obligatoire', texte: `Passage obligé absent : ${o}` });
  }
  for (const [re, libelle] of SENSIBLES) {
    const m = t.match(re);
    if (m) remarques.push({ type: 'sensible', texte: `${libelle} (« ${m[0]} »)` });
  }
  return { mots, duree_estimee: duree, remarques };
}

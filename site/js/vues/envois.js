// Mails préparés : tout ce que Plateau a rédigé pour moi (sollicitations, relances, invitations, mails client…). Rien ne
// part tout seul : je relis, je crée le brouillon dans ma boîte, je l'envoie, je le marque envoyé.
import { h, api } from '../outils.js';
import { carteMail } from '../mail.js';

export default async function (vue) {
  let l = await api('/envois');
  let filtre = 'prepare';
  const zone = h('div.pile');
  const dessiner = () => {
    const x = l.filter((m) => filtre === 'tous' || m.statut === filtre).sort((a, b) => String(b.prepare_le).localeCompare(String(a.prepare_le)));
    zone.replaceChildren(...(x.length ? x.map((m) => carteMail(m, { surChange: async () => { l = await api('/envois'); dessiner(); } })) : [h('div.vide', {}, 'Aucun mail.')]));
  };
  const boutons = h('div.ligne', {}, [['prepare', 'À relire'], ['brouillon', 'Dans mes brouillons'], ['envoye', 'Envoyés'], ['tous', 'Tous']].map(([f, t]) => {
    const b = h('button.petit', { class: f === filtre ? 'principal' : '', onclick: () => { filtre = f; [...boutons.children].forEach((y) => y.classList.remove('principal')); b.classList.add('principal'); dessiner(); } }, t);
    return b;
  }));
  vue.replaceChildren(h('div.entete', {}, h('div', {}, h('h1', {}, 'Mails préparés'), h('p.doux', {}, 'Plateau prépare, vous relisez et vous envoyez depuis votre boîte. Aucun mail ne part tout seul.'))), boutons, h('div', { style: { marginTop: '12px' } }, zone));
  dessiner();
}

// Plateau : routeur des pages (#/…), menu selon le rôle, notifications.
import { h, api, toast, panneau, dateHeure } from './outils.js';

export const etat = { moi: null };

const PAGES = [
  { groupe: 'Big picture' },
  { id: '', titre: 'Vue d’ensemble', module: 'ensemble', roles: '*' },
  { id: 'prods', titre: 'Les prods', module: 'prods', roles: '*' },
  { id: 'calendrier', titre: 'Calendrier de prod', module: 'calendrier', roles: '*' },
  { id: 'annuaire', titre: 'Annuaire', module: 'annuaire', roles: ['direction', 'production'] },
  { id: 'materiel', titre: 'Matériel', module: 'materiel', roles: ['direction', 'production'] },
  { id: 'modeles', titre: 'Modèles de modules', module: 'modeles', roles: ['direction', 'production'] },
  { id: 'analytics', titre: 'Analytics', module: 'analytics', roles: ['direction', 'production', 'compta'] },
  { groupe: 'Moi' },
  { id: 'envois', titre: 'Mails préparés', module: 'envois', roles: '*' },
  { id: 'admin', titre: 'Back-office', module: 'admin', roles: ['direction'] },
];
const permise = (p) => p.roles === '*' || p.roles.includes(etat.moi?.role);

function menu() {
  const route = location.hash.replace(/^#\/?/, '').split('/')[0];
  document.getElementById('menu').replaceChildren(...PAGES.filter((p) => p.groupe || permise(p)).map((p) => p.groupe
    ? h('div.titre-groupe', {}, p.groupe)
    : h('a', { href: '#/' + p.id, class: (route === p.id || (route === 'prod' && p.id === 'prods')) ? 'actif' : '' }, p.titre)));
}

function moi() {
  const m = etat.moi;
  document.getElementById('moi').replaceChildren(
    h('b', {}, m.nom), m.roles[m.role]?.titre || 'Sans rôle', h('br'),
    m.google
      ? h('span', {}, '✓ Boîte Google branchée · ', h('a', { href: '#', onclick: async (e) => { e.preventDefault(); if (confirm('Débrancher votre boîte Google de Plateau ?')) { await api('/google/deconnecter', {}); location.reload(); } } }, 'débrancher'))
      : h('a', { href: '/api/google/connecter' }, 'Brancher ma boîte Google'),
  );
}

async function notifications() {
  try {
    const l = await api('/notifications');
    const n = l.filter((x) => !x.lue).length;
    document.getElementById('nb-notifs').textContent = n ? String(n) : '';
    return l;
  } catch { return []; }
}
document.getElementById('cloche').addEventListener('click', async () => {
  const l = await notifications();
  panneau(h('div', {}, h('h2', {}, 'Notifications'),
    l.length ? l.map((n) => h('div.carte', { style: { opacity: n.lue ? .6 : 1 } },
      h('div.ligne.entre', {}, h('b', {}, n.prod_titre || 'Plateau'), h('small', {}, dateHeure(n.le))),
      h('p', {}, n.texte), n.prod ? h('a', { href: `#/prod/${n.prod}/${n.onglet || ''}`, onclick: () => (document.getElementById('panneau').hidden = true) }, 'Ouvrir →') : null))
      : h('div.vide', {}, 'Rien de neuf.')));
  await api('/notifications', {});
  document.getElementById('nb-notifs').textContent = '';
});

// Thème : sombre par défaut comme le Hub, clair au choix (gardé dans ce navigateur)
try { if (localStorage.getItem('plateau-theme') === 'light') document.documentElement.dataset.theme = 'light'; } catch {}
document.getElementById('theme').addEventListener('click', () => {
  const clair = document.documentElement.dataset.theme !== 'light';
  if (clair) document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('plateau-theme', clair ? 'light' : 'dark'); } catch {}
});
document.getElementById('ouvrir-nav').addEventListener('click', () => document.getElementById('nav').classList.toggle('ouvert'));

export function fil(...morceaux) {
  document.getElementById('fil').replaceChildren(...morceaux.flatMap((m, i) => [i ? ' / ' : '', m]));
}

async function afficher() {
  document.getElementById('nav').classList.remove('ouvert');
  const [route, ...reste] = location.hash.replace(/^#\/?/, '').split('/');
  const vue = document.getElementById('vue');
  menu();
  if (!etat.moi.role) {
    vue.replaceChildren(h('div.verrou', {}, h('div.cadenas', {}, '🔒'), h('h2', {}, 'Accès en attente'), h('p.doux', {}, `Votre adresse (${etat.moi.email}) n’a pas encore de rôle sur Plateau. La direction vous l’attribue dans Back-office → Accès.`)));
    return;
  }
  const page = route === 'prod' ? { module: 'prod' } : PAGES.find((p) => !p.groupe && p.id === route && permise(p));
  if (!page) { location.hash = '#/'; return; }
  vue.classList.add('chargement');
  try {
    const m = await import(`./vues/${page.module}.js`);
    fil(page.titre || '');
    await m.default(vue, reste, etat);
  } catch (e) {
    vue.replaceChildren(h('div.vide', {}, e.message));
  } finally { vue.classList.remove('chargement'); }
}

async function demarrer() {
  try { etat.moi = await api('/moi'); } catch (e) {
    document.getElementById('vue').replaceChildren(h('div.vide', {}, e.message));
    return;
  }
  moi();
  if (new URLSearchParams(location.search).get('google') === 'ok') { toast('Boîte Google branchée.'); history.replaceState(null, '', '/' + location.hash); }
  window.addEventListener('hashchange', afficher);
  await afficher();
  notifications();
  setInterval(notifications, 60000);
}
demarrer();

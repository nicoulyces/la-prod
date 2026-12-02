// Back-office (direction) : rôles des personnes, clés API, état des connexions, journal.
import { h, api, action, toast, champ, dateHeure, pastille } from '../outils.js';

export default async function (vue, _, etat) {
  let d = await api('/admin');
  const dessiner = () => {
    const nouvelle = { email: '', nom: '', role: 'production' };
    const roles = Object.entries(d.roles);
    vue.replaceChildren(
      h('div.entete', {}, h('div', {}, h('h1', {}, 'Back-office'), h('p.doux', {}, 'Accès, connexions, journal.'))),
      h('div.grille.g2', { style: { alignItems: 'start' } },
        h('div.carte', {}, h('h2', {}, 'Accès'),
          h('p.doux', {}, 'Chaque personne a un rôle. Le propriétaire (', d.proprietaires.join(', ') || 'PROPRIETAIRE dans .env', ') est toujours en direction.'),
          h('table.tableau', {}, h('tbody', {}, Object.entries(d.acces.personnes || {}).map(([email, p]) => h('tr', {}, h('td', {}, h('b', {}, p.nom || email), h('br'), h('small', {}, email)),
            h('td', {}, h('select', { onchange: async (e) => { d.acces = (await api('/admin/acces', { email, nom: p.nom, role: e.target.value })); toast('Rôle changé.'); d = await api('/admin'); dessiner(); } }, roles.map(([r, x]) => h('option', { value: r, selected: r === p.role }, x.titre)))),
            h('td', {}, action('Retirer', async () => { await api('/admin/acces', { email, supprimer: true }); d = await api('/admin'); dessiner(); }, { class: 'petit danger', confirmer: `Retirer l’accès de ${email} ?` })))))),
          h('h3', { style: { marginTop: '14px' } }, 'Ajouter une personne'),
          h('div.champs', {}, champ('Adresse', nouvelle, 'email'), champ('Nom', nouvelle, 'nom'), champ('Rôle', nouvelle, 'role', { options: roles.map(([r, x]) => [r, x.titre]) })),
          action('Ajouter', async () => { await api('/admin/acces', nouvelle); d = await api('/admin'); dessiner(); }, { class: 'principal', style: { marginTop: '8px' } }),
          h('hr'), ...roles.map(([, x]) => h('p', {}, h('b', {}, x.titre), h('br'), h('small', {}, x.detail)))),
        h('div.pile', {},
          h('div.carte', {}, h('h2', {}, 'Connexions'),
            h('p', {}, 'Hub brand content (devis, recos) : ', d.hub ? pastille('branché', 'ok') : pastille('HUB_EXPORT absent', 'mal')),
            h('p', {}, 'Connexion Google du serveur : ', d.google_serveur ? pastille('identifiants posés', 'ok') : pastille('GOOGLE_CLIENT_ID absent', 'mal')),
            h('p', {}, 'Ma boîte Google : ', etat.moi.google ? pastille('branchée', 'ok') : h('a', { href: '/api/google/connecter' }, 'brancher')),
            action('Relever les devis signés maintenant', async () => { const r = await api('/admin/devis', {}); toast(r.crees?.length ? `${r.crees.length} prod(s) ouverte(s).` : 'Aucun nouveau devis signé.'); })),
          ...d.cles.map((c) => {
            const f = { valeur: '' };
            return h('div.carte', {}, h('div.ligne.entre', {}, h('h3', { style: { margin: 0 } }, c.titre), c.enregistree ? pastille(c.maj_le ? 'enregistrée ' + dateHeure(c.maj_le) : 'via .env', 'ok') : pastille('absente', 'att')),
              h('p.doux', {}, c.usage, h('br'), 'Où la trouver : ', c.ou),
              h('div.ligne', {}, h('div', { style: { flex: 1 } }, champ('', f, 'valeur', { type: 'password', attrs: { placeholder: 'Coller la clé', autocomplete: 'off' } })),
                action('Enregistrer', async () => { await api('/admin/cle', { nom: c.nom, valeur: f.valeur }); d = await api('/admin'); toast('Clé enregistrée (chiffrée).'); dessiner(); }, { class: 'petit' })));
          }))),
      h('div.carte', { style: { marginTop: '14px' } }, h('h2', {}, 'Journal'), h('div.defile', {}, h('table.tableau', {}, h('tbody', {}, d.journal.map((j) => h('tr', {}, h('td', { style: { whiteSpace: 'nowrap' } }, dateHeure(j.le)), h('td', {}, j.par), h('td', {}, j.collection, '/', j.id), h('td', {}, j.action, j.detail ? h('small', {}, ' · ', j.detail) : null))))))));
  };
  dessiner();
}

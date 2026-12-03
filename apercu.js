// Aperçu de La Prod : l'API est remplacée par les réponses enregistrées sur la démo (donnees.js). Les lectures
// répondent comme le vrai serveur ; toute action qui modifie répond « Aperçu en lecture seule ».
(function () {
  const donnees = window.APERCU || {};
  const natif = window.fetch.bind(window);
  const reponse = (statut, corps) => new Response(JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json' } });
  window.fetch = function (url, options = {}) {
    const u = String(url);
    if (!u.startsWith('/api')) return natif(url, options);
    const chemin = u.slice(4).split('?')[0];
    const methode = (options.method || 'GET').toUpperCase();
    if (methode !== 'GET') return Promise.resolve(reponse(400, { erreur: 'Aperçu en lecture seule : cette action marche dans La Prod une fois en ligne.' }));
    if (chemin in donnees) return Promise.resolve(reponse(200, structuredClone(donnees[chemin])));
    return Promise.resolve(reponse(404, { erreur: 'Page absente de l’aperçu' }));
  };
  // Liens vers l'API (brancher sa boîte Google…) : sans effet dans l'aperçu
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="/api/"], a[href^="mailto:"]');
    if (!a) return;
    e.preventDefault();
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = 'Aperçu en lecture seule : ce lien marche dans La Prod une fois en ligne.';
    document.getElementById('toasts').append(t);
    setTimeout(() => t.remove(), 4500);
  }, true);
})();

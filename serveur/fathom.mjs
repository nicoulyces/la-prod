// Fathom (lecture seule) : rendez-vous enregistrés, avec résumé et transcript. Clé FATHOM_API_KEY (Back-office →
// Connexions). Même client que le Hub.
export class ErreurFathom extends Error {}

const API = 'https://api.fathom.ai/external/v1';
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function reunions(cle, { depuis, transcript = false, resume = true, max = 200 } = {}) {
  if (!cle) throw new ErreurFathom('Clé Fathom absente : à enregistrer dans Back-office → Connexions');
  const tout = [];
  let curseur = '';
  do {
    const q = new URLSearchParams({ include_transcript: String(transcript), include_summary: String(resume), include_action_items: 'false' });
    if (depuis) q.set('created_after', depuis);
    if (curseur) { q.set('cursor', curseur); await attendre(1200); }
    let r;
    for (let essai = 1; ; essai++) {
      r = await fetch(`${API}/meetings?${q}`, { headers: { 'X-Api-Key': cle } });
      if (r.status === 429 && essai < 6) { await attendre((Number(r.headers.get('retry-after')) || 5 * essai) * 1000); continue; }
      break;
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new ErreurFathom(`Fathom ${r.status}${r.status === 401 ? ' : clé refusée' : ''}`);
    tout.push(...(j.items || []));
    curseur = j.next_cursor || '';
  } while (curseur && tout.length < max);
  return tout;
}

export const texteTranscript = (r, max = 80000) => (r.transcript || []).map((t) => `${t.speaker?.display_name || '?'} : ${t.text}`).join('\n').slice(0, max);
const resumeDe = (r) => r.default_summary?.markdown_formatted || r.summary?.markdown_formatted || (typeof r.summary === 'string' ? r.summary : '') || '';

// Rendez-vous des 90 derniers jours qui parlent du client (titre, invités du domaine du client)
export async function chercher(cle, { client = '', domaine = '', jours = 90 }) {
  const depuis = new Date(Date.now() - jours * 86400000).toISOString();
  const tout = await reunions(cle, { depuis });
  const c = String(client).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return tout.filter((r) => {
    const titre = String(r.title || r.meeting_title || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const invites = (r.calendar_invitees || []).map((i) => String(i.email || '').toLowerCase());
    return (c && c.length >= 3 && titre.includes(c)) || (domaine && invites.some((e) => e.endsWith('@' + domaine)));
  }).map((r) => ({ id: String(r.recording_id || r.id), titre: r.title || r.meeting_title || 'Rendez-vous', date: String(r.created_at || '').slice(0, 10), url: r.url || r.share_url || '', resume: resumeDe(r) }));
}

// Un rendez-vous complet (transcript compris)
export async function lire(cle, id) {
  const depuis = new Date(Date.now() - 180 * 86400000).toISOString();
  const r = (await reunions(cle, { depuis, transcript: true, max: 400 })).find((x) => String(x.recording_id || x.id) === String(id));
  if (!r) throw new ErreurFathom('Rendez-vous introuvable dans Fathom (180 derniers jours)');
  return { id: String(r.recording_id || r.id), titre: r.title || r.meeting_title || 'Rendez-vous', date: String(r.created_at || '').slice(0, 10), url: r.url || r.share_url || '', resume: resumeDe(r), transcript: texteTranscript(r) };
}

// Cast and crew of a title (Langkah 14): pure mapping from AniList and TMDB responses to the record kept
// in the `credits` store, plus the small rules the view needs. No DOM, no network: tested in Node.
//
// Record: { titleId, source, cast: Person[] (≤ 50), crew: { job, name }[] (≤ 40), studios: string[], fetchedAt }
// Person: { name, role, photo, voice: { name, photo } | null }  (role = character name, or "Utama" for anime)

export const CAST_MAX = 50;
export const CREW_MAX = 40;
export const CAST_PREVIEW = 12;
export const NAME_MAX = 120;
export const STALE_MS = 30 * 24 * 60 * 60 * 1000;
const PER_JOB_MAX = 6;

const ANILIST_PHOTO = /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/(character|staff)\/[A-Za-z0-9/._-]{1,200}$/;
const TMDB_PROFILE = /^\/[A-Za-z0-9._-]{1,200}$/;
export const TMDB_PROFILE_SIZE = 'w185';

const text = (v, max = NAME_MAX) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : null);
const list = v => (Array.isArray(v) ? v : []);

/** AniList person image, only from AniList's own CDN. */
export const anilistPhoto = url => (typeof url === 'string' && ANILIST_PHOTO.test(url) ? url : null);
/** TMDB profile path ("/abc.jpg") → image URL, or null. */
export const tmdbPhoto = path => (typeof path === 'string' && TMDB_PROFILE.test(path) ? `https://image.tmdb.org/t/p/${TMDB_PROFILE_SIZE}${path}` : null);

export const ANIME_ROLE = Object.freeze({ MAIN: 'Utama', SUPPORTING: 'Pendukung', BACKGROUND: 'Figuran' });

// Crew jobs shown, in this order. Anything else is left out: the section is a summary, not a full credit list.
export const JOB_ORDER = Object.freeze(['Pembuat', 'Karya asli', 'Sutradara', 'Komposisi seri', 'Naskah', 'Penulis', 'Desain karakter', 'Musik', 'Sinematografi', 'Produser']);

/** AniList staff role ("Script (eps 1-3)", "Original Creator") → job label, or null when not shown. */
export function anilistJob(role) {
  const r = String(role || '').replace(/\s*\(.*$/, '').trim().toLowerCase();
  if (r === 'director' || r === 'chief director') return 'Sutradara';
  if (r === 'series composition') return 'Komposisi seri';
  if (r === 'script' || r === 'screenplay') return 'Naskah';
  if (r === 'music') return 'Musik';
  if (r === 'character design' || r === 'original character design') return 'Desain karakter';
  if (r === 'original creator' || r === 'original story' || r === 'original work') return 'Karya asli';
  return null;
}

/** TMDB crew job → job label, or null when not shown. */
export function tmdbJob(job) {
  switch (job) {
    case 'Director': return 'Sutradara';
    case 'Screenplay': case 'Writer': case 'Teleplay': return 'Penulis';
    case 'Novel': case 'Story': case 'Characters': case 'Comic Book': return 'Karya asli';
    case 'Original Music Composer': case 'Music': return 'Musik';
    case 'Director of Photography': return 'Sinematografi';
    case 'Producer': return 'Produser';
    default: return null;
  }
}

/** Keep one row per (job, name), at most PER_JOB_MAX names per job and CREW_MAX rows, in JOB_ORDER. */
export function tidyCrew(rows) {
  const seen = new Set();
  const perJob = new Map();
  const out = [];
  for (const r of rows) {
    const job = r?.job;
    const name = text(r?.name);
    if (!job || !name || !JOB_ORDER.includes(job)) continue;
    const key = `${job}\u0000${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    if ((perJob.get(job) || 0) >= PER_JOB_MAX) continue;
    seen.add(key);
    perJob.set(job, (perJob.get(job) || 0) + 1);
    out.push({ job, name });
  }
  out.sort((a, b) => JOB_ORDER.indexOf(a.job) - JOB_ORDER.indexOf(b.job));   // stable: keeps credit order within a job
  return out.slice(0, CREW_MAX);
}

/** Crew rows → [{ job, names }] for "Sutradara — A, B". */
export function crewGroups(crew) {
  const groups = [];
  for (const { job, name } of list(crew)) {
    const g = groups.find(x => x.job === job);
    if (g) g.names.push(name); else groups.push({ job, names: [name] });
  }
  return groups;
}

/** AniList Media { characters, staff, studios } → credits record. */
export function fromAniListCredits(media, titleId, now = Date.now()) {
  const cast = [];
  for (const e of list(media?.characters?.edges)) {
    const name = text(e?.node?.name?.full);
    if (!name) continue;
    const va = list(e.voiceActors)[0];
    const vaName = text(va?.name?.full);
    cast.push({
      name,
      role: ANIME_ROLE[e.role] || null,
      photo: anilistPhoto(e.node.image?.medium),
      voice: vaName ? { name: vaName, photo: anilistPhoto(va.image?.medium) } : null,
    });
    if (cast.length >= CAST_MAX) break;
  }
  const crew = tidyCrew(list(media?.staff?.edges).map(e => ({ job: anilistJob(e?.role), name: e?.node?.name?.full })));
  const studios = [...new Set(list(media?.studios?.nodes).map(s => text(s?.name)).filter(Boolean))].slice(0, 5);
  return { titleId, source: 'anilist', cast, crew, studios, fetchedAt: now };
}

/** TMDB /movie/{id}/credits or /tv/{id}/season/{n}/credits (+ the show's created_by) → credits record. */
export function fromTmdbCredits(body, titleId, { createdBy = [] } = {}, now = Date.now()) {
  const cast = list(body?.cast)
    .filter(c => text(c?.name))
    .sort((a, b) => (Number.isFinite(a.order) ? a.order : 1e6) - (Number.isFinite(b.order) ? b.order : 1e6))
    .slice(0, CAST_MAX)
    .map(c => ({ name: text(c.name), role: text(c.character), photo: tmdbPhoto(c.profile_path), voice: null }));
  const crew = tidyCrew([
    ...list(createdBy).map(name => ({ job: 'Pembuat', name })),
    ...list(body?.crew).map(c => ({ job: tmdbJob(c?.job), name: c?.name })),
  ]);
  return { titleId, source: 'tmdb', cast, crew, studios: [], fetchedAt: now };
}

/** Older than 30 days: show it, then fetch again in the background. */
export const isStale = (rec, now = Date.now()) => !Number.isFinite(rec?.fetchedAt) || now - rec.fetchedAt >= STALE_MS;

/** Nothing worth a section. */
export const isEmpty = rec => !rec || (!rec.cast?.length && !rec.crew?.length && !rec.studios?.length);

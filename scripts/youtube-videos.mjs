// Vidéos publiques de la chaîne YouTube de la série, indexées par id d'épisode.
//
// Chaque vidéo de la série porte dans sa description le marqueur `yt-k8s:<id-episode>`
// (ajouté à l'upload). Le champ `video` de games/<slug>/game.json contient ce même id :
// c'est la correspondance jeu ↔ vidéo.
//
// Lecture seule, données publiques : une clé d'API YouTube Data v3 suffit (pas d'OAuth).
//   YT_API_KEY     clé d'API (secret du dépôt), restreinte à « YouTube Data API v3 »
//   YT_CHANNEL_ID  id de la chaîne (UC…), variable du dépôt
// Coût : 1 unité par appel (channels.list, playlistItems.list, videos.list), par page de 50.
// Seules les vidéos `public` comptent : un upload de test (unlisted) ou une vidéo programmée
// n'apparaît pas tant qu'elle n'est pas en ligne.

const API = 'https://www.googleapis.com/youtube/v3';
const RETRIABLE = new Set([429, 500, 502, 503, 504]);

async function get(resource, params, key, { allow404 = false } = {}) {
  const url = `${API}/${resource}?${new URLSearchParams({ ...params, key })}`;
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url);
    } catch (e) {
      if (attempt >= 5) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    if (RETRIABLE.has(res.status) && attempt < 5) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    const json = await res.json().catch(() => ({}));
    if (res.status === 404 && allow404) return null;
    if (!res.ok) throw new Error(`YouTube ${resource} → HTTP ${res.status} ${json.error?.message ?? ''}`.trim());
    return json;
  }
}

/** Map id d'épisode → { url, youtubeId, title, publishedAt } des vidéos publiques de la chaîne. */
export async function episodeVideos({ key = process.env.YT_API_KEY, channelId = process.env.YT_CHANNEL_ID } = {}) {
  if (!key || !channelId) return null;
  const channels = await get('channels', { part: 'contentDetails', id: channelId }, key);
  const uploads = channels.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw new Error(`Chaîne YouTube ${channelId} introuvable`);

  const ids = [];
  let pageToken;
  do {
    // Chaîne sans vidéo publique : la playlist « uploads » répond 404 à une clé d'API.
    const page = await get('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '50', ...(pageToken ? { pageToken } : {}) }, key, { allow404: !pageToken });
    if (!page) break;
    ids.push(...page.items.map((i) => i.contentDetails.videoId));
    pageToken = page.nextPageToken;
  } while (pageToken);

  const byEpisode = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const page = await get('videos', { part: 'snippet,status', id: ids.slice(i, i + 50).join(',') }, key);
    for (const v of page.items) {
      if (v.status?.privacyStatus !== 'public') continue;
      const episode = v.snippet.description?.match(/yt-k8s:([a-z0-9-]+)/)?.[1];
      if (!episode) continue;
      const previous = byEpisode.get(episode);
      // Si une vidéo a été republiée, la plus ancienne en ligne reste la référence.
      if (previous && previous.publishedAt <= v.snippet.publishedAt) continue;
      byEpisode.set(episode, {
        url: `https://www.youtube.com/watch?v=${v.id}`,
        youtubeId: v.id,
        title: v.snippet.title,
        publishedAt: v.snippet.publishedAt,
      });
    }
  }
  return byEpisode;
}

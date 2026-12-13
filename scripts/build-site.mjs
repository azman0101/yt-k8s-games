// Assemble _site/ : un dossier par jeu (games/<slug>/) et une page d'accueil qui les liste.
// Si la vidéo de l'épisode d'un jeu est publique sur YouTube (YT_API_KEY et YT_CHANNEL_ID,
// voir youtube-videos.mjs), son lien est ajouté à la page du jeu et à la page d'accueil.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { episodeVideos } from './youtube-videos.mjs';

const out = '_site';
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const VIDEO_STYLE = '<style>.episode-video{margin:10px 0 0;font-size:clamp(15px,2.3vw,17px)}.episode-video a{color:#ffd23f;font-weight:700;text-decoration:underline}.episode-video a:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}.episode-video.fixed{position:fixed;left:10px;bottom:10px;z-index:5;margin:0;background:#0f2257;border:1px solid #326ce5;border-radius:10px;padding:8px 12px}</style>';

/** Ajoute le lien de la vidéo à la page du jeu : à la place de `<!-- episode-video -->` (carte du menu), sinon en bas à gauche. */
function withVideoLink(html, g) {
  const a = `<a href="${esc(g.videoUrl)}" target="_blank" rel="noopener">▶ Regarder l'épisode sur YouTube</a>`;
  const placeholder = '<!-- episode-video -->';
  const out = html.includes(placeholder)
    ? html.replace(placeholder, () => `<p class="episode-video">${a}</p>`)
    : html.replace('</body>', () => `<p class="episode-video fixed">${a}</p>\n</body>`);
  return out.replace('</head>', () => `${VIDEO_STYLE}\n</head>`);
}

const slugs = readdirSync('games', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const domain = process.env.GAMES_DOMAIN;
const videos = await episodeVideos().catch(async (e) => {
  // API YouTube en échec : le site se publie quand même, avec les liens déjà en ligne.
  console.log(`::warning::Vidéos YouTube illisibles (${e.message}) : liens repris du site en ligne.`);
  return liveVideos();
});
if (!videos) console.warn('YT_API_KEY ou YT_CHANNEL_ID absent : pas de lien vers les vidéos YouTube.');

/** Liens vidéo du games.json en ligne (PAGES_HOST), indexés par id d'épisode. */
async function liveVideos() {
  const map = new Map();
  if (!process.env.PAGES_HOST) return map;
  try {
    const res = await fetch(`https://${process.env.PAGES_HOST}/games.json`);
    for (const g of res.ok ? await res.json() : []) {
      if (g.video && g.videoUrl) map.set(g.video, { url: g.videoUrl, title: g.videoTitle });
    }
  } catch {}
  return map;
}
const games = [];
for (const slug of slugs) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Nom de dossier invalide : ${slug} (minuscules, chiffres, tirets)`);
  if (!existsSync(`games/${slug}/index.html`)) throw new Error(`games/${slug}/index.html manquant`);
  const meta = JSON.parse(readFileSync(`games/${slug}/game.json`, 'utf8'));
  cpSync(`games/${slug}`, `${out}/${slug}`, { recursive: true });
  const video = meta.video && videos?.get(meta.video);
  const game = { slug, ...meta, ...(domain ? { url: `https://${slug}.${domain}/` } : {}), ...(video ? { videoUrl: video.url, videoTitle: video.title } : {}) };
  if (video) {
    const page = `${out}/${slug}/index.html`;
    writeFileSync(page, withVideoLink(readFileSync(page, 'utf8'), game));
  }
  games.push(game);
}
writeFileSync(`${out}/games.json`, JSON.stringify(games, null, 2));
writeFileSync(`${out}/index.html`, `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mini-jeux Kubernetes</title>
<style>
body{margin:0;background:#070d1f;color:#e8eefc;font:17px/1.5 system-ui,sans-serif}
main{max-width:900px;margin:0 auto;padding:32px 16px}
h1{font-size:40px;line-height:1.05;margin:0 0 8px;color:#fff}
p{color:#c9d6f5}
ul{list-style:none;padding:0;display:grid;gap:14px}
li{border:2px solid #326ce5;border-radius:14px;background:#0f2257}
li:has(a.game:hover),li:has(a:focus-visible){background:#163070}
a{color:#fff;text-decoration:none}
a.game{display:block;padding:18px}
a:focus-visible{outline:3px solid #ffd23f}
a.video{display:inline-block;margin:0 18px 16px;color:#ffd23f;font-weight:700;text-decoration:underline}
b{font-size:22px}small{display:block;color:#9fb4e8}
</style></head><body><main>
<h1>Mini-jeux Kubernetes</h1>
<p>Un jeu par épisode de la série YouTube, pour comprendre Kubernetes en jouant.</p>
<ul>${games.map((g) => `<li><a class="game" href="${esc(g.slug)}/"><b>${esc(g.title)}</b><small>${esc(g.episode)} · ${esc(g.concept)}</small>${esc(g.description)}${g.url ? `<small>${esc(g.url)}</small>` : ''}</a>${g.videoUrl ? `<a class="video" href="${esc(g.videoUrl)}" target="_blank" rel="noopener">▶ Regarder l'épisode sur YouTube</a>` : ''}</li>`).join('')}</ul>
</main></body></html>
`);
console.log(`${games.length} jeu(x) : ${games.map((g) => `${g.slug}${g.videoUrl ? ` (vidéo : ${g.videoUrl})` : ''}`).join(', ')}`);

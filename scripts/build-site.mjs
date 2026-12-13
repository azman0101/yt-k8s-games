// Assemble _site/ : un dossier par jeu (games/<slug>/) et une page d'accueil qui les liste.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';

const out = '_site';
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const slugs = readdirSync('games', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const games = [];
for (const slug of slugs) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Nom de dossier invalide : ${slug} (minuscules, chiffres, tirets)`);
  if (!existsSync(`games/${slug}/index.html`)) throw new Error(`games/${slug}/index.html manquant`);
  const meta = JSON.parse(readFileSync(`games/${slug}/game.json`, 'utf8'));
  cpSync(`games/${slug}`, `${out}/${slug}`, { recursive: true });
  games.push({ slug, ...meta });
}
const domain = process.env.GAMES_DOMAIN;
const link = (g) => domain ? `https://${g.slug}.${domain}/` : `${g.slug}/`;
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
a{display:block;padding:18px;border:2px solid #326ce5;border-radius:14px;background:#0f2257;color:#fff;text-decoration:none}
a:hover,a:focus-visible{background:#163070;outline:3px solid #ffd23f}
b{font-size:22px}small{display:block;color:#9fb4e8}
</style></head><body><main>
<h1>Mini-jeux Kubernetes</h1>
<p>Un jeu par épisode de la série YouTube, pour comprendre Kubernetes en jouant.</p>
<ul>${games.map((g) => `<li><a href="${esc(g.slug)}/"><b>${esc(g.title)}</b><small>${esc(g.episode)} · ${esc(g.concept)}</small>${esc(g.description)}${domain ? `<small>${esc(link(g))}</small>` : ''}</a></li>`).join('')}</ul>
</main></body></html>
`);
console.log(`${games.length} jeu(x) : ${games.map((g) => g.slug).join(', ')}`);

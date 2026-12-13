// Crée chez Cloudflare, pour chaque jeu, le sous-domaine <slug>.<GAMES_DOMAIN> qui redirige
// vers https://<PAGES_HOST>/<slug>/, et le CNAME de PAGES_HOST vers GitHub Pages.
// Idempotent. Ne touche qu'aux enregistrements DNS commentés « yt-k8s-games » et aux
// règles de redirection dont la ref commence par « yt-k8s-games- » : les autres règles de la zone sont conservées.
import { readdirSync } from 'node:fs';

const { CLOUDFLARE_API_TOKEN: token, GAMES_DOMAIN: domain, PAGES_HOST: pagesHost, PAGES_TARGET: target, REDIRECT_STATUS } = process.env;
if (!token || !domain || !pagesHost || !target) throw new Error('CLOUDFLARE_API_TOKEN, GAMES_DOMAIN, PAGES_HOST et PAGES_TARGET sont requis');
const status = Number(REDIRECT_STATUS || 302);
const TAG = 'yt-k8s-games';

async function cf(method, path, body) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json.result;
}

const zones = await cf('GET', `/zones?name=${encodeURIComponent(domain)}`);
if (!zones.length) throw new Error(`Zone ${domain} introuvable pour ce token`);
const zone = zones[0].id;

async function upsertRecord(name, type, content, proxied) {
  const found = await cf('GET', `/zones/${zone}/dns_records?name=${encodeURIComponent(name)}`);
  const record = { type, name, content, proxied, ttl: 1, comment: `${TAG} (géré par GitHub Actions)` };
  const mine = found.find((r) => r.type === type);
  const foreign = found.filter((r) => r.type !== type && ['A', 'AAAA', 'CNAME'].includes(r.type));
  if (foreign.length) throw new Error(`${name} a déjà un enregistrement ${foreign[0].type} : je n'y touche pas`);
  if (mine && !String(mine.comment ?? '').startsWith(TAG) && (mine.content !== content || mine.proxied !== proxied)) {
    throw new Error(`${name} existe déjà (${mine.type} ${mine.content}) sans être géré par ${TAG} : je n'y touche pas`);
  }
  if (!mine) { await cf('POST', `/zones/${zone}/dns_records`, record); console.log(`+ DNS ${type} ${name} → ${content}`); }
  else if (mine.content !== content || mine.proxied !== proxied) { await cf('PATCH', `/zones/${zone}/dns_records/${mine.id}`, record); console.log(`~ DNS ${type} ${name} → ${content}`); }
  else console.log(`= DNS ${name}`);
}

// 1. Domaine principal des jeux : CNAME vers GitHub Pages, non proxifié (GitHub émet le certificat).
await upsertRecord(pagesHost, 'CNAME', target, false);

// 2. Un sous-domaine par jeu : enregistrement proxifié factice (192.0.2.1, plage de documentation)
//    pour que Cloudflare réponde, puis redirection vers le chemin du jeu.
const slugs = readdirSync('games', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
for (const slug of slugs) await upsertRecord(`${slug}.${domain}`, 'A', '192.0.2.1', true);

const phase = 'http_request_dynamic_redirect';
let entry;
try { entry = await cf('GET', `/zones/${zone}/rulesets/phases/${phase}/entrypoint`); }
catch (e) { if (!String(e.message).includes('404')) throw e; entry = { rules: [] }; }
const keep = (entry.rules ?? []).filter((r) => !String(r.ref ?? '').startsWith(`${TAG}-`))
  .map(({ id, version, last_updated, ...rule }) => rule);
const ours = slugs.map((slug) => ({
  ref: `${TAG}-${slug}`,
  description: `${TAG} : ${slug}.${domain} → ${pagesHost}/${slug}/`,
  expression: `(http.host eq "${slug}.${domain}")`,
  action: 'redirect',
  action_parameters: { from_value: { status_code: status, preserve_query_string: true, target_url: { value: `https://${pagesHost}/${slug}/` } } },
  enabled: true,
}));
await cf('PUT', `/zones/${zone}/rulesets/phases/${phase}/entrypoint`, { rules: [...keep, ...ours] });
console.log(`Redirections : ${ours.map((r) => r.description).join(' | ')} (${keep.length} autre(s) règle(s) conservée(s))`);

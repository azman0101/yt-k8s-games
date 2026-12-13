// Aligne le domaine personnalisé de GitHub Pages sur PAGES_HOST, attend le certificat
// et force le HTTPS. Idempotent : ne fait rien si tout est déjà en place.
// Demande un token qui peut modifier les réglages Pages (PAGES_ADMIN_TOKEN) : le GITHUB_TOKEN
// des workflows ne le peut pas.
const { PAGES_ADMIN_TOKEN: token, PAGES_HOST: host, GITHUB_REPOSITORY: repo } = process.env;
if (!token) { console.log('::warning::PAGES_ADMIN_TOKEN absent : domaine Pages non configuré automatiquement'); process.exit(0); }
if (!host || !repo) throw new Error('PAGES_HOST et GITHUB_REPOSITORY sont requis');
const WAIT_MS = Number(process.env.CERT_WAIT_MS || 20 * 60 * 1000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gh(method, body) {
  const res = await fetch(`https://api.github.com/repos/${repo}/pages`, {
    method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) { const err = new Error(`${method} pages → ${res.status} ${text}`); err.status = res.status; throw err; }
  return text ? JSON.parse(text) : {};
}
const setDomain = async () => {
  // Retirer puis remettre le domaine relance la demande de certificat chez GitHub.
  await gh('PUT', { cname: null });
  await gh('PUT', { cname: host });
  console.log(`Domaine Pages : ${host}`);
};

let site = await gh('GET');
if (site.cname !== host) { console.log(`Domaine actuel : ${site.cname ?? 'aucun'}`); await setDomain(); }

const start = Date.now();
let reset = false;
for (;;) {
  site = await gh('GET');
  const state = site.https_certificate?.state ?? '';
  if (site.https_enforced && state === 'approved') { console.log(`OK : https://${host}/ (certificat ${state}, HTTPS forcé)`); break; }
  if (state === 'approved') {
    try { await gh('PUT', { https_enforced: true }); console.log('HTTPS forcé'); continue; }
    catch (e) { if (e.status !== 404) throw e; }
  }
  if (['errored', 'bad_authz', 'destroy_pending', 'dns_changed'].includes(state) || (!state && !reset && Date.now() - start > 3 * 60 * 1000)) {
    if (reset) throw new Error(`Certificat en état « ${state || 'vide'} » après une relance : vérifie le DNS et les enregistrements CAA (letsencrypt.org)`);
    console.log(`Certificat en état « ${state || 'vide'} » : relance de la demande`);
    reset = true; await setDomain();
  }
  if (Date.now() - start > WAIT_MS) {
    console.log(`::warning::Certificat toujours en état « ${state || 'vide'} » après ${WAIT_MS / 60000} min. Le prochain déploiement reprendra.`);
    break;
  }
  console.log(`Certificat : ${state || 'en attente'}…`);
  await sleep(30000);
}

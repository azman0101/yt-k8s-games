# yt-k8s-games

Mini-jeux qui accompagnent la série YouTube de vulgarisation Kubernetes. Un jeu par épisode,
un fichier HTML autonome par jeu, publiés sur GitHub Pages.

| Jeu | Épisode | Concept |
| --- | --- | --- |
| [Réconcilie !](games/reconcilie/) | ep01 | État désiré et boucle de réconciliation |
| [Zéro Pending](games/zero-pending/) | ep17 | Node autoscaling : Cluster Autoscaler et Karpenter |

## Ajouter un jeu

1. Créer `games/<slug>/index.html` (autonome) et `games/<slug>/game.json` (`title`, `episode`, `concept`, `description`).
   Le slug sert de chemin et de sous-domaine : minuscules, chiffres, tirets.
2. Ouvrir une PR. Le workflow assemble le site pour vérifier ; la publication part au merge sur `main`.

## Publication

`.github/workflows/pages.yml` :

- **build** : `scripts/build-site.mjs` copie chaque jeu dans `_site/<slug>/` et génère la page d'accueil.
- **deploy** : GitHub Pages (source « GitHub Actions »).
- **dns** (si la variable `GAMES_DOMAIN` existe) : `scripts/cloudflare-sync.mjs` crée le CNAME
  `PAGES_HOST` → `<owner>.github.io` et, pour chaque jeu, `<slug>.<GAMES_DOMAIN>` qui redirige (302)
  vers `https://PAGES_HOST/<slug>/`. Il ne modifie que les enregistrements et règles marqués `yt-k8s-games`.

GitHub Pages n'accepte qu'un domaine personnalisé par dépôt : les sous-domaines par jeu sont donc des
redirections Cloudflare vers le domaine principal des jeux.

- **pages-domain** (si `PAGES_HOST` et le secret `PAGES_ADMIN_TOKEN` existent) : `scripts/pages-domain.mjs`
  règle le domaine personnalisé de Pages sur `PAGES_HOST`, relance la demande de certificat si besoin,
  l'attend (20 min au plus) et force le HTTPS.

Configuration (secrets et variables du dépôt) : `CLOUDFLARE_API_TOKEN`, `PAGES_ADMIN_TOKEN`, `GAMES_DOMAIN`, `PAGES_HOST`.

### Changer de domaine

1. `gh variable set GAMES_DOMAIN --body <nouveau-domaine>` et `gh variable set PAGES_HOST --body jeux.<nouveau-domaine>`.
2. Si la zone est sur un autre compte Cloudflare, mettre à jour `CLOUDFLARE_API_TOKEN`.
3. Relancer le workflow : `gh workflow run pages.yml`.

Les enregistrements et redirections de l'ancien domaine ne sont pas supprimés.

## Crédits

Icônes Kubernetes : [kubernetes/community](https://github.com/kubernetes/community/tree/master/icons), CC BY 4.0.

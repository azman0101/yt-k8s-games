# yt-k8s-games

Mini-jeux qui accompagnent la série YouTube de vulgarisation Kubernetes. Un jeu par épisode,
un fichier HTML autonome par jeu, publiés sur GitHub Pages.

| Jeu | Épisode | Concept |
| --- | --- | --- |
| [Réconcilie !](games/reconcilie/) | ep01 | État désiré et boucle de réconciliation |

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

Configuration (secret et variables du dépôt) : `CLOUDFLARE_API_TOKEN`, `GAMES_DOMAIN`, `PAGES_HOST`.

## Crédits

Icônes Kubernetes : [kubernetes/community](https://github.com/kubernetes/community/tree/master/icons), CC BY 4.0.

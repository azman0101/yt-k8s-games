# yt-k8s-games

Mini-jeux qui accompagnent la série YouTube de vulgarisation Kubernetes. Un jeu par épisode,
un fichier HTML autonome par jeu, publiés sur GitHub Pages.

| Jeu | Épisode | Concept |
| --- | --- | --- |
| [Réconcilie !](games/reconcilie/) | ep01 | État désiré et boucle de réconciliation |
| [Zéro Pending](games/zero-pending/) | ep17 | Node autoscaling : Cluster Autoscaler et Karpenter |

## Ajouter un jeu

1. Créer `games/<slug>/index.html` (autonome) et `games/<slug>/game.json` (`title`, `episode`, `video`, `concept`, `description`).
   Le slug sert de chemin et de sous-domaine : minuscules, chiffres, tirets.
   `video` est l'id de l'épisode dans le catalogue de la série (`pourquoi-kubernetes`, `node-autoscaling`…) :
   c'est la correspondance jeu ↔ vidéo, dans les deux sens.
   Placer `<!-- episode-video -->` dans la carte du menu, là où le lien vers la vidéo doit apparaître
   (sans ce repère, le lien est posé en bas à gauche de l'écran).
2. Ouvrir une PR. Le workflow assemble le site pour vérifier ; la publication part au merge sur `main`.

## Liens entre jeux et vidéos

- **Jeu → vidéo** : au build, `scripts/youtube-videos.mjs` lit les vidéos **publiques** de la chaîne
  (clé d'API YouTube, lecture seule) et retrouve celle de chaque jeu grâce au marqueur `yt-k8s:<video>`
  de sa description. Le lien « Regarder l'épisode sur YouTube » est alors ajouté à la page du jeu et
  à la page d'accueil, et `games.json` reçoit `videoUrl`. Un upload de test (non répertorié) ou une
  vidéo programmée n'apparaît qu'une fois en ligne : le workflow repasse toutes les 3 h et ne
  redéploie que si `games.json` a changé. Il part aussi tout de suite sur `repository_dispatch`
  (`video-published`), envoyé par yt-k8s après un upload.
- **Vidéo → jeu** : yt-k8s lit `https://<PAGES_HOST>/games.json` et ajoute le lien du jeu
  (`https://<slug>.<GAMES_DOMAIN>/`) aux descriptions YouTube, pour les nouvelles vidéos et celles
  déjà en ligne. Après un déploiement sur `main`, ce workflow le prévient (`game-published`) si le
  secret `YT_K8S_DISPATCH_TOKEN` existe.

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

Configuration (secrets et variables du dépôt) : `CLOUDFLARE_API_TOKEN`, `PAGES_ADMIN_TOKEN`, `GAMES_DOMAIN`, `PAGES_HOST`,
et pour les liens vers les vidéos :

| Nom | Type | Rôle |
| --- | --- | --- |
| `YT_API_KEY` | secret | Clé d'API Google Cloud restreinte à « YouTube Data API v3 » (lecture des vidéos publiques, quelques unités de quota par build) |
| `YT_CHANNEL_ID` | variable | Id de la chaîne (`UC…`, YouTube Studio → Paramètres → Chaîne → Paramètres avancés) |
| `YT_K8S_DISPATCH_TOKEN` | secret, facultatif | Token fine-grained limité au dépôt `yt-k8s`, permission *Contents: read and write* (déclenche « Liens des jeux » après un déploiement) |

### Changer de domaine

1. `gh variable set GAMES_DOMAIN --body <nouveau-domaine>` et `gh variable set PAGES_HOST --body jeux.<nouveau-domaine>`.
2. Si la zone est sur un autre compte Cloudflare, mettre à jour `CLOUDFLARE_API_TOKEN`.
3. Relancer le workflow : `gh workflow run pages.yml`.

Les enregistrements et redirections de l'ancien domaine ne sont pas supprimés.

## Crédits

Icônes Kubernetes : [kubernetes/community](https://github.com/kubernetes/community/tree/master/icons), CC BY 4.0.

# TikTok Coach — @ponecodm

Un outil qui **dit quoi faire** pour qu'une vidéo TikTok perce, au lieu de la noter.

Tu réponds à 3–4 questions, tu obtiens un plan numéroté : quel texte afficher, quoi filmer, combien de secondes, quels hashtags, et quoi faire dans l'heure qui suit la publication.

**Zéro dépendance. Zéro serveur. Zéro compte.** Deux fichiers HTML et c'est tout.

---

## Utilisation

```bash
xdg-open index.html
```

Ou ouvre `index.html` dans n'importe quel navigateur.

## Les 5 modes

| Mode | Quand | Ce que tu récupères |
|---|---|---|
| **Je prépare ma prochaine vidéo** | tu n'as rien posté | 8 étapes : idée → hook → tournage → montage → légende → hashtags → 1ʳᵉ heure → décision à 48 h |
| **Ma vidéo n'a pas décollé** | elle est en ligne et stagne | diagnostic selon les vues en 30 min, + garder / supprimer / reposter |
| **Une vidéo a bien marché** | tu as un pic de vues | comment capitaliser dans les 48 h, transformer en série, exploiter les commentaires |
| **J'ai juste besoin de mes hashtags** | tout est prêt sauf les tags | 3 jeux de 5 tags, rotation calculée |
| **Question libre à une IA** | cas hors-plan | *optionnel*, clé Gemini gratuite requise |

Le plan **s'adapte** :

- **Niveau du compte** — moins de 500 vues → le problème est le volume et le hook. 500–3 000 → la rétention. Plus de 3 000 → la répétabilité.
- **Temps disponible** — 30 min, 2 h, ou la journée.
- **Format** — clip, tuto, série, POV (ça change la durée cible et les tags).

## Les règles appliquées

- Hook à l'image 1, **moins de 35 caractères**, avec un chiffre, un « tu », ou un mot de tension.
- Clip 10–16 s, tuto 18–30 s. Pas d'intro.
- La dernière image ressemble à la première (boucle).
- Sous-titres sur toute la vidéo.
- **5 hashtags** : 2 jeu, 1 langue, 1 format, 1 sujet. Jamais `#fyp` / `#pourtoi`.
- Une seule variable changée par vidéo.
- Ne jamais supprimer une vidéo qui a floppé.

## Mettre en ligne (GitHub Pages)

```bash
git remote add origin https://github.com/TON-PSEUDO/ponecodm.git
git branch -M main
git push -u origin main
```

Puis **Settings → Pages → Deploy from a branch → main / (root)**.

Le site sort sur `https://TON-PSEUDO.github.io/ponecodm/`, accessible depuis ton téléphone.

> Sur un compte gratuit, Pages exige un dépôt **public**. Ça ne pose aucun risque : aucun secret n'est présent dans les fichiers.

## Structure

```
ponecodm/
├── index.html    ← l'outil
├── guide.html    ← mode d'emploi complet
├── GUIDE.md      ← la stratégie (les règles, et pourquoi)
└── README.md
```

## Données & vie privée

- Tout tourne dans le navigateur. Aucun serveur, aucun tracking.
- Aucune donnée n'est envoyée — **sauf** ta question si tu utilises le mode IA (vers Google).
- La clé API, si tu en mets une, reste dans le `localStorage`. Elle n'est jamais dans le code.
- Rien ne se synchronise entre appareils : chaque navigateur a sa propre installation.

## Le Coach IA (optionnel)

Clé gratuite sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey), sans carte bancaire.

Modèles en offre gratuite : `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.6-flash`.
Les modèles Gemini 4 ne sont **pas** gratuits.

En offre gratuite, Google peut utiliser tes requêtes pour améliorer ses produits.

## Licence

MIT — fais-en ce que tu veux.

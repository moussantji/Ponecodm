# TikTok Coach — @ponecodm

Un outil qui te **dit quoi faire**, pas qui te note.

Tu réponds à 3 questions, il te sort le plan exact : quel texte afficher, quoi filmer, combien de secondes, quoi faire après avoir posté.

```bash
xdg-open ~/Documents/ponecodm/index.html
```

Aucune installation. Aucun compte. Tout est local.

---

## Les 3 situations

**« Je prépare ma prochaine vidéo »**
Tu repars avec 7 étapes ordonnées : le hook exact à copier, la matière à filmer, les coupes à faire, la légende + les tags prêts, l'heure, et ce qu'il faut faire dans la première heure.

Le plan **change selon ton niveau** :
- Moins de 500 vues → le problème c'est le volume et le hook. Objectif : 7 vidéos, pas 1 parfaite.
- 500 – 3 000 → tu es vu mais pas regardé. Le problème c'est la rétention.
- Plus de 3 000 → tu es dans le game. Le problème c'est la répétabilité → série numérotée.

Et selon le temps que tu as : 30 min, 2 h ou la journée.

**« Ma vidéo n'a pas décollé »**
Il te demande le chiffre qui compte vraiment : **les vues dans les 30 premières minutes**.

| Vues en 30 min | Diagnostic |
|---|---|
| < 100 | Le hook. TikTok a testé, personne n'est resté. |
| 100 – 500 | Le hook marche, la suite décroche. |
| 500 – 2 000 | La distribution marche, l'engagement non. |
| > 2 000 | Ce n'est pas un flop, c'est la suivante qu'il faut soigner. |

Puis il tranche : supprimer ou pas, reposter ou pas, et avec quel nouveau hook.

**« Une vidéo a bien marché »**
Tu as 48 h de fenêtre. Il te dit comment la transformer en série, quoi faire des commentaires (c'est de l'or gratuit), et comment remettre le concept en circulation 10 jours plus tard.

---

## Les règles que l'outil applique

1. **La première seconde est la vidéo.** Pas d'intro, pas de « salut ». Le texte à l'écran fait moins de 35 caractères et contient un chiffre, un « tu », ou un mot de tension.
2. **Court.** Clip CODM : 10–16 s. Au-delà de 45 s en gaming, la rétention s'effondre.
3. **La boucle.** La dernière image ressemble à la première — la vidéo se rejoue sans qu'on s'en aperçoive.
4. **Sous-titres partout.** Beaucoup regardent sans son au début.
5. **5 hashtags.** Jamais 30. Détail ci-dessous.
6. **Une seule variable par vidéo.** Si tu changes le hook, la durée et le sujet en même temps, tu n'apprends rien.
7. **Ne supprime jamais une vidéo faible.** Ça ne pénalise pas le compte. Ça n'existe pas.
8. **48 h.** Le pic retombe vite. Ce qui compte, c'est la vidéo suivante, pas la retouche de l'ancienne.

---

## Les hashtags

Cinq, répartis comme ça :

| Type | Rôle | Exemples |
|---|---|---|
| 2 sur le jeu | te ranger dans la bonne case | `#codm` `#codmobile` `#callofdutymobile` |
| 1 sur la langue | viser l'audience francophone | `#codmfr` `#codmobilefr` |
| 1 sur le format | aider la catégorisation | `#clip` `#tuto` `#serie` `#pov` |
| 1 sur le sujet | préciser le contenu | `#loadout` `#sniper` `#ranked` `#br` |

**À ne pas mettre :** `#fyp` `#pourtoi` `#foryou` `#viral` `#trend` — tout le monde les met, ils ne filtrent plus rien. Et pas plus de 8 tags : ça brouille au lieu d'aider.

**La méthode de test :** garde le même jeu 3 vidéos, puis change **un seul** tag. C'est le seul moyen de savoir lequel compte sur ton compte. Un tag n'est jamais « la raison » d'un pic — un seul point de mesure ne prouve rien.

Le mode « J'ai juste besoin de mes hashtags » te sort trois jeux prêts à coller, avec la rotation déjà calculée.

---

## Ce qu'il ne fera jamais

Acheter des vues. Booster. Te dire « poste à 18h37 ». Il n'y a pas d'heure magique universelle — elle est dans tes propres chiffres.

---

## Coach IA (optionnel)

Les 3 modes principaux **n'ont besoin d'aucune clé**. C'est du texte en dur, ça marche hors ligne.

Si tu veux poser une question libre, il faut une clé Gemini gratuite :

1. `aistudio.google.com/apikey` → *Create API key*. Pas de carte bancaire demandée.
2. Colle-la dans le mode « Poser une question libre ».

Modèles dispos en **offre gratuite** (vérifié sur la doc Google) :

| Modèle | Remarque |
|---|---|
| `gemini-3.8-flash` | le plus capable des gratuits |
| `gemini-3.5-flash-lite` | quota plus large, réponses plus courtes |
| `gemini-3.6-flash` | génération précédente |

**Pas gratuits :** tous les Gemini 4 (`gemini-4-carbon`, `-neon`, `-hydrogen`, `-argon`).

⚠️ En offre gratuite, Google peut utiliser tes requêtes pour améliorer ses produits. N'y colle rien de personnel. Et si tu reçois une erreur 429, c'est le quota : change de modèle ou attends le lendemain.

⚠️ `gemini-2.0-flash` est **arrêté** et `gemini-2.5-flash` est déprécié. Si tu vois un vieux tutoriel avec ces noms, il est périmé.

---

## Structure

```
ponecodm/
├── index.html   ← l'outil complet, zéro dépendance
└── GUIDE.md     ← ce fichier
```

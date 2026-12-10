# FANGA SCHOOL — plateforme d'inscription en ligne

Site web complet pour une école d'ingénierie primaire : **présentation de l'établissement**,
**inscription en ligne en 5 étapes** (documents + preuve de paiement), **suivi de candidature
par le parent** et **tableau de bord d'administration** (admissions, classes, élèves,
impressions/exports, contenus, notifications, comptes et permissions).

Ce n'est pas une maquette : chaque écran est relié à sa logique métier et à la base de données.

---

## 1. Démarrage rapide

```bash
cd fanga-school
npm install

# base + données de référence + 10 candidatures de démonstration
npm run demo

# serveur (port 3000 par défaut)
npm start
```

Ouvrir <http://localhost:3000>.

### Comptes de démonstration

| Rôle | E-mail | Mot de passe |
|---|---|---|
| Super administrateur | `superadmin@fangaschool.test` | `FangaSuper2026!` |
| Administrateur (limité) | `admin@fangaschool.test` | `FangaAdmin2026!` |

> Le changement de mot de passe est **imposé** à la première connexion de ces comptes de démonstration.
> Avant toute mise en ligne : **changez ces comptes** (ou supprimez-les) et renseignez les vraies
> coordonnées, numéros de paiement et textes depuis l'administration.

### Base propre (sans données fictives)

```bash
npm run init     # crée la base, les rôles, les filières, les comptes administrateurs
```

### Planche de maquettes

<http://localhost:3000/design> présente les écrans réels dans des cadres (desktop/mobile), les
jetons de design, le comparatif v1 → v2 et les composants — la référence à valider avant le portage
React. Désactivable avec `DEMO_PREVIEW=0` et en retirant la route `/design`.

La direction artistique courante (« Atelier ») vit dans `public/css/premium.css` : encre, papier
chaud, terre cuite, Fraunces + Instrument Sans, espace de noms `.p-*`.

### Emporter les maquettes dans Figma

Les écrans sont aussi générés en SVG vectoriel à taille réelle :

- `/design/figma.svg` — planche complète (8 écrans, un groupe nommé par écran) ;
- `/design/frames/<id>.svg` — un écran isolé.

Dans Figma : **File → Place image**, ou glisser le fichier `.svg` sur le canevas. Chaque écran
arrive comme groupe nommé et les textes restent éditables. Aucun fichier `.fig` n'est produit par
l'application (pas d'API Figma) : l'import SVG est la voie prévue.

### Tests automatisés

Les tests parcourent réellement l'application (inscription complète, document manquant,
preuve de paiement incorrecte, vérification du paiement, acceptation/rejet, affectation de
classe, création/désactivation d'administrateur, impressions et exports, contrôles de sécurité).

```bash
npm start              # dans un terminal
npm test               # dans un autre
```

Résultat attendu : `108 test(s) réussi(s), 0 échec(s)`.

---

## 2. Ce qui est réellement implémenté

### Site public

- **Accueil** : hero photographique, vision/mission, avantages de l'ingénierie pratique, les
  6 filières, réalisations des élèves, coordonnées, réseaux sociaux, appels à l'action
  « Inscrire mon enfant » et « Suivre ma candidature ».
- **À propos** : histoire, vision, mission, approche pédagogique — textes éditables.
- **Nos filières** : liste + une page par filière (description, galerie, réalisations avec
  titre, description et date de publication).
- **Contact** : adresse, téléphones, e-mail, horaires, carte, réseaux sociaux, formulaire
  (avec anti-spam), messages consultables en administration.
- **Politique de confidentialité**.
- Logo, couleurs, coordonnées : **entièrement configurables** (aucune donnée institutionnelle
  inventée ; les champs vides ne sont pas affichés).

### Inscription en ligne (module central)

1. **Élève** : nom, prénoms, date et lieu de naissance, sexe, adresse, établissement précédent,
   niveau souhaité. *La filière n'est jamais demandée.*
2. **Parent/tuteur** : nom, lien, téléphone principal et secondaire, e-mail, adresse.
3. **Documents** : liste **entièrement pilotée par la base** (`documents exigés`), téléversement
   depuis téléphone ou ordinateur, glisser-déposer, prévisualisation, remplacement,
   contrôle du type réel (signature du fichier), de la taille (8 Mo) et des documents
   obligatoires avant passage à l'étape suivante.
4. **Paiement** : montant (11 000 FCFA par défaut, configurable), numéros Orange Money / Moov
   Money et bénéficiaire affichés depuis les paramètres, choix du moyen, référence de
   transaction, **preuve téléversée** (stockage privé).
5. **Récapitulatif** puis soumission : référence unique `FS-2026-00001`, code secret de suivi,
   enregistrement du dossier, événements d'historique, notifications.

Le dossier est **sauvegardé progressivement** (cookie signé) : le parent peut reprendre
là où il s'est arrêté. Le double envoi est bloqué côté client et côté serveur.

### Suivi de candidature (espace parent)

Numéro de candidature + code secret (remis une seule fois à la soumission, la base ne stocke
que son empreinte). Affichage du statut, de l'historique, des documents, des observations et
des demandes de l'administration. Le parent peut **transmettre une nouvelle preuve de paiement**
ou un document demandé **sans recommencer l'inscription**.

Statuts : brouillon · soumise · en attente de vérification du paiement · paiement confirmé ·
en cours d'examen · documents complémentaires demandés · acceptée · rejetée (motif obligatoire).

### Administration

- **Tableau de bord** : nombre de candidatures, dossiers en attente / acceptés / rejetés,
  paiements en attente / confirmés, élèves inscrits, montant encaissé, répartitions par statut,
  par classe, par niveau, évolution mensuelle, filtres par année scolaire.
- **Candidatures** : tableau (référence, photo, nom, date, parent, téléphone, statuts),
  recherche et filtres, dossier détaillé (élève, parent, documents, preuve de paiement,
  historique, notifications), prévisualisation / téléchargement des pièces.
- **Paiements** : file d'attente, **confirmation ou rejet manuels** avec observation
  (le dépôt d'une capture ne vaut jamais validation).
- **Décisions** : accepter (avec classe obligatoire), rejeter (**motif obligatoire transmis
  au parent**), demander une correction/document, mettre en cours d'examen — tout est
  journalisé avec l'auteur et la date.
- **Années scolaires** : création, année « en cours » unique (tout le reste est filtrable).
- **Élèves & classes** : création/modification/archivage/suppression de classes, capacité
  maximale, affectation et changement de classe (une seule classe par élève et par année),
  fiche individuelle.
- **Impression & export** : liste générale, listes par classe, fiches individuelles,
  impression navigateur mise en page (logo, nom de l'école, année, date d'édition),
  **export PDF** et **CSV/Excel**.
- **Filières & réalisations** : CRUD complet, image principale, galeries multiples,
  réalisations (titre, description, date de publication), ordre d'affichage, publication/masquage.
- **Contenus du site** : tous les textes de présentation.
- **Documents exigés** : ajout, modification, caractère obligatoire/facultatif, activation,
  ordre. Suppression impossible si des dossiers y font référence → désactivation.
- **Notifications** : gabarits e-mail et SMS modifiables par événement, activation par canal,
  historique des envois avec statut.
- **Paramètres** : logo, couleurs, coordonnées, carte, réseaux sociaux, frais, numéros de
  paiement, ouverture/fermeture des inscriptions, sécurité des sessions.
- **Administrateurs** : création, rôles, permissions individuelles, activation/désactivation,
  suppression — avec garantie qu'il reste **toujours au moins un super administrateur actif**.
- **Journal d'activité** : connexions, décisions, paiements, accès aux documents, changements
  de contenu et de comptes.

---

## 3. Sécurité et données personnelles

- Mots de passe **hachés avec scrypt** (sel unique), jamais stockés en clair.
- Sessions serveur en base, cookie `HttpOnly` / `SameSite=Lax` / `Secure` en production,
  **expiration glissante** après inactivité (30 min par défaut, configurable).
- **Anti-bruteforce** : verrouillage temporaire du compte + limitation par adresse IP.
- **CSRF** : jeton par session vérifié sur toutes les actions d'administration.
- **XSS** : échappement systématique (`esc()`), CSP stricte via Helmet.
- **Injections SQL** : requêtes préparées uniquement.
- **Téléversements** : vérification de la **signature binaire** (JPG/PNG/PDF uniquement),
  taille limitée, noms de fichiers générés côté serveur.
- **Séparation des stockages** : images publiques dans `storage/public/uploads`,
  pièces des élèves et preuves de paiement dans `storage/private` — **jamais servies
  statiquement**, uniquement via des routes authentifiées (et tracées).
- Aucun document, acte de naissance, téléphone ou preuve de paiement n'est exposé publiquement.
- Journaux d'activité et politique de confidentialité fournie.

---

## 4. Architecture

```
fanga-school/
├── src/
│   ├── server.js              # application Express, sécurité, middlewares
│   ├── db/
│   │   ├── seed.js            # schéma + données de référence + démo
│   │   └── reset.js           # réinitialisation
│   ├── lib/
│   │   ├── db.js              # accès base (SQLite aujourd'hui, API minimale)
│   │   ├── schema.sql         # schéma complet et contraintes
│   │   ├── auth.js            # sessions, scrypt, CSRF, anti-bruteforce, journal
│   │   ├── settings.js        # paramètres + contenus éditables
│   │   ├── storage.js         # stockage public/privé, contrôle des fichiers
│   │   ├── notify.js          # e-mail (SMTP) et SMS (passerelle HTTP)
│   │   ├── validate.js        # règles de validation partagées
│   │   ├── pdf.js             # génération PDF des listes (sans dépendance)
│   │   ├── render.js          # rendu avec coquille (layouts)
│   │   └── constants.js       # statuts, permissions, gabarits par défaut
│   └── routes/
│       ├── public.js          # accueil, à propos, filières, contact, confidentialité
│       ├── apply.js           # les 5 étapes de l'inscription
│       ├── track.js           # espace parent (suivi)
│       └── admin.js           # tableau de bord et tous les modules d'administration
├── views/                     # EJS (public/ et admin/)
├── public/                    # CSS, JS, favicon
├── storage/
│   ├── public/uploads/        # images publiques (galeries, logo, photos de démo)
│   ├── private/               # documents élèves + preuves de paiement (privé)
│   └── data/                  # base SQLite
├── scripts/backup.sh          # sauvegarde base + documents + images
├── tests/e2e.js               # tests de bout en bout
└── docs/                      # installation, administration, technique
```

Le modèle de données couvre : `users`, `roles`, `permissions`, `role_permissions`,
`user_permissions`, `sessions`, `password_resets`, `academic_years`, `levels`,
`school_settings`, `content_pages`, `filieres`, `galleries`, `required_documents`,
`classes`, `parents`, `applications`, `application_documents`, `application_requests`,
`payments`, `enrollments`, `notifications`, `notification_templates`, `activity_logs`,
`contact_messages`, `application_events`, `rate_limits`.

Le module d'inscription est isolé des futurs modules (notes, absences, scolarité…) : les
entités `students`/`enrollments`/`classes` sont déjà en place pour les accueillir.

---

## 5. Documentation

| Document | Contenu |
|---|---|
| [`docs/INSTALLATION.md`](docs/INSTALLATION.md) | Installation, configuration, variables d'environnement, sauvegardes, mise en production |
| [`docs/GUIDE_ADMIN.md`](docs/GUIDE_ADMIN.md) | Guide quotidien de l'administration (pas à pas) |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Architecture technique, modèle de données, sécurité, évolutions |

---

## 6. Points à finaliser avant la mise en ligne

1. **Changer les comptes de démonstration** et les mots de passe.
2. Renseigner dans *Paramètres* : nom exact, logo, couleurs, adresse, téléphones, e-mail,
   carte, réseaux sociaux.
3. Renseigner les **numéros Orange Money / Moov Money** et le **nom du bénéficiaire**
   (volontairement vides : aucune donnée inventée).
4. Vérifier la liste des **documents exigés** et le montant des frais.
5. Configurer un **fournisseur e-mail (SMTP)** et une **passerelle SMS** — sans eux les
   notifications sont enregistrées en statut `skipped`, jamais simulées.
6. Servir le site en **HTTPS** (obligatoire pour les données personnelles d'enfants).
7. Mettre en place les **sauvegardes** de `storage/data` et `storage/private`.

---

## 7. Licence et images

Le code est fourni pour Fanga School. Les photographies du dossier
`storage/public/uploads/demo/` sont des **images de démonstration générées** : elles doivent
être remplacées par de vraies photos de l'établissement (avec l'accord des familles) avant
publication.

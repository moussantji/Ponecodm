# Architecture technique — Fanga School

## 1. Vue d'ensemble

```
Navigateur (mobile / tablette / ordinateur)
        │  HTTPS
        ▼
Nginx (TLS, taille max de requête)  ── proxy ──►  Node.js / Express (rendu serveur EJS)
                                                        │
                                        ┌───────────────┼────────────────┐
                                        ▼               ▼                ▼
                                  SQLite (fanga.db)  storage/private  storage/public
                                  ou PostgreSQL      (pièces élèves)   (images site)
```

Choix assumés :

| Décision | Raison |
|---|---|
| **Rendu serveur (EJS)** | pages rapides sur mobile 3G, aucun bundle JS lourd, accessible sans JavaScript |
| **Peu de dépendances** (`express`, `ejs`, `helmet`, `morgan`, `multer`, `nodemailer`) | surface d'attaque réduite, installation simple, maintenance facile |
| **SQLite natif** (`node:sqlite`) | zéro compilation, zéro service à administrer, sauvegarde = 1 fichier ; PostgreSQL prévu |
| **PDF maison** (`src/lib/pdf.js`) | éviter une dépendance lourde (Chromium/Puppeteer) sur un petit serveur |
| **Stockage séparé public/privé** | obligation de confidentialité sur des données d'enfants |

---

## 2. Arborescence et responsabilités

| Chemin | Rôle |
|---|---|
| `src/server.js` | assemble les middlewares (Helmet/CSP, corps de requête, statique, session, flash), monte les routeurs, gère 404/500 |
| `src/lib/db.js` | unique point d'accès base : `all`, `one`, `exec`, `tx` |
| `src/lib/schema.sql` | schéma complet (tables, index, contraintes d'intégrité) |
| `src/lib/auth.js` | scrypt, sessions en base, CSRF, limitation de tentatives, journal, garantie super admin |
| `src/lib/settings.js` | paramètres typés (`get`, `getBool`, `getInt`), contenus éditables, cache 3 s |
| `src/lib/storage.js` | validation binaire des fichiers, écriture publique/privée, anti-path-traversal, suppression |
| `src/lib/notify.js` | gabarits, rendu `{{variables}}`, envoi SMTP / passerelle SMS, historique |
| `src/lib/validate.js` | règles de validation des étapes 1 et 2 (partagées avec le client) |
| `src/lib/pdf.js` | PDF A4 paysage des listes (Helvetica, WinAnsi, pagination) |
| `src/lib/render.js` | rendu contenu → coquille (équivalent de layouts, explicite) |
| `src/routes/public.js` | accueil, à propos, filières, contact, confidentialité |
| `src/routes/apply.js` | les 5 étapes, téléversements, génération de référence, soumission |
| `src/routes/track.js` | espace parent : authentification, dossier, nouvelles pièces |
| `src/routes/admin.js` | tableau de bord et tous les modules d'administration |

---

## 3. Modèle de données

```
roles ──< role_permissions >── permissions
  │                               ▲
  └──< users ──< user_permissions ┘
         │
         ├──< sessions
         ├──< password_resets
         └──< activity_logs

academic_years ──< classes ──< enrollments >── applications
       │                │                          │
       │                └── levels                 ├──< application_documents >── required_documents
       │                                            ├──< application_requests
       │                                            ├──< payments
       │                                            ├──< application_events
       │                                            ├──< notifications
       │                                            └── parents
filieres ──< galleries                          school_settings / content_pages
```

Points d'intégrité importants :

- `applications.reference` **UNIQUE** → `FS-2026-00001` (généré en transaction).
- `enrollments UNIQUE(application_id, academic_year_id)` → **un élève ne peut pas être dans
  deux classes la même année**.
- `classes UNIQUE(academic_year_id, name)`.
- `required_documents.code` UNIQUE, `galleries.filiere_id` en `ON DELETE CASCADE`.
- Suppression d'une candidature → cascade sur documents, demandes, paiements, événements,
  notifications.
- Suppression d'une classe refusée si des élèves y sont affectés (contrôle applicatif +
  message explicite).

Toutes les tables ont un identifiant unique ; les entités métier portent `created_at` et
`updated_at`.

---

## 4. Cycle de vie d'une candidature

```
draft ──(soumission: documents obligatoires + preuve)──► payment_pending
   │                                                        │
   │                        ┌── paiement confirmé ──────────┤
   │                        ▼                               │ preuve rejetée
   │                  payment_confirmed ◄── (nouvelle        ▼
   │                        │            preuve)      payment_status=rejected
   │                        ▼
   │                  under_review ──► docs_requested ──(pièce reçue)──► under_review
   │                        │
   │                        ├──► accepted (+ classe → enrollment)
   │                        └──► rejected (motif obligatoire)
   └── abandonné (purge)
```

Chaque transition écrit :
1. la mise à jour de `applications` (statut, `decided_by`, `decided_at`, …) ;
2. une ligne `application_events` (visible par le parent dans l'historique) ;
3. une ligne `activity_logs` (côté administration) ;
4. les notifications correspondantes.

`payment_status` (`pending` / `confirmed` / `rejected`) est **indépendant** du statut du
dossier et n'est modifié que par une action d'administration explicite.

---

## 5. Authentification et autorisations

### Administrateurs

- Mot de passe : `scrypt` (N=16384, r=8, p=1), sel aléatoire de 16 octets, comparaison à
  temps constant.
- Session : identifiant 32 octets aléatoires en base, cookie `HttpOnly`, `SameSite=Lax`,
  `Secure` en production, **expiration glissante** (30 min d'inactivité par défaut).
- Jeton CSRF propre à la session, exigé sur toute requête mutante (`/admin/*`).
- Anti-bruteforce : verrouillage du compte (`failed_attempts`, `locked_until`) et limitation
  par IP (table `rate_limits`).
- Permissions : rôle (`super_admin` = tout) + dérogations individuelles ; contrôle par
  `requirePerm('code')` sur chaque route.
- Garantie du dernier super administrateur actif vérifiée à la modification, la désactivation
  et la suppression.

### Parents (suivi)

- Accès par **référence + code secret** ; la base ne stocke que `sha256(code)`.
- Limitation de 12 tentatives / 15 min par IP.
- Succès → jeton opaque (48 caractères hex) stocké en base avec date, valable 30 jours,
  révocable (`Se déconnecter`) et purgé périodiquement.

---

## 6. Sécurité applicative

| Menace | Mesure |
|---|---|
| Injection SQL | requêtes préparées exclusivement |
| XSS | échappement `esc()` dans toutes les vues + CSP `default-src 'self'` |
| CSRF | jeton par session sur les mutations admin |
| Clickjacking | `frame-ancestors` limité |
| Téléversement malveillant | contrôle de signature binaire, MIME réel, taille, nom généré, stockage hors web root |
| Accès aux pièces | routes authentifiées uniquement (`/admin/documents/:id/preview|download`) + journalisation |
| Traversée de répertoire | `path.resolve` + vérification de préfixe (`privatePath`, `publicAbs`) |
| Fuite d'informations | erreurs masquées en production, cookies `Secure`, messages flash en cookie (jamais dans l'URL) |
| Force brute | verrouillage compte + limitation IP |
| Exposition du code de suivi | affiché une seule fois, stocké haché |

Le stockage statique ne sert que `storage/public/uploads`. `storage/private` n'est **jamais**
exposé : il n'existe pas de route statique vers ce dossier.

---

## 7. Notifications — principe « pas de simulation »

`notify.emit(event, application, vars)` :

1. cherche le gabarit actif (`notification_templates`) ;
2. vérifie que le canal est activé (`notify_email_enabled` / `notify_sms_enabled`) ;
3. vérifie que le fournisseur est configuré (variables d'environnement) ;
4. envoie réellement, ou enregistre `skipped` **avec la raison** ;
5. conserve une ligne dans `notifications` (canal, destinataire, sujet, corps, statut, erreur).

L'administration voit donc exactement ce qui a été envoyé, échoué ou volontairement ignoré.

---

## 8. Performance et accessibilité

- Rendu serveur, CSS unique (~30 Ko), un fichier JS de ~4 Ko non bloquant (`defer`).
- Images `loading="lazy"` hors hero, dimensions contraintes pour éviter les décalages.
- Cache statique `1 h` (CSS/JS) et `7 j` (images publiques) ; pages privées en `no-store`.
- Aucune page privée n'est indexable (`noindex, nofollow` côté admin).
- Formulaires : libellés associés, messages d'erreur liés, `aria-invalid`, focus géré,
  cibles tactiles ≥ 44 px, contraste conforme, respect de `prefers-reduced-motion`.
- Fonctionne sans JavaScript pour le parcours d'inscription complet (les téléversements
  utilisent une amélioration progressive ; le formulaire de paiement accepte un envoi classique).

---

## 9. Évolutions prévues (architecture prête)

Le schéma et les modules sont pensés pour accueillir sans refonte :

| Module futur | Appui existant |
|---|---|
| Espace personnel des parents | jeton de suivi déjà en place, `parents` déjà normalisé |
| Espace élèves | `applications` (élève admis) + `enrollments` |
| Enseignants, cours, emploi du temps | nouvelle table `users`/`staff` + `classes` |
| Notes et bulletins | `enrollments` + nouvelles tables `assessments` |
| Absences et retards | `enrollments` + `attendance` |
| Paiement de la scolarité | `payments` déjà générique (méthode, montant, preuve, statut) |
| Messagerie | `application_requests` comme modèle de fil de discussion |
| Multilingue | textes déjà centralisés (`content_pages`, `school_settings`) → ajouter une colonne `locale` |

Recommandations d'implémentation : ajouter les nouveaux modules en routeurs séparés
(`src/routes/<module>.js`), en réutilisant `requirePerm`, `logActivity` et `notify.emit`.

---

## 9 bis. Planche de maquettes (`/design`)

La route `/design` affiche les écrans réels dans des cadres (desktop 1440 px, mobile 390 px),
les jetons de design et les composants. Elle sert de référence avant le portage React.

- Aucune logique métier : `src/routes/design.js` ne fait que composer des cadres.
- Les étapes 2 à 5 du formulaire s'affichent avec un dossier fictif grâce à `?demo=1`
  (`previewState()` dans `src/routes/apply.js`) : arrêté par `DEMO_PREVIEW=0` en production.
- Les écrans d'administration y figurent verrouillés (ouverture dans un onglet après connexion).
- Page en `noindex` ; supprimer `app.use('/design', …)` dans `src/server.js` pour la retirer.

## 9 ter. Maquettes vectorielles (import Figma)

`src/lib/figma.js` produit les écrans de la direction v1 (vert profond + ocre, Sora/Inter)
en SVG à taille réelle.

| Route | Contenu |
| --- | --- |
| `/design/maquettes.svg` | planche complète, un `<g id="…" data-name="…">` par écran |
| `/design/maquettes/:id.svg` | un écran isolé (`accueil-desktop`, `admin-dossier`, …) |

Copies versionnées dans `docs/maquettes/` (`fanga-school-maquettes.svg` + `NN-nom.svg`).

### Fichier Sketch éditable (voie recommandée)

`src/lib/sketch.js` + `src/lib/sketch-writer.js` génèrent **`docs/maquettes/fanga-school-maquettes.sketch`**,
servi sur `/design/maquettes.sketch`. Un `.sketch` est une archive zip de JSON
(`document.json`, `meta.json`, `user.json`, `pages/<id>.json`, `previews/preview.png`) que Figma
importe par **File → Import** :

- chaque écran devient une **frame** nommée (artboard) à sa taille réelle ;
- chaque texte est un **calque texte** (Sora / Inter, taille, couleur, alignement) ;
- chaque forme est un **rectangle** (rayon conservé) ou une **ellipse** ;
- les coordonnées SVG sont réutilisées telles quelles (même repère, y vers le bas).

L'écriture se fait sans dépendance lourde : `JSZip` (déjà présent via `sketch-constructor`) et du
JSON strictement UTF-8 — `sketch-constructor` seul écrivait les pages en latin-1, ce qui cassait
l'import Figma.

`/design/maquettes.svg` reste disponible comme repli (une frame nommée par écran, texte réel).
Aucun fichier `.fig` n'est produit : il n'y a pas d'accès à l'API Figma dans cet environnement.

## 10. Qualité et tests

`tests/e2e.js` (108 vérifications) exécute les parcours réels contre le serveur :

- inscription complète, document oublié, format refusé, preuve incorrecte puis nouvelle preuve ;
- suivi parent : mauvais code, bon code, accès sans session ;
- administration : connexion, permissions, CSRF, vérification de paiement, acceptation avec
  classe, rejet avec motif obligatoire, affectation de classe ;
- impressions (liste, par classe, fiche) et exports PDF/CSV ;
- contenus et paramètres, documents exigés, filières, comptes et désactivation ;
- documents privés inaccessibles sans session, traversée de répertoire bloquée.

Lancer : `npm start` puis `npm test`.

---

## 11. Conventions de code

- CommonJS, `'use strict'`, pas de transpilation.
- Toute entrée utilisateur passe par `clean()` (longueur + caractères de contrôle) puis par
  validation métier.
- Les vues n'accèdent jamais directement à la base ; elles reçoivent des données préparées.
- Toute action d'administration écrit dans `activity_logs`.
- Les textes et coordonnées institutionnels vivent dans `settings`/`content_pages`,
  jamais en dur dans une vue.

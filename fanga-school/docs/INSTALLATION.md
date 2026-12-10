# Installation et configuration — Fanga School

## 1. Prérequis

| Élément | Version minimale | Remarque |
|---|---|---|
| Node.js | **22** | Le serveur utilise le module natif `node:sqlite` (aucune compilation) |
| npm | 10 | Fourni avec Node |
| Système | Linux, macOS, Windows (WSL conseillé) | |
| Espace disque | ~200 Mo + les photos | Les images publiques vivent dans le dépôt |

Aucune base externe n'est nécessaire pour démarrer : SQLite est embarqué.
PostgreSQL est prévu pour une montée en charge (voir §7).

---

## 2. Installation

```bash
cd fanga-school
npm install
```

### 2.1 Initialiser la base

```bash
# Base vide : rôles, permissions, filières, niveaux, documents requis, comptes admin
npm run init

# OU avec un jeu de démonstration (10 candidatures, paiements, classes, élèves)
npm run demo
```

Le fichier de base est créé dans `storage/data/fanga.db`.

### 2.2 Démarrer

```bash
npm start            # production
npm run dev          # redémarrage automatique à chaque modification
PORT=8080 npm start  # autre port
```

Adresse : <http://localhost:3000>

---

## 3. Variables d'environnement

Copier `.env.example` et adapter. L'application lit directement `process.env`
(un gestionnaire de secrets type `dotenv`/`systemd EnvironmentFile` peut être utilisé).

### 3.1 Général

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `NODE_ENV` | — | `production` active les cookies `Secure` et masque les erreurs |
| `PUBLIC_URL` | — | URL publique (liens dans les notifications) — aussi réglable dans *Paramètres* |
| `SESSION_SECRET` | — | **À définir en production** (signature des cookies de brouillon) |
| `DRAFT_SECRET` | = `SESSION_SECRET` | Secret des cookies de reprise de dossier |
| `DATA_DIR` | `storage/data` | Dossier de la base |
| `SQLITE_FILE` | `$DATA_DIR/fanga.db` | Chemin exact du fichier SQLite |

### 3.2 E-mail (SMTP)

| Variable | Exemple |
|---|---|
| `SMTP_HOST` | `smtp.mon-fournisseur.ml` |
| `SMTP_PORT` | `587` |
| `SMTP_SECURE` | `true` pour le port 465 |
| `SMTP_USER` | `inscriptions@fangaschool.ml` |
| `SMTP_PASS` | *(secret)* |
| `SMTP_FROM` | `Fanga School <inscriptions@fangaschool.ml>` |

### 3.3 SMS (passerelle HTTP)

La passerelle doit accepter un `POST` JSON avec en-tête `Authorization: Bearer <clé>`.

| Variable | Défaut | Rôle |
|---|---|---|
| `SMS_API_URL` | — | URL d'envoi |
| `SMS_API_KEY` | — | Clé / jeton |
| `SMS_SENDER` | — | Nom d'expéditeur si supporté |
| `SMS_TO_PARAM` | `to` | Nom du champ destinataire |
| `SMS_TEXT_PARAM` | `message` | Nom du champ texte |

Exemple de corps envoyé :

```json
{ "to": "+22376123456", "message": "Fanga School: candidature FS-2026-00001 bien reçue.", "sender": "FANGASCHOOL" }
```

**Aucun envoi n'est simulé.** Sans configuration, les notifications sont enregistrées avec
le statut `skipped` et la raison, visibles dans *Notifications → Historique*.

### 3.4 Comptes de démonstration

| Variable | Défaut |
|---|---|
| `SEED_SUPER_PASSWORD` | `FangaSuper2026!` |
| `SEED_ADMIN_PASSWORD` | `FangaAdmin2026!` |

---

## 4. Première configuration dans l'interface

1. Se connecter avec le super administrateur.
2. **Paramètres** : nom, slogan, **logo** (PNG/JPG/WEBP), couleurs, adresse, téléphones,
   e-mail, horaires, carte (URL d'intégration Google Maps), réseaux sociaux.
3. **Frais et paiement** : montant (11 000 FCFA par défaut), **numéros Orange Money et
   Moov Money**, nom du bénéficiaire, instructions de paiement.
   *Ces champs sont volontairement vides à l'installation : aucune donnée n'est inventée.*
4. **Documents exigés** : ajuster la liste (obligatoire ou facultatif, ordre, aide affichée).
5. **Contenus du site** : textes d'accueil, à propos, contact.
6. **Filières** : remplacer les images de démonstration par de vraies photos.
7. **Administrateurs** : créer les comptes de l'équipe et ajuster leurs permissions.
8. **Notifications** : activer les canaux et personnaliser les messages.

---

## 5. Sauvegardes

À sauvegarder **avec les données personnelles** :

```
storage/data/       → base SQLite (fanga.db, fanga.db-wal, fanga.db-shm)
storage/private/    → documents élèves et preuves de paiement
storage/public/uploads/ → images du site (galeries, logo)
```

Un script prêt à l'emploi est fourni :

```bash
scripts/backup.sh /srv/backups/fanga          # base + documents privés + images
BACKUP_GPG_RECIPIENT=admin@exemple.ml \
  scripts/backup.sh /srv/backups/fanga        # + chiffrement des archives
```

Il crée un dossier horodaté, utilise `.backup` de SQLite (copie cohérente même
application en marche), archive `storage/private` et `storage/public/uploads`,
chiffre si demandé et supprime les sauvegardes de plus de 30 jours.

Planification quotidienne (3 h du matin) :

```cron
0 3 * * *  /srv/fanga/fanga-school/scripts/backup.sh /srv/backups/fanga >> /var/log/fanga-backup.log 2>&1
```

> `storage/private` contient des données d'enfants : chiffrez les sauvegardes
> et limitez leur accès.

### Restauration

```bash
sudo systemctl stop fanga
cd /srv/fanga/fanga-school
cp /srv/backups/fanga/<horodatage>/fanga.db storage/data/fanga.db
rm -f storage/data/fanga.db-wal storage/data/fanga.db-shm
tar -xzf /srv/backups/fanga/<horodatage>/private.tar.gz -C storage
tar -xzf /srv/backups/fanga/<horodatage>/uploads.tar.gz -C storage/public
sudo systemctl start fanga
```

Testez une restauration **avant** d'en avoir besoin : c'est la seule façon de savoir
que la procédure fonctionne.

---

## 6. Mise en production

### 6.1 Derrière Nginx (HTTPS obligatoire)

```nginx
server {
  listen 443 ssl http2;
  server_name inscriptions.fangaschool.ml;

  ssl_certificate     /etc/letsencrypt/live/inscriptions.fangaschool.ml/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/inscriptions.fangaschool.ml/privkey.pem;

  client_max_body_size 10m;   # documents jusqu'à 8 Mo

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}

server {
  listen 80;
  server_name inscriptions.fangaschool.ml;
  return 301 https://$host$request_uri;
}
```

`app.set('trust proxy', 1)` est déjà configuré : les cookies `Secure` et l'IP réelle
fonctionnent derrière le proxy.

### 6.2 Service systemd

```ini
[Unit]
Description=Fanga School — plateforme d'inscription
After=network.target

[Service]
Type=simple
User=fanga
WorkingDirectory=/srv/fanga/fanga-school
EnvironmentFile=/srv/fanga/.env
ExecStart=/usr/bin/node src/server.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now fanga
```

### 6.3 Liste de contrôle avant ouverture

- [ ] HTTPS actif et redirection HTTP → HTTPS
- [ ] `SESSION_SECRET` défini (valeur aléatoire longue)
- [ ] Comptes de démonstration supprimés ou mots de passe changés
- [ ] Numéros de paiement et bénéficiaire renseignés et **vérifiés par l'école**
- [ ] Sauvegardes automatiques testées (restauration incluse)
- [ ] Fournisseur e-mail et passerelle SMS configurés, un envoi test effectué
- [ ] Photos de démonstration remplacées par de vraies photos autorisées
- [ ] Politique de confidentialité relue et complétée (durées de conservation)
- [ ] `npm test` exécuté avec succès sur l'environnement final

---

## 7. Passer à PostgreSQL

Le module `src/lib/db.js` expose volontairement une API minimale (`all`, `one`, `exec`,
`tx`) et le schéma `src/lib/schema.sql` est écrit en SQL standard. Pour PostgreSQL :

1. `npm install pg`
2. Créer la base et adapter `schema.sql` :
   - remplacer `TEXT` des identifiants par `TEXT` (déjà compatible) et `INTEGER` booléens par
     `BOOLEAN`,
   - `INSERT … ON CONFLICT` est déjà compatible,
   - supprimer les `PRAGMA` du module `db.js`.
3. Dans `db.js`, brancher un `Pool` `pg` sur `DATABASE_URL` et transformer les
   `?` en `$1…$n`.
4. Utiliser `tx()` avec un client dédié (`BEGIN … COMMIT … ROLLBACK`).

Aucune requête de l'application ne dépend d'une fonctionnalité exclusive à SQLite.

---

## 8. Conservation des données

Politique recommandée (à ajuster avec le responsable de l'établissement, et à refléter
dans `/confidentialite`) :

| Donnée | Durée | Action |
|---|---|---|
| Dossier non abouti (jamais soumis) | 90 jours | suppression (le brouillon n'existe que dans le navigateur du parent) |
| Candidature rejetée | 1 an | suppression des pièces, conservation des données statistiques anonymisées |
| Candidature non finalisée après relance (paiement en attente) | 1 an | archivage puis suppression |
| Dossier élève admis | durée de la scolarité + 10 ans | archivage légal |
| Journaux d'activité | 2 ans | purge |
| Jetons de suivi parent | 30 jours d'inactivité | suppression automatique (déjà implémentée) |

Le code fournit déjà la purge automatique des sessions expirées et des jetons de suivi.
Les suppressions de dossiers se font depuis l'administration (et la suppression d'une
candidature entraîne celle de ses documents et preuves, y compris les fichiers sur disque).

## 9. Tests automatisés

```bash
npm start          # terminal 1
npm test           # terminal 2
```

Les tests s'exécutent contre la base de démonstration et **remettent en état** les comptes de
démonstration au démarrage (mot de passe, verrouillages, compteurs de tentatives) ; les
comptes `agent…@fangaschool.test` sont supprimés. Ils créent en revanche de vraies
candidatures et de vrais comptes : **re-semez la base avant une démonstration** :

```bash
npm run reset -- --demo    # ou : rm -f storage/data/fanga.db* && npm run demo
```

## 10. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `Cannot find module 'node:sqlite'` | Node < 22 | Mettre à jour Node (≥ 22) |
| Les notifications restent `skipped` | SMTP/SMS non configurés ou canaux désactivés | Voir *Notifications* et §3.2/3.3 |
| « Le formulaire d'inscription n'est pas ouvert » | Paramètre *Inscriptions ouvertes* désactivé | Paramètres → Inscriptions |
| Un document ne s'affiche pas | Fichier absent de `storage/private` | Vérifier la sauvegarde / le dossier |
| Mot de passe perdu | — | `/admin/mot-de-passe-oublie` (lien affiché en console si SMTP absent) |
| Erreur de rendu après modification d'une vue | Variable EJS manquante | Vérifier la console serveur (`[rendu]`) |

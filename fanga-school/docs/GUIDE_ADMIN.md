# Guide d'utilisation quotidienne de l'administration

Ce guide s'adresse à l'équipe de Fanga School. Aucune connaissance technique n'est requise.

Adresse de l'administration : `https://votre-site.ml/admin`

---

## 1. Se connecter

1. Aller sur `/admin`.
2. Saisir l'e-mail et le mot de passe fournis par le super administrateur.
3. À la première connexion, un nouveau mot de passe vous est demandé
   (10 caractères minimum, lettres et chiffres).
4. Vous êtes **déconnecté automatiquement après 30 minutes d'inactivité**
   (durée réglable dans *Paramètres*).

En cas d'oubli : lien *Mot de passe oublié*. Si l'envoi d'e-mail n'est pas encore configuré,
le super administrateur peut vous recréer un accès depuis *Administrateurs*.

---

## 2. Le tableau de bord

En haut de page :

| Indicateur | Signification |
|---|---|
| **Candidatures** | total des dossiers soumis |
| **En attente de traitement** | dossiers soumis, en examen ou en attente de pièces |
| **Dossiers acceptés / rejetés** | décisions prises |
| **Paiements à vérifier** | preuves reçues non encore contrôlées |
| **Paiements confirmés** | montant encaissé cumulé |
| **Élèves inscrits** | élèves affectés à une classe |

Le menu latéral propose : tableau de bord, candidatures, paiements, élèves, classes,
années scolaires, impression & export, filières, contenus, documents exigés,
notifications, paramètres, administrateurs, journal d'activité.

Sous les indicateurs : répartition par statut, par classe, par niveau et évolution mensuelle.
Le sélecteur **année scolaire** filtre tout le tableau de bord.

---

## 3. Traiter une candidature

### 3.1 Repérer les dossiers

*Candidatures* liste tous les dossiers. Filtrez par statut, par statut de paiement, par année,
ou recherchez une référence, un nom, un téléphone.

### 3.2 Ouvrir le dossier

Cliquez sur la ligne. Vous voyez :

- l'identité de l'élève et du parent ;
- la **photo** et les documents (aperçu dans le navigateur, téléchargement possible) ;
- la **preuve de paiement** affichée dans la page ;
- l'historique complet (création, soumission, décisions, demandes) ;
- les notifications envoyées ou non.

> Chaque ouverture ou téléchargement de document est inscrit au *Journal d'activité*.

### 3.3 Vérifier le paiement (étape obligatoire)

1. Comparer la preuve avec le relevé Orange Money / Moov Money.
2. Si le transfert est bien reçu : **Confirmer le paiement**
   (observation facultative, par exemple « Reçu le 12/09 »).
3. Si la preuve est illisible ou ne correspond pas : **Rejeter la preuve** en saisissant
   une observation (obligatoire). Le parent voit cette observation dans son espace de suivi
   et peut téléverser une nouvelle preuve **sans refaire l'inscription**.

Le dossier passe alors automatiquement à « Paiement confirmé ».

### 3.4 Accepter

1. Choisir une **classe** dans la liste (les classes complètes sont contrôlées : la capacité
   maximale est respectée).
2. Ajouter une observation interne si nécessaire.
3. Cliquer **Accepter la candidature**.

L'élève est immédiatement inscrit dans la classe et apparaît dans *Élèves* et dans les listes
d'impression.

### 3.5 Rejeter

1. Saisir un **motif de rejet** (10 caractères minimum) : il est enregistré et transmis au
   parent, qui le voit dans son espace de suivi.
2. Cliquer **Rejeter la candidature**.

### 3.6 Demander une correction ou une pièce

Saisir le message puis **Envoyer la demande au parent**. Le dossier passe en
« Documents complémentaires demandés ». Dès que le parent téléverse la pièce, la demande
est marquée comme résolue.

### 3.7 Mettre en cours d'examen

Bouton *Marquer « en cours d'examen »* : le parent est informé que son dossier est traité.

---

## 4. Suivre les paiements

*Paiements* regroupe les dossiers par statut : **En attente**, **Confirmés**, **Rejetés**.
Le bouton **Traiter** ouvre le dossier pour vérification.

Rappel : une capture d'écran **n'est pas** une confirmation. Seule votre validation fait foi.

---

## 5. Élèves et classes

### 5.1 Créer une classe

*Classes* → sélectionner l'année scolaire → renseigner le nom (ex. `CP B`), la capacité
maximale et éventuellement le niveau → **Créer la classe**.

### 5.2 Années scolaires

*Années scolaires* (menu de gauche) :

- **Créer** l'année suivante (format `2027-2028`, deux années consécutives).
- **Définir en cours** : l'année en cours est celle proposée par défaut dans les listes,
  les classes et les exports. Une seule année peut être « en cours ».
- Les candidatures, classes et listes sont rattachées à une année : rien n'est écrasé
  d'une rentrée sur l'autre.

### 5.3 Modifier / archiver / supprimer

Sous chaque classe, *Modifier* permet de changer nom, capacité et niveau.
*Archiver* conserve la classe mais la retire des listes actives.
*Supprimer* n'est possible que si aucun élève n'y est affecté.

### 5.4 Affecter ou changer un élève de classe

Deux chemins : au moment de l'acceptation, ou plus tard depuis *Élèves* → **Fiche** →
*Changer de classe*. Un élève ne peut avoir qu'une classe par année scolaire.

### 5.5 Fiche élève

*Élèves* → **Fiche** : identité, photo, coordonnées du parent, classe, documents,
bouton **Imprimer la fiche**.

---

## 6. Imprimer et exporter

*Impression & export* :

| Besoin | Action |
|---|---|
| Liste générale des élèves | choisir l'année (et éventuellement aucune classe) → **Imprimer** |
| Liste d'une classe | choisir la classe → **Imprimer** |
| Fiche individuelle | *Élèves* → Fiche → **Imprimer la fiche**, ou lien *Fiche* dans l'aperçu |
| Version numérique de la liste | **PDF** |
| Données pour Excel | **CSV / Excel** |

Les documents imprimés comportent le nom de l'école, le logo (si défini), l'année scolaire,
la date et l'heure d'édition, et la pagination. La case *Afficher les photos* ajoute les
photos d'identité.

> Chaque élève doit avoir une photo pour que la colonne photo soit remplie.

---

## 7. Filières et réalisations

*Filières & réalisations* :

- **Créer une filière** : nom, description courte (affichée sur les cartes), description
  complète, image principale, publication.
- **Ajouter des images** dans une filière : choisir *Photos de l'atelier* (galerie) ou
  *Réalisation d'élève* (titre, description, date de publication). Jusqu'à 6 images à la fois.
- **Modifier / supprimer** une image ou une réalisation.
- **Ordre d'affichage** : champ *Ordre* (les plus petits nombres apparaissent d'abord).
- **Masquer** une filière sans la supprimer : *État → Masquée*.

Rappel : les filières sont **informatives**. Les parents ne les choisissent pas lors de
l'inscription.

---

## 8. Documents exigés pour l'inscription

*Documents exigés* pilote directement l'étape 3 du formulaire public.

- **Ajouter** : libellé, code interne (généré si vide), texte d'aide, obligatoire ou non.
- **Rendre facultatif** : décocher *Obligatoire*.
- **Désactiver** : décocher *Actif* (le document n'est plus demandé, l'historique est conservé).
- **Supprimer** : possible seulement si aucun dossier n'a déjà fourni ce document ;
  sinon il est automatiquement désactivé pour ne pas casser les dossiers existants.

---

## 9. Contenus du site

*Contenus du site* regroupe tous les textes : titre d'accueil, texte de présentation,
vision, mission, approche, introduction du contact et de la confidentialité.

Les modifications sont **immédiatement visibles** sur le site public.

Pour les images du site (logo, filières, galeries) : voir *Paramètres* et *Filières*.

---

## 10. Paramètres

| Bloc | Ce que vous pouvez modifier |
|---|---|
| Identité | nom, slogan, logo, couleurs principales |
| Coordonnées | adresse, téléphones, e-mail, horaires, carte |
| Réseaux sociaux | liens Facebook, Instagram, WhatsApp, TikTok |
| Frais et paiement | montant des frais, numéros Orange Money et Moov Money, bénéficiaire, instructions |
| Inscriptions et sécurité | ouverture/fermeture du formulaire, délai d'inactivité, tentatives de connexion, URL publique |

Après enregistrement, vérifiez la page publique (lien *Voir le site public* en bas du menu).

---

## 11. Notifications

*Notifications* :

- **Canaux** : activer/désactiver e-mail et SMS. L'état du fournisseur est indiqué
  (configuré / non configuré).
- **Gabarits** : un message par événement et par canal :
  candidature soumise, paiement vérifié, paiement rejeté, document demandé, dossier en examen,
  candidature acceptée, candidature rejetée, classe attribuée.
- **Variables** utilisables : `{{parent}}`, `{{enfant}}`, `{{reference}}`, `{{motif}}`,
  `{{classe}}`, `{{lien}}`.
- **Historique** : tous les envois avec leur statut (`sent`, `failed`, `skipped`) et la raison.

Un message en `skipped` signifie qu'aucun fournisseur n'est configuré ou que le canal est
désactivé : **rien n'a été envoyé**.

---

## 12. Administrateurs et permissions

*Administrateurs* (super administrateur uniquement) :

- **Créer un compte** : nom, e-mail, rôle, mot de passe provisoire. Le titulaire doit changer
  son mot de passe à la première connexion.
- **Changer le rôle** entre *Administrateur* et *Super administrateur*.
- **Permissions individuelles** : cocher des droits supplémentaires pour un administrateur
  précis, en plus de ceux de son rôle.
- **Désactiver** un compte (sessions immédiatement fermées) ou le réactiver.
- **Supprimer** un compte.

Garde-fous :
- il reste **toujours au moins un super administrateur actif** ;
- un administrateur ne peut pas s'attribuer le rôle super administrateur ;
- vous ne pouvez pas désactiver ou supprimer **votre propre compte**.

Permissions disponibles : consultater les candidatures, vérifier les paiements, accepter/rejeter,
gérer les élèves, gérer les classes, imprimer/exporter, modifier les contenus, gérer les filières,
gérer les documents exigés, paramètres, notifications, comptes, journal.

---

## 13. Journal d'activité

*Journal d'activité* conserve : connexions et échecs, acceptations, rejets et motifs,
vérifications de paiement, accès et téléchargements de documents, modifications de contenus,
de paramètres, de classes et de comptes.

Utilisez la recherche pour retrouver « qui a fait quoi et quand ».

---

## 14. Questions fréquentes

**Un parent dit qu'il n'a pas reçu de notification.**
Vérifier *Notifications → Historique* : si le statut est `skipped`, aucun fournisseur n'est
configuré ou le canal est désactivé. Sinon, contrôler l'adresse e-mail / le numéro du parent
dans le dossier.

**Un parent a perdu son code de suivi.**
Le code n'est pas stocké en clair (il est haché). Vérifiez son identité par téléphone, puis
faites-lui refaire une demande ou transmettez-lui les informations du dossier par un canal sûr.

**Une preuve de paiement est floue.**
Rejetez-la avec une observation claire (« capture illisible, merci de photographier le reçu
entier »). Le parent pourra en envoyer une nouvelle sans recommencer.

**Puis-je changer les frais de traitement ?**
Oui, dans *Paramètres → Frais de traitement*. Les dossiers déjà soumis conservent le montant
enregistré au moment de leur soumission.

**Comment fermer temporairement les inscriptions ?**
*Paramètres → Formulaire d'inscription ouvert* : décocher. Le formulaire affiche alors un
message et invite à contacter l'établissement.

**Les photos des élèves sont-elles publiques ?**
Non. Seules les images des filières et galeries sont publiques. Les documents d'inscription et
les preuves de paiement sont dans un espace privé, accessibles uniquement aux administrateurs
connectés, avec traçabilité.

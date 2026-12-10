'use strict';
/** Constantes métier partagées (statuts, événements, permissions). */

const APP_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  PAYMENT_PENDING: 'payment_pending',
  PAYMENT_CONFIRMED: 'payment_confirmed',
  UNDER_REVIEW: 'under_review',
  DOCS_REQUESTED: 'docs_requested',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
};

const APP_STATUS_LABELS = {
  draft: 'Brouillon / non soumis',
  submitted: 'Candidature soumise',
  payment_pending: 'En attente de vérification du paiement',
  payment_confirmed: 'Paiement confirmé',
  under_review: "Dossier en cours d'examen",
  docs_requested: 'Documents complémentaires demandés',
  accepted: 'Candidature acceptée',
  rejected: 'Candidature rejetée',
};

const PAYMENT_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  REJECTED: 'rejected',
};
const PAYMENT_STATUS_LABELS = {
  pending: 'En attente de vérification',
  confirmed: 'Paiement confirmé',
  rejected: 'Paiement rejeté',
};

const PAYMENT_METHODS = {
  orange_money: 'Orange Money',
  moov_money: 'Moov Money',
};

const NOTIFY_EVENTS = {
  application_submitted: 'Candidature soumise',
  payment_confirmed: 'Paiement vérifié',
  payment_rejected: 'Paiement rejeté',
  document_requested: 'Document manquant / correction',
  under_review: 'Dossier en examen',
  accepted: 'Candidature acceptée',
  rejected: 'Candidature rejetée',
  class_assigned: 'Classe attribuée',
};

/** Catalogue des permissions. */
const PERMISSIONS = [
  ['applications.view', 'Consulter les candidatures', 'Candidatures'],
  ['applications.decide', 'Accepter / rejeter les candidatures', 'Candidatures'],
  ['payments.verify', 'Vérifier les paiements', 'Paiements'],
  ['students.manage', 'Gérer les élèves', 'Élèves & classes'],
  ['classes.manage', 'Gérer les classes', 'Élèves & classes'],
  ['exports.run', 'Imprimer et exporter les listes', 'Élèves & classes'],
  ['content.manage', 'Modifier les contenus du site', 'Contenus'],
  ['filieres.manage', 'Gérer les filières et réalisations', 'Contenus'],
  ['documents.manage', 'Gérer les documents exigés', 'Paramètres'],
  ['settings.manage', 'Modifier les paramètres généraux', 'Paramètres'],
  ['notifications.manage', 'Configurer les notifications', 'Paramètres'],
  ['users.manage', 'Gérer les comptes administrateurs', 'Sécurité'],
  ['logs.view', "Consulter les journaux d'activité", 'Sécurité'],
];

const DEFAULT_ADMIN_PERMISSIONS = [
  'applications.view',
  'payments.verify',
  'students.manage',
  'classes.manage',
  'exports.run',
];

/** Documents requis par défaut (modifiables ensuite par l'administration). */
const DEFAULT_REQUIRED_DOCUMENTS = [
  { code: 'photo', label: "Photo d'identité récente de l'enfant", help_text: 'Fond uni, visage dégagé.', is_required: 1, sort_order: 1 },
  { code: 'acte_naissance', label: "Copie de l'acte de naissance", help_text: 'Document lisible, toutes pages visibles.', is_required: 1, sort_order: 2 },
  { code: 'bulletin', label: 'Bulletin ou attestation de scolarité précédente', help_text: 'Facultatif selon le parcours.', is_required: 0, sort_order: 3 },
];

/** Gabarits de notification par défaut. Variables: {{parent}}, {{enfant}}, {{reference}}, {{motif}}, {{classe}}, {{lien}} */
const DEFAULT_TEMPLATES = [
  { event: 'application_submitted', channel: 'email',
    subject: 'Fanga School — réception de votre candidature {{reference}}',
    body: "Bonjour {{parent}},\n\nNous confirmons la réception de la candidature {{reference}} de votre enfant {{enfant}}.\nLe paiement sera vérifié manuellement par notre équipe. Vous pouvez suivre votre dossier avec votre référence et votre code secret.\n\n{{lien}}\n\nFanga School" },
  { event: 'application_submitted', channel: 'sms',
    subject: null,
    body: 'Fanga School: candidature {{reference}} bien recue pour {{enfant}}. Suivi: {{lien}}' },
  { event: 'payment_confirmed', channel: 'email',
    subject: 'Fanga School — paiement confirmé ({{reference}})',
    body: "Bonjour {{parent}},\n\nLe paiement de la candidature {{reference}} a été vérifié et confirmé.\n\nFanga School" },
  { event: 'payment_confirmed', channel: 'sms', subject: null,
    body: 'Fanga School: paiement confirme pour votre candidature {{reference}}.' },
  { event: 'payment_rejected', channel: 'email',
    subject: 'Fanga School — preuve de paiement à corriger ({{reference}})',
    body: "Bonjour {{parent}},\n\nLa preuve de paiement de la candidature {{reference}} n'a pas pu être validée.\nObservation: {{motif}}\n\nMerci de transmettre une nouvelle preuve depuis la page de suivi.\n\n{{lien}}" },
  { event: 'payment_rejected', channel: 'sms', subject: null,
    body: 'Fanga School: preuve de paiement {{reference}} rejetee. {{motif}}' },
  { event: 'document_requested', channel: 'email',
    subject: 'Fanga School — document complémentaire demandé ({{reference}})',
    body: "Bonjour {{parent}},\n\nUn complément est nécessaire pour le dossier {{reference}}:\n{{motif}}\n\n{{lien}}" },
  { event: 'document_requested', channel: 'sms', subject: null,
    body: 'Fanga School: document demande pour {{reference}}. {{motif}}' },
  { event: 'under_review', channel: 'email',
    subject: 'Fanga School — dossier en cours d’examen ({{reference}})',
    body: "Bonjour {{parent}},\n\nLe dossier {{reference}} de {{enfant}} est en cours d'examen.\n\nFanga School" },
  { event: 'under_review', channel: 'sms', subject: null,
    body: 'Fanga School: dossier {{reference}} en cours d\'examen.' },
  { event: 'accepted', channel: 'email',
    subject: 'Fanga School — admission confirmée ({{reference}})',
    body: "Bonjour {{parent}},\n\nNous avons le plaisir de vous annoncer que la candidature {{reference}} de {{enfant}} est acceptée.\nClasse: {{classe}}\n\nFanga School" },
  { event: 'accepted', channel: 'sms', subject: null,
    body: 'Fanga School: candidature {{reference}} acceptee. Classe: {{classe}}' },
  { event: 'rejected', channel: 'email',
    subject: 'Fanga School — suite donnée à votre candidature ({{reference}})',
    body: "Bonjour {{parent}},\n\nAprès examen, la candidature {{reference}} n'a pas été retenue.\nMotif: {{motif}}\n\nFanga School" },
  { event: 'rejected', channel: 'sms', subject: null,
    body: 'Fanga School: candidature {{reference}} non retenue. Motif: {{motif}}' },
  { event: 'class_assigned', channel: 'email',
    subject: 'Fanga School — classe attribuée ({{reference}})',
    body: "Bonjour {{parent}},\n\n{{enfant}} est affecté(e) à la classe {{classe}}.\n\nFanga School" },
  { event: 'class_assigned', channel: 'sms', subject: null,
    body: 'Fanga School: {{enfant}} affecte(e) a la classe {{classe}}.' },
];

const CONTENT_DEFAULTS = {
  hero_title: "Ingénieurs en herbe, dès le primaire.",
  hero_subtitle: "Fanga School initie les enfants aux métiers techniques, technologiques, artisanaux et pratiques — par la main, par l'outil, par la fierté du travail bien fait.",
  home_intro_title: "Une école primaire qui met les mains dans la matière",
  home_intro:
    "À Fanga School, on n'attend pas le lycée pour apprendre à fabriquer. Chaque semaine, nos élèves passent de la salle de classe à l'atelier : ils câblent un circuit, coupent, cousent, soudent, plantent et façonnent. Cette pratique régulière ancre les savoirs fondamentaux et révèle des talents précoces.",
  about_history:
    "Fanga School est née d'un constat simple : de nombreux enfants terminent le primaire sans jamais avoir tenu un outil, alors que le pays a besoin de techniciens, d'artisans qualifiés et d'ingénieurs. Notre école propose un cursus primaire complet auquel s'ajoute une initiation pratique encadrée, dès les premières années.",
  about_vision:
    "Faire grandir une génération d'enfants curieux, habiles de leurs mains et capables de transformer une idée en objet réel, utile à leur communauté.",
  about_mission:
    "Offrir un enseignement primaire de qualité, complété par une initiation méthodique aux métiers techniques et artisanaux, dans un cadre sûr, bienveillant et exigeant.",
  about_approach:
    "Notre pédagogie part du geste : observer, démonter, essayer, se tromper, recommencer, réussir. Chaque atelier se conclut par une réalisation concrète, présentée aux familles. Les savoirs fondamentaux (lecture, calcul, sciences) sont reliés en permanence à ces situations pratiques.",
  home_why_title: "Pourquoi l'ingénierie pratique dès le primaire ?",
  home_contact_title: "Venez nous rencontrer",
  contact_intro: "Une question sur les inscriptions, une visite à programmer ? Écrivez-nous, nous répondons sous 48 heures ouvrées.",
  privacy_intro: "Fanga School traite des données personnelles concernant des enfants. Nous appliquons des mesures strictes de confidentialité, décrites ci-dessous.",
};

module.exports = {
  APP_STATUS, APP_STATUS_LABELS, PAYMENT_STATUS, PAYMENT_STATUS_LABELS,
  PAYMENT_METHODS, NOTIFY_EVENTS, PERMISSIONS, DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_REQUIRED_DOCUMENTS, DEFAULT_TEMPLATES, CONTENT_DEFAULTS,
};

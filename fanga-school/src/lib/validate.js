'use strict';
/** Validation partagée client/serveur pour le formulaire d'inscription. */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
const PHONE_RE = /^(\+?\d[\d\s.-]{5,18}\d)$/;

const STEP_FIELDS = {
  1: ['student_last_name', 'student_first_names', 'student_dob', 'student_gender', 'student_birth_place', 'student_address', 'previous_school', 'level_id'],
  2: ['parent_full_name', 'parent_relationship', 'parent_phone', 'parent_phone_alt', 'parent_email', 'parent_address'],
};

/**
 * Valide les données de l'étape 1 ou 2.
 * @returns {Object} erreurs {champ: message}
 */
function validateStep(step, d, levels = []) {
  const e = {};
  if (step === 1) {
    if (!d.student_last_name || d.student_last_name.trim().length < 2) e.student_last_name = 'Indiquez le nom de famille de l’enfant.';
    if (!d.student_first_names || d.student_first_names.trim().length < 2) e.student_first_names = 'Indiquez le ou les prénoms.';
    if (!d.student_dob) e.student_dob = 'La date de naissance est obligatoire.';
    else {
      const dob = new Date(d.student_dob);
      if (Number.isNaN(dob.getTime())) e.student_dob = 'Date de naissance invalide.';
      else {
        const age = (Date.now() - dob.getTime()) / (365.25 * 864e5);
        if (age < 3 || age > 18) e.student_dob = 'L’âge doit être compris entre 3 et 18 ans pour cette école.';
      }
    }
    if (!['fille', 'garcon'].includes(d.student_gender)) e.student_gender = 'Sélectionnez le sexe de l’enfant.';
    if (!d.student_birth_place || d.student_birth_place.trim().length < 2) e.student_birth_place = 'Indiquez le lieu de naissance.';
    if (!d.student_address || d.student_address.trim().length < 4) e.student_address = 'Indiquez l’adresse de résidence.';
    if (!d.level_id) e.level_id = 'Sélectionnez le niveau souhaité.';
    else if (levels.length && !levels.some((l) => String(l.id) === String(d.level_id))) e.level_id = 'Niveau invalide.';
  }
  if (step === 2) {
    if (!d.parent_full_name || d.parent_full_name.trim().length < 3) e.parent_full_name = 'Indiquez le nom complet du parent ou tuteur.';
    if (!d.parent_relationship) e.parent_relationship = 'Précisez le lien avec l’enfant.';
    if (!d.parent_phone || !PHONE_RE.test(String(d.parent_phone).trim())) e.parent_phone = 'Numéro de téléphone invalide (ex. 76 00 00 00).';
    if (d.parent_phone_alt && !PHONE_RE.test(String(d.parent_phone_alt).trim())) e.parent_phone_alt = 'Numéro secondaire invalide.';
    if (!d.parent_email || !EMAIL_RE.test(String(d.parent_email).trim())) e.parent_email = 'Adresse e-mail invalide — elle servira au suivi du dossier.';
    if (!d.parent_address || d.parent_address.trim().length < 4) e.parent_address = 'Indiquez l’adresse de résidence du parent.';
  }
  return e;
}

/** Validation complète avant soumission. */
function validateAll(d, cfg) {
  const e = { ...validateStep(1, d, cfg.levels || []), ...validateStep(2, d, cfg.levels || []) };
  if (!cfg.paymentMethod) e.payment_method = 'Sélectionnez le moyen de paiement utilisé.';
  if (!cfg.paymentProof) e.payment_proof = 'Téléversez la preuve de paiement (capture d’écran ou reçu).';
  if (!cfg.confirmed) e.confirm = 'Vous devez confirmer l’exactitude des informations.';
  if (cfg.missingDocs && cfg.missingDocs.length) {
    e.documents = `Documents obligatoires manquants : ${cfg.missingDocs.join(', ')}.`;
  }
  return e;
}

/** Validation côté navigateur (voir public/js/inscription.js) — mêmes règles. */
module.exports = { EMAIL_RE, PHONE_RE, STEP_FIELDS, validateStep, validateAll };

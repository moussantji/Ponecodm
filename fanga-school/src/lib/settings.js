'use strict';
/**
 * Réglages du site + contenus éditables.
 * Toutes les valeurs institutionnelles sont configurables depuis
 * l'administration : aucune coordonnée n'est codée en dur dans les vues.
 */
const { all, exec, one, now } = require('./db');

let cache = null;
let cacheAt = 0;
const TTL = 3000;

function invalidate() { cache = null; cacheAt = 0; }

function allSettings() {
  if (cache && Date.now() - cacheAt < TTL) return cache;
  const rows = all('SELECT key, value FROM school_settings');
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  cache = map; cacheAt = Date.now();
  return map;
}

function get(key, fallback = '') {
  const v = allSettings()[key];
  return v === undefined || v === null || v === '' ? fallback : v;
}

function getBool(key, fallback = false) {
  const v = allSettings()[key];
  if (v === undefined || v === null || v === '') return fallback;
  return v === '1' || v === 'true';
}

function getInt(key, fallback = 0) {
  const v = parseInt(get(key, ''), 10);
  return Number.isFinite(v) ? v : fallback;
}

function set(key, value) {
  exec(
    `INSERT INTO school_settings (key, value, updated_at) VALUES (?,?,?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value === null || value === undefined ? '' : String(value), now()]
  );
  invalidate();
}

function setMany(obj) {
  for (const [k, v] of Object.entries(obj)) set(k, v);
}

/** Contenu éditable (textes des pages). */
function content(key, fallback = '') {
  const row = one('SELECT value FROM content_pages WHERE key = ?', [key]);
  if (row && row.value) return row.value;
  const def = require('./constants').CONTENT_DEFAULTS;
  return def[key] !== undefined ? def[key] : fallback;
}
function setContent(key, value) {
  exec(
    `INSERT INTO content_pages (key, value) VALUES (?,?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value === null ? '' : String(value)]
  );
}

/** Textes de repli (affichés si l'administration n'a rien saisi). */
function contentDefault(key) {
  const row = one('SELECT value FROM content_pages WHERE key = ?', [key]);
  return (row && row.value) || '';
}

/** Libellé de la marque (nom de l'école). */
const school = () => ({
  name: get('school_name', 'Fanga School'),
  tagline: get('school_tagline', "L'école d'ingénierie du primaire"),
  logo: get('school_logo', ''),
  primary: get('theme_primary', '#0E5A46'),
  accent: get('theme_accent', '#F2A13B'),
  phone1: get('contact_phone_1', ''),
  phone2: get('contact_phone_2', ''),
  email: get('contact_email', ''),
  address: get('contact_address', ''),
  mapEmbed: get('contact_map_embed', ''),
  facebook: get('social_facebook', ''),
  instagram: get('social_instagram', ''),
  whatsapp: get('social_whatsapp', ''),
  tiktok: get('social_tiktok', ''),
  hours: get('contact_hours', ''),
  feeAmount: getInt('application_fee', 11000),
  omNumber: get('payment_orange_number', ''),
  moovNumber: get('payment_moov_number', ''),
  beneficiary: get('payment_beneficiary', ''),
  paymentInstructions: get('payment_instructions', ''),
});

/** Paramètres par défaut (idempotent). */
const DEFAULTS = {
  school_name: 'Fanga School',
  school_tagline: "L'école d'ingénierie du primaire",
  school_logo: '',
  theme_primary: '#0E5A46',
  theme_accent: '#F2A13B',
  contact_address: '',
  contact_phone_1: '',
  contact_phone_2: '',
  contact_email: '',
  contact_hours: '',
  contact_map_embed: '',
  social_facebook: '',
  social_instagram: '',
  social_whatsapp: '',
  social_tiktok: '',
  application_fee: '11000',
  payment_orange_number: '',
  payment_moov_number: '',
  payment_beneficiary: '',
  payment_instructions: '',
  notify_email_enabled: '0',
  notify_sms_enabled: '0',
  session_idle_minutes: '30',
  max_login_attempts: '5',
  login_lock_minutes: '15',
  registration_open: '1',
  maintenance_notice: '',
};

function ensureDefaults() {
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (one('SELECT key FROM school_settings WHERE key = ?', [k]) === null) set(k, v);
  }
}

module.exports = { get, getBool, getInt, set, setMany, allSettings, invalidate, content, setContent, school, ensureDefaults, DEFAULTS };

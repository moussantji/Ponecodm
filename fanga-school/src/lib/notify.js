'use strict';
/**
 * Système de notifications e-mail / SMS.
 *
 * IMPORTANT : aucun envoi n'est simulé. Si aucun fournisseur n'est configuré
 * (variables d'environnement), la notification est enregistrée avec le statut
 * `skipped` et un message explicite dans l'historique. L'administration peut
 * alors voir exactement ce qui aurait été envoyé.
 *
 * Configuration e-mail  : SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE
 * Configuration SMS     : SMS_API_URL, SMS_API_KEY, SMS_SENDER, SMS_TO_PARAM, SMS_TEXT_PARAM
 *                         (SMS_API_URL est un POST JSON compatible avec la plupart des
 *                          passerelles locales : Orange SMS API, Moov, Twilio-compatible…)
 */
const { all, one, exec, now, uid } = require('./db');
const settings = require('./settings');

function smtpConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_FROM);
}
function smsConfigured() {
  return !!(process.env.SMS_API_URL && process.env.SMS_API_KEY);
}

let transporter = null;
function getTransporter() {
  if (!smtpConfigured()) return null;
  if (transporter) return transporter;
  const nodemailer = require('nodemailer');
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: String(process.env.SMTP_SECURE || 'false') === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
    connectionTimeout: 10000,
  });
  return transporter;
}

function render(tpl, vars) {
  return String(tpl || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (vars[k] === undefined || vars[k] === null ? '' : String(vars[k])));
}

function templateFor(event, channel) {
  const row = one('SELECT * FROM notification_templates WHERE event = ? AND channel = ? AND is_active = 1', [event, channel]);
  if (row) return row;
  const c = require('./constants');
  return c.DEFAULT_TEMPLATES.find((t) => t.event === event && t.channel === channel) || null;
}

/**
 * Crée (et tente d'envoyer) les notifications d'un événement.
 * @param {string} event
 * @param {object} application  ligne applications (+ parent joint si dispo)
 * @param {object} vars  variables de gabarit supplémentaires
 * @param {object} [opts] { channels: ['email','sms'] }
 */
async function emit(event, application, vars = {}, opts = {}) {
  const parent = application && application.parent_id
    ? one('SELECT * FROM parents WHERE id = ?', [application.parent_id])
    : null;
  const full = { ...application, ...vars };
  // alias pratiques pour les gabarits
  full.parent = vars.parent || (parent && parent.full_name) || '';
  full.enfant = vars.enfant || (application ? `${application.student_first_names || ''} ${application.student_last_name || ''}`.trim() : '');
  full.reference = vars.reference || (application && application.reference) || '';
  full.motif = vars.motif || '';
  full.classe = vars.classe || '';
  if (!full.lien && application && application.reference) {
    const base = settings.get('public_url', '') || process.env.PUBLIC_URL || '';
    full.lien = `${base}/suivi?ref=${encodeURIComponent(application.reference)}`;
  }

  const channels = opts.channels || ['email', 'sms'];
  const results = [];
  for (const channel of channels) {
    const tpl = templateFor(event, channel);
    if (!tpl) continue;
    const enabled = settings.getBool(channel === 'email' ? 'notify_email_enabled' : 'notify_sms_enabled', false);
    const recipient = channel === 'email' ? (parent && parent.email) : (parent && parent.phone);
    const body = render(tpl.body, full);
    const subject = tpl.subject ? render(tpl.subject, full) : null;
    const id = uid();
    let status = 'skipped';
    let error = null;

    if (!enabled) {
      error = 'Canal désactivé dans les paramètres (Notifications).';
    } else if (!recipient) {
      error = 'Aucune coordonnée disponible pour ce canal.';
    } else if (channel === 'email' && !smtpConfigured()) {
      error = 'Aucun fournisseur e-mail configuré (SMTP_HOST / SMTP_FROM absents).';
    } else if (channel === 'sms' && !smsConfigured()) {
      error = 'Aucun fournisseur SMS configuré (SMS_API_URL / SMS_API_KEY absents).';
    } else {
      try {
        if (channel === 'email') {
          await getTransporter().sendMail({ from: process.env.SMTP_FROM, to: recipient, subject, text: body });
        } else {
          await sendSms(recipient, body);
        }
        status = 'sent';
      } catch (e) {
        status = 'failed';
        error = String(e.message || e).slice(0, 500);
      }
    }

    exec(
      `INSERT INTO notifications (id, application_id, channel, recipient, event, subject, body, status, error, sent_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [id, application ? application.id : null, channel, recipient || '', event, subject || '', body,
        status, error, status === 'sent' ? now() : null, now()]
    );
    results.push({ channel, status, error });
  }
  return results;
}

async function sendSms(to, text) {
  const url = process.env.SMS_API_URL;
  const toParam = process.env.SMS_TO_PARAM || 'to';
  const textParam = process.env.SMS_TEXT_PARAM || 'message';
  const payload = {
    [toParam]: to,
    [textParam]: text,
    sender: process.env.SMS_SENDER || undefined,
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.SMS_API_KEY}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Passerelle SMS : HTTP ${res.status}`);
}

module.exports = { emit, render, smtpConfigured, smsConfigured };

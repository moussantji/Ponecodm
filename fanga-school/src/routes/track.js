'use strict';
/**
 * Suivi de candidature côté parent.
 * Accès par référence + code secret (remis à la soumission). Le téléphone /
 * e-mail associés peuvent servir de second facteur de récupération.
 */
const express = require('express');
const { all, one, exec, now, uid } = require('../lib/db');
const storage = require('../lib/storage');
const auth = require('../lib/auth');
const { clean, esc, sha256, fmtMoney } = require('../lib/helpers');
const C = require('../lib/constants');

const router = express.Router();
const TRACK_COOKIE = 'fs_track';

function readTrack(req) {
  return (req.cookies && req.cookies[TRACK_COOKIE]) || null;
}
const TOKEN_TTL_DAYS = 30;

/** Jeton opaque de session parent, stocké en base (révocable, expirant). */
function verifyToken(token) {
  if (!token || !/^[a-f0-9]{48}$/.test(token)) return null;
  const row = one('SELECT value FROM content_pages WHERE key = ?', [`track_token:${token}`]);
  if (!row) return null;
  let payload;
  try { payload = JSON.parse(row.value); } catch { return null; }
  if (!payload || !payload.appId) return null;
  if (!payload.at || Date.now() - new Date(payload.at).getTime() > TOKEN_TTL_DAYS * 864e5) {
    exec('DELETE FROM content_pages WHERE key = ?', [`track_token:${token}`]);
    return null;
  }
  return one('SELECT * FROM applications WHERE id = ?', [payload.appId]);
}
/** Supprime les jetons de suivi expirés (appelé au démarrage et périodiquement). */
function purgeTokens() {
  const limit = new Date(Date.now() - TOKEN_TTL_DAYS * 864e5).getTime();
  for (const row of all("SELECT key, value FROM content_pages WHERE key LIKE 'track_token:%'")) {
    try {
      const payload = JSON.parse(row.value);
      if (!payload.at || new Date(payload.at).getTime() < limit) exec('DELETE FROM content_pages WHERE key = ?', [row.key]);
    } catch {
      exec('DELETE FROM content_pages WHERE key = ?', [row.key]);
    }
  }
}

router.get('/suivi', (req, res) => {
  const app = verifyToken(readTrack(req));
  if (app) return res.redirect('/suivi/dossier');
  res.render('public/suivi/lookup', { title: 'Suivre ma candidature', errors: {}, reference: req.query.ref || '', pageScript: '/js/suivi.js' });
});

router.post('/suivi', (req, res) => {
  const reference = clean(req.body.reference, 40).toUpperCase().replace(/\s/g, '');
  const code = clean(req.body.code, 20).toUpperCase();
  const limit = auth.rateLimit(`track:${req.ip}`, 12, 15);
  if (!limit.allowed) {
    return res.status(429).render('public/suivi/lookup', {
      title: 'Suivre ma candidature', reference, pageScript: '/js/suivi.js',
      errors: { global: `Trop de tentatives. Réessayez dans ${limit.retryAfter} minutes.` },
    });
  }
  const app = one("SELECT * FROM applications WHERE reference = ? AND submitted_at IS NOT NULL", [reference]);
  const stored = app ? one('SELECT value FROM content_pages WHERE key = ?', [`access_code:${app.id}`]) : null;
  if (!app || !stored || stored.value !== sha256(code)) {
    return res.status(422).render('public/suivi/lookup', {
      title: 'Suivre ma candidature', reference, pageScript: '/js/suivi.js',
      errors: { global: 'Référence ou code secret incorrect. Vérifiez les informations reçues à la soumission.' },
    });
  }
  const token = require('crypto').randomBytes(24).toString('hex');
  // (le jeton est stocké en base pour permettre la révocation)
  exec('INSERT INTO content_pages (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    [`track_token:${token}`, JSON.stringify({ appId: app.id, at: now() })]);
  res.cookie(TRACK_COOKIE, token, { httpOnly: true, sameSite: 'lax', maxAge: 30 * 864e5, secure: process.env.NODE_ENV === 'production' });
  res.redirect('/suivi/dossier');
});

router.get('/suivi/dossier', (req, res) => {
  const app = verifyToken(readTrack(req));
  if (!app) return res.redirect('/suivi');

  const parent = one('SELECT * FROM parents WHERE id = ?', [app.parent_id]);
  const level = one('SELECT * FROM levels WHERE id = ?', [app.level_id]);
  const cls = app.class_id ? one('SELECT * FROM classes WHERE id = ?', [app.class_id]) : null;
  const requests = all('SELECT * FROM application_requests WHERE application_id = ? ORDER BY created_at DESC', [app.id]);
  const docs = all('SELECT * FROM application_documents WHERE application_id = ? ORDER BY uploaded_at', [app.id]);
  const requirements = all('SELECT * FROM required_documents WHERE is_active = 1 ORDER BY sort_order');
  const events = all("SELECT * FROM application_events WHERE application_id = ? AND event NOT LIKE 'draft_%' ORDER BY created_at DESC", [app.id]);
  res.render('public/suivi/dossier', {
    title: 'Suivi de candidature', app, parent, level, cls, requests, docs, requirements, events,
    methods: C.PAYMENT_METHODS, pageScript: '/js/inscription.js', layoutView: 'track',
  });
});

router.post('/suivi/deconnexion', (req, res) => {
  const token = readTrack(req);
  if (token) exec('DELETE FROM content_pages WHERE key = ?', [`track_token:${token}`]);
  res.clearCookie(TRACK_COOKIE);
  res.redirect('/suivi');
});

/** Nouvelle preuve de paiement (après rejet) et correction de document demandé. */
router.post('/suivi/paiement', (req, res) => {
  const app = verifyToken(readTrack(req));
  if (!app) return res.redirect('/suivi');
  const method = clean(req.body.payment_method, 30);
  const upload = req.app.get('trackUpload');
  upload.single('file')(req, res, (err) => {
    if (err) return res.redirect('/suivi/dossier?err=' + encodeURIComponent('Fichier refusé : 8 Mo maximum, JPG/PNG/PDF.'));
    if (!req.file) return res.redirect('/suivi/dossier?err=' + encodeURIComponent('Sélectionnez une preuve de paiement.'));
    const saved = storage.savePrivateDoc(req.file, `payments/${app.id}`);
    if (!saved.ok) return res.redirect('/suivi/dossier?err=' + encodeURIComponent(saved.error));
    const newMethod = C.PAYMENT_METHODS[method] ? method : app.payment_method;
    if (app.payment_proof_path) storage.deletePrivate(app.payment_proof_path);
    exec('UPDATE applications SET payment_proof_path=?, payment_method=?, payment_status=?, updated_at=? WHERE id=?',
      [saved.relPath, newMethod, C.PAYMENT_STATUS.PENDING, now(), app.id]);
    exec('INSERT INTO payments (id,application_id,method,amount,proof_path,status,created_at) VALUES (?,?,?,?,?,?,?)',
      [uid(), app.id, newMethod, app.payment_amount || 11000, saved.relPath, C.PAYMENT_STATUS.PENDING, now()]);
    exec('INSERT INTO application_events (id,application_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), app.id, 'Parent', 'proof_resubmitted', 'Nouvelle preuve de paiement transmise.', now()]);
    res.redirect('/suivi/dossier?ok=' + encodeURIComponent('Votre nouvelle preuve de paiement a été transmise.'));
  });
});

router.post('/suivi/document/:reqId', (req, res) => {
  const app = verifyToken(readTrack(req));
  if (!app) return res.redirect('/suivi');
  const reqDoc = one('SELECT * FROM required_documents WHERE id = ? AND is_active = 1', [req.params.reqId]);
  if (!reqDoc) return res.redirect('/suivi/dossier');
  const upload = req.app.get('trackUpload');
  upload.single('file')(req, res, (err) => {
    if (err) return res.redirect('/suivi/dossier?err=' + encodeURIComponent('Fichier refusé.'));
    const saved = storage.savePrivateDoc(req.file, `applications/${app.id}`);
    if (!saved.ok) return res.redirect('/suivi/dossier?err=' + encodeURIComponent(saved.error));
    const existing = one('SELECT * FROM application_documents WHERE application_id = ? AND required_document_id = ?', [app.id, reqDoc.id]);
    if (existing) {
      storage.deletePrivate(existing.file_path);
      exec('UPDATE application_documents SET file_path=?, original_name=?, mime_type=?, size_bytes=?, uploaded_at=? WHERE id=?',
        [saved.relPath, clean(req.file.originalname, 200), saved.mime, saved.size, now(), existing.id]);
    } else {
      exec(`INSERT INTO application_documents (id,application_id,required_document_id,label_snapshot,file_path,original_name,mime_type,size_bytes,uploaded_at)
            VALUES (?,?,?,?,?,?,?,?,?)`,
        [uid(), app.id, reqDoc.id, reqDoc.label, saved.relPath, clean(req.file.originalname, 200), saved.mime, saved.size, now()]);
    }
    exec("UPDATE application_requests SET is_resolved=1, resolved_at=? WHERE application_id=? AND is_resolved=0", [now(), app.id]);
    exec('INSERT INTO application_events (id,application_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), app.id, 'Parent', 'document_added', `Document transmis : ${reqDoc.label}.`, now()]);
    res.redirect('/suivi/dossier?ok=' + encodeURIComponent('Document transmis. L’administration en sera informée.'));
  });
});

/** Aperçu privé d'un document par le parent propriétaire du dossier. */
router.get('/suivi/document/:docId/apercu', (req, res) => {
  const app = verifyToken(readTrack(req));
  if (!app) return res.status(403).end();
  if (req.params.docId === 'paiement') {
    const abs = storage.privatePath(app.payment_proof_path);
    if (!abs) return res.status(404).end();
    res.set('Content-Type', 'application/pdf').set('Content-Disposition', 'inline');
    return res.sendFile(abs);
  }
  const doc = one('SELECT * FROM application_documents WHERE id = ? AND application_id = ?', [req.params.docId, app.id]);
  if (!doc) return res.status(404).end();
  const abs = storage.privatePath(doc.file_path);
  if (!abs) return res.status(404).end();
  res.set('Content-Type', doc.mime_type).set('Content-Disposition', 'inline');
  res.sendFile(abs);
});

module.exports = router;
module.exports.purgeTokens = purgeTokens;

'use strict';
/**
 * Module central : inscription en ligne.
 * Un dossier « draft » est créé dès l'étape 1, identifié par un cookie signé
 * (dossier en cours). Les étapes suivantes enregistrent progressivement, ce qui
 * permet la sauvegarde temporaire et la reprise.
 */
const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const { all, one, exec, now, uid } = require('../lib/db');
const settings = require('../lib/settings');
const storage = require('../lib/storage');
const notify = require('../lib/notify');
const { validateStep } = require('../lib/validate');
const { clean, esc, accessCode, fmtMoney } = require('../lib/helpers');
const C = require('../lib/constants');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: storage.MAX_DOC_BYTES, files: 1 },
});

const DRAFT_COOKIE = 'fs_draft';

function sign(id) {
  const secret = process.env.DRAFT_SECRET || process.env.SESSION_SECRET || 'fanga-dev-secret-change-me';
  const sig = crypto.createHmac('sha256', secret).update(id).digest('hex').slice(0, 32);
  return `${id}.${sig}`;
}
function unsign(token) {
  if (!token || !token.includes('.')) return null;
  const [id, sig] = token.split('.');
  const secret = process.env.DRAFT_SECRET || process.env.SESSION_SECRET || 'fanga-dev-secret-change-me';
  const expected = crypto.createHmac('sha256', secret).update(id).digest('hex').slice(0, 32);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return id;
}
function readDraftToken(req) {
  const h = req.headers.cookie || '';
  const m = h.split(';').map((s) => s.trim()).find((s) => s.startsWith(`${DRAFT_COOKIE}=`));
  if (!m) return null;
  return decodeURIComponent(m.slice(DRAFT_COOKIE.length + 1));
}
function setDraftCookie(res, id) {
  res.append('Set-Cookie', `${DRAFT_COOKIE}=${encodeURIComponent(sign(id))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
}
function clearDraftCookie(res) {
  res.append('Set-Cookie', `${DRAFT_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

/** Dossier en cours de saisie (non soumis) appartenant à ce navigateur. */
function currentDraft(req) {
  const id = unsign(readDraftToken(req));
  if (!id) return null;
  const app = one('SELECT * FROM applications WHERE id = ?', [id]);
  if (!app) return null;
  if (app.submitted_at) return null;
  if (app.status !== C.APP_STATUS.DRAFT) return null;
  return app;
}

function currentYear() {
  return one('SELECT * FROM academic_years WHERE is_current = 1') || one('SELECT * FROM academic_years ORDER BY label DESC LIMIT 1');
}

function activeRequirements() {
  return all('SELECT * FROM required_documents WHERE is_active = 1 ORDER BY sort_order, label');
}
function docsOf(appId) {
  return all('SELECT * FROM application_documents WHERE application_id = ? ORDER BY uploaded_at', [appId]);
}

function loadViewState(req, extra = {}) {
  const app = currentDraft(req);
  const levels = all('SELECT * FROM levels WHERE is_active = 1 ORDER BY sort_order, label');
  const req_ = activeRequirements();
  const docs = app ? docsOf(app.id) : [];
  const docsByReq = {};
  docs.forEach((d) => { docsByReq[d.required_document_id] = d; });
  const missing = req_.filter((r) => r.is_required && !docsByReq[r.id]).map((r) => r.label);
  const parent = app && app.parent_id ? one('SELECT * FROM parents WHERE id = ?', [app.parent_id]) : null;
  return {
    app, levels, requirements: req_, docs, docsByReq, missing, parent,
    fee: settings.school().feeAmount,
    payment: settings.school(),
    ...extra,
  };
}

/* ------------------------------------------------- Démonstration (planche) */
/**
 * Contexte fictif utilisé uniquement par la planche de maquettes (/design) pour
 * montrer les étapes 2 à 5 d'un dossier d'exemple. Aucune écriture en base, aucune
 * donnée réelle, appelé uniquement si DEMO_PREVIEW est activé par server.js.
 */
function previewState() {
  const levels = all('SELECT * FROM levels WHERE is_active = 1 ORDER BY sort_order, label');
  const requirements = activeRequirements();
  const app = {
    id: 'demo-preview', reference: null, status: C.APP_STATUS.DRAFT,
    student_last_name: 'Traoré', student_first_names: 'Aminata',
    student_dob: '2016-04-12', student_gender: 'F',
    student_birth_place: 'Bamako', student_address: 'Kalaban Coura, Bamako',
    student_previous_school: 'École fondamentale de Kalaban',
    level_id: levels[3] ? levels[3].id : (levels[0] || {}).id,
    parent_id: 'demo-parent', payment_method: 'orange_money',
    payment_proof_path: 'demo/recu-demo.pdf', payment_amount: settings.school().feeAmount,
    submitted_at: null,
  };
  const parent = {
    full_name: 'Mariam Traoré', relationship: 'Mère',
    phone: '+223 76 12 34 56', phone_alt: '', email: 'mariam.traore@example.ml',
    address: 'Kalaban Coura, Bamako',
  };
  const docsByReq = {};
  const docs = requirements.map((r, i) => {
    const d = {
      id: `demo-doc-${i}`, required_document_id: r.id, original_name: `piece-${i + 1}.pdf`,
      size_bytes: 48213, mime_type: 'application/pdf', uploaded_at: new Date().toISOString(),
    };
    docsByReq[r.id] = d;
    return d;
  });
  return {
    app, parent, levels, requirements, docs, docsByReq, missing: [],
    fee: settings.school().feeAmount, payment: settings.school(), preview: true,
  };
}

/* ---------------------------------------------------------------- Étape 1 */
router.get('/inscription', (req, res) => {
  if (req.demoPreview) {
    const state = previewState();
    return res.render('public/inscription/step1', {
      title: 'Inscrire mon enfant', step: 1, errors: {}, values: state.app, state,
      pageScript: '/js/inscription.js',
    });
  }
  if (!settings.getBool('registration_open', true)) {
    return res.render('public/inscription-closed', { title: 'Inscriptions fermées', pageScript: null });
  }
  const state = loadViewState(req);
  if (state.app && state.app.student_last_name) {
    // Reprise : on renvoie vers l'étape la plus avancée non terminée
    if (!state.parent) return res.redirect('/inscription/parent');
    if (state.missing.length) return res.redirect('/inscription/documents');
  }
  res.render('public/inscription/step1', { title: 'Inscrire mon enfant', step: 1, errors: {}, values: state.app || {}, state, pageScript: '/js/inscription.js' });
});

router.post('/inscription', (req, res) => {
  if (!settings.getBool('registration_open', true)) return res.redirect('/inscription');
  const levels = all('SELECT * FROM levels WHERE is_active = 1 ORDER BY sort_order');
  const d = {
    student_last_name: clean(req.body.student_last_name, 120),
    student_first_names: clean(req.body.student_first_names, 160),
    student_dob: clean(req.body.student_dob, 10),
    student_gender: clean(req.body.student_gender, 10),
    student_birth_place: clean(req.body.student_birth_place, 160),
    student_address: clean(req.body.student_address, 300),
    previous_school: clean(req.body.previous_school, 160),
    level_id: clean(req.body.level_id, 60),
  };
  const errors = validateStep(1, d, levels);
  let draft = currentDraft(req);
  if (Object.keys(errors).length) {
    const state = loadViewState(req);
    return res.status(422).render('public/inscription/step1', {
      title: 'Inscrire mon enfant', step: 1, errors, values: { ...(draft || {}), ...d }, state, pageScript: '/js/inscription.js',
    });
  }
  if (draft) {
    exec(`UPDATE applications SET student_last_name=?, student_first_names=?, student_dob=?, student_gender=?,
          student_birth_place=?, student_address=?, previous_school=?, level_id=?, academic_year_id=?, updated_at=? WHERE id=?`,
      [d.student_last_name, d.student_first_names, d.student_dob, d.student_gender, d.student_birth_place,
        d.student_address, d.previous_school || null, d.level_id, currentYear().id, now(), draft.id]);
  } else {
    const id = uid();
    exec(`INSERT INTO applications (id, reference, academic_year_id, status, payment_status,
          student_last_name, student_first_names, student_dob, student_gender, student_birth_place,
          student_address, previous_school, level_id, created_at, updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, `BROUILLON-${id.slice(0, 8)}`, currentYear().id, C.APP_STATUS.DRAFT, C.PAYMENT_STATUS.PENDING,
        d.student_last_name, d.student_first_names, d.student_dob, d.student_gender, d.student_birth_place,
        d.student_address, d.previous_school || null, d.level_id, now(), now()]);
    exec('INSERT INTO application_events (id,application_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?)',
      [uid(), id, 'Parent', 'draft_started', 'Dossier de pré-inscription ouvert.', now()]);
    setDraftCookie(res, id);
  }
  res.redirect('/inscription/parent');
});

/* ---------------------------------------------------------------- Étape 2 */
router.get('/inscription/parent', (req, res) => {
  const state = req.demoPreview ? previewState() : loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  res.render('public/inscription/step2', {
    title: 'Inscrire mon enfant', step: 2, errors: {}, values: state.parent || {}, state, pageScript: '/js/inscription.js',
  });
});

router.post('/inscription/parent', (req, res) => {
  const state = loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  const d = {
    parent_full_name: clean(req.body.parent_full_name, 140),
    parent_relationship: clean(req.body.parent_relationship, 60),
    parent_phone: clean(req.body.parent_phone, 40),
    parent_phone_alt: clean(req.body.parent_phone_alt, 40),
    parent_email: clean(req.body.parent_email, 160).toLowerCase(),
    parent_address: clean(req.body.parent_address, 300),
  };
  const errors = validateStep(2, d, state.levels);
  if (Object.keys(errors).length) {
    return res.status(422).render('public/inscription/step2', {
      title: 'Inscrire mon enfant', step: 2, errors, values: d, state, pageScript: '/js/inscription.js',
    });
  }
  let parentId = state.app.parent_id;
  if (parentId && one('SELECT id FROM parents WHERE id = ?', [parentId])) {
    exec('UPDATE parents SET full_name=?, relationship=?, phone=?, phone_alt=?, email=?, address=?, updated_at=? WHERE id=?',
      [d.parent_full_name, d.parent_relationship, d.parent_phone, d.parent_phone_alt || null, d.parent_email, d.parent_address, now(), parentId]);
  } else {
    parentId = uid();
    exec('INSERT INTO parents (id,full_name,relationship,phone,phone_alt,email,address,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [parentId, d.parent_full_name, d.parent_relationship, d.parent_phone, d.parent_phone_alt || null, d.parent_email, d.parent_address, now(), now()]);
    exec('UPDATE applications SET parent_id=? WHERE id=?', [parentId, state.app.id]);
  }
  res.redirect('/inscription/documents');
});

/* ---------------------------------------------------------------- Étape 3 */
router.get('/inscription/documents', (req, res) => {
  const state = req.demoPreview ? previewState() : loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  res.render('public/inscription/step3', {
    title: 'Inscrire mon enfant', step: 3, errors: {}, state, pageScript: '/js/inscription.js',
  });
});

router.post('/inscription/documents/:reqId', (req, res) => {
  const state = loadViewState(req);
  if (!state.app) return res.status(400).json({ ok: false, error: 'Dossier introuvable ou déjà soumis.' });
  const reqDoc = one('SELECT * FROM required_documents WHERE id = ? AND is_active = 1', [req.params.reqId]);
  if (!reqDoc) return res.status(404).json({ ok: false, error: 'Document inconnu.' });

  upload.single('file')(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ ok: false, error: 'Fichier trop volumineux : 8 Mo maximum.' });
    }
    if (err) return res.status(400).json({ ok: false, error: 'Téléversement impossible.' });
    const saved = storage.savePrivateDoc(req.file, `applications/${state.app.id}`);
    if (!saved.ok) return res.status(400).json({ ok: false, error: saved.error });

    const existing = one('SELECT * FROM application_documents WHERE application_id = ? AND required_document_id = ?', [state.app.id, reqDoc.id]);
    if (existing) {
      storage.deletePrivate(existing.file_path);
      exec('UPDATE application_documents SET file_path=?, original_name=?, mime_type=?, size_bytes=?, uploaded_at=? WHERE id=?',
        [saved.relPath, clean(req.file.originalname, 200) || 'document', saved.mime, saved.size, now(), existing.id]);
    } else {
      exec(`INSERT INTO application_documents (id,application_id,required_document_id,label_snapshot,file_path,original_name,mime_type,size_bytes,uploaded_at)
            VALUES (?,?,?,?,?,?,?,?,?)`,
        [uid(), state.app.id, reqDoc.id, reqDoc.label, saved.relPath, clean(req.file.originalname, 200) || 'document', saved.mime, saved.size, now()]);
    }
    exec('UPDATE applications SET updated_at=? WHERE id=?', [now(), state.app.id]);
    res.json({ ok: true, name: clean(req.file.originalname, 200), size: saved.size, mime: saved.mime, docId: reqDoc.id });
  });
});

router.post('/inscription/documents/:reqId/delete', (req, res) => {
  const state = loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  const doc = one('SELECT * FROM application_documents WHERE application_id = ? AND required_document_id = ?', [state.app.id, req.params.reqId]);
  if (doc) {
    storage.deletePrivate(doc.file_path);
    exec('DELETE FROM application_documents WHERE id = ?', [doc.id]);
  }
  res.redirect('/inscription/documents');
});

// Aperçu privé pendant la saisie (propriétaire du brouillon uniquement)
router.get('/inscription/apercu/:docId', (req, res) => {
  const state = loadViewState(req);
  if (!state.app) return res.status(403).end();
  const doc = one('SELECT * FROM application_documents WHERE id = ? AND application_id = ?', [req.params.docId, state.app.id]);
  if (!doc) return res.status(404).end();
  const abs = storage.privatePath(doc.file_path);
  if (!abs) return res.status(404).end();
  res.set('Content-Type', doc.mime_type).set('Content-Disposition', 'inline; filename="apercu"');
  res.sendFile(abs);
});

router.post('/inscription/documents', (req, res) => {
  const state = loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  if (state.missing.length) {
    return res.status(422).render('public/inscription/step3', {
      title: 'Inscrire mon enfant', step: 3, state, pageScript: '/js/inscription.js',
      errors: { documents: `Documents obligatoires manquants : ${state.missing.join(', ')}.` },
    });
  }
  res.redirect('/inscription/paiement');
});

/* ---------------------------------------------------------------- Étape 4 */
router.get('/inscription/paiement', (req, res) => {
  const state = req.demoPreview ? previewState() : loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  if (state.missing.length) return res.redirect('/inscription/documents');
  res.render('public/inscription/step4', {
    title: 'Inscrire mon enfant', step: 4, errors: {}, state, methods: C.PAYMENT_METHODS, pageScript: '/js/inscription.js',
  });
});

router.post('/inscription/paiement', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
      const state = loadViewState(req);
      return res.status(422).render('public/inscription/step4', {
        title: 'Inscrire mon enfant', step: 4, state, methods: C.PAYMENT_METHODS, pageScript: '/js/inscription.js',
        errors: { payment_proof: 'Fichier trop volumineux : 8 Mo maximum.' }, values: {},
      });
    }
    if (err) return next(err);
    handlePayment(req, res);
  });
});

function handlePayment(req, res) {
  const state = loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  const method = clean(req.body.payment_method, 30);
  const payRef = clean(req.body.payment_reference, 80);
  const errors = {};
  if (!C.PAYMENT_METHODS[method]) errors.payment_method = 'Sélectionnez le moyen de paiement utilisé.';
  if (!req.file && !state.app.payment_proof_path) errors.payment_proof = 'Téléversez la preuve de paiement.';

  if (Object.keys(errors).length) {
    return res.status(422).render('public/inscription/step4', {
      title: 'Inscrire mon enfant', step: 4, state, errors, methods: C.PAYMENT_METHODS, pageScript: '/js/inscription.js',
      values: { payment_method: method, payment_reference: payRef },
    });
  }
  let proofPath = state.app.payment_proof_path;
  if (req.file) {
    const saved = storage.savePrivateDoc(req.file, `payments/${state.app.id}`);
    if (!saved.ok) {
      return res.status(422).render('public/inscription/step4', {
        title: 'Inscrire mon enfant', step: 4, state, methods: C.PAYMENT_METHODS, pageScript: '/js/inscription.js',
        errors: { payment_proof: saved.error }, values: { payment_method: method, payment_reference: payRef },
      });
    }
    if (proofPath) storage.deletePrivate(proofPath);
    proofPath = saved.relPath;
  }
  exec(`UPDATE applications SET payment_method=?, payment_amount=?, payment_proof_path=?, payment_reference=?, payment_status=?, updated_at=? WHERE id=?`,
    [method, settings.school().feeAmount, proofPath, payRef || null, C.PAYMENT_STATUS.PENDING, now(), state.app.id]);
  res.redirect('/inscription/recapitulatif');
}

/* ---------------------------------------------------------------- Étape 5 */
router.get('/inscription/recapitulatif', (req, res) => {
  const state = req.demoPreview ? previewState() : loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  if (state.missing.length) return res.redirect('/inscription/documents');
  const level = one('SELECT * FROM levels WHERE id = ?', [state.app.level_id]);
  const proof = state.app.payment_proof_path ? one("SELECT * FROM application_documents WHERE 1=0") : null;
  res.render('public/inscription/step5', {
    title: 'Inscrire mon enfant', step: 5, errors: {}, state, level, methods: C.PAYMENT_METHODS,
    requirements: state.requirements, docsByReq: state.docsByReq, pageScript: '/js/inscription.js',
  });
});

router.post('/inscription/soumettre', async (req, res) => {
  const state = loadViewState(req);
  if (!state.app) return res.redirect('/inscription');
  const app = state.app;

  if (req.body.confirm !== '1') {
    return res.status(422).render('public/inscription/step5', {
      title: 'Inscrire mon enfant', step: 5, state,
      level: one('SELECT * FROM levels WHERE id = ?', [app.level_id]),
      methods: C.PAYMENT_METHODS, pageScript: '/js/inscription.js',
      requirements: state.requirements, docsByReq: state.docsByReq,
      errors: { confirm: 'Vous devez certifier l’exactitude des informations avant de soumettre.' },
    });
  }
  if (state.missing.length || !app.payment_method || !app.payment_proof_path) {
    return res.redirect('/inscription/documents');
  }

  const year = currentYear();
  const yearLabel = year ? year.label.slice(0, 4) : String(new Date().getFullYear());
  const reference = nextReference(yearLabel);

  exec(`UPDATE applications SET reference=?, status=?, payment_status=?, payment_amount=?, submitted_at=?, updated_at=? WHERE id=?`,
    [reference, C.APP_STATUS.PAYMENT_PENDING, C.PAYMENT_STATUS.PENDING, settings.school().feeAmount, now(), now(), app.id]);

  exec('INSERT INTO payments (id,application_id,method,amount,proof_path,status,note,created_at) VALUES (?,?,?,?,?,?,?,?)',
    [uid(), app.id, app.payment_method, settings.school().feeAmount, app.payment_proof_path, C.PAYMENT_STATUS.PENDING, '', now()]);

  exec('INSERT INTO application_events (id,application_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?)',
    [uid(), app.id, 'Parent', 'submitted', `Candidature soumise (${reference}). Paiement déclaré par ${C.PAYMENT_METHODS[app.payment_method] || app.payment_method}.`, now()]);

  // Code d'accès au suivi : affiché une seule fois, jamais stocké en clair.
  const code = accessCode();
  exec('INSERT INTO content_pages (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    [`access_code:${app.id}`, require('../lib/helpers').sha256(code)]);

  clearDraftCookie(res);

  const full = one('SELECT * FROM applications WHERE id = ?', [app.id]);
  await notify.emit('application_submitted', full, {});

  res.render('public/inscription/done', {
    title: 'Candidature envoyée', reference, code, app: full, pageScript: null,
  });
});

/** Référence séquentielle annuelle : FS-2026-00001 (transactionnelle). */
function nextReference(yearLabel) {
  const prefix = `FS-${yearLabel}-`;
  const { tx, one: q1, exec: x } = require('../lib/db');
  return tx(() => {
    const last = q1('SELECT reference FROM applications WHERE reference LIKE ? ORDER BY reference DESC LIMIT 1', [prefix + '%']);
    const n = last ? parseInt(last.reference.slice(prefix.length), 10) + 1 : 1;
    return prefix + String(n).padStart(5, '0');
  });
}

module.exports = router;

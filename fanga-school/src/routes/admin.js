'use strict';
/** Tableau de bord administrateur & super administrateur. */
const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const { all, one, exec, now, uid } = require('../lib/db');
const settings = require('../lib/settings');
const auth = require('../lib/auth');
const storage = require('../lib/storage');
const notify = require('../lib/notify');
const { clean, esc, slugify, fmtMoney } = require('../lib/helpers');
const C = require('../lib/constants');

const router = express.Router();
const uploadImg = multer({ storage: multer.memoryStorage(), limits: { fileSize: storage.MAX_IMAGE_BYTES, files: 4 } });
const uploadDoc = multer({ storage: multer.memoryStorage(), limits: { fileSize: storage.MAX_DOC_BYTES, files: 1 } });

/* ------------------------------------------------------------------ Utils */
const { renderWith } = require('../lib/render');

/** Rendu d'une page d'administration : contenu + coquille commune. */
function adminRender(res, view, data) {
  renderWith(res, 'admin/_layout', view, data);
}

/** Redirection avec message flash stocké en cookie (jamais dans l'URL). */
const redirect = (res, path, ok, err) => {
  if (ok || err) res.flash('admin', ok ? 'ok' : 'err', ok || err);
  res.redirect(path);
};

/** Protection CSRF : le jeton est lié à la session. */
function csrfCheck(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const token = req.body && req.body._csrf ? String(req.body._csrf) : (req.get('x-csrf-token') || '');
  if (!req.csrf || token.length !== req.csrf.length || !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(req.csrf))) {
    const err = new Error('Jeton de sécurité invalide ou expiré. Rechargez la page puis réessayez.');
    err.status = 403;
    return next(err);
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    if (req.path === '/connexion') return next();
    res.flash('admin', 'err', 'Veuillez vous connecter pour accéder à l’administration.');
    return res.redirect('/admin/connexion');
  }
  next();
}
function requirePerm(code) {
  return (req, res, next) => {
    if (!auth.can(req.user, code)) {
      res.status(403);
      return adminRender(res, 'admin/forbidden', { title: 'Accès refusé', pageScript: null });
    }
    next();
  };
}

/* ------------------------------------------------------------------ Auth */
router.get('/connexion', (req, res) => {
  if (req.user) return res.redirect('/admin');
  renderWith(res, 'admin/_bare', 'admin/login', { title: 'Connexion', authPage: true, pageScript: null, email: req.query.email || '' });
});

router.post('/connexion', (req, res, next) => {
  const email = clean(req.body.email, 160).toLowerCase();
  const password = String(req.body.password || '');
  const maxAttempts = settings.getInt('max_login_attempts', 5);
  const lockMinutes = settings.getInt('login_lock_minutes', 15);

  const limit = auth.rateLimit(`login:${req.ip}`, maxAttempts * 3, lockMinutes);
  if (!limit.allowed) {
    return renderWith(res, 'admin/_bare', 'admin/login', {
      title: 'Connexion', authPage: true, email, pageScript: null,
      error: `Trop de tentatives depuis cette connexion. Réessayez dans ${limit.retryAfter} minutes.`,
    }, 429);
  }

  const user = one('SELECT u.*, r.code AS role_code FROM users u JOIN roles r ON r.id=u.role_id WHERE u.email = ?', [email]);
  const fail = () => renderWith(res, 'admin/_bare', 'admin/login', {
    title: 'Connexion', authPage: true, email, pageScript: null,
    error: 'Identifiants incorrects.',
  }, 401);

  if (!user) return fail();
  if (!user.is_active) {
    return renderWith(res, 'admin/_bare', 'admin/login', {
      title: 'Connexion', authPage: true, email, pageScript: null,
      error: 'Ce compte est désactivé. Contactez le super administrateur.',
    }, 403);
  }
  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    return renderWith(res, 'admin/_bare', 'admin/login', {
      title: 'Connexion', authPage: true, email, pageScript: null,
      error: 'Compte temporairement verrouillé après plusieurs échecs. Réessayez plus tard.',
    }, 423);
  }
  if (!auth.verifyPassword(password, user.password_hash)) {
    const attempts = (user.failed_attempts || 0) + 1;
    const lock = attempts >= maxAttempts ? new Date(Date.now() + lockMinutes * 60000).toISOString() : null;
    exec('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', [attempts, lock, user.id]);
    if (lock) {
      exec('INSERT INTO activity_logs (id,user_id,user_name,action,target,details,ip,created_at) VALUES (?,?,?,?,?,?,?,?)',
        [uid(), user.id, user.full_name, 'login_locked', email, `${attempts} échecs consécutifs`, req.ip || '', now()]);
    }
    return fail();
  }

  exec('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = ? WHERE id = ?', [now(), user.id]);
  const s = auth.createSession(user.id, req);
  auth.setSessionCookie(res, s.id, req.secure || process.env.NODE_ENV === 'production');
  req.user = { ...user, role_code: user.role_code };
  auth.logActivity(req, 'login', user.email, `Connexion réussie (${user.role_code})`);
  if (user.must_change_password) {
    res.flash('admin', 'ok', 'Pour votre sécurité, choisissez un nouveau mot de passe.');
    return res.redirect('/admin/mot-de-passe');
  }
  res.redirect('/admin');
});

router.post('/deconnexion', (req, res) => {
  if (req.user) auth.logActivity(req, 'logout', req.user.email);
  auth.destroySession(req.sid);
  auth.clearSessionCookie(res);
  res.redirect('/admin/connexion');
});

router.get('/mot-de-passe', requireAuth, (req, res) => {
  adminRender(res, 'admin/password', { title: 'Mot de passe', pageScript: null, errors: {} });
});
router.post('/mot-de-passe', requireAuth, csrfCheck, (req, res) => {
  const cur = String(req.body.current_password || '');
  const pw = String(req.body.new_password || '');
  const pw2 = String(req.body.confirm_password || '');
  const errors = [];
  if (!auth.verifyPassword(cur, req.user.password_hash)) errors.push('Mot de passe actuel incorrect.');
  errors.push(...auth.passwordIssues(pw, pw2));
  if (errors.length) {
    return adminRender(res.status(422), 'admin/password', { title: 'Mot de passe', pageScript: null, errors: { list: errors } });
  }
  exec('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?',
    [auth.hashPassword(pw), now(), req.user.id]);
  // invalide les autres sessions
  exec('DELETE FROM sessions WHERE user_id = ? AND id <> ?', [req.user.id, req.sid]);
  auth.logActivity(req, 'password_changed', req.user.email);
  redirect(res, '/admin', 'Mot de passe modifié.');
});

router.get('/mot-de-passe-oublie', (req, res) => {
  renderWith(res, 'admin/_bare', 'admin/forgot', { title: 'Mot de passe oublié', authPage: true, pageScript: null, sent: req.query.sent === '1' });
});
router.post('/mot-de-passe-oublie', (req, res) => {
  const email = clean(req.body.email, 160).toLowerCase();
  const user = one('SELECT * FROM users WHERE email = ? AND is_active = 1', [email]);
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    exec('INSERT INTO password_resets (id,user_id,token_hash,expires_at,used_at,created_at) VALUES (?,?,?,?,NULL,?)',
      [uid(), user.id, crypto.createHash('sha256').update(token).digest('hex'), new Date(Date.now() + 60 * 60000).toISOString(), now()]);
    const base = settings.get('public_url', '') || process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
    const link = `${base}/admin/reinitialiser?token=${token}`;
    console.log(`[réinitialisation] ${email} → ${link}`);
    if (notify.smtpConfigured()) {
      notify.emit('password_reset', null, { parent: user.full_name, lien: link }).catch(() => {});
    }
    exec('INSERT INTO activity_logs (id,user_id,user_name,action,target,details,ip,created_at) VALUES (?,?,?,?,?,?,?,?)',
      [uid(), user.id, user.full_name, 'password_reset_requested', email, 'Demande de réinitialisation', req.ip || '', now()]);
  }
  res.redirect('/admin/mot-de-passe-oublie?sent=1');
});
router.get('/reinitialiser', (req, res) => {
  const token = String(req.query.token || '');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const row = one('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?', [hash, now()]);
  renderWith(res, 'admin/_bare', 'admin/reset', {
    title: 'Nouveau mot de passe', authPage: true, pageScript: null,
    token: row ? token : '', valid: !!row, errors: {},
  });
});
router.post('/reinitialiser', (req, res) => {
  const token = String(req.body.token || '');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const row = one('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?', [hash, now()]);
  const pw = String(req.body.new_password || '');
  const pw2 = String(req.body.confirm_password || '');
  const issues = auth.passwordIssues(pw, pw2);
  if (!row || issues.length) {
    return renderWith(res, 'admin/_bare', 'admin/reset', {
      title: 'Nouveau mot de passe', authPage: true, pageScript: null,
      token: row ? token : '', valid: !!row, errors: { list: !row ? ['Lien invalide ou expiré.'] : issues },
    }, 422);
  }
  exec('UPDATE users SET password_hash = ?, must_change_password = 0, failed_attempts = 0, locked_until = NULL WHERE id = ?',
    [auth.hashPassword(pw), row.user_id]);
  exec('UPDATE password_resets SET used_at = ? WHERE id = ?', [now(), row.id]);
  exec('DELETE FROM sessions WHERE user_id = ?', [row.user_id]);
  redirect(res, '/admin/connexion', 'Mot de passe défini. Vous pouvez vous connecter.');
});

// Toutes les routes suivantes exigent une session
router.use(requireAuth);
router.use(csrfCheck);

/* ---------------------------------------------------------------- Dashboard */
router.get('/', (req, res) => {
  const yearId = req.query.annee || '';
  const years = all('SELECT * FROM academic_years ORDER BY label DESC');
  const current = one('SELECT * FROM academic_years WHERE is_current = 1') || years[0];
  const yid = yearId || (current ? current.id : '');

  const scope = yid ? ' AND academic_year_id = ?' : '';
  const p = yid ? [yid] : [];
  const count = (where, params = []) => one(`SELECT COUNT(*) c FROM applications WHERE 1=1 ${scope} ${where}`, [...p, ...params]).c;
  const total = count('');
  const stats = {
    total,
    pending: count("AND status IN ('submitted','payment_pending','under_review','docs_requested')"),
    accepted: count("AND status = 'accepted'"),
    rejected: count("AND status = 'rejected'"),
    payPending: count("AND payment_status = 'pending' AND submitted_at IS NOT NULL"),
    payConfirmed: count("AND payment_status = 'confirmed'"),
    enrolled: one(`SELECT COUNT(*) c FROM enrollments e JOIN applications a ON a.id = e.application_id WHERE 1=1 ${yid ? 'AND a.academic_year_id = ?' : ''}`, p).c,
    revenue: one(`SELECT COALESCE(SUM(payment_amount),0) s FROM applications WHERE payment_status='confirmed' ${scope}`, p).s,
  };
  const byStatus = all(`SELECT status, COUNT(*) c FROM applications WHERE 1=1 ${scope} GROUP BY status`, p);
  const byClass = all(`SELECT cl.name, COUNT(e.id) c FROM classes cl LEFT JOIN enrollments e ON e.class_id = cl.id
                        WHERE 1=1 ${yid ? 'AND cl.academic_year_id = ?' : ''} GROUP BY cl.id ORDER BY cl.name`, p);
  const byLevel = all(`SELECT l.label, COUNT(a.id) c FROM applications a JOIN levels l ON l.id = a.level_id
                        WHERE a.submitted_at IS NOT NULL ${scope} GROUP BY l.id ORDER BY l.sort_order`, p);
  const recent = all(`SELECT a.*, pa.full_name AS parent_name FROM applications a LEFT JOIN parents pa ON pa.id = a.parent_id
                       WHERE a.submitted_at IS NOT NULL ${scope} ORDER BY a.submitted_at DESC LIMIT 8`, p);
  const monthly = all(`SELECT substr(submitted_at,1,7) m, COUNT(*) c FROM applications
                        WHERE submitted_at IS NOT NULL ${scope} GROUP BY m ORDER BY m DESC LIMIT 6`, p).reverse();
  const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  adminRender(res, 'admin/dashboard', {
    title: 'Tableau de bord', pageScript: null,
    stats, byStatus, byClass, byLevel, recent, monthly, months, years, yid,
  });
});


/* ------------------------------------------------------------ Candidatures */
router.get('/candidatures', requirePerm('applications.view'), (req, res) => {
  const q = clean(req.query.q, 80);
  const statut = clean(req.query.statut, 30);
  const paiement = clean(req.query.paiement, 30);
  const annee = clean(req.query.annee, 60);
  const where = ["a.submitted_at IS NOT NULL"];
  const params = [];
  if (q) {
    where.push('(a.reference LIKE ? OR a.student_last_name LIKE ? OR a.student_first_names LIKE ? OR pa.full_name LIKE ? OR pa.phone LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (statut && C.APP_STATUS_LABELS[statut]) { where.push('a.status = ?'); params.push(statut); }
  if (paiement && C.PAYMENT_STATUS_LABELS[paiement]) { where.push('a.payment_status = ?'); params.push(paiement); }
  if (annee) { where.push('a.academic_year_id = ?'); params.push(annee); }

  const rows = all(
    `SELECT a.*, pa.full_name AS parent_name, pa.phone AS parent_phone, pa.email AS parent_email, l.label AS level_label
       FROM applications a
       LEFT JOIN parents pa ON pa.id = a.parent_id
       LEFT JOIN levels l ON l.id = a.level_id
      WHERE ${where.join(' AND ')} ORDER BY a.submitted_at DESC LIMIT 500`, params
  );
  const photoOf = (appId) => one(
    `SELECT d.* FROM application_documents d JOIN required_documents r ON r.id = d.required_document_id
      WHERE d.application_id = ? AND r.code = 'photo' LIMIT 1`, [appId]);
  const years = all('SELECT * FROM academic_years ORDER BY label DESC');
  adminRender(res, 'admin/applications', {
    title: 'Candidatures', pageScript: null, rows, years, photoOf, q, statut, paiement, annee,
  });
});

router.get('/candidatures/:id', requirePerm('applications.view'), (req, res) => {
  const app = one('SELECT * FROM applications WHERE id = ?', [req.params.id]);
  if (!app) { res.status(404); return adminRender(res, 'admin/404', { title: 'Introuvable', pageScript: null }); }
  const parent = one('SELECT * FROM parents WHERE id = ?', [app.parent_id]);
  const level = one('SELECT * FROM levels WHERE id = ?', [app.level_id]);
  const cls = app.class_id ? one('SELECT * FROM classes WHERE id = ?', [app.class_id]) : null;
  const docs = all(`SELECT d.*, r.code AS req_code, r.is_required FROM application_documents d
                     LEFT JOIN required_documents r ON r.id = d.required_document_id
                    WHERE d.application_id = ? ORDER BY d.uploaded_at`, [app.id]);
  const requirements = all('SELECT * FROM required_documents WHERE is_active = 1 ORDER BY sort_order');
  const events = all('SELECT * FROM application_events WHERE application_id = ? ORDER BY created_at DESC', [app.id]);
  const payments = all('SELECT * FROM payments WHERE application_id = ? ORDER BY created_at DESC', [app.id]);
  const requests = all('SELECT * FROM application_requests WHERE application_id = ? ORDER BY created_at DESC', [app.id]);
  const classes = all('SELECT * FROM classes WHERE is_archived = 0 AND academic_year_id = ? ORDER BY name', [app.academic_year_id]);
  const notifications = all('SELECT * FROM notifications WHERE application_id = ? ORDER BY created_at DESC LIMIT 12', [app.id]);
  const year = one('SELECT * FROM academic_years WHERE id = ?', [app.academic_year_id]);
  adminRender(res, 'admin/application-detail', {
    title: `Dossier ${app.reference}`, pageScript: null,
    app, parent, level, cls, docs, requirements, events, payments, requests, classes, notifications,
    yearLabel: year ? year.label : '—',
  });
});

/** Acceptation : classe obligatoire. */
router.post('/candidatures/:id/accepter', requirePerm('applications.decide'), async (req, res) => {
  const app = one('SELECT * FROM applications WHERE id = ?', [req.params.id]);
  if (!app) return redirect(res, '/admin/candidatures', null, 'Dossier introuvable.');
  const classId = clean(req.body.class_id, 60);
  const note = clean(req.body.note, 2000);
  const cls = classId ? one('SELECT * FROM classes WHERE id = ?', [classId]) : null;
  if (!cls) return redirect(res, `/admin/candidatures/${app.id}`, null, 'Sélectionnez une classe pour accepter la candidature.');

  const enrolled = one('SELECT COUNT(*) c FROM enrollments WHERE class_id = ?', [cls.id]).c;
  if (enrolled >= cls.capacity) return redirect(res, `/admin/candidatures/${app.id}`, null, `La classe ${cls.name} est complète (${cls.capacity} places).`);

  exec('UPDATE applications SET status=?, decision_note=?, rejection_reason=NULL, decided_by=?, decided_at=?, class_id=?, updated_at=? WHERE id=?',
    [C.APP_STATUS.ACCEPTED, note, req.user.id, now(), cls.id, now(), app.id]);
  const existing = one('SELECT * FROM enrollments WHERE application_id = ? AND academic_year_id = ?', [app.id, app.academic_year_id]);
  if (existing) {
    exec('UPDATE enrollments SET class_id = ? WHERE id = ?', [cls.id, existing.id]);
  } else {
    exec('INSERT INTO enrollments (id,student_id,application_id,class_id,academic_year_id,enrolled_at) VALUES (?,?,?,?,?,?)',
      [uid(), app.id, app.id, cls.id, app.academic_year_id, now()]);
  }
  exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
    [uid(), app.id, req.user.id, req.user.full_name, 'accepted', `Candidature acceptée. Classe ${cls.name}.${note ? ' Observation : ' + note : ''}`, now()]);
  auth.logActivity(req, 'application_accepted', app.reference, `Classe ${cls.name}`);
  await notify.emit('accepted', app, { motif: '', classe: cls.name });
  await notify.emit('class_assigned', app, { classe: cls.name });
  redirect(res, `/admin/candidatures/${app.id}`, `Candidature acceptée et élève affecté à ${cls.name}.`);
});

router.post('/candidatures/:id/rejeter', requirePerm('applications.decide'), async (req, res) => {
  const app = one('SELECT * FROM applications WHERE id = ?', [req.params.id]);
  if (!app) return redirect(res, '/admin/candidatures', null, 'Dossier introuvable.');
  const reason = clean(req.body.reason, 2000);
  if (reason.length < 10) return redirect(res, `/admin/candidatures/${app.id}`, null, 'Le motif de rejet est obligatoire (10 caractères minimum).');
  exec('UPDATE applications SET status=?, rejection_reason=?, decision_note=?, decided_by=?, decided_at=?, updated_at=? WHERE id=?',
    [C.APP_STATUS.REJECTED, reason, clean(req.body.note, 2000), req.user.id, now(), now(), app.id]);
  exec('DELETE FROM enrollments WHERE application_id = ?', [app.id]);
  exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
    [uid(), app.id, req.user.id, req.user.full_name, 'rejected', `Candidature rejetée. Motif : ${reason}`, now()]);
  auth.logActivity(req, 'application_rejected', app.reference, reason);
  await notify.emit('rejected', app, { motif: reason });
  redirect(res, `/admin/candidatures/${app.id}`, 'Candidature rejetée ; le motif a été enregistré et notifié.');
});

router.post('/candidatures/:id/demander', requirePerm('applications.decide'), async (req, res) => {
  const app = one('SELECT * FROM applications WHERE id = ?', [req.params.id]);
  if (!app) return redirect(res, '/admin/candidatures', null, 'Dossier introuvable.');
  const msg = clean(req.body.message, 2000);
  if (msg.length < 5) return redirect(res, `/admin/candidatures/${app.id}`, null, 'Précisez la demande adressée au parent.');
  exec('INSERT INTO application_requests (id,application_id,requested_by,message,is_resolved,created_at) VALUES (?,?,?,?,0,?)',
    [uid(), app.id, req.user.id, msg, now()]);
  exec('UPDATE applications SET status=?, updated_at=? WHERE id=?', [C.APP_STATUS.DOCS_REQUESTED, now(), app.id]);
  exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
    [uid(), app.id, req.user.id, req.user.full_name, 'docs_requested', msg, now()]);
  auth.logActivity(req, 'documents_requested', app.reference, msg);
  await notify.emit('document_requested', app, { motif: msg });
  redirect(res, `/admin/candidatures/${app.id}`, 'Demande envoyée au parent.');
});

router.post('/candidatures/:id/examen', requirePerm('applications.decide'), async (req, res) => {
  const app = one('SELECT * FROM applications WHERE id = ?', [req.params.id]);
  if (!app) return redirect(res, '/admin/candidatures', null, 'Dossier introuvable.');
  exec('UPDATE applications SET status=?, updated_at=? WHERE id=?', [C.APP_STATUS.UNDER_REVIEW, now(), app.id]);
  exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
    [uid(), app.id, req.user.id, req.user.full_name, 'under_review', 'Dossier mis en cours d’examen.', now()]);
  auth.logActivity(req, 'application_under_review', app.reference);
  await notify.emit('under_review', app, {});
  redirect(res, `/admin/candidatures/${app.id}`, 'Dossier marqué en cours d’examen.');
});

/** Vérification du paiement (accepter / rejeter la preuve). */
router.post('/candidatures/:id/paiement', requirePerm('payments.verify'), async (req, res) => {
  const app = one('SELECT * FROM applications WHERE id = ?', [req.params.id]);
  if (!app) return redirect(res, '/admin/candidatures', null, 'Dossier introuvable.');
  const action = clean(req.body.action, 20);
  const note = clean(req.body.note, 1500);
  if (action === 'confirmer') {
    exec(`UPDATE applications SET payment_status=?, payment_note=?, payment_reviewed_by=?, payment_reviewed_at=?, updated_at=?,
          status = CASE WHEN status IN ('submitted','payment_pending') THEN 'payment_confirmed' ELSE status END WHERE id=?`,
      [C.PAYMENT_STATUS.CONFIRMED, note, req.user.id, now(), now(), app.id]);
    exec("UPDATE payments SET status=?, note=?, reviewed_by=?, reviewed_at=? WHERE application_id=? AND status='pending'",
      [C.PAYMENT_STATUS.CONFIRMED, note, req.user.id, now(), app.id]);
    exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
      [uid(), app.id, req.user.id, req.user.full_name, 'payment_confirmed', `Paiement confirmé.${note ? ' ' + note : ''}`, now()]);
    auth.logActivity(req, 'payment_confirmed', app.reference, note);
    await notify.emit('payment_confirmed', app, {});
    return redirect(res, `/admin/candidatures/${app.id}`, 'Paiement confirmé.');
  }
  if (action === 'rejeter') {
    if (note.length < 5) return redirect(res, `/admin/candidatures/${app.id}`, null, 'Indiquez une observation expliquant le rejet de la preuve.');
    exec(`UPDATE applications SET payment_status=?, payment_note=?, payment_reviewed_by=?, payment_reviewed_at=?, updated_at=? WHERE id=?`,
      [C.PAYMENT_STATUS.REJECTED, note, req.user.id, now(), now(), app.id]);
    exec("UPDATE payments SET status=?, note=?, reviewed_by=?, reviewed_at=? WHERE application_id=? AND status='pending'",
      [C.PAYMENT_STATUS.REJECTED, note, req.user.id, now(), app.id]);
    exec('INSERT INTO application_requests (id,application_id,requested_by,message,is_resolved,created_at) VALUES (?,?,?,?,0,?)',
      [uid(), app.id, req.user.id, `Preuve de paiement rejetée : ${note}`, now()]);
    exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
      [uid(), app.id, req.user.id, req.user.full_name, 'payment_rejected', `Preuve de paiement rejetée : ${note}`, now()]);
    auth.logActivity(req, 'payment_rejected', app.reference, note);
    await notify.emit('payment_rejected', app, { motif: note });
    return redirect(res, `/admin/candidatures/${app.id}`, 'Preuve rejetée ; le parent est invité à en transmettre une nouvelle.');
  }
  redirect(res, `/admin/candidatures/${app.id}`, null, 'Action inconnue.');
});

/** Documents privés : prévisualisation et téléchargement (authentifié). */
router.get('/documents/:id/:mode(preview|download)', requirePerm('applications.view'), (req, res) => {
  const doc = one('SELECT * FROM application_documents WHERE id = ?', [req.params.id]);
  if (!doc) return res.status(404).end();
  const abs = storage.privatePath(doc.file_path);
  if (!abs) return res.status(404).end();
  const safeName = (doc.original_name || 'document').replace(/[^\w.\-]/g, '_');
  res.set('Content-Type', doc.mime_type);
  res.set('Content-Disposition', `${req.params.mode === 'download' ? 'attachment' : 'inline'}; filename="${safeName}"`);
  auth.logActivity(req, 'document_' + req.params.mode, doc.id, `${doc.label_snapshot} (dossier ${doc.application_id})`);
  res.sendFile(abs);
});

router.get('/paiements/:id/preuve', requirePerm('payments.verify'), (req, res) => {
  const app = one('SELECT * FROM applications WHERE id = ?', [req.params.id]);
  if (!app || !app.payment_proof_path) return res.status(404).end();
  const abs = storage.privatePath(app.payment_proof_path);
  if (!abs) return res.status(404).end();
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `inline; filename="preuve-${app.reference}.pdf"`);
  res.sendFile(abs);
});

/* ---------------------------------------------------------------- Paiements */
router.get('/paiements', requirePerm('payments.verify'), (req, res) => {
  const statut = clean(req.query.statut, 20) || 'pending';
  const rows = all(
    `SELECT a.*, pa.full_name AS parent_name, pa.phone AS parent_phone
       FROM applications a LEFT JOIN parents pa ON pa.id = a.parent_id
      WHERE a.submitted_at IS NOT NULL AND a.payment_status = ? ORDER BY a.submitted_at ASC`,
    [statut]
  );
  const counts = {
    pending: one("SELECT COUNT(*) c FROM applications WHERE payment_status='pending' AND submitted_at IS NOT NULL").c,
    confirmed: one("SELECT COUNT(*) c FROM applications WHERE payment_status='confirmed'").c,
    rejected: one("SELECT COUNT(*) c FROM applications WHERE payment_status='rejected'").c,
  };
  adminRender(res, 'admin/payments', { title: 'Paiements', pageScript: null, rows, statut, counts });
});

/* ------------------------------------------------------------------- Élèves */
router.get('/eleves', requirePerm('students.manage'), (req, res) => {
  const annee = clean(req.query.annee, 60);
  const classe = clean(req.query.classe, 60);
  const years = all('SELECT * FROM academic_years ORDER BY label DESC');
  const classes = all(`SELECT * FROM classes WHERE is_archived = 0 ${annee ? 'AND academic_year_id = ?' : ''} ORDER BY name`, annee ? [annee] : []);
  const params = [];
  const where = ["a.status = 'accepted'"];
  if (annee) { where.push('a.academic_year_id = ?'); params.push(annee); }
  if (classe) { where.push('e.class_id = ?'); params.push(classe); }
  const rows = all(
    `SELECT a.*, pa.full_name AS parent_name, pa.phone AS parent_phone, c.name AS class_name, ay.label AS year_label, e.enrolled_at
       FROM applications a
       LEFT JOIN parents pa ON pa.id = a.parent_id
       LEFT JOIN enrollments e ON e.application_id = a.id
       LEFT JOIN classes c ON c.id = e.class_id
       LEFT JOIN academic_years ay ON ay.id = a.academic_year_id
      WHERE ${where.join(' AND ')} ORDER BY c.name, a.student_last_name`, params
  );
  const photoOf = (id) => one(`SELECT d.* FROM application_documents d JOIN required_documents r ON r.id=d.required_document_id WHERE d.application_id=? AND r.code='photo' LIMIT 1`, [id]);
  adminRender(res, 'admin/students', { title: 'Élèves admis', pageScript: null, rows, years, classes, annee, classe, photoOf });
});

router.get('/eleves/:id', requirePerm('students.manage'), (req, res) => {
  const app = one("SELECT * FROM applications WHERE id = ? AND status = 'accepted'", [req.params.id]);
  if (!app) { res.status(404); return adminRender(res, 'admin/404', { title: 'Introuvable', pageScript: null }); }
  const parent = one('SELECT * FROM parents WHERE id = ?', [app.parent_id]);
  const level = one('SELECT * FROM levels WHERE id = ?', [app.level_id]);
  const enrollment = one('SELECT * FROM enrollments WHERE application_id = ?', [app.id]);
  const cls = enrollment ? one('SELECT * FROM classes WHERE id = ?', [enrollment.class_id]) : null;
  const year = one('SELECT * FROM academic_years WHERE id = ?', [app.academic_year_id]);
  const docs = all('SELECT * FROM application_documents WHERE application_id = ?', [app.id]);
  const classes = all('SELECT * FROM classes WHERE is_archived = 0 AND academic_year_id = ? ORDER BY name', [app.academic_year_id]);
  const photo = docs.find((d) => d.label_snapshot && /photo/i.test(d.label_snapshot));
  adminRender(res, 'admin/student', { title: 'Fiche élève', pageScript: null, app, parent, level, enrollment, cls, year, docs, classes, photo });
});

router.post('/eleves/:id/classe', requirePerm('students.manage'), (req, res) => {
  const app = one("SELECT * FROM applications WHERE id = ? AND status='accepted'", [req.params.id]);
  if (!app) return redirect(res, '/admin/eleves', null, 'Élève introuvable.');
  const cls = one('SELECT * FROM classes WHERE id = ? AND is_archived = 0', [clean(req.body.class_id, 60)]);
  if (!cls) return redirect(res, `/admin/eleves/${app.id}`, null, 'Classe invalide.');
  if (cls.academic_year_id !== app.academic_year_id) return redirect(res, `/admin/eleves/${app.id}`, null, 'La classe n’appartient pas à la même année scolaire.');
  const enrolled = one('SELECT COUNT(*) c FROM enrollments WHERE class_id = ? AND application_id <> ?', [cls.id, app.id]).c;
  if (enrolled >= cls.capacity) return redirect(res, `/admin/eleves/${app.id}`, null, `Classe complète (${cls.capacity} places).`);

  const existing = one('SELECT * FROM enrollments WHERE application_id = ? AND academic_year_id = ?', [app.id, app.academic_year_id]);
  if (existing) exec('UPDATE enrollments SET class_id = ? WHERE id = ?', [cls.id, existing.id]);
  else exec('INSERT INTO enrollments (id,student_id,application_id,class_id,academic_year_id,enrolled_at) VALUES (?,?,?,?,?,?)',
    [uid(), app.id, app.id, cls.id, app.academic_year_id, now()]);
  exec('UPDATE applications SET class_id = ?, updated_at = ? WHERE id = ?', [cls.id, now(), app.id]);
  exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
    [uid(), app.id, req.user.id, req.user.full_name, 'class_changed', `Affectation à la classe ${cls.name}.`, now()]);
  auth.logActivity(req, 'class_assigned', app.reference, cls.name);
  notify.emit('class_assigned', app, { classe: cls.name }).catch(() => {});
  redirect(res, `/admin/eleves/${app.id}`, `Élève affecté à ${cls.name}.`);
});

/* ------------------------------------------------------------------ Classes */
router.get('/classes', requirePerm('classes.manage'), (req, res) => {
  const years = all('SELECT * FROM academic_years ORDER BY label DESC');
  const yearId = clean(req.query.annee, 60) || (one('SELECT id FROM academic_years WHERE is_current = 1') || {}).id;
  const classes = all(
    `SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) AS enrolled,
            l.label AS level_label, ay.label AS year_label
       FROM classes c LEFT JOIN levels l ON l.id = c.level_id LEFT JOIN academic_years ay ON ay.id = c.academic_year_id
      WHERE c.academic_year_id = ? ORDER BY c.is_archived, c.name`, [yearId]
  );
  const levels = all('SELECT * FROM levels WHERE is_active = 1 ORDER BY sort_order');
  adminRender(res, 'admin/classes', { title: 'Classes', pageScript: null, classes, years, yearId, levels });
});

router.post('/classes', requirePerm('classes.manage'), (req, res) => {
  const name = clean(req.body.name, 80);
  const yearId = clean(req.body.academic_year_id, 60);
  const capacity = Math.max(1, Math.min(200, parseInt(req.body.capacity, 10) || 30));
  if (!name) return redirect(res, '/admin/classes', null, 'Indiquez le nom de la classe.');
  if (!one('SELECT id FROM academic_years WHERE id = ?', [yearId])) return redirect(res, '/admin/classes', null, 'Année scolaire invalide.');
  if (one('SELECT id FROM classes WHERE academic_year_id = ? AND name = ?', [yearId, name])) {
    return redirect(res, `/admin/classes?annee=${yearId}`, null, 'Une classe porte déjà ce nom pour cette année.');
  }
  exec('INSERT INTO classes (id,name,academic_year_id,level_id,capacity,is_archived,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?)',
    [uid(), name, yearId, clean(req.body.level_id, 60) || null, capacity, now(), now()]);
  auth.logActivity(req, 'class_created', name, `Capacité ${capacity}`);
  redirect(res, `/admin/classes?annee=${yearId}`, 'Classe créée.');
});

router.post('/classes/:id', requirePerm('classes.manage'), (req, res) => {
  const cls = one('SELECT * FROM classes WHERE id = ?', [req.params.id]);
  if (!cls) return redirect(res, '/admin/classes', null, 'Classe introuvable.');
  const name = clean(req.body.name, 80) || cls.name;
  const capacity = Math.max(1, Math.min(200, parseInt(req.body.capacity, 10) || cls.capacity));
  const dup = one('SELECT id FROM classes WHERE academic_year_id = ? AND name = ? AND id <> ?', [cls.academic_year_id, name, cls.id]);
  if (dup) return redirect(res, `/admin/classes?annee=${cls.academic_year_id}`, null, 'Une autre classe porte déjà ce nom.');
  const enrolled = one('SELECT COUNT(*) c FROM enrollments WHERE class_id = ?', [cls.id]).c;
  if (capacity < enrolled) return redirect(res, `/admin/classes?annee=${cls.academic_year_id}`, null, `Capacité inférieure au nombre d’élèves déjà affectés (${enrolled}).`);
  exec('UPDATE classes SET name=?, capacity=?, level_id=?, updated_at=? WHERE id=?',
    [name, capacity, clean(req.body.level_id, 60) || cls.level_id, now(), cls.id]);
  auth.logActivity(req, 'class_updated', name, `Capacité ${capacity}`);
  redirect(res, `/admin/classes?annee=${cls.academic_year_id}`, 'Classe modifiée.');
});

router.post('/classes/:id/archiver', requirePerm('classes.manage'), (req, res) => {
  const cls = one('SELECT * FROM classes WHERE id = ?', [req.params.id]);
  if (!cls) return redirect(res, '/admin/classes', null, 'Classe introuvable.');
  const archived = req.body.archived === '1' ? 1 : 0;
  exec('UPDATE classes SET is_archived = ?, updated_at = ? WHERE id = ?', [archived, now(), cls.id]);
  auth.logActivity(req, archived ? 'class_archived' : 'class_restored', cls.name);
  redirect(res, `/admin/classes?annee=${cls.academic_year_id}`, archived ? 'Classe archivée.' : 'Classe réactivée.');
});

router.post('/classes/:id/supprimer', requirePerm('classes.manage'), (req, res) => {
  const cls = one('SELECT * FROM classes WHERE id = ?', [req.params.id]);
  if (!cls) return redirect(res, '/admin/classes', null, 'Classe introuvable.');
  const enrolled = one('SELECT COUNT(*) c FROM enrollments WHERE class_id = ?', [cls.id]).c;
  if (enrolled) return redirect(res, `/admin/classes?annee=${cls.academic_year_id}`, null, `Impossible de supprimer : ${enrolled} élève(s) y sont affectés. Archivez la classe.`);
  exec('UPDATE applications SET class_id = NULL WHERE class_id = ?', [cls.id]);
  exec('DELETE FROM classes WHERE id = ?', [cls.id]);
  auth.logActivity(req, 'class_deleted', cls.name);
  redirect(res, `/admin/classes?annee=${cls.academic_year_id}`, 'Classe supprimée.');
});


/* ----------------------------------------------------------- Années scolaires */
router.get('/annees', requirePerm('classes.manage'), (req, res) => {
  const years = all(`SELECT ay.*,
      (SELECT COUNT(*) FROM applications a WHERE a.academic_year_id = ay.id) AS applications,
      (SELECT COUNT(*) FROM classes c WHERE c.academic_year_id = ay.id) AS classes
    FROM academic_years ay ORDER BY ay.label DESC`);
  adminRender(res, 'admin/years', { title: 'Années scolaires', pageScript: null, years });
});

router.post('/annees', requirePerm('classes.manage'), (req, res) => {
  const label = clean(req.body.label, 20);
  if (!/^\d{4}-\d{4}$/.test(label)) {
    return redirect(res, '/admin/annees', null, 'Format attendu : 2026-2027.');
  }
  const [start, end] = label.split('-').map(Number);
  if (end !== start + 1) return redirect(res, '/admin/annees', null, 'Les deux années doivent se suivre (ex. 2026-2027).');
  if (one('SELECT id FROM academic_years WHERE label = ?', [label])) {
    return redirect(res, '/admin/annees', null, 'Cette année scolaire existe déjà.');
  }
  exec('INSERT INTO academic_years (id,label,is_current,created_at) VALUES (?,?,0,?)', [uid(), label, now()]);
  auth.logActivity(req, 'academic_year_created', label);
  redirect(res, '/admin/annees', `Année scolaire ${label} créée.`);
});

router.post('/annees/:id/courante', requirePerm('classes.manage'), (req, res) => {
  const year = one('SELECT * FROM academic_years WHERE id = ?', [req.params.id]);
  if (!year) return redirect(res, '/admin/annees', null, 'Année introuvable.');
  const { tx } = require('../lib/db');
  tx(() => {
    exec('UPDATE academic_years SET is_current = 0');
    exec('UPDATE academic_years SET is_current = 1 WHERE id = ?', [year.id]);
  });
  auth.logActivity(req, 'academic_year_current', year.label);
  redirect(res, '/admin/annees', `${year.label} est désormais l’année en cours.`);
});

/* --------------------------------------------------------- Impression/export */
function studentListWhere(req) {
  const annee = clean(req.query.annee, 60);
  const classe = clean(req.query.classe, 60);
  const where = ["a.status = 'accepted'"];
  const params = [];
  if (annee) { where.push('a.academic_year_id = ?'); params.push(annee); }
  if (classe) { where.push('e.class_id = ?'); params.push(classe); }
  return { where: where.join(' AND '), params, annee, classe };
}

const LIST_SQL = `SELECT a.*, pa.full_name AS parent_name, pa.phone AS parent_phone, pa.email AS parent_email,
    c.name AS class_name, ay.label AS year_label, e.enrolled_at
  FROM applications a
  LEFT JOIN parents pa ON pa.id = a.parent_id
  LEFT JOIN enrollments e ON e.application_id = a.id
  LEFT JOIN classes c ON c.id = e.class_id
  LEFT JOIN academic_years ay ON ay.id = a.academic_year_id`;

router.get('/exports', requirePerm('exports.run'), (req, res) => {
  const { where, params, annee, classe } = studentListWhere(req);
  const rows = all(`${LIST_SQL} WHERE ${where} ORDER BY c.name, a.student_last_name, a.student_first_names`, params);
  const photoOf = (id) => one(`SELECT d.id FROM application_documents d JOIN required_documents r ON r.id=d.required_document_id WHERE d.application_id=? AND r.code='photo' LIMIT 1`, [id]);
  const years = all('SELECT * FROM academic_years ORDER BY label DESC');
  const classes = all('SELECT * FROM classes WHERE is_archived = 0 ORDER BY name');
  const year = annee ? one('SELECT * FROM academic_years WHERE id = ?', [annee]) : (one('SELECT * FROM academic_years WHERE is_current = 1') || null);
  const cls = classe ? one('SELECT * FROM classes WHERE id = ?', [classe]) : null;
  const photos = req.query.photos !== '0';
  adminRender(res, 'admin/exports', {
    title: 'Impression & export', pageScript: null, rows, photoOf, years, classes, annee, classe, year, cls,
    printedAt: new Date(), photos,
  });
});

/** Mise en page d'impression (sans coquille admin). */
router.get('/exports/imprimer', requirePerm('exports.run'), (req, res) => {
  const { where, params, annee, classe } = studentListWhere(req);
  const rows = all(`${LIST_SQL} WHERE ${where} ORDER BY c.name, a.student_last_name`, params);
  const withPhotos = req.query.photos === '1';
  const photoOf = (id) => one(`SELECT d.id FROM application_documents d JOIN required_documents r ON r.id=d.required_document_id WHERE d.application_id=? AND r.code='photo' LIMIT 1`, [id]);
  const year = annee ? one('SELECT * FROM academic_years WHERE id = ?', [annee]) : (one('SELECT * FROM academic_years WHERE is_current = 1') || null);
  const cls = classe ? one('SELECT * FROM classes WHERE id = ?', [classe]) : null;
  res.render('admin/print-list', {
    title: 'Liste des élèves', pageScript: null, layout: false,
    rows, photoOf, withPhotos, year, cls, printedAt: new Date(),
  });
});

/** Fiche individuelle imprimable. */
router.get('/eleves/:id/imprimer', requirePerm('exports.run'), (req, res) => {
  const app = one("SELECT * FROM applications WHERE id = ? AND status = 'accepted'", [req.params.id]);
  if (!app) return res.status(404).end('Élève introuvable');
  const parent = one('SELECT * FROM parents WHERE id = ?', [app.parent_id]);
  const level = one('SELECT * FROM levels WHERE id = ?', [app.level_id]);
  const enrollment = one('SELECT * FROM enrollments WHERE application_id = ?', [app.id]);
  const cls = enrollment ? one('SELECT * FROM classes WHERE id = ?', [enrollment.class_id]) : null;
  const year = one('SELECT * FROM academic_years WHERE id = ?', [app.academic_year_id]);
  const photo = one(`SELECT d.id FROM application_documents d JOIN required_documents r ON r.id=d.required_document_id WHERE d.application_id=? AND r.code='photo' LIMIT 1`, [app.id]);
  res.render('admin/print-student', { title: 'Fiche élève', pageScript: null, layout: false, app, parent, level, cls, year, photo, printedAt: new Date() });
});

/** Export CSV (compatible Excel). */
router.get('/exports/csv', requirePerm('exports.run'), (req, res) => {
  const { where, params } = studentListWhere(req);
  const rows = all(`${LIST_SQL} WHERE ${where} ORDER BY c.name, a.student_last_name`, params);
  const head = ['Numero inscription', 'Nom', 'Prenoms', 'Date naissance', 'Sexe', 'Niveau demande', 'Classe', 'Annee scolaire',
    'Parent', 'Telephone parent', 'Email parent', 'Date inscription'];
  const csvEscape = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [head.join(';')];
  rows.forEach((a) => {
    lines.push([a.reference, a.student_last_name, a.student_first_names, a.student_dob || '', a.student_gender,
      a.level_label || '', a.class_name || '', a.year_label || '', a.parent_name || '', a.parent_phone || '',
      a.parent_email || '', (a.enrolled_at || a.decided_at || '').slice(0, 10)].map(csvEscape).join(';'));
  });
  const filename = `fanga-eleves-${new Date().toISOString().slice(0, 10)}.csv`;
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  // BOM pour Excel
  res.send('\uFEFF' + lines.join('\r\n'));
});

/** Export PDF (généré sans dépendance externe, police Helvetica). */
router.get('/exports/pdf', requirePerm('exports.run'), (req, res) => {
  const { where, params, annee, classe } = studentListWhere(req);
  const rows = all(`${LIST_SQL} WHERE ${where} ORDER BY c.name, a.student_last_name`, params);
  const year = annee ? one('SELECT * FROM academic_years WHERE id = ?', [annee]) : (one('SELECT * FROM academic_years WHERE is_current = 1') || null);
  const cls = classe ? one('SELECT * FROM classes WHERE id = ?', [classe]) : null;
  const pdf = require('../lib/pdf');
  const buf = pdf.studentListPdf({ school: settings.school(), rows, year, cls, printedAt: new Date() });
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="liste-eleves-${new Date().toISOString().slice(0, 10)}.pdf"`);
  res.send(buf);
});


/* ------------------------------------------------------- Filières & galeries */
router.get('/filieres', requirePerm('filieres.manage'), (req, res) => {
  const filieres = all(`SELECT f.*, (SELECT COUNT(*) FROM galleries g WHERE g.filiere_id = f.id) AS media_count
                          FROM filieres f ORDER BY f.sort_order, f.name`);
  adminRender(res, 'admin/filieres', { title: 'Filières & réalisations', pageScript: null, filieres });
});

router.get('/filieres/:id', requirePerm('filieres.manage'), (req, res) => {
  const filiere = one('SELECT * FROM filieres WHERE id = ?', [req.params.id]);
  if (!filiere) { res.status(404); return adminRender(res, 'admin/404', { title: 'Introuvable', pageScript: null }); }
  const items = all('SELECT * FROM galleries WHERE filiere_id = ? ORDER BY sort_order, created_at', [filiere.id]);
  adminRender(res, 'admin/filiere-edit', { title: `Filière — ${filiere.name}`, pageScript: null, filiere, items });
});

function handleImageUpload(files, subdir = 'filieres') {
  const out = [];
  for (const f of files || []) {
    const saved = storage.savePublicImage(f, subdir);
    if (saved.ok) out.push(saved); else out.push({ error: saved.error });
  }
  return out;
}

router.post('/filieres', requirePerm('filieres.manage'), uploadImg.array('cover', 1), (req, res) => {
  const name = clean(req.body.name, 120);
  if (!name) return redirect(res, '/admin/filieres', null, 'Le nom de la filière est obligatoire.');
  let slug = slugify(clean(req.body.slug, 80) || name);
  if (one('SELECT id FROM filieres WHERE slug = ?', [slug])) slug = `${slug}-${Math.floor(Math.random() * 999)}`;
  const id = uid();
  let cover = '';
  if (req.files && req.files[0]) {
    const saved = storage.savePublicImage(req.files[0], 'filieres');
    if (saved.ok) cover = saved.url;
  }
  const maxOrder = one('SELECT COALESCE(MAX(sort_order),0) m FROM filieres').m;
  exec('INSERT INTO filieres (id,slug,name,short_desc,description,cover_image,sort_order,is_active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [id, slug, name, clean(req.body.short_desc, 300), clean(req.body.description, 5000), cover, maxOrder + 1, req.body.is_active === '1' ? 1 : 0, now(), now()]);
  auth.logActivity(req, 'filiere_created', name);
  redirect(res, `/admin/filieres/${id}`, 'Filière créée. Ajoutez maintenant des images et réalisations.');
});

router.post('/filieres/:id', requirePerm('filieres.manage'), uploadImg.array('cover', 1), (req, res) => {
  const f = one('SELECT * FROM filieres WHERE id = ?', [req.params.id]);
  if (!f) return redirect(res, '/admin/filieres', null, 'Filière introuvable.');
  let cover = f.cover_image;
  if (req.body.remove_cover === '1' && cover) { storage.deletePublic(cover); cover = ''; }
  if (req.files && req.files[0]) {
    const saved = storage.savePublicImage(req.files[0], 'filieres');
    if (saved.ok) { if (cover) storage.deletePublic(cover); cover = saved.url; }
  }
  const name = clean(req.body.name, 120) || f.name;
  exec('UPDATE filieres SET name=?, short_desc=?, description=?, cover_image=?, sort_order=?, is_active=?, updated_at=? WHERE id=?',
    [name, clean(req.body.short_desc, 300), clean(req.body.description, 5000), cover,
      parseInt(req.body.sort_order, 10) || 0, req.body.is_active === '1' ? 1 : 0, now(), f.id]);
  auth.logActivity(req, 'filiere_updated', name);
  redirect(res, `/admin/filieres/${f.id}`, 'Filière mise à jour.');
});

router.post('/filieres/:id/supprimer', requirePerm('filieres.manage'), (req, res) => {
  const f = one('SELECT * FROM filieres WHERE id = ?', [req.params.id]);
  if (!f) return redirect(res, '/admin/filieres', null, 'Filière introuvable.');
  for (const g of all('SELECT * FROM galleries WHERE filiere_id = ?', [f.id])) storage.deletePublic(g.image_path);
  if (f.cover_image) storage.deletePublic(f.cover_image);
  exec('DELETE FROM filieres WHERE id = ?', [f.id]);
  auth.logActivity(req, 'filiere_deleted', f.name);
  redirect(res, '/admin/filieres', 'Filière supprimée.');
});

/** Ajout d'une image ou d'une réalisation. */
router.post('/filieres/:id/galerie', requirePerm('filieres.manage'), uploadImg.array('image', 6), (req, res) => {
  const f = one('SELECT * FROM filieres WHERE id = ?', [req.params.id]);
  if (!f) return redirect(res, '/admin/filieres', null, 'Filière introuvable.');
  const kind = req.body.kind === 'achievement' ? 'achievement' : 'photo';
  if (!req.files || !req.files.length) return redirect(res, `/admin/filieres/${f.id}`, null, 'Sélectionnez au moins une image.');
  const maxOrder = one('SELECT COALESCE(MAX(sort_order),0) m FROM galleries WHERE filiere_id = ?', [f.id]).m;
  let added = 0; let errors = [];
  req.files.forEach((file, i) => {
    const saved = storage.savePublicImage(file, 'galeries');
    if (!saved.ok) { errors.push(saved.error); return; }
    exec(`INSERT INTO galleries (id,filiere_id,title,image_path,kind,description,published_at,sort_order,created_at)
          VALUES (?,?,?,?,?,?,?,?,?)`,
      [uid(), f.id, clean(req.body.title, 160) || null, saved.url, kind,
        clean(req.body.description, 2000) || null, req.body.published_at ? clean(req.body.published_at, 10) : now().slice(0, 10),
        maxOrder + i + 1, now()]);
    added += 1;
  });
  auth.logActivity(req, 'gallery_added', f.name, `${added} image(s) ${kind}`);
  redirect(res, `/admin/filieres/${f.id}`, `${added} image(s) ajoutée(s).${errors.length ? ' Erreurs : ' + errors.join(', ') : ''}`);
});

router.post('/galerie/:id', requirePerm('filieres.manage'), (req, res) => {
  const g = one('SELECT * FROM galleries WHERE id = ?', [req.params.id]);
  if (!g) return redirect(res, '/admin/filieres', null, 'Image introuvable.');
  exec('UPDATE galleries SET title=?, description=?, kind=?, published_at=?, sort_order=? WHERE id=?',
    [clean(req.body.title, 160), clean(req.body.description, 2000), req.body.kind === 'achievement' ? 'achievement' : 'photo',
      clean(req.body.published_at, 10) || null, parseInt(req.body.sort_order, 10) || 0, g.id]);
  auth.logActivity(req, 'gallery_updated', g.id, g.title || '');
  redirect(res, `/admin/filieres/${g.filiere_id}`, 'Élément mis à jour.');
});

router.post('/galerie/:id/supprimer', requirePerm('filieres.manage'), (req, res) => {
  const g = one('SELECT * FROM galleries WHERE id = ?', [req.params.id]);
  if (!g) return redirect(res, '/admin/filieres', null, 'Image introuvable.');
  storage.deletePublic(g.image_path);
  exec('DELETE FROM galleries WHERE id = ?', [g.id]);
  auth.logActivity(req, 'gallery_deleted', g.id, g.title || '');
  redirect(res, `/admin/filieres/${g.filiere_id}`, 'Image supprimée.');
});

/* --------------------------------------------------------- Contenus du site */
const CONTENT_FIELDS = [
  { group: "Page d'accueil", key: 'hero_title', label: 'Titre principal' },
  { group: "Page d'accueil", key: 'hero_subtitle', label: 'Sous-titre principal', textarea: true },
  { group: "Page d'accueil", key: 'home_intro_title', label: 'Titre de présentation' },
  { group: "Page d'accueil", key: 'home_intro', label: 'Texte de présentation', textarea: true },
  { group: "Page d'accueil", key: 'home_why_title', label: 'Titre « pourquoi »' },
  { group: "Page d'accueil", key: 'home_contact_title', label: 'Titre du bloc contact' },
  { group: 'À propos', key: 'about_history', label: 'Notre histoire', textarea: true },
  { group: 'À propos', key: 'about_vision', label: 'Notre vision', textarea: true },
  { group: 'À propos', key: 'about_mission', label: 'Notre mission', textarea: true },
  { group: 'À propos', key: 'about_approach', label: 'Notre approche pédagogique', textarea: true },
  { group: 'Contact', key: 'contact_intro', label: "Texte d'introduction", textarea: true },
  { group: 'Confidentialité', key: 'privacy_intro', label: "Texte d'introduction", textarea: true },
];

router.get('/contenus', requirePerm('content.manage'), (req, res) => {
  const values = {};
  CONTENT_FIELDS.forEach((f) => { values[f.key] = settings.content(f.key); });
  adminRender(res, 'admin/content', { title: 'Contenus du site', pageScript: null, fields: CONTENT_FIELDS, values });
});

router.post('/contenus', requirePerm('content.manage'), (req, res) => {
  // Seuls les champs présents dans la requête sont modifiés : un champ absent du
  // formulaire ne peut pas vider le texte publié.
  CONTENT_FIELDS.forEach((f) => {
    if (Object.prototype.hasOwnProperty.call(req.body, f.key)) {
      settings.setContent(f.key, clean(req.body[f.key], 8000));
    }
  });
  auth.logActivity(req, 'content_updated', 'contenus du site');
  redirect(res, '/admin/contenus', 'Contenus enregistrés.');
});

/* ------------------------------------------------------- Documents exigés */
router.get('/documents-requis', requirePerm('documents.manage'), (req, res) => {
  const rows = all('SELECT * FROM required_documents ORDER BY sort_order, label');
  adminRender(res, 'admin/required-documents', { title: 'Documents exigés', pageScript: null, rows });
});

router.post('/documents-requis', requirePerm('documents.manage'), (req, res) => {
  const label = clean(req.body.label, 200);
  if (!label) return redirect(res, '/admin/documents-requis', null, 'Le libellé est obligatoire.');
  let code = slugify(clean(req.body.code, 60) || label).replace(/-/g, '_');
  if (one('SELECT id FROM required_documents WHERE code = ?', [code])) code = `${code}_${Math.floor(Math.random() * 999)}`;
  const maxOrder = one('SELECT COALESCE(MAX(sort_order),0) m FROM required_documents').m;
  exec('INSERT INTO required_documents (id,code,label,help_text,is_required,is_active,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?,?)',
    [uid(), code, label, clean(req.body.help_text, 300), req.body.is_required === '1' ? 1 : 0, maxOrder + 1, now(), now()]);
  auth.logActivity(req, 'required_document_created', label);
  redirect(res, '/admin/documents-requis', 'Document exigé ajouté.');
});

router.post('/documents-requis/:id', requirePerm('documents.manage'), (req, res) => {
  const d = one('SELECT * FROM required_documents WHERE id = ?', [req.params.id]);
  if (!d) return redirect(res, '/admin/documents-requis', null, 'Document introuvable.');
  exec('UPDATE required_documents SET label=?, help_text=?, is_required=?, is_active=?, sort_order=?, updated_at=? WHERE id=?',
    [clean(req.body.label, 200) || d.label, clean(req.body.help_text, 300),
      req.body.is_required === '1' ? 1 : 0, req.body.is_active === '1' ? 1 : 0,
      parseInt(req.body.sort_order, 10) || 0, now(), d.id]);
  auth.logActivity(req, 'required_document_updated', d.label);
  redirect(res, '/admin/documents-requis', 'Document mis à jour.');
});

router.post('/documents-requis/:id/supprimer', requirePerm('documents.manage'), (req, res) => {
  const d = one('SELECT * FROM required_documents WHERE id = ?', [req.params.id]);
  if (!d) return redirect(res, '/admin/documents-requis', null, 'Document introuvable.');
  const used = one('SELECT COUNT(*) c FROM application_documents WHERE required_document_id = ?', [d.id]).c;
  if (used) {
    exec('UPDATE required_documents SET is_active = 0, updated_at = ? WHERE id = ?', [now(), d.id]);
    auth.logActivity(req, 'required_document_disabled', d.label, `${used} fichier(s) existant(s)`);
    return redirect(res, '/admin/documents-requis', 'Ce document est utilisé par des dossiers existants : il a été désactivé au lieu d’être supprimé.');
  }
  exec('DELETE FROM required_documents WHERE id = ?', [d.id]);
  auth.logActivity(req, 'required_document_deleted', d.label);
  redirect(res, '/admin/documents-requis', 'Document supprimé.');
});


/* ------------------------------------------------------------- Paramètres */
const SETTINGS_GROUPS = [
  { title: 'Identité de l’établissement', fields: [
    { key: 'school_name', label: "Nom de l'école" },
    { key: 'school_tagline', label: 'Slogan' },
    { key: 'school_logo', label: 'Logo (image)', type: 'logo', help: 'PNG/JPG/WEBP — 1 Mo max. Laissez vide pour utiliser le monogramme.' },
    { key: 'theme_primary', label: 'Couleur principale', type: 'color' },
    { key: 'theme_accent', label: 'Couleur d’accent', type: 'color' },
  ] },
  { title: 'Coordonnées', fields: [
    { key: 'contact_address', label: 'Adresse' },
    { key: 'contact_phone_1', label: 'Téléphone principal' },
    { key: 'contact_phone_2', label: 'Téléphone secondaire' },
    { key: 'contact_email', label: 'E-mail' },
    { key: 'contact_hours', label: 'Horaires d’accueil' },
    { key: 'contact_map_embed', label: 'Carte (URL d’intégration Google Maps)', type: 'textarea', help: 'Ex. https://www.google.com/maps/embed?pb=…' },
  ] },
  { title: 'Réseaux sociaux', fields: [
    { key: 'social_facebook', label: 'Facebook (URL)' },
    { key: 'social_instagram', label: 'Instagram (URL)' },
    { key: 'social_whatsapp', label: 'WhatsApp (URL)' },
    { key: 'social_tiktok', label: 'TikTok (URL)' },
  ] },
  { title: 'Frais de traitement et paiement', fields: [
    { key: 'application_fee', label: 'Frais de traitement (FCFA)', type: 'number' },
    { key: 'payment_orange_number', label: 'Numéro Orange Money' },
    { key: 'payment_moov_number', label: 'Numéro Moov Money' },
    { key: 'payment_beneficiary', label: 'Nom du bénéficiaire' },
    { key: 'payment_instructions', label: 'Instructions de paiement', type: 'textarea' },
  ] },
  { title: 'Inscriptions et sécurité', fields: [
    { key: 'registration_open', label: 'Formulaire d’inscription ouvert', type: 'switch' },
    { key: 'session_idle_minutes', label: 'Déconnexion automatique après inactivité (minutes)', type: 'number' },
    { key: 'max_login_attempts', label: 'Tentatives de connexion autorisées', type: 'number' },
    { key: 'login_lock_minutes', label: 'Durée de verrouillage (minutes)', type: 'number' },
    { key: 'public_url', label: 'URL publique du site (pour les liens dans les notifications)' },
  ] },
];

router.get('/parametres', requirePerm('settings.manage'), (req, res) => {
  const values = settings.allSettings();
  adminRender(res, 'admin/settings', { title: 'Paramètres', pageScript: null, groups: SETTINGS_GROUPS, values });
});

router.post('/parametres', requirePerm('settings.manage'), uploadImg.single('logo_file'), (req, res) => {
  SETTINGS_GROUPS.forEach((g) => g.fields.forEach((f) => {
    if (f.type === 'logo') return;
    if (f.type === 'switch') settings.set(f.key, req.body[f.key] === '1' ? '1' : '0');
    else if (req.body[f.key] !== undefined) settings.set(f.key, clean(req.body[f.key], f.type === 'textarea' ? 4000 : 400));
  }));
  if (req.body.remove_logo === '1') {
    const cur = settings.get('school_logo', '');
    if (cur) storage.deletePublic(cur);
    settings.set('school_logo', '');
  }
  if (req.file) {
    const saved = storage.savePublicImage(req.file, 'logo');
    if (saved.ok) {
      const cur = settings.get('school_logo', '');
      if (cur) storage.deletePublic(cur);
      settings.set('school_logo', saved.url);
    } else {
      return redirect(res, '/admin/parametres', null, saved.error);
    }
  }
  // S'assure que le montant reste plausible
  const fee = settings.getInt('application_fee', 11000);
  if (fee < 0 || fee > 1000000) settings.set('application_fee', '11000');
  auth.logActivity(req, 'settings_updated', 'paramètres généraux');
  redirect(res, '/admin/parametres', 'Paramètres enregistrés.');
});

/* ------------------------------------------------------------ Notifications */
router.get('/notifications', requirePerm('notifications.manage'), (req, res) => {
  const templates = all('SELECT * FROM notification_templates ORDER BY event, channel');
  const history = all(`SELECT n.*, a.reference FROM notifications n LEFT JOIN applications a ON a.id = n.application_id
                        ORDER BY n.created_at DESC LIMIT 100`);
  adminRender(res, 'admin/notifications', {
    title: 'Notifications', pageScript: null, templates, history,
    emailConfigured: notify.smtpConfigured(), smsConfigured: notify.smsConfigured(),
    events: C.NOTIFY_EVENTS,
    emailEnabled: settings.getBool('notify_email_enabled', false),
    smsEnabled: settings.getBool('notify_sms_enabled', false),
  });
});

router.post('/notifications/canaux', requirePerm('notifications.manage'), (req, res) => {
  settings.set('notify_email_enabled', req.body.notify_email_enabled === '1' ? '1' : '0');
  settings.set('notify_sms_enabled', req.body.notify_sms_enabled === '1' ? '1' : '0');
  auth.logActivity(req, 'notification_channels_updated', '',
    `e-mail=${req.body.notify_email_enabled === '1'} sms=${req.body.notify_sms_enabled === '1'}`);
  redirect(res, '/admin/notifications', 'Canaux de notification mis à jour.');
});

router.post('/notifications/:id', requirePerm('notifications.manage'), (req, res) => {
  const t = one('SELECT * FROM notification_templates WHERE id = ?', [req.params.id]);
  if (!t) return redirect(res, '/admin/notifications', null, 'Gabarit introuvable.');
  exec('UPDATE notification_templates SET subject=?, body=?, is_active=?, updated_at=? WHERE id=?',
    [clean(req.body.subject, 300), req.body.body ? String(req.body.body).slice(0, 4000) : t.body,
      req.body.is_active === '1' ? 1 : 0, now(), t.id]);
  auth.logActivity(req, 'notification_template_updated', `${t.event}/${t.channel}`);
  redirect(res, '/admin/notifications', 'Gabarit enregistré.');
});

/* ----------------------------------------------------- Comptes administrateurs */
router.get('/utilisateurs', requirePerm('users.manage'), (req, res) => {
  const users = all(`SELECT u.*, r.code AS role_code, r.name AS role_name FROM users u JOIN roles r ON r.id = u.role_id ORDER BY u.created_at`);
  const roles = all('SELECT * FROM roles');
  const perms = all('SELECT * FROM permissions ORDER BY group_label, code');
  const userPerms = all('SELECT user_id, permission_id FROM user_permissions');
  const rolePerms = all('SELECT role_id, permission_id FROM role_permissions');
  adminRender(res, 'admin/users', {
    title: 'Administrateurs', pageScript: null, users, roles, perms, userPerms, rolePerms,
    superRoles: roles.filter((r) => r.code === 'super_admin'),
  });
});

router.post('/utilisateurs', requirePerm('users.manage'), (req, res) => {
  const fullName = clean(req.body.full_name, 140);
  const email = clean(req.body.email, 160).toLowerCase();
  const roleId = clean(req.body.role_id, 60);
  const password = String(req.body.password || '');
  const role = one('SELECT * FROM roles WHERE id = ?', [roleId]);
  if (!fullName || !email) return redirect(res, '/admin/utilisateurs', null, 'Nom et e-mail obligatoires.');
  if (!role) return redirect(res, '/admin/utilisateurs', null, 'Rôle invalide.');
  const issues = auth.passwordIssues(password);
  if (issues.length) return redirect(res, '/admin/utilisateurs', null, issues.join(' '));
  if (one('SELECT id FROM users WHERE email = ?', [email])) return redirect(res, '/admin/utilisateurs', null, 'Un compte utilise déjà cette adresse e-mail.');
  const id = uid();
  exec('INSERT INTO users (id,full_name,email,password_hash,role_id,is_active,must_change_password,failed_attempts,created_at,updated_at) VALUES (?,?,?,?,?,1,1,0,?,?)',
    [id, fullName, email, auth.hashPassword(password), role.id, now(), now()]);
  auth.logActivity(req, 'user_created', email, role.code === 'super_admin' ? 'SUPER ADMINISTRATEUR créé' : 'Administrateur créé');
  redirect(res, '/admin/utilisateurs', 'Compte créé. Le titulaire devra changer son mot de passe à la première connexion.');
});

router.post('/utilisateurs/:id', requirePerm('users.manage'), (req, res) => {
  const u = one('SELECT u.*, r.code AS role_code FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id = ?', [req.params.id]);
  if (!u) return redirect(res, '/admin/utilisateurs', null, 'Compte introuvable.');
  const fullName = clean(req.body.full_name, 140) || u.full_name;
  const roleId = clean(req.body.role_id, 60) || u.role_id;
  const role = one('SELECT * FROM roles WHERE id = ?', [roleId]);
  if (!role) return redirect(res, '/admin/utilisateurs', null, 'Rôle invalide.');

  // Un administrateur ne peut pas s'attribuer ou attribuer le rôle super admin sans l'être déjà
  if (role.code === 'super_admin' && req.user.role_code !== 'super_admin') {
    return redirect(res, '/admin/utilisateurs', null, 'Seul un super administrateur peut attribuer ce rôle.');
  }
  // Protège le dernier super admin actif
  if (u.role_code === 'super_admin' && role.code !== 'super_admin') {
    const others = all(`SELECT COUNT(*) c FROM users u2 JOIN roles r2 ON r2.id=u2.role_id WHERE r2.code='super_admin' AND u2.is_active=1 AND u2.id <> ?`, [u.id])[0].c;
    if (others === 0) return redirect(res, '/admin/utilisateurs', null, 'Impossible : il doit toujours rester au moins un super administrateur actif.');
  }
  exec('UPDATE users SET full_name=?, role_id=?, updated_at=? WHERE id=?', [fullName, role.id, now(), u.id]);
  auth.clearPermCache(u.id);
  auth.logActivity(req, 'user_updated', u.email, `Rôle : ${role.code}`);
  redirect(res, '/admin/utilisateurs', 'Compte mis à jour.');
});

router.post('/utilisateurs/:id/statut', requirePerm('users.manage'), (req, res) => {
  const u = one('SELECT u.*, r.code AS role_code FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id = ?', [req.params.id]);
  if (!u) return redirect(res, '/admin/utilisateurs', null, 'Compte introuvable.');
  const activate = req.body.active === '1';
  if (u.id === req.user.id) return redirect(res, '/admin/utilisateurs', null, 'Vous ne pouvez pas désactiver votre propre compte.');
  if (!activate) {
    if (u.role_code === 'super_admin') {
      const others = all(`SELECT COUNT(*) c FROM users u2 JOIN roles r2 ON r2.id=u2.role_id WHERE r2.code='super_admin' AND u2.is_active=1 AND u2.id <> ?`, [u.id])[0].c;
      if (others === 0) return redirect(res, '/admin/utilisateurs', null, 'Impossible de désactiver le dernier super administrateur actif.');
    }
    exec('DELETE FROM sessions WHERE user_id = ?', [u.id]);
  }
  exec('UPDATE users SET is_active=?, updated_at=? WHERE id=?', [activate ? 1 : 0, now(), u.id]);
  auth.clearPermCache(u.id);
  auth.logActivity(req, activate ? 'user_activated' : 'user_deactivated', u.email);
  redirect(res, '/admin/utilisateurs', activate ? 'Compte réactivé.' : 'Compte désactivé.');
});

router.post('/utilisateurs/:id/supprimer', requirePerm('users.manage'), (req, res) => {
  const u = one('SELECT u.*, r.code AS role_code FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id = ?', [req.params.id]);
  if (!u) return redirect(res, '/admin/utilisateurs', null, 'Compte introuvable.');
  if (u.id === req.user.id) return redirect(res, '/admin/utilisateurs', null, 'Vous ne pouvez pas supprimer votre propre compte.');
  if (u.role_code === 'super_admin') {
    const others = all(`SELECT COUNT(*) c FROM users u2 JOIN roles r2 ON r2.id=u2.role_id WHERE r2.code='super_admin' AND u2.is_active=1 AND u2.id <> ?`, [u.id])[0].c;
    if (others === 0) return redirect(res, '/admin/utilisateurs', null, 'Impossible de supprimer le dernier super administrateur.');
  }
  exec('DELETE FROM users WHERE id = ?', [u.id]);
  auth.clearPermCache(u.id);
  auth.logActivity(req, 'user_deleted', u.email);
  redirect(res, '/admin/utilisateurs', 'Compte supprimé.');
});

/** Permissions individuelles (dérogations) — super admin uniquement. */
router.post('/utilisateurs/:id/permissions', requirePerm('users.manage'), (req, res) => {
  if (req.user.role_code !== 'super_admin') return redirect(res, '/admin/utilisateurs', null, 'Seul un super administrateur peut modifier les permissions.');
  const u = one('SELECT * FROM users WHERE id = ?', [req.params.id]);
  if (!u) return redirect(res, '/admin/utilisateurs', null, 'Compte introuvable.');
  const selected = req.body.perms || [];
  exec('DELETE FROM user_permissions WHERE user_id = ?', [u.id]);
  for (const pid of selected) {
    if (one('SELECT id FROM permissions WHERE id = ?', [pid])) {
      exec('INSERT OR IGNORE INTO user_permissions (user_id, permission_id) VALUES (?,?)', [u.id, pid]);
    }
  }
  auth.clearPermCache(u.id);
  auth.logActivity(req, 'user_permissions_updated', u.email, selected.length + ' permission(s) individuelles');
  redirect(res, '/admin/utilisateurs', 'Permissions individuelles mises à jour.');
});

/* ---------------------------------------------------------- Journal d'activité */
router.get('/journal', requirePerm('logs.view'), (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = 60;
  const q = clean(req.query.q, 80);
  const where = q ? 'WHERE (action LIKE ? OR target LIKE ? OR user_name LIKE ?)' : '';
  const params = q ? [`%${q}%`, `%${q}%`, `%${q}%`] : [];
  const total = one(`SELECT COUNT(*) c FROM activity_logs ${where}`, params).c;
  const rows = all(`SELECT * FROM activity_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, perPage, (page - 1) * perPage]);
  adminRender(res, 'admin/activity', { title: "Journal d'activité", pageScript: null, rows, page, pages: Math.max(1, Math.ceil(total / perPage)), total, q });
});

/* ----------------------------------------------------------------- Contact */
router.get('/messages', requirePerm('content.manage'), (req, res) => {
  const rows = all('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200');
  adminRender(res, 'admin/messages', { title: 'Messages de contact', pageScript: null, rows });
});
router.post('/messages/:id/lu', requirePerm('content.manage'), (req, res) => {
  exec('UPDATE contact_messages SET is_read = 1 WHERE id = ?', [req.params.id]);
  redirect(res, '/admin/messages', 'Message marqué comme lu.');
});

module.exports = router;

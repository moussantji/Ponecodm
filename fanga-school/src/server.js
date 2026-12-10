'use strict';
/** Fanga School — serveur applicatif (Express, rendu serveur EJS). */
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');

const settings = require('./lib/settings');
const auth = require('./lib/auth');
const { esc, fmtDate, fmtDateTime, fmtMoney, fmtSize, timeAgo } = require('./lib/helpers');
const C = require('./lib/constants');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
      'connect-src': ["'self'", 'https://fonts.googleapis.com', 'https://fonts.gstatic.com'],
      'script-src': ["'self'"],
      'frame-src': ["'self'", 'https://www.google.com', 'https://maps.google.com'],
      'form-action': ["'self'"],
      'base-uri': ["'self'"],
      'object-src': ["'none'"],
      'frame-ancestors': ["'self'", 'https://*.e2b.app'],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'same-site' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));
// Helmet force HSTS en HTTPS ; en dev (http) on retire HSTS pour éviter le blocage.
app.use((req, res, next) => {
  if (!req.secure && process.env.NODE_ENV !== 'production') res.removeHeader('Strict-Transport-Security');
  next();
});

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'tiny'));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '../public'), { maxAge: '1h' }));

// Images publiques uniquement (galeries, logo). Les documents élèves sont ailleurs.
app.use('/uploads', express.static(path.join(__dirname, '../storage/public/uploads'), {
  maxAge: '7d', index: false, dotfiles: 'deny',
}));

// Sécurité : pas de mise en cache des pages authentifiées / privées
app.use((req, res, next) => {
  if (req.path.startsWith('/admin') || req.path.startsWith('/suivi') || req.path.startsWith('/api/')) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
  next();
});

// Aperçu de démonstration : uniquement si DEMO_PREVIEW=1 (ou en développement, hors production).
// Permet à la planche de maquettes d'afficher les étapes 2 à 5 avec un dossier fictif.
app.use((req, res, next) => {
  const allowed = process.env.DEMO_PREVIEW === '1'
    || (process.env.NODE_ENV !== 'production' && process.env.DEMO_PREVIEW !== '0');
  req.demoPreview = allowed && req.query.demo === '1' && req.path.startsWith('/inscription');
  next();
});

app.use(auth.sessionMiddleware);

// Téléversement pour le suivi parent (preuve de paiement / document)
// Les écrans peuvent être présentés dans des cadres (planche de maquettes) :
// on autorise l'affichage encadré depuis le même site uniquement.
app.use((req, res, next) => {
  res.set('X-Frame-Options', 'SAMEORIGIN');
  next();
});

const multer = require('multer');
app.set('trackUpload', multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } }));

// Locals communs à toutes les vues
app.use((req, res, next) => {
  const s = settings.school();
  res.locals.school = s;
  res.locals.settings = { get: settings.get, getBool: settings.getBool };
  res.locals.content = settings.content;
  res.locals.user = req.user;
  res.locals.csrf = req.csrf;
  res.locals.can = (code) => auth.can(req.user, code);
  res.locals.esc = esc;
  res.locals.fmtDate = fmtDate;
  res.locals.fmtDateTime = fmtDateTime;
  res.locals.fmtMoney = fmtMoney;
  res.locals.fmtSize = fmtSize;
  res.locals.timeAgo = timeAgo;
  res.locals.C = C;
  res.locals.path = req.path;
  res.locals.query = req.query || {};
  res.locals.flash = null;
  next();
});

/**
 * Messages flash stockés dans un cookie éphémère (jamais dans l'URL, pour ne pas
 * exposer d'informations sensibles dans l'historique ou les journaux serveur).
 */
app.use((req, res, next) => {
  let flash = { ok: null, err: null };
  const raw = req.cookies && req.cookies.fs_flash;
  if (raw) {
    try {
      const parsed = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
      flash = { ok: parsed.ok || null, err: parsed.err || null };
    } catch { /* cookie illisible : ignoré */ }
    res.clearCookie('fs_flash');
  }
  // Compatibilité ascendante avec les anciens liens ?ok= / ?err= (pages publiques)
  if (req.query.ok && !flash.ok) flash.ok = String(req.query.ok).slice(0, 300);
  if (req.query.err && !flash.err) flash.err = String(req.query.err).slice(0, 300);
  res.locals.flash = flash;
  res.flash = (ns, type, message) => {
    const payload = Buffer.from(JSON.stringify({ [type]: String(message).slice(0, 500) })).toString('base64');
    res.cookie('fs_flash', payload, { httpOnly: true, sameSite: 'lax', maxAge: 30000, secure: process.env.NODE_ENV === 'production' });
  };
  next();
});

app.get('/healthz', (req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

// Routes
app.use('/', require('./routes/public'));
app.use('/', require('./routes/apply'));
app.use('/', require('./routes/track'));
app.use('/admin', require('./routes/admin'));
app.use('/design', require('./routes/design'));

// 404
app.use((req, res) => {
  res.status(404);
  if (req.path.startsWith('/admin')) {
    const { renderWith } = require('./lib/render');
    return renderWith(res, req.user ? 'admin/_layout' : 'admin/_bare', 'admin/404', { title: 'Page introuvable', pageScript: null });
  }
  res.render('public/404', { title: 'Page introuvable' });
});

// Erreurs
app.use((err, req, res, next) => {
  console.error('[erreur]', err && err.stack ? err.stack : err);
  res.status(err.status || 500);
  if (req.path.startsWith('/api/')) return res.json({ ok: false, error: 'Erreur serveur' });
  if (req.path.startsWith('/admin')) {
    const msg = process.env.NODE_ENV === 'production' ? 'Une erreur est survenue.' : String(err.message || err);
    const { renderWith } = require('./lib/render');
    if (!req.user) return renderWith(res, 'admin/_bare', 'admin/login', { title: 'Connexion', authPage: true, pageScript: null, email: '', error: msg });
    return renderWith(res, 'admin/_layout', 'admin/error', { title: 'Erreur', pageScript: null, message: msg });
  }
  res.render('public/error', { title: 'Erreur', message: process.env.NODE_ENV === 'production' ? 'Une erreur est survenue.' : String(err.message || err) });
});

if (require.main === module) {
  settings.ensureDefaults();
  auth.purgeExpired();
  try { require('./routes/track').purgeTokens(); } catch (e) { console.error(e); }
  setInterval(() => {
    try { auth.purgeExpired(); require('./routes/track').purgeTokens(); } catch (e) { console.error(e); }
  }, 10 * 60 * 1000).unref();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fanga School — http://0.0.0.0:${PORT}`);
  });
}

module.exports = app;

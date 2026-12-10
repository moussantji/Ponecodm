'use strict';
/** Routes publiques : accueil, à propos, filières, contact, confidentialité. */
const express = require('express');
const { all, one, exec, now, uid } = require('../lib/db');
const settings = require('../lib/settings');
const auth = require('../lib/auth');
const { esc, clean, timeAgo } = require('../lib/helpers');

const router = express.Router();

router.get('/', (req, res) => {
  const filieres = all('SELECT * FROM filieres WHERE is_active = 1 ORDER BY sort_order, name');
  const achievements = all(
    `SELECT g.*, f.name AS filiere_name, f.slug AS filiere_slug
       FROM galleries g LEFT JOIN filieres f ON f.id = g.filiere_id
      WHERE g.kind = 'achievement' AND (f.is_active = 1 OR f.id IS NULL)
      ORDER BY COALESCE(g.published_at, g.created_at) DESC LIMIT 6`
  );
  res.render('public/home', {
    title: null, description: 'Inscriptions en ligne — école d’ingénierie primaire.',
    filieres, achievements, pageScript: null,
  });
});

router.get('/a-propos', (req, res) => {
  res.render('public/about', { title: 'À propos', pageScript: null });
});

router.get('/filieres', (req, res) => {
  const filieres = all(
    `SELECT f.*, (SELECT COUNT(*) FROM galleries g WHERE g.filiere_id = f.id) AS media_count
       FROM filieres f WHERE f.is_active = 1 ORDER BY f.sort_order, f.name`
  );
  res.render('public/filieres', { title: 'Nos filières', filieres, pageScript: null });
});

router.get('/filieres/:slug', (req, res) => {
  const filiere = one('SELECT * FROM filieres WHERE slug = ? AND is_active = 1', [req.params.slug]);
  if (!filiere) { res.status(404); return res.render('public/404', { title: 'Filière introuvable' }); }
  const photos = all("SELECT * FROM galleries WHERE filiere_id = ? AND kind = 'photo' ORDER BY sort_order, created_at", [filiere.id]);
  const achievements = all("SELECT * FROM galleries WHERE filiere_id = ? AND kind = 'achievement' ORDER BY sort_order, created_at DESC", [filiere.id]);
  const others = all('SELECT * FROM filieres WHERE is_active = 1 AND id <> ? ORDER BY sort_order LIMIT 3', [filiere.id]);
  res.render('public/filiere', { title: filiere.name, filiere, photos, achievements, others, pageScript: null });
});

router.get('/contact', (req, res) => {
  res.render('public/contact', { title: 'Contact', sent: req.query.sent === '1', pageScript: null });
});

router.post('/contact', (req, res) => {
  const name = clean(req.body.name, 120);
  const email = clean(req.body.email, 160);
  const phone = clean(req.body.phone, 40);
  const message = clean(req.body.message, 3000);
  if (!name || !email || !message || req.body.website) {
    return res.redirect('/contact?err=' + encodeURIComponent('Merci de renseigner votre nom, votre e-mail et votre message.'));
  }
  exec('INSERT INTO contact_messages (id,name,email,phone,message,is_read,created_at) VALUES (?,?,?,?,?,0,?)',
    [uid(), name, email, phone, message, now()]);
  res.redirect('/contact?sent=1');
});

router.get('/confidentialite', (req, res) => {
  res.render('public/privacy', { title: 'Politique de confidentialité', pageScript: null });
});

module.exports = router;

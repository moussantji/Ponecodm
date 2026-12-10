'use strict';
/**
 * Planche de maquettes (/design).
 *
 * Présente les écrans réels de la plateforme dans des cadres (desktop / mobile),
 * avec les jetons de design et la bibliothèque de composants. Sert de référence
 * à valider avant le portage React : aucune logique métier ici, uniquement de
 * la présentation.
 *
 * Accès : public (page en noindex). Retirer cette route si la planche ne doit
 * pas être exposée en production.
 */
const express = require('express');
const { one } = require('../lib/db');
const settings = require('../lib/settings');
const { esc, fmtMoney } = require('../lib/helpers');
const figma = require('../lib/figma');
const sketch = require('../lib/sketch');
const fs = require('fs');
const path = require('path');

const SKETCH_FILE = path.join(__dirname, '..', '..', 'docs', 'maquettes', 'fanga-school-maquettes.sketch');

const router = express.Router();

/**
 * Construit un cadre type Figma.
 * L'iframe est rendue à sa largeur réelle puis réduite en CSS (transform),
 * pour que la mise en page soit exactement celle du site.
 */
function frame({ name, dim, url, notes = [], width = 1440, height = 900, device = 'desktop', access = 'public' }) {
  const scale = Math.min(1, 640 / width);
  const shownW = Math.round(width * scale);
  const shownH = Math.round(Math.min(height, 1000) * scale);
  const tag = access === 'admin' ? 'connexion requise' : device;

  const body = access === 'admin'
    ? `<div class="frame-locked" style="width:${shownW}px;height:${shownH}px">
         <div aria-hidden="true" style="font-size:1.6rem">🔒</div>
         <strong>${esc(name)}</strong>
         <div>Écran d’administration :<br>connectez-vous puis ouvrez <code>${esc(url)}</code>.</div>
       </div>`
    : `<iframe src="${esc(url)}" title="${esc(name)}" loading="lazy" scrolling="no"
         width="${width}" height="${Math.min(height, 1000)}"
         style="width:${width}px;height:${Math.min(height, 1000)}px;transform:scale(${scale})"></iframe>
       <a class="frame-link" href="${esc(url)}" target="_blank" rel="noopener">Ouvrir ↗</a>`;

  const notesHtml = notes.length
    ? `<div class="frame-notes"><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`
    : '';

  return `<figure class="frame" style="width:${shownW + 2}px;margin:0">
    <figcaption class="frame-head">
      <span class="fname">${esc(name)}</span>
      <span class="fdim">${esc(dim)}</span>
      <span class="ftag">${esc(tag)}</span>
    </figcaption>
    <div class="frame-view" style="width:${shownW}px;height:${shownH}px" role="img" aria-label="Aperçu de l’écran : ${esc(name)}">${body}</div>
    ${notesHtml}
  </figure>`;
}

router.get('/', (req, res) => {
  const school = settings.school();
  const stats = {
    pages: 24,
    filieres: one('SELECT COUNT(*) c FROM filieres WHERE is_active = 1')?.c || 6,
    statuts: 8,
    docs: one('SELECT COUNT(*) c FROM required_documents WHERE is_active = 1')?.c || 3,
  };

  res.render('design', {
    title: 'Maquettes',
    stats,
    fee: fmtMoney(school.feeAmount),
    figmaScreens: figma.SCREENS.map((f) => ({
      id: f.id, name: f.name, file: f.file, w: f.w, note: f.note,
    })),
    frame: (name, dim, width, height, url, access = 'public', notes = []) =>
      frame({
        name,
        dim,
        url,
        notes,
        width,
        height,
        access,
        device: width < 500 ? 'mobile' : 'desktop',
      }),
  });
});

/* ------------------------------------------------------- SVG (import Figma) */

/** Planche complète : une frame nommée par écran. */
router.get('/maquettes.svg', (req, res) => {
  res.type('image/svg+xml')
    .set('Content-Disposition', 'inline; filename="fanga-school-maquettes.svg"')
    .send(figma.boardSvg());
});

/** Un écran isolé : /design/maquettes/accueil-desktop.svg */
router.get('/maquettes/:id.svg', (req, res) => {
  const svg = figma.singleSvg(String(req.params.id));
  if (!svg) return res.status(404).type('text/plain').send('Écran inconnu');
  res.type('image/svg+xml')
    .set('Content-Disposition', `inline; filename="${req.params.id}.svg"`)
    .send(svg);
});

/** Fichier Sketch (.sketch) — s'importe dans Figma avec des calques éditables. */
router.get('/maquettes.sketch', async (req, res, next) => {
  try {
    if (!fs.existsSync(SKETCH_FILE)) await sketch.build(SKETCH_FILE);
    res.type('application/x-sketch')
      .set('Content-Disposition', 'attachment; filename="fanga-school-maquettes.sketch"')
      .send(fs.readFileSync(SKETCH_FILE));
  } catch (err) {
    next(err);
  }
});

module.exports = router;

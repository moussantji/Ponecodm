'use strict';
/**
 * Planche de maquettes (/design).
 *
 * Deux vues :
 *  - /design            → planche interactive : écrans réels dans des cadres,
 *                         jetons de design, bibliothèque de composants.
 *  - /design/figma.svg  → planche vectorielle (frames nommées, texte réel) à
 *                         importer dans Figma par glisser-déposer.
 *  - /design/frames/:id.svg → un écran isolé.
 *
 * Aucune logique métier : uniquement de la présentation.
 */
const express = require('express');
const { one } = require('../lib/db');
const settings = require('../lib/settings');
const { esc, fmtMoney } = require('../lib/helpers');
const mockups = require('../lib/mockups');

const router = express.Router();

/** Cadre type Figma : iframe réduite + notes. */
function frame({ name, dim, url, notes = [], width = 1440, height = 900, access = 'public' }) {
  const scale = Math.min(1, 660 / width);
  const shownW = Math.round(width * scale);
  const shownH = Math.round(Math.min(height, 1000) * scale);
  const tag = access === 'admin' ? 'connexion requise' : (width < 500 ? 'mobile' : 'desktop');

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
    <div class="frame-view" style="width:${shownW}px;height:${shownH}px">${body}</div>
    ${notesHtml}
  </figure>`;
}

/* ------------------------------------------------------------ SVG (Figma) */

router.get('/figma.svg', (req, res) => {
  res.type('image/svg+xml')
    .set('Content-Disposition', 'inline; filename="fanga-school-maquettes.svg"')
    .send(mockups.boardSvg());
});

router.get('/frames/:id.svg', (req, res) => {
  const svg = mockups.singleSvg(String(req.params.id));
  if (!svg) return res.status(404).type('text/plain').send('Écran inconnu');
  res.type('image/svg+xml')
    .set('Content-Disposition', `inline; filename="${req.params.id}.svg"`)
    .send(svg);
});

/* --------------------------------------------------------------- Planche */

router.get('/', (req, res) => {
  const school = settings.school();
  const stats = {
    pages: 24,
    filieres: (one('SELECT COUNT(*) c FROM filieres WHERE is_active = 1') || {}).c || 6,
    statuts: 8,
    docs: (one('SELECT COUNT(*) c FROM required_documents WHERE is_active = 1') || {}).c || 3,
  };

  res.render('design', {
    title: 'Maquettes — direction Atelier',
    stats,
    fee: fmtMoney(school.feeAmount),
    frames: mockups.SCREENS.map((s) => ({ id: s.id, name: s.name, w: s.w, note: s.note })),
    frame: (name, dim, width, height, url, access = 'public', notes = []) =>
      frame({ name, dim, url, notes, width, height, access }),
  });
});

module.exports = router;

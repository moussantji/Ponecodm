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

module.exports = router;

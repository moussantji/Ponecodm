'use strict';
/**
 * Maquettes vectorielles (SVG) — direction v1 « vert profond + ocre ».
 *
 * Reproduit fidèlement le site réel (site.css) : palette, typographie Sora/Inter,
 * rayons 16/28, boutons pilule, cartes, héros, pied de page.
 *
 * Chaque écran est une frame nommée : le fichier produit s'importe dans Figma
 * (File → Place image / glisser-déposer). Le texte reste du texte.
 */

const C = {
  primary: '#0E5A46',
  primaryDark: '#083D2F',
  primaryLight: '#E6F1ED',
  accent: '#F2A13B',
  accentDark: '#D9862A',
  ink: '#14231F',
  inkSoft: '#4A5C56',
  muted: '#6F8079',
  line: '#E1E8E4',
  bg: '#FCFBF8',
  bgAlt: '#F4F7F4',
  footer: '#0A2E25',
  white: '#FFFFFF',
  danger: '#B3261E',
  dangerBg: '#FDECEA',
  success: '#1E7B4F',
  successBg: '#E8F5EE',
  warn: '#8A5A00',
  warnBg: '#FFF6E2',
};

const DISPLAY = 'Sora, Inter, sans-serif';
const TEXT = 'Inter, Helvetica, Arial, sans-serif';

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/* --------------------------------------------------------------- primitives */

function txt(x, y, s, o = {}) {
  return `<text x="${x}" y="${y}" font-family="${o.font || TEXT}" font-size="${o.size || 15}"` +
    `${o.weight ? ` font-weight="${o.weight}"` : ''} fill="${o.fill || C.ink}"` +
    `${o.anchor ? ` text-anchor="${o.anchor}"` : ''}` +
    `${o.spacing ? ` letter-spacing="${o.spacing}"` : ''}` +
    `${o.opacity ? ` fill-opacity="${o.opacity}"` : ''}` +
    `${o.upper ? ' style="text-transform:uppercase"' : ''}>${esc(s)}</text>`;
}

/** Largeur estimée du texte (pour éviter les débordements). */
const charW = (size, font) => size * (font === DISPLAY ? 0.545 : 0.512);

function wrap(s, maxWidth, size, font) {
  const perLine = Math.max(6, Math.floor(maxWidth / charW(size, font)));
  const words = String(s).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (next.length > perLine && cur) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function para(x, y, s, o = {}) {
  const size = o.size || 15;
  const font = o.font || TEXT;
  const lh = o.lh || 1.7;
  const lines = wrap(s, o.width || 520, size, font);
  return lines.map((l, i) => txt(x, y + i * size * lh, l, {
    size, font, fill: o.fill || C.inkSoft, weight: o.weight, anchor: o.anchor,
  })).join('');
}

const rect = (x, y, w, h, o = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 0}" fill="${o.fill || 'none'}"` +
  `${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 1}"` : ''}` +
  `${o.opacity ? ` opacity="${o.opacity}"` : ''}/>`;

const circle = (cx, cy, r, o = {}) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${o.fill || 'none'}"` +
  `${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 1}"` : ''}${o.opacity ? ` opacity="${o.opacity}"` : ''}/>`;

const ln = (x1, y1, x2, y2, o = {}) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.stroke || C.line}" stroke-width="${o.sw || 1}"/>`;

/** Bouton pilule (site public). */
function btn(x, y, label, o = {}) {
  const size = o.size || 15;
  const pad = o.pad || 24;
  const w = o.w || Math.round(label.length * charW(size, TEXT) + pad * 2);
  const h = o.h || 48;
  const map = {
    primary: [C.primary, C.white, 'none'],
    accent: [C.accent, '#2A1A00', 'none'],
    ghost: [C.white, C.primary, C.line],
    outline: ['none', C.white, 'rgba(255,255,255,.5)'],
  };
  const [bg, fg, stroke] = map[o.variant || 'primary'];
  return rect(x, y, w, h, { rx: h / 2, fill: bg, stroke: stroke === 'none' ? undefined : stroke, sw: 1.5 })
    + txt(x + w / 2, y + h / 2 + size * 0.36, label, { size, weight: 600, fill: fg, anchor: 'middle' });
}

function etq(x, y, label, o = {}) {
  return txt(x, y, label.toUpperCase(), {
    size: o.size || 11, weight: 700, fill: o.fill || C.accent, font: TEXT, spacing: 1.6,
  });
}

function badge(x, y, label, tone = 'neutral') {
  const map = {
    ok: [C.success, C.successBg], ko: [C.danger, C.dangerBg],
    warn: [C.warn, C.warnBg], neutral: [C.inkSoft, '#EEF1EF'],
    info: [C.primary, C.primaryLight],
  };
  const [fg, bg] = map[tone] || map.neutral;
  const w = Math.round(label.length * 6.6 + 20);
  return rect(x, y, w, 24, { rx: 12, fill: bg })
    + txt(x + w / 2, y + 16, label.toUpperCase(), { size: 9.5, weight: 700, fill: fg, anchor: 'middle', spacing: 0.5 });
}

/** Zone photo : dégradé + repère discret. */
let gradSeq = 0;
function photo(x, y, w, h, label = '', o = {}) {
  const id = 'ph' + (++gradSeq);
  return `<g><defs><linearGradient id="${id}" x1="0" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="${o.from || '#3E5C51'}"/><stop offset="1" stop-color="${o.to || '#14302A'}"/>
    </linearGradient></defs>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx ?? 16}" fill="url(#${id})"/>
    <circle cx="${x + w * 0.74}" cy="${y + h * 0.28}" r="${Math.min(w, h) * 0.15}" fill="#FFFFFF" opacity=".07"/>
    <circle cx="${x + w * 0.3}" cy="${y + h * 0.72}" r="${Math.min(w, h) * 0.2}" fill="${C.accent}" opacity=".1"/>
    ${label ? txt(x + 14, y + h - 12, label, { size: 9.5, fill: '#FFFFFF', opacity: 0.55, spacing: 1.2 }) : ''}
  </g>`;
}

/* ------------------------------------------------------------- chrome commun */

const NAV = ['Accueil', 'À propos', 'Nos filières', 'Contact', 'Suivre ma candidature'];

function header(w, o = {}) {
  const gx = o.gx || 154;
  const active = o.active || 'Accueil';
  let s = rect(0, 0, w, 78, { fill: 'rgba(252,251,248,.96)' });
  s += ln(0, 78, w, 78, { stroke: C.line });
  // marque
  s += `<defs><linearGradient id="bm${w}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.primary}"/><stop offset="1" stop-color="${C.primaryDark}"/>
    </linearGradient></defs>`;
  s += rect(gx, 17, 44, 44, { rx: 13, fill: `url(#bm${w})` });
  s += txt(gx + 22, 46, 'F', { size: 22, font: DISPLAY, weight: 700, fill: C.white, anchor: 'middle' });
  s += txt(gx + 56, 38, 'Fanga School', { size: 18, font: DISPLAY, weight: 700, fill: C.ink });
  s += txt(gx + 56, 55, "L'ÉCOLE D'INGÉNIERIE DU PRIMAIRE", { size: 9, fill: C.muted, spacing: 1.1 });

  if (w >= 1100) {
    let x = w - gx - 168 - 24;
    const items = NAV.slice().reverse();
    for (const item of items) {
      const tw = Math.round(item.length * charW(13.5, TEXT));
      x -= tw;
      const on = item === active;
      s += txt(x, 45, item, { size: 13.5, weight: on ? 650 : 500, fill: on ? C.primary : C.inkSoft });
      x -= 30;
    }
    s += btn(w - gx - 168, 20, 'Inscrire mon enfant', { w: 168, h: 38, size: 12.5, pad: 10 });
  } else {
    [0, 1, 2].forEach((i) => { s += ln(w - gx - 20, 34 + i * 6, w - gx, 34 + i * 6, { stroke: C.ink, sw: 2 }); });
  }
  return s;
}

function footer(w, y, h = 340) {
  const gx = w < 700 ? 24 : 154;
  const cw = w - gx * 2;
  let s = rect(0, y, w, h, { fill: C.footer });
  s += rect(gx, y + 52, 44, 44, { rx: 13, fill: C.primary });
  s += txt(gx + 22, y + 81, 'F', { size: 22, font: DISPLAY, weight: 700, fill: C.white, anchor: 'middle' });
  s += txt(gx + 56, y + 74, 'Fanga School', { size: 18, font: DISPLAY, weight: 700, fill: C.white });
  s += txt(gx + 56, y + 91, "L'ÉCOLE D'INGÉNIERIE DU PRIMAIRE", { size: 8.5, fill: '#FFFFFF', opacity: 0.5, spacing: 1 });
  s += para(gx, y + 128, 'Une école primaire où les enfants construisent, fabriquent et réparent pour apprendre autrement.', { size: 12.5, width: cw * (w < 700 ? 1 : 0.34), fill: '#FFFFFF', lh: 1.7 });
  if (w >= 900) {
    s += txt(gx, y + 186, 'FACEBOOK', { size: 10, weight: 600, fill: '#FFFFFF', opacity: 0.8 });
    s += rect(gx, y + 192, 74, 26, { rx: 13, fill: 'rgba(255,255,255,.1)' });
    s += txt(gx + 37, y + 209, 'Facebook', { size: 10, fill: '#FFFFFF', anchor: 'middle', opacity: 0.8 });
  }

  if (w >= 900) {
    const cols = [
      { x: gx + cw * 0.46, h: "L'école", items: ['À propos', 'Nos filières', 'Réalisations des élèves', 'Contact'] },
      { x: gx + cw * 0.68, h: 'Inscriptions', items: ['Inscrire mon enfant', 'Suivre ma candidature', 'Politique de confidentialité', 'Espace administration'] },
      { x: gx + cw * 0.87, h: 'Nous joindre', items: ['Adresse de l\'école', 'Téléphone', 'E-mail', 'Horaires d\'ouverture'] },
    ];
    cols.forEach((c) => {
      s += txt(c.x, y + 58, c.h.toUpperCase(), { size: 10.5, weight: 700, fill: C.white, spacing: 1.4 });
      c.items.forEach((it, i) => {
        s += txt(c.x, y + 84 + i * 24, it, { size: 12, fill: '#FFFFFF', opacity: 0.75 });
      });
    });
  }
  s += ln(gx, y + h - 58, w - gx, y + h - 58, { stroke: 'rgba(255,255,255,.12)' });
  s += txt(gx, y + h - 30, `© ${new Date().getFullYear()} Fanga School`, { size: 11, fill: '#FFFFFF', opacity: 0.6 });
  if (w >= 700) {
    s += txt(w - gx, y + h - 30, 'Confidentialité · Frais de traitement : 11 000 FCFA', { size: 11, fill: '#FFFFFF', opacity: 0.6, anchor: 'end' });
  } else {
    s += txt(gx, y + h - 12, 'Confidentialité · 11 000 FCFA', { size: 10.5, fill: '#FFFFFF', opacity: 0.6 });
  }
  return s;
}

/* ------------------------------------------------------------------- écrans */

/** Accueil — desktop (1440). */
function homeDesktop() {
  const w = 1440, gx = 154, cw = 1132;
  let h = 0;
  let s = header(w, { active: 'Accueil' });

  // HERO
  const heroH = 560;
  s += rect(0, 78, w, heroH, { fill: C.primaryDark });
  s += photo(0, 78, w, heroH, '', { rx: 0, from: '#2C5748', to: '#0A2E25' });
  s += `<defs><linearGradient id="hgrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0.12" stop-color="#06261D" stop-opacity=".94"/>
      <stop offset="0.46" stop-color="#06261D" stop-opacity=".72"/>
      <stop offset="0.78" stop-color="#06261D" stop-opacity=".25"/></linearGradient></defs>`;
  s += rect(0, 78, w, heroH, { fill: 'url(#hgrad)' });

  let y = 78 + 92;
  s += etq(gx, y, 'Inscriptions ouvertes');
  y += 34;
  ['Ingénieurs en herbe,', 'dès le primaire.'].forEach((l, i) => {
    s += txt(gx, y + i * 60, l, { size: 54, font: DISPLAY, weight: 700, fill: C.white, spacing: -1.4 });
  });
  y += 114;
  s += para(gx, y, 'Une école primaire où les enfants construisent, fabriquent et réparent — pour apprendre autrement.', { size: 17, width: 600, fill: '#FFFFFF', lh: 1.6 });
  y += 78;
  s += btn(gx, y, 'Inscrire mon enfant', { h: 52, size: 15.5, pad: 30 });
  s += btn(gx + 232, y, 'Suivre ma candidature', { variant: 'outline', h: 52, size: 15.5, pad: 30 });
  y += 86;
  const facts = [['6 filières', 'techniques & artisanales'], ['11 000 FCFA', 'frais de traitement du dossier'], ['100 % en ligne', 'dossier, documents, paiement']];
  facts.forEach(([k, v], i) => {
    const x = gx + i * 250;
    if (i) s += ln(x - 34, y - 26, x - 34, y + 22, { stroke: 'rgba(255,255,255,.18)' });
    s += txt(x, y, k, { size: 20, font: DISPLAY, weight: 700, fill: C.white });
    s += txt(x, y + 20, v, { size: 11.5, fill: '#FFFFFF', opacity: 0.7 });
  });

  h = 78 + heroH;

  // INTRO / VISION (split)
  const secY = h;
  s += rect(0, secY, w, 620, { fill: C.bg });
  s += photo(gx, secY + 82, 520, 390, 'une élève montre sa lampe', { rx: 28 });
  s += rect(gx + 26, secY + 434, 210, 74, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(gx + 46, secY + 464, 'Dès le primaire', { size: 15, font: DISPLAY, weight: 700, fill: C.primary });
  s += txt(gx + 46, secY + 484, 'Des mains qui apprennent', { size: 10.5, fill: C.muted });

  const cx = gx + 600;
  s += etq(cx, secY + 106, 'Notre école');
  s += txt(cx, secY + 156, 'Une école qui met les mains', { size: 34, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.9 });
  s += txt(cx, secY + 196, 'dans la matière', { size: 34, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.9 });
  s += para(cx, secY + 238, 'À Fanga School, on n’attend pas le lycée pour apprendre à fabriquer. Chaque semaine, nos élèves passent de la salle de classe à l’atelier : ils câblent un circuit, cousent, soudent et façonnent.', { size: 14.5, width: 500, lh: 1.75 });
  // deux mini-cartes
  [['Vision', 'Faire grandir une génération d’enfants curieux et habiles de leurs mains.'],
    ['Mission', 'Un enseignement primaire de qualité, complété par une initiation aux métiers techniques.']]
    .forEach(([t, d], i) => {
      const mx = cx + i * 254;
      s += rect(mx, secY + 336, 240, 128, { rx: 16, fill: C.white, stroke: C.line });
      s += txt(mx + 18, secY + 366, t, { size: 14, weight: 650, fill: C.primary, font: DISPLAY });
      s += para(mx + 18, secY + 390, d, { size: 11.5, width: 204, lh: 1.6 });
    });
  s += txt(cx, secY + 504, 'Découvrir notre approche pédagogique →', { size: 13.5, weight: 650, fill: C.primary });
  h += 620;

  // POURQUOI (section--alt, 4 features)
  s += rect(0, h, w, 470, { fill: C.bgAlt });
  s += etq(w / 2 - 62, h + 74, 'Notre conviction');
  s += txt(w / 2, h + 122, 'Apprendre en fabriquant, pas seulement en écoutant', { size: 32, font: DISPLAY, weight: 700, fill: C.ink, anchor: 'middle', spacing: -0.8 });
  const feats = [
    ['✋', 'Apprendre par le geste', 'Le savoir s’ancre quand il sert à fabriquer.'],
    ['🧠', 'Confiance et autonomie', 'Mesurer, couper, assembler, recommencer.'],
    ['💡', 'Curiosité technique', 'Électricité, matériaux, mécanique, vivant.'],
    ['🌍', 'Fierté et utilité', 'Les réalisations sont présentées aux familles.'],
  ];
  feats.forEach(([ic, t, d], i) => {
    const x = gx + i * 288;
    s += rect(x, h + 170, 262, 200, { rx: 16, fill: C.white });
    s += rect(x + 24, h + 194, 48, 48, { rx: 14, fill: C.primaryLight });
    s += txt(x + 48, h + 227, ic, { size: 20, anchor: 'middle' });
    s += txt(x + 24, h + 274, t, { size: 14.5, font: DISPLAY, weight: 650, fill: C.ink });
    s += para(x + 24, h + 296, d, { size: 12, width: 214, lh: 1.6 });
  });
  h += 470;

  // FILIÈRES
  s += rect(0, h, w, 760, { fill: C.bg });
  s += etq(w / 2 - 42, h + 70, 'Six ateliers');
  s += txt(w / 2, h + 116, 'Les filières enseignées', { size: 32, font: DISPLAY, weight: 700, fill: C.ink, anchor: 'middle', spacing: -0.8 });
  s += para(w / 2 - 330, h + 148, 'Présentées à titre informatif : les parents ne choisissent pas la filière lors de l’inscription. La répartition est faite par l’équipe pédagogique.', { size: 13, width: 660, anchor: 'middle', lh: 1.6 });
  const filieres = [
    ['Électromécanique', 'Circuits, moteurs, installations : comprendre l’énergie.'],
    ['Textile', 'Couture, patrons, teinture : du fil au vêtement.'],
    ['Menuiserie métallique', 'Soudure, pliage, assemblage de structures.'],
    ['Menuiserie bois', 'Mesure, coupe, assemblage et finition.'],
    ['Agroécologie', 'Semer, planter, observer le vivant.'],
    ['Poterie', 'Modeler, tourner, cuire la terre.'],
  ];
  filieres.forEach(([n, d], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = gx + col * 388, y = h + 210 + row * 268;
    s += rect(x, y, 356, 244, { rx: 28, fill: C.white });
    s += photo(x, y, 356, 148, '', { rx: 28 });
    s += txt(x + 22, y + 178, n, { size: 15.5, font: DISPLAY, weight: 650, fill: C.ink });
    s += para(x + 22, y + 198, d, { size: 11.5, width: 300, lh: 1.55 });
    s += txt(x + 22, y + 228, "Voir l'atelier →", { size: 11.5, weight: 650, fill: C.primary });
  });
  h += 760;

  // RÉALISATIONS
  s += rect(0, h, w, 420, { fill: C.bgAlt });
  s += etq(w / 2 - 24, h + 66, 'Fierté');
  s += txt(w / 2, h + 112, 'Réalisations des élèves', { size: 32, font: DISPLAY, weight: 700, fill: C.ink, anchor: 'middle', spacing: -0.8 });
  [['Lampe de bureau', 'Électromécanique', 'Circuit monté, interrupteur et abat-jour fabriqués en atelier.'],
    ['Sac en pagne', 'Textile', 'Patron tracé, coupe et assemblage cousus par les élèves de CE2.'],
    ['Étagère murale', 'Menuiserie bois', 'Mesures, découpe et finition, fixée en classe.']]
    .forEach(([t, tag, d], i) => {
      const x = gx + i * 388, y = h + 152;
      s += rect(x, y, 356, 226, { rx: 28, fill: C.white });
      s += photo(x, y, 356, 120, '', { rx: 28 });
      s += rect(x + 20, y + 134, Math.round(tag.length * 6.2 + 20), 20, { rx: 10, fill: C.primaryLight });
      s += txt(x + 30, y + 148, tag.toUpperCase(), { size: 8.5, weight: 700, fill: C.primary, spacing: 0.6 });
      s += txt(x + 20, y + 176, t, { size: 13.5, font: DISPLAY, weight: 650, fill: C.ink });
      s += para(x + 20, y + 196, d, { size: 11, width: 310, lh: 1.5 });
    });
  h += 420;

  // CTA BAND
  s += `<defs><linearGradient id="cta" x1="0" y1="0" x2="1" y2="0.4">
      <stop offset="0" stop-color="${C.primary}"/><stop offset="1" stop-color="${C.primaryDark}"/>
    </linearGradient></defs>`;
  s += rect(0, h, w, 190, { fill: 'url(#cta)' });
  s += txt(gx, h + 62, 'Inscrivez votre enfant en quelques minutes', { size: 26, font: DISPLAY, weight: 700, fill: C.white, spacing: -0.6 });
  s += para(gx, h + 96, 'Un formulaire guidé en 5 étapes, vos documents téléversés depuis votre téléphone, et un paiement vérifié par l’administration.', { size: 13, width: 660, fill: '#FFFFFF', lh: 1.6 });
  s += btn(w - gx - 400, h + 62, 'Inscrire mon enfant', { variant: 'accent', h: 52, pad: 30 });
  s += btn(w - gx - 190, h + 62, 'Suivre ma candidature', { variant: 'outline', h: 52, pad: 22, size: 14 });
  h += 190;

  // CONTACT
  s += rect(0, h, w, 520, { fill: C.bg });
  s += etq(gx, h + 90, 'Nous rencontrer');
  s += txt(gx, h + 140, 'Venez voir un atelier', { size: 32, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.8 });
  const rows = [['📍', 'Adresse', 'Adresse de l’école (à renseigner)'], ['📞', 'Téléphone', '+223 00 00 00 00'],
    ['✉️', 'E-mail', 'contact@exemple.ml'], ['🕒', 'Horaires', 'Lundi – vendredi, 7h30 – 16h30']];
  rows.forEach(([ic, k, v], i) => {
    const y2 = h + 196 + i * 62;
    s += ln(gx, y2 - 18, gx + 500, y2 - 18);
    s += txt(gx, y2 + 4, ic, { size: 14 });
    s += txt(gx + 34, y2 - 2, k.toUpperCase(), { size: 9.5, weight: 700, fill: C.muted, spacing: 1 });
    s += txt(gx + 34, y2 + 16, v, { size: 12.5, fill: C.inkSoft });
  });
  s += btn(gx, h + 448, 'Nous écrire', { h: 46 });
  s += photo(gx + 600, h + 82, 532, 356, 'localisation / carte', { rx: 20 });
  h += 520;

  // FOOTER
  const fh = 340;
  s += footer(w, h, fh);
  h += fh;

  return { w, h, body: s };
}

/** Accueil — mobile (390). */
function homeMobile() {
  const w = 390, gx = 24, cw = w - gx * 2;
  let s = header(w, { active: 'Accueil' });
  let y = 78;

  // hero
  const heroH = 470;
  s += rect(0, 78, w, heroH, { fill: C.primaryDark });
  s += photo(0, 78, w, heroH, '', { rx: 0, from: '#2C5748', to: '#0A2E25' });
  s += `<defs><linearGradient id="hm" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#06261D" stop-opacity=".92"/><stop offset="1" stop-color="#06261D" stop-opacity=".78"/>
    </linearGradient></defs>`;
  s += rect(0, 78, w, heroH, { fill: 'url(#hm)' });
  let hy = 78 + 56;
  s += etq(gx, hy, 'Inscriptions ouvertes', { size: 10 });
  hy += 30;
  ['Ingénieurs en herbe,', 'dès le primaire.'].forEach((l, i) => {
    s += txt(gx, hy + i * 36, l, { size: 29, font: DISPLAY, weight: 700, fill: C.white, spacing: -0.8 });
  });
  hy += 82;
  s += para(gx, hy, 'Une école primaire où les enfants construisent, fabriquent et réparent.', { size: 13.5, width: cw, fill: '#FFFFFF', lh: 1.6 });
  hy += 62;
  s += btn(gx, hy, 'Inscrire mon enfant', { w: cw, h: 50 });
  s += btn(gx, hy + 60, 'Suivre ma candidature', { variant: 'outline', w: cw, h: 50 });
  hy += 128;
  s += txt(gx, hy, '6 filières · 11 000 FCFA · 100 % en ligne', { size: 10.5, fill: '#FFFFFF', opacity: 0.72 });
  y = 78 + heroH;

  // intro
  s += rect(0, y, w, 560, { fill: C.bg });
  s += photo(gx, y + 32, cw, 220, 'une élève montre sa lampe', { rx: 20 });
  s += etq(gx, y + 288, 'Notre école');
  s += txt(gx, y + 322, 'Une école qui met les', { size: 23, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.6 });
  s += txt(gx, y + 350, 'mains dans la matière', { size: 23, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.6 });
  s += para(gx, y + 382, 'Chaque semaine, les élèves passent de la classe à l’atelier : ils câblent, cousent, soudent et façonnent.', { size: 12.5, width: cw, lh: 1.7 });
  s += rect(gx, y + 462, cw, 72, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(gx + 18, y + 490, 'Vision', { size: 12.5, weight: 650, fill: C.primary, font: DISPLAY });
  s += para(gx + 18, y + 508, 'Des enfants curieux et habiles de leurs mains.', { size: 10.5, width: cw - 36, lh: 1.5 });
  y += 560;

  // features (2 colonnes)
  s += rect(0, y, w, 440, { fill: C.bgAlt });
  s += etq(w / 2 - 48, y + 42, 'Notre conviction');
  s += txt(w / 2, y + 74, 'Apprendre en fabriquant', { size: 21, font: DISPLAY, weight: 700, fill: C.ink, anchor: 'middle', spacing: -0.5 });
  [['✋', 'Par le geste'], ['🧠', 'Autonomie'], ['💡', 'Curiosité'], ['🌍', 'Fierté']].forEach(([ic, t], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = gx + col * (cw / 2 + 8), yy = y + 104 + row * 152;
    s += rect(x, yy, cw / 2 - 8, 138, { rx: 16, fill: C.white });
    s += rect(x + 16, yy + 18, 40, 40, { rx: 12, fill: C.primaryLight });
    s += txt(x + 36, yy + 46, ic, { size: 17, anchor: 'middle' });
    s += txt(x + 16, yy + 84, t, { size: 12.5, font: DISPLAY, weight: 650, fill: C.ink });
    s += para(x + 16, yy + 102, 'Un apprentissage ancré dans la pratique.', { size: 10, width: cw / 2 - 40, lh: 1.5 });
  });
  y += 440;

  // filières (1 colonne, 3 cartes + lien)
  s += rect(0, y, w, 620, { fill: C.bg });
  s += etq(w / 2 - 36, y + 40, 'Six ateliers');
  s += txt(w / 2, y + 72, 'Les filières', { size: 21, font: DISPLAY, weight: 700, fill: C.ink, anchor: 'middle', spacing: -0.5 });
  ['Électromécanique', 'Textile', 'Agroécologie'].forEach((n, i) => {
    const yy = y + 100 + i * 160;
    s += rect(gx, yy, cw, 146, { rx: 24, fill: C.white });
    s += photo(gx, yy, cw, 84, '', { rx: 24 });
    s += txt(gx + 10, yy + 108, n, { size: 13.5, font: DISPLAY, weight: 650, fill: C.ink });
    s += txt(gx + 10, yy + 128, "Voir l'atelier →", { size: 10.5, weight: 650, fill: C.primary });
  });
  s += txt(w / 2, y + 596, '+ 3 autres ateliers', { size: 11.5, fill: C.muted, anchor: 'middle' });
  y += 620;

  // CTA
  s += rect(0, y, w, 230, { fill: C.primary });
  s += txt(gx, y + 52, 'Inscrivez votre enfant', { size: 20, font: DISPLAY, weight: 700, fill: C.white, spacing: -0.5 });
  s += para(gx, y + 78, 'Formulaire guidé en 5 étapes, documents depuis le téléphone.', { size: 11.5, width: cw, fill: '#FFFFFF', lh: 1.6 });
  s += btn(gx, y + 132, 'Inscrire mon enfant', { variant: 'accent', w: cw, h: 48 });
  y += 230;

  // footer
  s += footer(w, y, 316);
  y += 316;
  return { w, h: y, body: s };
}

/** Nos filières (1440). */
function filieresPage() {
  const w = 1440, gx = 154, cw = 1132;
  let s = header(w, { active: 'Nos filières' });
  const heroH = 250;
  s += `<defs><linearGradient id="ph1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0B4738"/><stop offset="1" stop-color="#082F26"/></linearGradient></defs>`;
  s += rect(0, 78, w, heroH, { fill: 'url(#ph1)' });
  s += etq(gx, 78 + 70, 'Ateliers');
  s += txt(gx, 78 + 122, 'Nos six filières', { size: 42, font: DISPLAY, weight: 700, fill: C.white, spacing: -1 });
  s += para(gx, 78 + 160, 'Présentation informative : les parents ne choisissent pas la filière au moment de l’inscription. Chaque élève découvre l’ensemble des ateliers.', { size: 14, width: 760, fill: '#FFFFFF', lh: 1.65 });

  let y = 78 + heroH + 70;
  const rows = [
    ['Électromécanique', 'Circuits, moteurs, installations : comprendre l’énergie qui fait fonctionner le monde.', 12],
    ['Textile', 'Couture, patrons, teinture : du fil au vêtement, avec des gestes précis et répétés.', 9],
    ['Menuiserie métallique', 'Soudure, pliage, assemblage : construire des structures solides et mesurées.', 7],
    ['Menuiserie bois', 'Mesure, coupe, assemblage et finition : le bois comme matériau de projet.', 11],
    ['Agroécologie', 'Semer, planter, observer le vivant et comprendre les cycles naturels.', 8],
    ['Poterie', 'Modeler, tourner, cuire la terre : la patience et la forme.', 6],
  ];
  rows.forEach(([n, d, imgs], i) => {
    s += rect(gx, y, cw, 168, { rx: 28, fill: C.white });
    s += photo(gx + 16, y + 16, 200, 136, '', { rx: 20 });
    s += txt(gx + 244, y + 46, `0${i + 1}`, { size: 11, font: DISPLAY, weight: 700, fill: C.accent, spacing: 2 });
    s += txt(gx + 244, y + 82, n, { size: 25, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.6 });
    s += para(gx + 244, y + 108, d, { size: 12.5, width: 640, lh: 1.6 });
    s += txt(gx + 244, y + 148, `${imgs} image(s) / réalisation(s) publiée(s)`, { size: 10.5, fill: C.muted });
    s += btn(gx + cw - 168, y + 64, 'Découvrir', { variant: 'ghost', h: 40, size: 12.5 });
    y += 190;
  });
  y += 30;

  const fh = 340;
  s += footer(w, y, fh);
  return { w, h: y + fh, body: s };
}

/** Fiche filière (1440). */
function filierePage() {
  const w = 1440, gx = 154, cw = 1132;
  let s = header(w, { active: 'Nos filières' });
  // page-hero avec image de fond
  const heroH = 340;
  s += rect(0, 78, w, heroH, { fill: '#0B4738' });
  s += photo(0, 78, w, heroH, '', { rx: 0, from: '#33564A', to: '#0B2A22' });
  s += rect(0, 78, w, heroH, { fill: '#0B4738', opacity: 0.72 });
  s += txt(gx, 78 + 54, 'Nos filières  /  Électromécanique', { size: 12, fill: '#FFFFFF', opacity: 0.7 });
  s += etq(gx, 78 + 92, 'Atelier');
  s += txt(gx, 78 + 148, 'Électromécanique', { size: 44, font: DISPLAY, weight: 700, fill: C.white, spacing: -1.1 });
  s += para(gx, 78 + 190, 'Circuits, moteurs, installations : comprendre l’énergie qui fait fonctionner le monde.', { size: 15, width: 660, fill: '#FFFFFF', lh: 1.6 });
  s += btn(gx, 78 + 248, 'Inscrire mon enfant', { variant: 'accent', h: 48 });
  let y = 78 + heroH;

  // corps : description + image
  s += rect(0, y, w, 470, { fill: C.bg });
  s += txt(gx, y + 76, "L'atelier", { size: 28, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.7 });
  s += para(gx, y + 112, 'Les élèves apprennent à lire un schéma, câbler une lampe, monter un petit moteur et comprendre la sécurité électrique. Ils démontent des appareils hors d’usage pour observer leurs organes, puis remontent leurs propres prototypes.', { size: 14, width: 540, lh: 1.8 });
  const pts = ['Lire un schéma et câbler un circuit simple', 'Identifier les organes d’un moteur', 'Respecter les consignes de sécurité électrique'];
  pts.forEach((p, i) => {
    s += circle(gx + 9, y + 250 + i * 32, 9, { fill: C.primaryLight });
    s += txt(gx + 9, y + 254 + i * 32, '✓', { size: 9, weight: 700, fill: C.primary, anchor: 'middle' });
    s += txt(gx + 28, y + 255 + i * 32, p, { size: 12.5, fill: C.inkSoft });
  });
  s += photo(gx + 640, y + 64, 492, 320, 'atelier d’électromécanique', { rx: 28 });
  y += 470;

  // réalisations
  s += rect(0, y, w, 470, { fill: C.bgAlt });
  s += etq(gx, y + 66, 'Réalisations');
  s += txt(gx, y + 112, 'Ce que les élèves ont fabriqué', { size: 28, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.7 });
  ['Lampe de bureau', 'Ventilateur à manivelle', 'Boîte à lumière'].forEach((t, i) => {
    const x = gx + i * 388, yy = y + 158;
    s += rect(x, yy, 356, 226, { rx: 28, fill: C.white });
    s += photo(x, yy, 356, 128, '', { rx: 28 });
    s += txt(x + 20, yy + 162, t, { size: 13.5, font: DISPLAY, weight: 650, fill: C.ink });
    s += txt(x + 20, yy + 182, 'Présenté aux familles en fin de cycle', { size: 10.5, fill: C.muted });
    s += txt(x + 20, yy + 206, '12/11/2026', { size: 10, fill: C.muted });
  });
  y += 470;

  const fh = 340;
  s += footer(w, y, fh);
  return { w, h: y + fh, body: s };
}

/** Contact (1440). */
function contactPage() {
  const w = 1440, gx = 154, cw = 1132;
  let s = header(w, { active: 'Contact' });
  const heroH = 230;
  s += `<defs><linearGradient id="ph2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0B4738"/><stop offset="1" stop-color="#082F26"/></linearGradient></defs>`;
  s += rect(0, 78, w, heroH, { fill: 'url(#ph2)' });
  s += etq(gx, 78 + 64, 'Contact');
  s += txt(gx, 78 + 114, 'Nous joindre', { size: 40, font: DISPLAY, weight: 700, fill: C.white, spacing: -1 });
  s += para(gx, 78 + 148, 'Une question sur l’inscription, une visite à programmer ? Écrivez-nous, nous répondons sous 48 heures.', { size: 14, width: 720, fill: '#FFFFFF', lh: 1.6 });
  let y = 78 + heroH;

  s += rect(0, y, w, 720, { fill: C.bg });
  // colonne coordonnées
  s += txt(gx, y + 70, 'Coordonnées', { size: 26, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.6 });
  [['📍', 'Adresse', 'Adresse de l’école (à renseigner)'], ['📞', 'Téléphone', '+223 00 00 00 00'],
    ['✉️', 'E-mail', 'contact@exemple.ml'], ['🕒', 'Horaires', 'Lundi – vendredi, 7h30 – 16h30']]
    .forEach(([ic, k, v], i) => {
      const yy = y + 112 + i * 68;
      s += ln(gx, yy, gx + 460, yy);
      s += txt(gx, yy + 24, ic, { size: 14 });
      s += txt(gx + 30, yy + 18, k.toUpperCase(), { size: 9.5, weight: 700, fill: C.muted, spacing: 1.1 });
      s += txt(gx + 30, yy + 38, v, { size: 12.5, fill: C.inkSoft });
    });
  s += rect(gx, y + 396, 96, 30, { rx: 15, fill: C.primaryLight });
  s += txt(gx + 48, y + 416, 'Facebook', { size: 11, weight: 600, fill: C.primary, anchor: 'middle' });
  s += rect(gx + 104, y + 396, 96, 30, { rx: 15, fill: C.primaryLight });
  s += txt(gx + 152, y + 416, 'WhatsApp', { size: 11, weight: 600, fill: C.primary, anchor: 'middle' });
  s += photo(gx, y + 452, 460, 220, 'carte de localisation', { rx: 16 });

  // carte formulaire
  const fx = gx + 560, fw = 572;
  s += rect(fx, y + 40, fw, 620, { rx: 28, fill: C.white, stroke: C.line });
  s += txt(fx + 32, y + 92, "Écrire à l'établissement", { size: 20, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.4 });
  let fy = y + 128;
  // Nom complet (pleine largeur)
  s += txt(fx + 32, fy + 12, 'Nom complet *', { size: 11, weight: 600, fill: C.ink });
  s += rect(fx + 32, fy + 22, fw - 64, 46, { rx: 10, stroke: C.line, sw: 1.5 });
  fy += 92;
  // E-mail + Téléphone (deux colonnes)
  s += txt(fx + 32, fy + 12, 'E-mail *', { size: 11, weight: 600, fill: C.ink });
  s += txt(fx + 296, fy + 12, 'Téléphone', { size: 11, weight: 600, fill: C.ink });
  s += rect(fx + 32, fy + 22, 250, 46, { rx: 10, stroke: C.line, sw: 1.5 });
  s += rect(fx + 296, fy + 22, fw - 328, 46, { rx: 10, stroke: C.line, sw: 1.5 });
  fy += 92;
  // Message
  s += txt(fx + 32, fy + 12, 'Message *', { size: 11, weight: 600, fill: C.ink });
  s += rect(fx + 32, fy + 22, fw - 64, 110, { rx: 10, stroke: C.line, sw: 1.5 });
  fy += 152;
  s += txt(fx + 32, fy, 'Réponse sous 48 heures ouvrées. Vos données ne servent qu’à traiter votre demande.', { size: 9.5, fill: C.muted });
  fy += 22;
  s += btn(fx + 32, fy, 'Envoyer le message', { h: 46 });
  y += 720;

  const fh = 340;
  s += footer(w, y, fh);
  return { w, h: y + fh, body: s };
}

/** Inscription — étape 1 (1440). */
function inscriptionPage(step = 1) {
  const w = 1440, gx = 154;
  const cw = 840;
  const cx = (w - cw) / 2;
  let s = header(w, { active: 'Inscrire mon enfant' });
  s += rect(0, 78, w, 120, { fill: C.bgAlt });
  let y = 78 + 52;
  s += txt(w / 2, y, 'Inscription en ligne', { size: 30, font: DISPLAY, weight: 700, fill: C.ink, anchor: 'middle', spacing: -0.7 });
  s += txt(w / 2, y + 26, `Étape ${step} sur 5 — vos réponses sont enregistrées automatiquement.`, { size: 12.5, fill: C.muted, anchor: 'middle' });

  // stepper
  y += 78;
  const steps = ['Élève', 'Parent / tuteur', 'Documents', 'Paiement', 'Récapitulatif'];
  const stepW = cw / 5;
  steps.forEach((l, i) => {
    const sx = cx + i * stepW;
    const state = i + 1 < step ? 'done' : (i + 1 === step ? 'current' : 'todo');
    const dotFill = state === 'done' ? C.primary : (state === 'current' ? C.accent : C.white);
    const dotFg = state === 'done' ? C.white : (state === 'current' ? '#2A1A00' : C.inkSoft);
    s += circle(sx + 16, y, 15, { fill: dotFill, stroke: state === 'todo' ? C.line : undefined, sw: 1.5 });
    s += txt(sx + 16, y + 5, state === 'done' ? '✓' : String(i + 1), { size: 11, weight: 700, fill: dotFg, anchor: 'middle' });
    s += txt(sx + 40, y + 5, l, { size: 11.5, weight: 600, fill: state === 'todo' ? C.muted : C.primary });
  });
  // barre de progression
  y += 30;
  s += rect(cx, y, cw, 5, { rx: 3, fill: '#E3EBE7' });
  s += rect(cx, y, cw * (step / 5), 5, { rx: 3, fill: C.primary });

  // carte de formulaire
  y += 32;
  const cardH = 620;
  s += rect(cx, y, cw, cardH, { rx: 28, fill: C.white, stroke: C.line });
  let fy = y + 52;
  const colW = (cw - 96) / 2;
  const rows = [
    [['Nom de famille *', 'Traoré'], ['Prénom(s) *', 'Aminata']],
    [['Date de naissance *', '12/04/2016'], ['Sexe *', 'Fille']],
    [['Lieu de naissance *', 'Bamako'], ['Niveau souhaité *', 'CE1']],
  ];
  rows.forEach((pair) => {
    pair.forEach(([label, val], i) => {
      const fx = cx + 32 + i * (colW + 32);
      s += txt(fx, fy, label, { size: 11.5, weight: 600, fill: C.ink });
      s += rect(fx, fy + 10, colW, 46, { rx: 10, stroke: C.line, sw: 1.5, fill: C.white });
      s += txt(fx + 14, fy + 39, val, { size: 12.5, fill: C.inkSoft });
    });
    fy += 84;
  });
  s += txt(cx + 32, fy, 'Adresse de résidence *', { size: 11.5, weight: 600, fill: C.ink });
  s += rect(cx + 32, fy + 10, cw - 64, 46, { rx: 10, stroke: C.line, sw: 1.5, fill: C.white });
  s += txt(cx + 46, fy + 39, 'Kalaban Coura, Bamako', { size: 12.5, fill: C.inkSoft });
  fy += 84;
  s += txt(cx + 32, fy, 'Établissement scolaire précédent (le cas échéant)', { size: 11.5, weight: 600, fill: C.ink });
  s += rect(cx + 32, fy + 10, cw - 64, 46, { rx: 10, stroke: C.line, sw: 1.5, fill: C.white });
  fy += 84;
  s += ln(cx + 32, fy, cx + cw - 32, fy);
  s += btn(cx + cw - 216, fy + 22, 'Continuer →', { w: 184, h: 48 });
  y += cardH + 40;
  s += txt(w / 2, y, 'Vous pouvez fermer cette page et reprendre plus tard : votre brouillon est conservé 7 jours.', { size: 11.5, fill: C.muted, anchor: 'middle' });
  y += 80;

  const fh = 340;
  s += footer(w, y, fh);
  return { w, h: y + fh, body: s };
}

/** Inscription — étape 4, paiement (1440). */
function paiementPage() {
  const w = 1440;
  const cw = 840, cx = (w - cw) / 2;
  let s = header(w, { active: 'Inscrire mon enfant' });
  s += rect(0, 78, w, 120, { fill: C.bgAlt });
  s += txt(w / 2, 78 + 52, 'Inscription en ligne', { size: 30, font: DISPLAY, weight: 700, fill: C.ink, anchor: 'middle', spacing: -0.7 });
  s += txt(w / 2, 78 + 78, 'Étape 4 sur 5 — paiement des frais de traitement du dossier.', { size: 12.5, fill: C.muted, anchor: 'middle' });
  let y = 78 + 120 + 28;
  const steps = ['Élève', 'Parent / tuteur', 'Documents', 'Paiement', 'Récapitulatif'];
  const stepW = cw / 5;
  steps.forEach((l, i) => {
    const sx = cx + i * stepW;
    const done = i < 3, cur = i === 3;
    s += circle(sx + 16, y, 15, { fill: done ? C.primary : (cur ? C.accent : C.white), stroke: done || cur ? undefined : C.line, sw: 1.5 });
    s += txt(sx + 16, y + 5, done ? '✓' : String(i + 1), { size: 11, weight: 700, fill: done ? C.white : (cur ? '#2A1A00' : C.inkSoft), anchor: 'middle' });
    s += txt(sx + 40, y + 5, l, { size: 11.5, weight: 600, fill: done || cur ? C.primary : C.muted });
  });
  y += 30;
  s += rect(cx, y, cw, 5, { rx: 3, fill: '#E3EBE7' });
  s += rect(cx, y, cw * 0.8, 5, { rx: 3, fill: C.primary });

  y += 32;
  // récap montant
  const recH = 160;
  s += rect(cx, y, cw, recH, { rx: 28, fill: C.white, stroke: C.line });
  s += txt(cx + 32, y + 42, 'FRAIS DE TRAITEMENT DU DOSSIER', { size: 9.5, weight: 700, fill: C.muted, spacing: 1.2 });
  s += txt(cx + 32, y + 92, '11 000 FCFA', { size: 36, font: DISPLAY, weight: 700, fill: C.primary, spacing: -0.8 });
  s += txt(cx + 32, y + 118, 'Un seul paiement, non remboursable, par dossier déposé.', { size: 11.5, fill: C.muted });
  s += rect(cx + cw - 260, y + 40, 228, 70, { rx: 14, fill: C.bgAlt });
  s += txt(cx + cw - 244, y + 66, 'MOBILE MONEY', { size: 9, weight: 700, fill: C.muted, spacing: 1 });
  s += rect(cx + cw - 244, y + 76, 64, 20, { rx: 5, fill: '#FF7900' });
  s += txt(cx + cw - 212, y + 90, 'Orange', { size: 9.5, weight: 700, fill: C.white, anchor: 'middle' });
  s += rect(cx + cw - 172, y + 76, 60, 20, { rx: 5, fill: '#0072BC' });
  s += txt(cx + cw - 142, y + 90, 'Moov', { size: 9.5, weight: 700, fill: C.white, anchor: 'middle' });
  y += recH + 20;

  // instructions
  const insH = 196;
  s += rect(cx, y, cw, insH, { rx: 16, fill: C.white, stroke: C.line });
  s += rect(cx, y, 4, insH, { fill: C.accent });
  s += txt(cx + 30, y + 38, 'Comment payer', { size: 15, font: DISPLAY, weight: 700, fill: C.ink });
  ['Composez le code USSD de votre opérateur et envoyez 11 000 FCFA au numéro affiché.',
    'Conservez l’identifiant de transaction reçu par SMS.',
    'Déposez la capture du SMS : le dossier passe en « paiement à vérifier ».']
    .forEach((l, i) => {
      s += txt(cx + 30, y + 68 + i * 28, `${i + 1}.`, { size: 11.5, weight: 700, fill: C.accent });
      s += txt(cx + 48, y + 68 + i * 28, l, { size: 11.5, fill: C.inkSoft });
    });
  s += txt(cx + 30, y + 162, 'Numéros Orange Money et Moov Money affichés ici : ils sont saisis dans l’administration.', { size: 10.5, fill: C.muted });
  y += insH + 20;

  // choix moyen + référence
  const payH = 300;
  s += rect(cx, y, cw, payH, { rx: 28, fill: C.white, stroke: C.line });
  s += txt(cx + 32, y + 42, 'Moyen de paiement *', { size: 11.5, weight: 600, fill: C.ink });
  [['Orange Money', '', true], ['Moov Money', '', false]].forEach(([n], i) => {
    const bx = cx + 32 + i * 292;
    s += rect(bx, y + 56, 276, 58, { rx: 16, fill: i === 0 ? C.primaryLight : C.white, stroke: i === 0 ? C.primary : C.line, sw: 1.5 });
    s += circle(bx + 26, y + 85, 9, { fill: i === 0 ? C.primary : C.white, stroke: C.primary, sw: 1.5 });
    if (i === 0) s += circle(bx + 26, y + 85, 4, { fill: C.white });
    s += txt(bx + 46, y + 82, n, { size: 13, weight: 600, fill: C.ink });
    s += txt(bx + 46, y + 99, 'Numéro affiché après validation', { size: 10, fill: C.muted });
  });
  s += txt(cx + 32, y + 152, 'Référence de transaction (SMS) *', { size: 11.5, weight: 600, fill: C.ink });
  s += rect(cx + 32, y + 162, 400, 46, { rx: 10, stroke: C.line, sw: 1.5 });
  s += txt(cx + 46, y + 191, 'Ex. OM-20261210-4821', { size: 12.5, fill: C.muted });
  s += txt(cx + 456, y + 152, 'Preuve de paiement *', { size: 11.5, weight: 600, fill: C.ink });
  s += rect(cx + 456, y + 162, 352, 92, { rx: 16, stroke: C.line, sw: 2, fill: C.bgAlt });
  s += txt(cx + 632, y + 196, '⬆  Déposer une capture', { size: 12, weight: 600, fill: C.primary, anchor: 'middle' });
  s += txt(cx + 632, y + 216, 'JPG, PNG ou PDF · 8 Mo max', { size: 10, fill: C.muted, anchor: 'middle' });
  s += txt(cx + 32, y + 280, 'Le dépôt d’une preuve ne vaut pas confirmation : l’administration vérifie chaque paiement.', { size: 10.5, fill: C.muted });
  y += payH + 20;

  s += btn(cx + cw - 240, y, 'Continuer →', { w: 208, h: 50 });
  s += btn(cx, y, '← Retour', { variant: 'ghost', w: 140, h: 50 });
  y += 90;

  const fh = 340;
  s += footer(w, y, fh);
  return { w, h: y + fh, body: s };
}

/** Suivi parent (1440). */
function suiviPage() {
  const w = 1440, gx = 154, cw = 1132;
  let s = header(w, { active: 'Suivre ma candidature' });
  const heroH = 210;
  s += `<defs><linearGradient id="ph3" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0B4738"/><stop offset="1" stop-color="#082F26"/></linearGradient></defs>`;
  s += rect(0, 78, w, heroH, { fill: 'url(#ph3)' });
  s += etq(gx, 78 + 58, 'Espace parent');
  s += txt(gx, 78 + 108, 'Suivre ma candidature', { size: 40, font: DISPLAY, weight: 700, fill: C.white, spacing: -1 });
  s += para(gx, 78 + 144, 'Saisissez votre référence de candidature et le code secret remis lors de la soumission.', { size: 14, width: 700, fill: '#FFFFFF', lh: 1.6 });
  let y = 78 + heroH;

  s += rect(0, y, w, 560, { fill: C.bg });
  // carte de connexion
  const fx = gx, fw = 520;
  s += rect(fx, y + 56, fw, 380, { rx: 28, fill: C.white, stroke: C.line });
  s += txt(fx + 32, y + 104, 'Accès au dossier', { size: 18, font: DISPLAY, weight: 700, fill: C.ink });
  s += txt(fx + 32, y + 146, 'RÉFÉRENCE DE CANDIDATURE', { size: 9.5, weight: 700, fill: C.muted, spacing: 1.1 });
  s += rect(fx + 32, y + 156, fw - 64, 46, { rx: 10, stroke: C.line, sw: 1.5 });
  s += txt(fx + 46, y + 185, 'FS-2026-00012', { size: 13, fill: C.ink });
  s += txt(fx + 32, y + 232, 'CODE SECRET', { size: 9.5, weight: 700, fill: C.muted, spacing: 1.1 });
  s += rect(fx + 32, y + 242, fw - 64, 46, { rx: 10, stroke: C.line, sw: 1.5 });
  s += txt(fx + 46, y + 271, '•••• - ••••', { size: 13, fill: C.muted });
  s += btn(fx + 32, y + 310, 'Accéder à mon dossier', { w: fw - 64, h: 50 });
  s += txt(fx + 32, y + 388, 'Code perdu ? Contactez l’établissement avec votre référence.', { size: 10.5, fill: C.muted });

  // carte d'état
  const sx = gx + 600, sw = 532;
  s += rect(sx, y + 56, sw, 380, { rx: 28, fill: C.white, stroke: C.line });
  s += txt(sx + 28, y + 96, 'ÉTAT DU DOSSIER', { size: 9.5, weight: 700, fill: C.muted, spacing: 1.1 });
  s += badge(sx + 28, y + 108, 'paiement à vérifier', 'warn');
  s += txt(sx + 28, y + 168, 'Aminata Traoré', { size: 22, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.5 });
  s += txt(sx + 28, y + 190, 'Référence FS-2026-00012 · CE1 · année 2026-2027', { size: 11.5, fill: C.muted });
  const tl = [['Candidature soumise', '08/12/2026', true], ['Paiement déclaré (Orange Money)', '08/12/2026', true],
    ['Vérification par l’administration', 'en cours', false], ['Décision', 'à venir', false]];
  tl.forEach(([t, d, done], i) => {
    const ty = y + 226 + i * 42;
    s += circle(sx + 34, ty, 5, { fill: done ? C.primary : C.line });
    if (i < tl.length - 1) s += ln(sx + 34, ty + 6, sx + 34, ty + 36, { stroke: C.line });
    s += txt(sx + 52, ty + 4, t, { size: 12, weight: done ? 600 : 400, fill: done ? C.ink : C.muted });
    s += txt(sx + sw - 28, ty + 4, d, { size: 10.5, fill: C.muted, anchor: 'end' });
  });
  y += 560;

  const fh = 340;
  s += footer(w, y, fh);
  return { w, h: y + fh, body: s };
}

/* -------------------------------------------------------------- admin (shell) */

function adminShell(w, h, active) {
  let s = rect(0, 0, w, h, { fill: '#F4F6F5' });
  s += rect(0, 0, 252, h, { fill: C.footer });
  s += rect(18, 18, 38, 38, { rx: 11, fill: C.primary });
  s += txt(37, 44, 'F', { size: 20, font: DISPLAY, weight: 700, fill: C.white, anchor: 'middle' });
  s += txt(66, 34, 'Fanga School', { size: 14, font: DISPLAY, weight: 700, fill: C.white });
  s += txt(66, 49, 'ADMINISTRATION', { size: 8.5, fill: '#FFFFFF', opacity: 0.5, spacing: 1 });
  const nav = ['Tableau de bord', 'Candidatures', 'Paiements', 'Élèves', 'Classes', 'Années scolaires',
    'Impression & export', 'Filières & réalisations', 'Contenus du site', 'Documents exigés',
    'Notifications', 'Paramètres', 'Administrateurs', "Journal d'activité"];
  nav.forEach((n, i) => {
    const ny = 78 + i * 40;
    if (n === active) s += rect(10, ny, 232, 34, { rx: 9, fill: C.primary });
    s += txt(30, ny + 22, n, { size: 12, fill: n === active ? C.white : '#FFFFFF', opacity: n === active ? 1 : 0.72 });
  });
  // topbar
  s += rect(252, 0, w - 252, 58, { fill: C.white });
  s += ln(252, 58, w, 58, { stroke: C.line });
  s += txt(280, 36, active, { size: 13.5, font: DISPLAY, weight: 600, fill: C.ink });
  s += txt(w - 46, 36, 'Aïssata Traoré', { size: 11.5, fill: C.inkSoft, anchor: 'end' });
  s += circle(w - 30, 29, 16, { fill: C.primaryLight });
  s += txt(w - 30, 34, 'A', { size: 13, weight: 700, fill: C.primary, anchor: 'middle' });
  return s;
}

/** Admin — tableau de bord (1440). */
function adminDashboard() {
  const w = 1440, h = 1180;
  let s = adminShell(w, h, 'Tableau de bord');
  const gx = 280, cw = w - gx - 28;
  s += txt(gx, 88, 'Vue d’ensemble des candidatures et des inscriptions — 2026-2027.', { size: 12.5, fill: C.muted });

  const kpis = [
    ['Candidatures', '10', 'tous statuts confondus', 'plain'],
    ['En attente de traitement', '5', 'soumises, en examen', 'warn'],
    ['Dossiers acceptés', '2', 'admissions prononcées', 'ok'],
    ['Dossiers rejetés', '1', 'motif obligatoire', 'ko'],
    ['Paiements à vérifier', '3', 'preuves en attente', 'warn'],
    ['Paiements confirmés', '6', '66 000 FCFA encaissés', 'ok'],
    ['Élèves inscrits', '2', 'affectés à une classe', 'plain'],
  ];
  const kw = (cw - 3 * 16) / 4;
  kpis.forEach(([l, v, hint, tone], i) => {
    const x = gx + (i % 4) * (kw + 16), y = 104 + Math.floor(i / 4) * 110;
    s += rect(x, y, kw, 96, { rx: 14, fill: C.white, stroke: C.line });
    if (tone !== 'plain') {
      const col = tone === 'ok' ? C.success : tone === 'ko' ? C.danger : C.warn;
      s += rect(x + 16, y + 18, 8, 8, { rx: 4, fill: col });
    }
    s += txt(x + (tone === 'plain' ? 16 : 32), y + 24, l.toUpperCase(), { size: 8.5, weight: 700, fill: C.muted, spacing: 1 });
    s += txt(x + 16, y + 64, v, { size: 30, font: DISPLAY, weight: 700, fill: C.ink, spacing: -1 });
    s += txt(x + 16, y + 82, hint, { size: 10.5, fill: C.muted });
  });
  // carte actions rapides
  const ax = gx + 3 * (kw + 16), ay = 104;
  s += rect(ax, ay, kw, 96, { rx: 14, fill: C.primaryLight, stroke: C.primaryLight });
  s += txt(ax + 16, ay + 26, 'ACTIONS RAPIDES', { size: 8.5, weight: 700, fill: C.primary, spacing: 1 });
  s += btn(ax + 16, ay + 38, 'Vérifier les paiements', { w: 158, h: 30, size: 10.5, pad: 10 });
  s += btn(ax + 16, ay + 74, 'Imprimer les listes', { w: 140, h: 26, size: 10, variant: 'ghost', pad: 8 });

  // deux cartes de répartition
  let y = 338;
  const half = (cw - 16) / 2;
  [['Répartition par statut', [['Soumise', 4, 0.8], ['En examen', 2, 0.4], ['Pièces demandées', 1, 0.2], ['Acceptée', 2, 0.4], ['Rejetée', 1, 0.2]]],
    ['Répartition par classe', [['CE1 — 24/30', 12, 0.8], ['CE2 — 18/30', 9, 0.6], ['CM1 — 15/28', 6, 0.4], ['CM2 — 12/26', 4, 0.27]]]]
    .forEach(([title, bars], i) => {
      const x = gx + i * (half + 16);
      s += rect(x, y, half, 210, { rx: 14, fill: C.white, stroke: C.line });
      s += txt(x + 20, y + 34, title, { size: 14, font: DISPLAY, weight: 600, fill: C.ink });
      bars.forEach(([label, val, ratio], j) => {
        const by = y + 58 + j * 30;
        s += txt(x + 20, by + 10, label, { size: 11, fill: C.inkSoft });
        s += rect(x + 160, by + 2, half - 240, 9, { rx: 5, fill: '#EEF2F0' });
        s += rect(x + 160, by + 2, (half - 240) * ratio, 9, { rx: 5, fill: C.primary });
        s += txt(x + half - 24, by + 11, String(val), { size: 11, weight: 600, fill: C.ink, anchor: 'end' });
      });
    });
  y += 226;

  // tableau candidatures récentes
  s += rect(gx, y, cw, 470, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(gx + 20, y + 36, 'Dernières candidatures', { size: 14, font: DISPLAY, weight: 600, fill: C.ink });
  s += txt(gx + cw - 20, y + 36, 'Tout voir →', { size: 11.5, weight: 600, fill: C.primary, anchor: 'end' });
  s += ln(gx + 20, y + 52, gx + cw - 20, y + 52);
  const cols = ['Élève', 'Référence', 'Parent', 'Téléphone', 'Paiement', 'Statut', ''];
  const colX = [gx + 20, gx + 250, gx + 420, gx + 570, gx + 710, gx + 840, gx + 962];
  cols.forEach((c, i) => s += txt(colX[i], y + 76, c.toUpperCase(), { size: 8.5, weight: 700, fill: C.muted, spacing: 1 }));
  const data = [
    ['Aminata Traoré', 'FS-2026-00012', 'Mariam Traoré', '+223 76 •• ••', ['À vérifier', 'warn'], ['soumise', 'neutral']],
    ['Ibrahim Keïta', 'FS-2026-00011', 'Salif Keïta', '+223 66 •• ••', ['Confirmé', 'ok'], ['acceptée', 'ok']],
    ['Fanta Diallo', 'FS-2026-00010', 'Awa Diallo', '+223 70 •• ••', ['À vérifier', 'warn'], ['en examen', 'info']],
    ['Moussa Coulibaly', 'FS-2026-00009', 'Djénéba C.', '+223 76 •• ••', ['Confirmé', 'ok'], ['pièces demandées', 'warn']],
    ['Kadidia Sangaré', 'FS-2026-00008', 'Oumar S.', '+223 78 •• ••', ['Rejeté', 'ko'], ['rejetée', 'ko']],
    ['Fatoumata Diarra', 'FS-2026-00007', 'Bintou D.', '+223 65 •• ••', ['Confirmé', 'ok'], ['acceptée', 'ok']],
  ];
  data.forEach((row, i) => {
    const ry = y + 92 + i * 58;
    s += ln(gx + 20, ry + 46, gx + cw - 20, ry + 46);
    s += circle(colX[0] + 14, ry + 22, 14, { fill: C.primaryLight });
    s += txt(colX[0] + 14, ry + 26, row[0].charAt(0), { size: 12, weight: 700, fill: C.primary, anchor: 'middle' });
    s += txt(colX[0] + 38, ry + 26, row[0], { size: 12, weight: 600, fill: C.ink });
    s += txt(colX[1], ry + 26, row[1], { size: 11, fill: C.muted });
    s += txt(colX[2], ry + 26, row[2], { size: 11.5, fill: C.inkSoft });
    s += txt(colX[3], ry + 26, row[3], { size: 11, fill: C.muted });
    s += badge(colX[4], ry + 10, row[4][0], row[4][1]);
    s += badge(colX[5], ry + 10, row[5][0], row[5][1]);
    s += txt(colX[6], ry + 26, 'Ouvrir →', { size: 10.5, weight: 600, fill: C.primary });
  });
  return { w, h, body: s };
}

/** Admin — dossier de candidature (1440). */
function adminDossier() {
  const w = 1440, h = 1240;
  let s = adminShell(w, h, 'Candidatures');
  const gx = 280;
  const back = '← Candidatures';
  s += txt(gx, 88, back, { size: 11.5, weight: 600, fill: C.primary });
  s += txt(gx, 122, 'FS-2026-00012 — Aminata Traoré', { size: 23, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.5 });
  s += txt(gx, 146, 'Déposée le 08/12/2026 · CE1 · année 2026-2027', { size: 11.5, fill: C.muted });
  s += badge(w - 470, 104, 'paiement à vérifier', 'warn');
  s += badge(w - 306, 104, 'en examen', 'info');

  const colW = 470;
  let y = 172;
  // élève
  s += rect(gx, y, colW, 300, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(gx + 22, y + 32, 'ÉLÈVE', { size: 8.5, weight: 700, fill: C.muted, spacing: 1 });
  s += txt(gx + 22, y + 62, 'Aminata Traoré', { size: 19, font: DISPLAY, weight: 700, fill: C.ink });
  [['Naissance', '12/04/2016 à Bamako'], ['Sexe', 'Féminin'], ['Niveau souhaité', 'CE1'],
    ['École précédente', 'École de Kalaban'], ['Adresse', 'Kalaban Coura, Bamako']]
    .forEach(([k, v], i) => {
      s += txt(gx + 22, y + 94 + i * 27, k, { size: 10.5, fill: C.muted });
      s += txt(gx + 150, y + 94 + i * 27, v, { size: 11.5, fill: C.ink });
    });
  s += photo(gx + colW - 112, y + 22, 90, 112, '', { rx: 12 });

  // parent
  y += 316;
  s += rect(gx, y, colW, 232, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(gx + 22, y + 32, 'PARENT / TUTEUR', { size: 8.5, weight: 700, fill: C.muted, spacing: 1 });
  [['Nom', 'Mariam Traoré'], ['Lien', 'Mère'], ['Téléphone', '+223 76 12 34 56'],
    ['E-mail', 'mariam.traore@exemple.ml'], ['Adresse', 'Kalaban Coura, Bamako']]
    .forEach(([k, v], i) => {
      s += txt(gx + 22, y + 62 + i * 27, k, { size: 10.5, fill: C.muted });
      s += txt(gx + 150, y + 62 + i * 27, v, { size: 11.5, fill: C.ink });
    });

  // pièces
  y += 248;
  s += rect(gx, y, colW, 210, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(gx + 22, y + 32, 'PIÈCES JUSTIFICATIVES', { size: 8.5, weight: 700, fill: C.muted, spacing: 1 });
  ['Photo d’identité', 'Acte de naissance', 'Bulletin scolaire'].forEach((d, i) => {
    s += txt(gx + 22, y + 68 + i * 38, d, { size: 11.5, fill: C.ink });
    s += badge(gx + colW - 96, y + 54 + i * 38, 'reçu', 'ok');
    s += txt(gx + colW - 200, y + 68 + i * 38, 'Voir', { size: 10.5, weight: 600, fill: C.primary });
  });

  // colonne droite
  const rx = gx + colW + 20, rw = w - rx - 28;
  let ry = 172;
  s += rect(rx, ry, rw, 236, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(rx + 20, ry + 30, 'PREUVE DE PAIEMENT', { size: 8.5, weight: 700, fill: C.muted, spacing: 1 });
  s += photo(rx + 20, ry + 44, rw - 40, 110, 'orange money · 11 000 FCFA', { rx: 10 });
  s += btn(rx + 20, ry + 170, 'Confirmer le paiement', { w: 176, h: 34, size: 11, pad: 12 });
  s += btn(rx + 208, ry + 170, 'Rejeter', { w: 96, h: 34, size: 11, variant: 'ghost', pad: 12 });
  s += txt(rx + 20, ry + 222, 'Le dépôt d’une preuve ne vaut pas confirmation.', { size: 10, fill: C.muted });

  ry += 252;
  s += rect(rx, ry, rw, 300, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(rx + 20, ry + 30, 'DÉCISION', { size: 8.5, weight: 700, fill: C.muted, spacing: 1 });
  s += txt(rx + 20, ry + 58, 'Accepter la candidature', { size: 12.5, weight: 650, fill: C.ink });
  s += txt(rx + 20, ry + 82, 'CLASSE D’AFFECTATION', { size: 8.5, weight: 700, fill: C.muted, spacing: 1 });
  s += rect(rx + 20, ry + 92, rw - 40, 40, { rx: 10, stroke: C.line, sw: 1.5 });
  s += txt(rx + 32, ry + 117, 'CE1 — 24/30', { size: 11.5, fill: C.ink });
  s += btn(rx + 20, ry + 144, 'Accepter', { w: 120, h: 34, size: 11, pad: 12 });
  s += ln(rx + 20, ry + 196, rx + rw - 20, ry + 196);
  s += txt(rx + 20, ry + 222, 'Rejeter la candidature', { size: 12.5, weight: 650, fill: C.danger });
  s += rect(rx + 20, ry + 232, rw - 40, 44, { rx: 10, stroke: C.line, sw: 1.5 });
  s += txt(rx + 32, ry + 259, 'Motif du rejet (obligatoire, 10 caractères min.)', { size: 10.5, fill: C.muted });

  ry += 316;
  s += rect(rx, ry, rw, 240, { rx: 14, fill: C.white, stroke: C.line });
  s += txt(rx + 20, ry + 30, 'HISTORIQUE', { size: 8.5, weight: 700, fill: C.muted, spacing: 1 });
  ['Candidature soumise — 08/12/2026', 'Paiement déclaré (Orange Money) — 08/12/2026',
    'Vérification en cours — 09/12/2026', 'Observation ajoutée par l’administration — 09/12/2026']
    .forEach((t, i) => {
      const ty = ry + 58 + i * 40;
      s += circle(rx + 26, ty, 4, { fill: C.primary });
      if (i < 3) s += ln(rx + 26, ty + 6, rx + 26, ty + 32);
      s += txt(rx + 42, ty + 4, t, { size: 11, fill: C.inkSoft });
    });
  return { w, h, body: s };
}

/** Jetons de design (frame de style). */
function tokensFrame() {
  const w = 1440, h = 980, gx = 100;
  let s = rect(0, 0, w, h, { fill: C.bg });
  s += txt(gx, 92, 'Fanga School — jetons de design', { size: 36, font: DISPLAY, weight: 700, fill: C.ink, spacing: -1 });
  s += txt(gx, 120, 'Palette, typographie et formes réellement utilisés par le site (site.css).', { size: 14, fill: C.muted });

  const swatches = [
    ['Vert profond', C.primary, '--primary'], ['Vert nuit', C.primaryDark, '--primary-dark'],
    ['Vert brume', C.primaryLight, '--primary-light'], ['Ocre', C.accent, '--accent'],
    ['Ocre foncé', C.accentDark, '--accent-dark'], ['Encre', C.ink, '--ink'],
    ['Texte doux', C.inkSoft, '--ink-soft'], ['Secondaire', C.muted, '--muted'],
    ['Filet', C.line, '--line'], ['Fond', C.bg, '--bg'], ['Fond alterné', C.bgAlt, '--bg-alt'],
    ['Succès', C.success, '--success'], ['Attente', C.warn, '--warn'], ['Erreur', C.danger, '--danger'],
  ];
  swatches.forEach(([n, hex, token], i) => {
    const col = i % 7, row = Math.floor(i / 7);
    const x = gx + col * 180, y = 170 + row * 128;
    s += rect(x, y, 156, 70, { rx: 14, fill: hex, stroke: C.line });
    s += txt(x, y + 92, n, { size: 12, weight: 600, fill: C.ink });
    s += txt(x, y + 108, `${hex} · ${token}`, { size: 9.5, fill: C.muted });
  });

  let ty = 460;
  s += ln(gx, ty, w - gx, ty);
  s += txt(gx, ty + 44, 'SORA 700 · 54/1.15 — h1 de héros', { size: 11, weight: 700, fill: C.muted, spacing: 1 });
  s += txt(gx, ty + 88, 'Ingénieurs en herbe,', { size: 34, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.9 });
  s += txt(gx, ty + 126, 'dès le primaire.', { size: 34, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.9 });
  s += txt(gx, ty + 168, 'SORA 700 · 32/1.2 — h2 de section', { size: 11, weight: 700, fill: C.muted, spacing: 1 });
  s += txt(gx, ty + 204, 'Une école qui met les mains', { size: 24, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.6 });
  s += txt(gx, ty + 232, 'dans la matière', { size: 24, font: DISPLAY, weight: 700, fill: C.ink, spacing: -0.6 });
  s += txt(gx, ty + 272, 'INTER 400 · 16.5/1.65 — corps de texte', { size: 11, weight: 700, fill: C.muted, spacing: 1 });
  s += para(gx, ty + 300, 'Chaque semaine, nos élèves passent de la salle de classe à l’atelier : ils câblent un circuit, cousent, soudent et façonnent.', { size: 14, width: 560, lh: 1.7 });
  s += txt(gx, ty + 372, 'INTER 700 · 12/1.4, majuscules — étiquette (eyebrow)', { size: 11, weight: 700, fill: C.muted, spacing: 1 });
  s += etq(gx, ty + 400, 'Inscriptions ouvertes');

  // boutons + rayons + ombres
  const bx = gx + 940;
  s += txt(bx, ty + 44, 'BOUTONS', { size: 11, weight: 700, fill: C.muted, spacing: 1 });
  s += btn(bx, ty + 62, 'Inscrire mon enfant');
  s += btn(bx + 210, ty + 62, 'Payer 11 000', { variant: 'accent' });
  s += btn(bx, ty + 122, 'Annuler', { variant: 'ghost' });
  s += btn(bx + 160, ty + 128, 'Petit', { size: 12.5, pad: 16, h: 36 });

  s += txt(bx, ty + 200, 'RAYONS', { size: 11, weight: 700, fill: C.muted, spacing: 1 });
  [[10, '--radius-sm'], [16, '--radius'], [28, '--radius-lg']].forEach(([r, t], i) => {
    const x = bx + i * 130;
    s += rect(x, ty + 214, 110, 62, { rx: r, fill: C.white, stroke: C.line });
    s += txt(x, ty + 294, t, { size: 10, weight: 600, fill: C.ink });
  });
  s += txt(bx, ty + 330, 'OMBRES', { size: 11, weight: 700, fill: C.muted, spacing: 1 });
  [[0.06, 'sm'], [0.14, 'md'], [0.2, 'lg']].forEach(([o, t], i) => {
    const x = bx + i * 130;
    s += `<g filter="none"><rect x="${x}" y="${ty + 344}" width="110" height="62" rx="16" fill="${C.white}"/></g>`;
    s += rect(x, ty + 344, 110, 62, { rx: 16, fill: 'none', stroke: `rgba(16,36,30,${o})`, sw: 3 });
    s += txt(x, ty + 424, `--shadow-${t}`, { size: 10, weight: 600, fill: C.ink });
  });
  return { w, h, body: s };
}

/* ------------------------------------------------------------------- frames */

const SCREENS = [
  { id: 'couv', name: 'Couverture — maquettes v1', w: 1440, file: '00-couverture', render: tokensFrame, note: 'Palette, typographie, rayons, boutons : la référence de style.' },
  { id: 'accueil-desktop', name: 'Accueil — desktop', w: 1440, file: '01-accueil-desktop', render: homeDesktop, note: 'Héros photographique, sections alternées, 6 filières, réalisations, bandeau ocre, pied de page.' },
  { id: 'accueil-mobile', name: 'Accueil — mobile', w: 390, file: '02-accueil-mobile', render: homeMobile, note: 'Même hiérarchie en 390 px : menu replié, actions pleine largeur.' },
  { id: 'filieres', name: 'Nos filières', w: 1440, file: '03-filieres', render: filieresPage, note: 'Liste en cartes horizontales, compteur d’images, lien Découvrir.' },
  { id: 'filiere', name: 'Fiche filière', w: 1440, file: '04-fiche-filiere', render: filierePage, note: 'Héros avec image de fond, description, points clés, réalisations.' },
  { id: 'contact', name: 'Contact', w: 1440, file: '05-contact', render: contactPage, note: 'Coordonnées pilotées en base, carte, formulaire avec anti-spam.' },
  { id: 'inscription-1', name: 'Inscription — étape 1 (élève)', w: 1440, file: '06-inscription-etape-1', render: () => inscriptionPage(1), note: 'Stepper, barre de progression, champs 2 colonnes, brouillon conservé.' },
  { id: 'inscription-4', name: 'Inscription — étape 4 (paiement)', w: 1440, file: '07-inscription-etape-4', render: paiementPage, note: 'Montant, Orange/Moov Money, référence, preuve téléversée.' },
  { id: 'suivi', name: 'Suivi parent', w: 1440, file: '08-suivi-parent', render: suiviPage, note: 'Accès par référence + code secret, état et chronologie du dossier.' },
  { id: 'admin-dashboard', name: 'Admin — tableau de bord', w: 1440, file: '09-admin-tableau-de-bord', render: adminDashboard, note: '7 indicateurs, répartitions, dernières candidatures.' },
  { id: 'admin-dossier', name: 'Admin — dossier de candidature', w: 1440, file: '10-admin-dossier', render: adminDossier, note: 'Identité, pièces, preuve de paiement, décision, historique.' },
];

const GAP_X = 70, GAP_Y = 110, COLS = 2;

/** Disposition « mur d'images » : chaque écran va dans la colonne la plus courte. */
function layout() {
  const cache = new Map();
  const get = (sc) => {
    if (!cache.has(sc.id)) cache.set(sc.id, sc.render());
    return cache.get(sc.id);
  };
  const colH = new Array(COLS).fill(0);
  const colW = 1440;
  return SCREENS.map((sc) => {
    const r = get(sc);
    let col = 0;
    for (let i = 1; i < COLS; i += 1) if (colH[i] < colH[col]) col = i;
    // un écran étroit (mobile) se colle à droite de la colonne 0
    const x = col * (colW + GAP_X) + (sc.w < 700 ? colW - sc.w : 0);
    const y = colH[col];
    colH[col] += r.h + GAP_Y;
    return Object.assign({}, sc, { x, y, h: r.h, body: r.body });
  });
}

/** Planche complète : une frame par écran, nommée. */
function boardSvg() {
  const frames = layout();
  const pad = 110;
  const W = Math.max(...frames.map((f) => f.x + f.w)) + pad;
  const H = Math.max(...frames.map((f) => f.y + f.h)) + pad;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none">
<title>Fanga School — maquettes v1 (vert profond &amp; ocre)</title>
<desc>11 frames nommées : couverture, accueil desktop et mobile, filières, fiche filière, contact, inscription (2 étapes), suivi, administration (2 écrans).</desc>
<rect width="${W}" height="${H}" fill="#EDF0EE"/>`;
  frames.forEach((f) => {
    out += `<g id="${f.id}" data-name="${esc(f.name)}">
  <title>${esc(f.name)} · ${f.w}×${f.h}</title>
  ${txt(f.x, f.y - 26, f.name, { size: 21, font: DISPLAY, weight: 700, fill: '#10322A' })}
  ${txt(f.x + f.w, f.y - 26, `${f.w} × ${f.h}`, { size: 13, fill: '#7A877F', anchor: 'end' })}
  <g transform="translate(${f.x} ${f.y})">
    <clipPath id="clip-${f.id}"><rect x="0" y="0" width="${f.w}" height="${f.h}" rx="14"/></clipPath>
    <g clip-path="url(#clip-${f.id})">${f.body}</g>
    <rect x="0.5" y="0.5" width="${f.w - 1}" height="${f.h - 1}" rx="14" fill="none" stroke="rgba(16,50,42,.18)"/>
  </g>
  ${txt(f.x, f.y + f.h + 28, f.note, { size: 13, fill: '#5C6B65' })}
</g>`;
  });
  return out + '</svg>';
}

/** Un écran isolé. */
function singleSvg(id) {
  const sc = SCREENS.find((s) => s.id === id);
  if (!sc) return null;
  const { w, h, body } = sc.render();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">
<title>${esc(sc.name)}</title>
<rect width="${w}" height="${h}" fill="${C.bg}"/>${body}</svg>`;
}

module.exports = { boardSvg, singleSvg, SCREENS, colors: C };

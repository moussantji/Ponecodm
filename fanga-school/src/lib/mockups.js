'use strict';
/**
 * Maquettes vectorielles (SVG) de la direction artistique « Atelier ».
 *
 * Chaque écran est produit en SVG sur une frame nommée (`id` + `<title>`), à
 * taille réelle (1440 px desktop, 390 px mobile). Le fichier `.svg` peut être
 * ouvert dans un navigateur ou importé dans Figma (glisser-déposer) : chaque
 * frame devient un composant, le texte reste du texte.
 *
 * Aucune donnée réelle : tout est fictif et lisible dans le code ci-dessous.
 */

const C = {
  ink: '#0B0B0F',
  ink2: '#16161C',
  paper: '#F4F1EA',
  paper2: '#EBE6DA',
  paper3: '#E2DCCE',
  clay: '#B4472A',
  clayDeep: '#8A331D',
  gold: '#C6A15B',
  text: '#141310',
  muted: '#6B665C',
  line: 'rgba(11,11,15,.13)',
  white: '#FFFFFF',
  ok: '#2F6B4F',
  warn: '#8A5A00',
  ko: '#A32B22',
};

const F_DISPLAY = 'Fraunces, Georgia, serif';
const F_SANS = 'Instrument Sans, Inter, Arial, sans-serif';
const F_MONO = 'ui-monospace, Menlo, monospace';

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/* ---------------------------------------------------------------- primitives */

const txt = (x, y, s, o = {}) =>
  `<text x="${x}" y="${y}" font-family="${o.font || F_SANS}" font-size="${o.size || 16}"` +
  `${o.weight ? ` font-weight="${o.weight}"` : ''} fill="${o.fill || C.text}"` +
  `${o.anchor ? ` text-anchor="${o.anchor}"` : ''}` +
  `${o.spacing ? ` letter-spacing="${o.spacing}"` : ''}` +
  `${o.italic ? ' font-style="italic"' : ''}` +
  `${o.upper ? ' style="text-transform:uppercase"' : ''}>${esc(s)}</text>`;

/** Texte sur plusieurs lignes (coupe grossière sur la longueur). */
function para(x, y, s, { size = 16, fill = C.muted, width = 60, lh = 1.6, font = F_SANS, weight } = {}) {
  const words = String(s).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > width) { lines.push(cur.trim()); cur = w; }
    else cur += ' ' + w;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.map((l, i) => txt(x, y + i * size * lh, l, { size, fill, font, weight })).join('');
}

const rect = (x, y, w, h, o = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 0}" fill="${o.fill || 'none'}"` +
  `${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 1}"` : ''}` +
  `${o.opacity ? ` opacity="${o.opacity}"` : ''}/>`;

const circle = (cx, cy, r, o = {}) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${o.fill || 'none'}"` +
  `${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 1}"` : ''}${o.opacity ? ` opacity="${o.opacity}"` : ''}/>`;

const line = (x1, y1, x2, y2, o = {}) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.stroke || C.line}" stroke-width="${o.sw || 1}"/>`;

/** Bouton. */
function btn(x, y, label, o = {}) {
  const w = o.w || Math.max(150, label.length * 9.2 + 56);
  const h = o.h || 52;
  const fill = o.variant === 'ghost' ? 'none' : (o.variant === 'accent' ? C.clay : (o.variant === 'light' ? C.paper : C.ink));
  const stroke = o.variant === 'ghost' ? 'rgba(11,11,15,.26)' : 'none';
  const color = o.variant === 'ghost' ? C.ink : (o.variant === 'light' ? C.ink : C.paper);
  return rect(x, y, w, h, { rx: h / 2, fill, stroke })
    + txt(x + w / 2, y + h / 2 + 5.5, label, { size: o.size || 14, fill: color, anchor: 'middle', weight: 500 });
}

/** Pastille de statut. */
function badge(x, y, label, tone = 'neutral') {
  const map = {
    ok: [C.ok, '#E3EDE6'], ko: [C.ko, '#F5DFDC'], warn: [C.warn, '#F6EBD4'],
    neutral: [C.muted, C.paper3], clay: [C.clayDeep, '#F0DDD4'],
  };
  const [fg, bg] = map[tone] || map.neutral;
  const w = label.length * 7.2 + 24;
  return rect(x, y, w, 26, { rx: 13, fill: bg })
    + txt(x + w / 2, y + 17.5, label, { size: 10.5, fill: fg, anchor: 'middle', font: F_MONO, weight: 600 });
}

/** Bloc photo (dégradé + libellé « photo » discret). */
function photo(x, y, w, h, label = 'photo', o = {}) {
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  return `<g><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${o.from || '#3B3830'}"/><stop offset="1" stop-color="${o.to || '#1A1814'}"/>
    </linearGradient></defs>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx ?? 20}" fill="url(#${id})"/>
    <circle cx="${x + w * 0.72}" cy="${y + h * 0.3}" r="${Math.min(w, h) * 0.16}" fill="#F4F1EA" opacity=".07"/>
    <circle cx="${x + w * 0.32}" cy="${y + h * 0.68}" r="${Math.min(w, h) * 0.22}" fill="#C6A15B" opacity=".08"/>
    ${txt(x + 14, y + h - 14, label, { size: 10, fill: 'rgba(244,241,234,.55)', font: F_MONO, upper: true })}
  </g>`;
}

const NAV = ['Accueil', 'À propos', 'Nos filières', 'Contact', 'Suivre ma candidature'];

function header(w, y = 0, active = 'Accueil') {
  const g = w > 700 ? 56 : 20;
  let out = rect(0, y, w, 78, { fill: C.paper });
  out += line(0, y + 78, w, y + 78, { stroke: 'rgba(11,11,15,.12)' });
  out += rect(g, y + 20, 38, 38, { rx: 11, fill: C.ink });
  out += txt(g + 19, y + 45, 'F', { size: 18, font: F_DISPLAY, fill: C.paper, anchor: 'middle' });
  out += txt(g + 50, y + 36, 'Fanga School', { size: 16, font: F_DISPLAY, fill: C.ink, weight: 500 });
  out += txt(g + 50, y + 52, "L'école d'ingénierie du primaire", { size: 9.5, fill: C.muted });

  if (w > 700) {
    let x = w * 0.42;
    NAV.forEach((item) => {
      const on = item === active;
      if (on) out += rect(x - 12, y + 27, item.length * 6.9 + 24, 30, { rx: 15, fill: C.ink });
      out += txt(x, y + 46, item, { size: 12.5, fill: on ? C.paper : C.ink2 });
      x += item.length * 6.9 + 34;
    });
    out += btn(w - g - 168, y + 21, 'Inscrire mon enfant', { w: 168, h: 38, size: 12.5 });
  } else {
    out += [0, 1, 2].map((i) => line(w - g - 18, y + 33 + i * 6, w - g, y + 33 + i * 6, { stroke: C.ink, sw: 1.6 })).join('');
  }
  return out;
}

function footer(w, y, h = 320) {
  let out = rect(0, y, w, h, { fill: C.ink });
  const g = w > 700 ? 56 : 20;
  out += rect(g, y + 46, 38, 38, { rx: 11, fill: C.paper });
  out += txt(g + 19, y + 71, 'F', { size: 18, font: F_DISPLAY, fill: C.ink, anchor: 'middle' });
  out += txt(g + 50, y + 62, 'Fanga School', { size: 16, font: F_DISPLAY, fill: C.paper });
  out += para(g + 50, y + 84, "L'école d'ingénierie du primaire — Bamako", { size: 10.5, fill: 'rgba(244,241,234,.5)', width: 46, lh: 1.5 });
  const cols = w > 700 ? [0.55, 0.72, 0.86] : [0.5];
  const titles = ['L\'école', 'Inscriptions', 'Nous joindre'];
  cols.forEach((c, i) => {
    const x = w * c;
    out += txt(x, y + 56, titles[i], { size: 9.5, fill: 'rgba(244,241,234,.55)', font: F_MONO, upper: true, spacing: 1.4 });
    const items = i === 0 ? ['À propos', 'Nos filières', 'Réalisations', 'Contact']
      : i === 1 ? ['Inscrire mon enfant', 'Suivre ma candidature', 'Confidentialité', 'Administration']
        : ['Adresse de l\'école', 'Téléphone', 'E-mail', 'Horaires'];
    items.forEach((it, j) => {
      out += txt(x, y + 82 + j * 22, it, { size: 11.5, fill: 'rgba(244,241,234,.72)' });
    });
  });
  out += txt(g, y + h - 34, `© ${new Date().getFullYear()} Fanga School`, { size: 10, fill: 'rgba(244,241,234,.45)' });
  if (w > 700) {
    out += txt(w - g, y + h - 34, 'Frais de dossier : 11 000 FCFA', { size: 10, fill: 'rgba(244,241,234,.45)', anchor: 'end' });
  }
  out += txt(g, y + h - 90, 'FANGA', { size: Math.min(120, w * 0.14), font: F_DISPLAY, fill: 'rgba(244,241,234,.07)' });
  return out;
}

/* ------------------------------------------------------------------- écrans */

function screenHome(w = 1440) {
  const mob = w < 700;
  const g = mob ? 20 : 56;
  const H = mob ? 1420 : 1240;
  let s = rect(0, 0, w, H, { fill: C.paper });
  s += header(w, 0, 'Accueil');

  // hero
  let y = 78 + (mob ? 24 : 56);
  s += txt(g, y + 10, 'INSCRIPTIONS 2026 — 2027 OUVERTES', { size: 10, fill: C.clay, font: F_MONO, spacing: 1.6 });
  if (!mob) {
    s += txt(g, y + 70, 'Ingénieurs en herbe,', { size: 66, font: F_DISPLAY, fill: C.ink, spacing: -2 });
    s += txt(g, y + 138, 'dès le primaire.', { size: 66, font: F_DISPLAY, fill: C.clay, italic: true, spacing: -2 });
    s += para(g, y + 186, 'Une école primaire où les enfants construisent, fabriquent et réparent — pour apprendre autrement.', { size: 17, width: 42, lh: 1.6 });
    s += btn(g, y + 240, 'Inscrire mon enfant');
    s += btn(g + 196, y + 240, 'Suivre ma candidature', { variant: 'ghost', w: 214 });

    // visuel
    const px = w * 0.635, pw = w * 0.265, ph = pw * 1.18;
    s += photo(px, y - 16, pw, ph, 'élèves en atelier', { rx: 160 });
    s += `<rect x="${px}" y="${y - 16}" width="${pw}" height="${ph}" rx="${Math.min(pw, ph) / 2}" fill="none" stroke="rgba(11,11,15,.1)"/>`;
    // sceau
    s += circle(px + pw - 20, y - 34, 62, { fill: C.ink });
    s += txt(px + pw - 20, y - 42, 'FANGA', { size: 12, fill: C.paper, anchor: 'middle', font: F_MONO, spacing: 1.4 });
    s += txt(px + pw - 20, y - 24, 'SCHOOL', { size: 12, fill: C.paper, anchor: 'middle', font: F_MONO, spacing: 1.4 });
    s += txt(px + pw - 20, y - 4, 'depuis 2020', { size: 9, fill: C.gold, anchor: 'middle', font: F_MONO });
    // médaillon
    s += photo(px - 54, y + ph - 150, 176, 176, 'détail', { rx: 20 });
    s += `<rect x="${px - 54}" y="${y + ph - 150}" width="176" height="176" rx="20" fill="none" stroke="${C.paper}" stroke-width="6"/>`;

    // facts
    const fy = y + Math.round(ph) + 70;
    s += line(g, fy, w - g, fy);
    const facts = [['6 ateliers', 'Électromécanique, textile, métal, bois, agro, poterie'],
      ['11 000 FCFA', 'Frais de traitement, payables par mobile money'],
      ['100 % en ligne', 'Dossier, pièces et preuve de paiement']];
    const colw = (w - 2 * g) / 3;
    facts.forEach(([k, v], i) => {
      s += txt(g + i * colw, fy + 48, k, { size: 30, font: F_DISPLAY, fill: C.ink, spacing: -1 });
      s += txt(g + i * colw, fy + 74, v, { size: 11.5, fill: C.muted });
      if (i) s += line(g + i * colw - 28, fy + 20, g + i * colw - 28, fy + 86);
    });

    // bandeau d'encre
    const by2 = fy + 130;
    s += rect(g, by2, w - 2 * g, 158, { rx: 20, fill: C.ink });
    s += txt(g + 40, by2 + 56, 'Chaque élève fabrique, mesure et explique.', { size: 26, font: F_DISPLAY, fill: C.paper, spacing: -.6 });
    s += txt(g + 40, by2 + 88, 'Six ateliers, un enseignant et un artisan référent par groupe.', { size: 13, fill: 'rgba(244,241,234,.62)' });
    s += btn(w - g - 40 - 190, by2 + 53, 'Voir les filières', { w: 190, h: 44, size: 13, variant: 'light' });
  } else {
    s += txt(g, y + 58, 'Ingénieurs en', { size: 40, font: F_DISPLAY, fill: C.ink, spacing: -1.4 });
    s += txt(g, y + 104, 'herbe, dès le', { size: 40, font: F_DISPLAY, fill: C.ink, spacing: -1.4 });
    s += txt(g, y + 150, 'primaire.', { size: 40, font: F_DISPLAY, fill: C.clay, italic: true, spacing: -1.4 });
    s += para(g, y + 186, 'Une école primaire où les enfants construisent, fabriquent et réparent.', { size: 13.5, width: 34, lh: 1.5 });
    s += btn(g, y + 268, 'Inscrire mon enfant', { w: w - 2 * g, h: 48 });
    s += btn(g, y + 326, 'Suivre ma candidature', { variant: 'ghost', w: w - 2 * g, h: 48 });
    s += photo(g, y + 402, w - 2 * g, 330, 'élèves en atelier', { rx: 28 });
    const fy = y + 790;
    s += line(g, fy, w - g, fy);
    [['6 ateliers', 'techniques & artisanales'], ['11 000 FCFA', 'frais de dossier'], ['100 % en ligne', 'dossier & paiement']]
      .forEach(([k, v], i) => {
        s += txt(g, fy + 42 + i * 64, k, { size: 22, font: F_DISPLAY, fill: C.ink });
        s += txt(w - g, fy + 42 + i * 64, v, { size: 11, fill: C.muted, anchor: 'end' });
        s += line(g, fy + 56 + i * 64, w - g, fy + 56 + i * 64);
      });
  }
  s += footer(w, H - (mob ? 300 : 320), mob ? 300 : 320);
  return { w, h: H, body: s };
}

function screenFilieres(w = 1440) {
  const g = w < 700 ? 20 : 56;
  const H = w < 700 ? 1260 : 1500;
  let s = rect(0, 0, w, H, { fill: C.paper });
  s += header(w, 0, 'Nos filières');
  let y = 78 + 54;
  s += txt(g, y + 10, 'ATELIERS', { size: 10, fill: C.clay, font: F_MONO, spacing: 1.6 });
  s += txt(g, y + 68, 'Six filières, un même geste.', { size: w < 700 ? 34 : 56, font: F_DISPLAY, fill: C.ink, spacing: -1.6 });
  s += para(g, y + 106, "Présentation informative : les parents ne choisissent pas la filière au moment de l'inscription.", { size: 14, width: w < 700 ? 40 : 90 });

  const names = ['Électromécanique', 'Textile', 'Menuiserie métallique', 'Menuiserie bois', 'Agroécologie', 'Poterie'];
  let ry = y + 156;
  names.forEach((n, i) => {
    const rowH = w < 700 ? 96 : 132;
    s += line(g, ry, w - g, ry);
    s += txt(g, ry + 34, String(i + 1).padStart(2, '0'), { size: 11, fill: '#8C867A', font: F_MONO, spacing: 1.2 });
    const tx = w < 700 ? g + 34 : g + 66;
    if (w < 700) {
      s += photo(tx, ry + 14, 68, 68, '', { rx: 10 });
      s += txt(tx + 84, ry + 44, n, { size: 17, font: F_DISPLAY, fill: C.ink });
      s += txt(tx + 84, ry + 66, 'Découvrir →', { size: 10.5, fill: C.muted, font: F_MONO });
    } else {
      s += photo(tx, ry + 18, 96, 96, '', { rx: 10 });
      s += txt(tx + 124, ry + 52, n, { size: 30, font: F_DISPLAY, fill: C.ink, spacing: -.8 });
      s += para(tx + 124, ry + 78, 'Atelier encadré, une séance hebdomadaire, un artisan référent.', { size: 12.5, width: 62 });
      s += circle(w - g - 24, ry + 66, 24, { stroke: 'rgba(11,11,15,.26)' });
      s += txt(w - g - 24, ry + 72, '→', { size: 15, fill: C.ink, anchor: 'middle' });
    }
    ry += rowH;
  });
  s += line(g, ry, w - g, ry);
  s += footer(w, H - (w < 700 ? 300 : 320), w < 700 ? 300 : 320);
  return { w, h: H, body: s };
}

function screenFiliere(w = 1440) {
  const g = w < 700 ? 20 : 56;
  const H = w < 700 ? 1120 : 1420;
  let s = rect(0, 0, w, H, { fill: C.paper });
  s += header(w, 0, 'Nos filières');
  const y = 78 + 52;
  if (w > 700) {
    s += txt(g, y, 'NOS FILIÈRES  /  ÉLECTROMÉCANIQUE', { size: 10, fill: C.muted, font: F_MONO, spacing: 1.4 });
    s += txt(g, y + 66, 'Électromécanique', { size: 60, font: F_DISPLAY, fill: C.ink, spacing: -2 });
    s += para(g, y + 104, 'Circuits, moteurs, installations : comprendre l’énergie qui fait fonctionner le monde.', { size: 16, width: 44 });
    s += btn(g, y + 150, 'Inscrire mon enfant');
    s += btn(g + 196, y + 150, "Visiter l'atelier", { variant: 'ghost', w: 180 });
    s += photo(w * 0.635, y - 24, w * 0.255, w * 0.255 * 1.08, 'atelier', { rx: 32 });
  } else {
    s += txt(g, y, 'Électromécanique', { size: 34, font: F_DISPLAY, fill: C.ink });
    s += photo(g, y + 24, w - 2 * g, 300, 'atelier', { rx: 24 });
    s += btn(g, y + 348, 'Inscrire mon enfant', { w: w - 2 * g });
  }
  // corps
  const by = w > 700 ? y + 470 : y + 430;
  s += line(g, by - 40, w - g, by - 40);
  s += txt(g, by, "L'ATELIER", { size: 10, fill: C.clay, font: F_MONO, spacing: 1.4 });
  s += para(g, by + 34, 'Les élèves apprennent à lire un schéma, câbler une lampe, monter un petit moteur et comprendre la sécurité électrique. Ils démontent des appareils hors d’usage pour observer leurs organes et remontent leurs propres prototypes.', { size: 15, width: w > 700 ? 62 : 40, lh: 1.7 });
  const rows = [['01', 'Encadrement', 'Groupes de huit élèves, un enseignant et un artisan référent.'],
    ['02', 'Sécurité', 'Équipement de protection adapté, consignes répétées à chaque séance.'],
    ['03', 'Rythme', 'Une séance hebdomadaire, plus deux semaines intensives dans l’année.']];
  let ry = by + 130;
  rows.forEach(([n, t, d]) => {
    s += line(g, ry, w - g, ry);
    s += txt(g, ry + 26, n, { size: 10, fill: '#8C867A', font: F_MONO });
    s += txt(g + 54, ry + 26, t, { size: 14, weight: 600, fill: C.ink });
    s += txt(g + 54, ry + 48, d, { size: 12, fill: C.muted });
    ry += 78;
  });
  s += footer(w, H - 320);
  return { w, h: H, body: s };
}

function screenInscription(w = 1440, step = 1) {
  const g = w < 700 ? 20 : 56;
  const H = 1060;
  let s = rect(0, 0, w, H, { fill: C.paper });
  s += header(w, 0, 'Inscrire mon enfant');
  const y = 78 + 40;
  s += txt(g, y + 10, 'INSCRIPTION EN LIGNE', { size: 10, fill: C.clay, font: F_MONO, spacing: 1.6 });
  s += txt(g, y + 56, `Étape ${step} sur 5`, { size: 34, font: F_DISPLAY, fill: C.ink, spacing: -1.2 });
  s += txt(g, y + 82, "Vos réponses sont enregistrées automatiquement, vous pouvez reprendre plus tard.", { size: 12.5, fill: C.muted });

  // stepper
  const labels = ['Élève', 'Parent / tuteur', 'Documents', 'Paiement', 'Récapitulatif'];
  const sy = y + 110;
  s += line(g, sy, w - g, sy);
  const avail = (w - 2 * g) / 5;
  labels.forEach((l, i) => {
    const on = i + 1 === step, done = i + 1 < step;
    const cx = g + avail * i + 14;
    s += circle(cx, sy + 30, 13, { fill: done ? C.ink : (on ? C.clay : 'none'), stroke: done || on ? 'none' : 'rgba(11,11,15,.26)' });
    s += txt(cx, sy + 34, done ? '✓' : String(i + 1), { size: 10.5, fill: done || on ? C.paper : C.muted, anchor: 'middle', font: F_MONO });
    s += txt(cx + 22, sy + 34, l, { size: 10, fill: on || done ? C.ink : C.muted, font: F_MONO, upper: true, spacing: 1 });
  });
  s += line(g, sy + 56, w - g, sy + 56);

  // carte formulaire
  const cy = sy + 90;
  const cw = w > 700 ? (w - 2 * g) * 0.72 : w - 2 * g;
  s += rect(g, cy, cw, 380, { rx: 20, fill: C.white, stroke: 'rgba(11,11,15,.13)' });
  s += txt(g + 32, cy + 42, 'Informations sur l’élève', { size: 15, weight: 600, fill: C.ink });
  const fields = ['Nom de famille *', 'Prénom(s) *', 'Date de naissance *', 'Lieu de naissance *'];
  const colw = (cw - 96) / 2;
  fields.forEach((f, i) => {
    const cx2 = g + 32 + (i % 2) * (colw + 32);
    const fy = cy + 74 + Math.floor(i / 2) * 84;
    s += txt(cx2, fy, f.toUpperCase(), { size: 8.5, fill: C.muted, font: F_MONO, spacing: 1.2 });
    s += rect(cx2, fy + 10, colw, 44, { rx: 12, fill: C.white, stroke: 'rgba(11,11,15,.26)' });
  });
  s += btn(g + cw - 200, cy + 320, 'Continuer →', { w: 168 });
  if (w > 700) {
    // panneau latéral rassurant
    const px = g + cw + 30, pw = w - g - px;
    s += rect(px, cy, pw, 380, { rx: 20, fill: C.paper2 });
    s += txt(px + 26, cy + 42, 'BESOIN D’AIDE ?', { size: 9.5, fill: C.clay, font: F_MONO, spacing: 1.4 });
    s += para(px + 26, cy + 74, 'Le formulaire se remplit en environ dix minutes. Les pièces peuvent être photographiées avec votre téléphone.', { size: 12.5, width: 32, lh: 1.65 });
    s += txt(px + 26, cy + 168, 'Pièces demandées', { size: 12, weight: 600, fill: C.ink });
    ['Photo d’identité', 'Acte de naissance', 'Bulletin (facultatif)'].forEach((d, i) => {
      s += circle(px + 32, cy + 194 + i * 26, 5, { fill: C.clay });
      s += txt(px + 46, cy + 198 + i * 26, d, { size: 11.5, fill: C.muted });
    });
  }
  s += footer(w, H - 320);
  return { w, h: H, body: s };
}

function screenAdmin(w = 1440) {
  const g = 0;
  const H = 960;
  let s = rect(0, 0, w, H, { fill: '#F1F3F2' });
  // sidebar
  s += rect(0, 0, 258, H, { fill: C.ink });
  s += rect(20, 22, 34, 34, { rx: 10, fill: C.paper });
  s += txt(37, 45, 'F', { size: 16, font: F_DISPLAY, fill: C.ink, anchor: 'middle' });
  s += txt(64, 38, 'Fanga School', { size: 14, font: F_DISPLAY, fill: C.paper });
  s += txt(64, 54, 'Administration', { size: 9.5, fill: 'rgba(244,241,234,.5)' });
  const nav = ['Tableau de bord', 'Candidatures', 'Paiements', 'Élèves', 'Classes', 'Années scolaires',
    'Impression & export', 'Filières & réalisations', 'Contenus du site', 'Documents exigés',
    'Notifications', 'Paramètres', 'Administrateurs', "Journal d'activité"];
  nav.forEach((n, i) => {
    const y = 86 + i * 44;
    if (i === 0) s += rect(14, y, 230, 36, { rx: 10, fill: 'rgba(244,241,234,.12)' });
    s += txt(34, y + 23, n, { size: 12.5, fill: i === 0 ? C.paper : 'rgba(244,241,234,.66)' });
  });
  // topbar
  s += rect(258, 0, w - 258, 62, { fill: C.white });
  s += line(258, 62, w, 62, { stroke: 'rgba(0,0,0,.08)' });
  s += txt(286, 38, 'Tableau de bord', { size: 14, weight: 600, fill: C.ink });
  s += circle(w - 38, 31, 15, { fill: C.paper2 });
  s += txt(w - 38, 36, 'A', { size: 12, fill: C.ink, anchor: 'middle', font: F_DISPLAY });
  s += txt(w - 62, 36, 'Aïssata Traoré', { size: 11.5, fill: C.muted, anchor: 'end' });

  // contenu
  const cx = 286, cw = w - cx - 32;
  s += txt(cx, 100, 'Vue d’ensemble des candidatures et des inscriptions — 2026-2027.', { size: 12, fill: C.muted });
  const kpis = [['Candidatures', '10', 'tous statuts'], ['En attente', '5', 'à traiter'],
    ['Acceptés', '2', 'admissions'], ['Rejetés', '1', 'motif obligatoire'],
    ['Paiements à vérifier', '3', 'preuves reçues'], ['Confirmés', '6', '66 000 FCFA'],
    ['Élèves inscrits', '2', 'affectés']];
  const kw = (cw - 6 * 12) / 4;
  kpis.forEach((k, i) => {
    const x = cx + (i % 4) * (kw + 12), y = 118 + Math.floor(i / 4) * 96;
    s += rect(x, y, kw, 84, { rx: 12, fill: C.white, stroke: 'rgba(0,0,0,.07)' });
    s += txt(x + 16, y + 24, k[0].toUpperCase(), { size: 8.5, fill: C.muted, font: F_MONO, spacing: 1 });
    s += txt(x + 16, y + 58, k[1], { size: 26, font: F_DISPLAY, fill: C.ink });
    s += txt(x + 16, y + 74, k[2], { size: 10, fill: C.muted });
  });
  // tableau
  const ty = 330;
  s += rect(cx, ty, cw, 470, { rx: 12, fill: C.white, stroke: 'rgba(0,0,0,.07)' });
  s += txt(cx + 20, ty + 34, 'Candidatures récentes', { size: 14, weight: 600, fill: C.ink });
  s += btn(cx + cw - 152, ty + 16, 'Filtrer', { w: 128, h: 32, size: 11, variant: 'ghost' });
  s += line(cx + 20, ty + 58, cx + cw - 20, ty + 58);
  const cols = ['Référence', 'Élève', 'Parent', 'Téléphone', 'Paiement', 'Statut'];
  const colX = [cx + 20, cx + 150, cx + 330, cx + 530, cx + 690, cx + 830];
  cols.forEach((c, i) => { if (colX[i] < cx + cw - 20) s += txt(colX[i], ty + 82, c.toUpperCase(), { size: 8.5, fill: C.muted, font: F_MONO, spacing: 1 }); });
  const rows = [
    ['FS-2026-00012', 'Aminata Traoré', 'Mariam Traoré', '+223 76 •• ••', 'En attente', 'payée'],
    ['FS-2026-00011', 'Ibrahim Keïta', 'Salif Keïta', '+223 66 •• ••', 'Confirmé', 'accepté'],
    ['FS-2026-00010', 'Fanta Diallo', 'Awa Diallo', '+223 70 •• ••', 'En attente', 'soumise'],
    ['FS-2026-00009', 'Moussa Coulibaly', 'Djénéba C.', '+223 76 •• ••', 'Confirmé', 'examen'],
    ['FS-2026-00008', 'Kadidia Sangaré', 'Oumar S.', '+223 78 •• ••', 'Rejeté', 'rejetée'],
  ];
  rows.forEach((r, i) => {
    const ry = ty + 100 + i * 54;
    s += line(cx + 20, ry + 40, cx + cw - 20, ry + 40);
    s += txt(colX[0], ry + 22, r[0], { size: 11.5, fill: C.ink, font: F_MONO });
    s += circle(colX[1] + 12, ry + 18, 12, { fill: C.paper2 });
    s += txt(colX[1] + 32, ry + 22, r[1], { size: 12, fill: C.ink });
    s += txt(colX[2], ry + 22, r[2], { size: 12, fill: C.muted });
    if (colX[3] < cx + cw) s += txt(colX[3], ry + 22, r[3], { size: 11.5, fill: C.muted });
    if (colX[4] < cx + cw) s += badge(colX[4], ry + 6, r[4], r[4] === 'Confirmé' ? 'ok' : (r[4] === 'Rejeté' ? 'ko' : 'warn'));
    if (colX[5] < cx + cw) s += badge(colX[5], ry + 6, r[5], r[5] === 'accepté' ? 'ok' : (r[5] === 'rejetée' ? 'ko' : 'neutral'));
  });
  return { w, h: H, body: s };
}

function screenDossier(w = 1440) {
  const H = 1000;
  let s = rect(0, 0, w, H, { fill: '#F1F3F2' });
  s += rect(0, 0, 258, H, { fill: C.ink });
  s += rect(20, 22, 34, 34, { rx: 10, fill: C.paper });
  s += txt(37, 45, 'F', { size: 16, font: F_DISPLAY, fill: C.ink, anchor: 'middle' });
  s += txt(64, 38, 'Fanga School', { size: 14, font: F_DISPLAY, fill: C.paper });
  const nav = ['Tableau de bord', 'Candidatures', 'Paiements', 'Élèves', 'Classes'];
  nav.forEach((n, i) => {
    const y = 86 + i * 44;
    if (i === 1) s += rect(14, y, 230, 36, { rx: 10, fill: 'rgba(244,241,234,.12)' });
    s += txt(34, y + 23, n, { size: 12.5, fill: i === 1 ? C.paper : 'rgba(244,241,234,.66)' });
  });
  s += rect(258, 0, w - 258, 62, { fill: C.white });
  s += txt(286, 38, 'FS-2026-00012 — Aminata Traoré', { size: 14, weight: 600, fill: C.ink });
  s += badge(w - 300, 20, 'paiement en attente', 'warn');

  const cx = 286, cw = w - cx - 32;
  // colonne gauche
  const lw = cw * 0.62;
  s += rect(cx, 82, lw, 300, { rx: 12, fill: C.white, stroke: 'rgba(0,0,0,.07)' });
  s += txt(cx + 22, 116, 'ÉLÈVE', { size: 9, fill: C.muted, font: F_MONO, spacing: 1.2 });
  s += txt(cx + 22, 146, 'Aminata Traoré', { size: 20, font: F_DISPLAY, fill: C.ink });
  const infos = [['Naissance', '12/04/2016 à Bamako'], ['Sexe', 'Féminin'],
    ['Niveau souhaité', 'CE1'], ['École précédente', 'École fondamentale de Kalaban'],
    ['Adresse', 'Kalaban Coura, Bamako']];
  infos.forEach(([k, v], i) => {
    s += txt(cx + 22, 178 + i * 26, k, { size: 11, fill: C.muted });
    s += txt(cx + 160, 178 + i * 26, v, { size: 11.5, fill: C.ink });
  });
  s += photo(cx + lw - 118, 96, 96, 116, 'photo', { rx: 10 });

  s += rect(cx, 398, lw, 232, { rx: 12, fill: C.white, stroke: 'rgba(0,0,0,.07)' });
  s += txt(cx + 22, 430, 'PARENT / TUTEUR', { size: 9, fill: C.muted, font: F_MONO, spacing: 1.2 });
  [['Nom', 'Mariam Traoré'], ['Lien', 'Mère'], ['Téléphone', '+223 76 12 34 56'],
    ['E-mail', 'mariam.traore@example.ml'], ['Adresse', 'Kalaban Coura, Bamako']]
    .forEach(([k, v], i) => {
      s += txt(cx + 22, 462 + i * 26, k, { size: 11, fill: C.muted });
      s += txt(cx + 160, 462 + i * 26, v, { size: 11.5, fill: C.ink });
    });

  s += rect(cx, 646, lw, 156, { rx: 12, fill: C.white, stroke: 'rgba(0,0,0,.07)' });
  s += txt(cx + 22, 678, 'PIÈCES JUSTIFICATIVES', { size: 9, fill: C.muted, font: F_MONO, spacing: 1.2 });
  ['Photo d’identité', 'Acte de naissance', 'Bulletin scolaire'].forEach((d, i) => {
    s += txt(cx + 22, 708 + i * 26, d, { size: 11.5, fill: C.ink });
    s += badge(cx + lw - 108, 692 + i * 26, 'reçu', 'ok');
  });

  // colonne droite
  const rx2 = cx + lw + 12, rw = cw - lw - 12;
  s += rect(rx2, 82, rw, 200, { rx: 12, fill: C.white, stroke: 'rgba(0,0,0,.07)' });
  s += txt(rx2 + 20, 112, 'PREUVE DE PAIEMENT', { size: 9, fill: C.muted, font: F_MONO, spacing: 1.2 });
  s += photo(rx2 + 20, 126, rw - 40, 96, 'orange money · 11 000 FCFA', { rx: 8 });
  s += btn(rx2 + 20, 236, 'Confirmer le paiement', { w: 170, h: 34, size: 11 });
  s += btn(rx2 + 198, 236, 'Rejeter', { w: 96, h: 34, size: 11, variant: 'ghost' });

  s += rect(rx2, 296, rw, 250, { rx: 12, fill: C.white, stroke: 'rgba(0,0,0,.07)' });
  s += txt(rx2 + 20, 326, 'DÉCISION', { size: 9, fill: C.muted, font: F_MONO, spacing: 1.2 });
  s += txt(rx2 + 20, 356, 'Accepter', { size: 13, weight: 600, fill: C.ink });
  s += rect(rx2 + 20, 366, rw - 40, 38, { rx: 10, stroke: 'rgba(0,0,0,.26)' });
  s += txt(rx2 + 32, 390, 'Choisir une classe…', { size: 11.5, fill: C.muted });
  s += btn(rx2 + 20, 414, 'Accepter la candidature', { w: 190, h: 34, size: 11 });
  s += txt(rx2 + 20, 472, 'Rejeter', { size: 13, weight: 600, fill: C.ko });
  s += rect(rx2 + 20, 482, rw - 40, 44, { rx: 10, stroke: 'rgba(0,0,0,.26)' });
  s += txt(rx2 + 32, 500, 'Motif du rejet (obligatoire)', { size: 10.5, fill: C.muted });

  s += rect(rx2, 560, rw, 242, { rx: 12, fill: C.white, stroke: 'rgba(0,0,0,.07)' });
  s += txt(rx2 + 20, 590, 'HISTORIQUE', { size: 9, fill: C.muted, font: F_MONO, spacing: 1.2 });
  ['Candidature soumise — 08/12', 'Paiement déclaré (Orange Money) — 08/12',
    'Pièce « bulletin » demandée — 09/12', 'Document reçu — 10/12']
    .forEach((h, i) => {
      s += circle(rx2 + 26, 614 + i * 34, 4, { fill: C.clay });
      s += line(rx2 + 26, 620 + i * 34, rx2 + 26, 642 + i * 34, { stroke: 'rgba(0,0,0,.12)' });
      s += txt(rx2 + 40, 618 + i * 34, h, { size: 11, fill: C.muted });
    });
  return { w, h: H, body: s };
}

function screenSuivi(w = 1440) {
  const H = 980;
  const g = 56;
  let s = rect(0, 0, w, H, { fill: C.paper });
  s += header(w, 0, 'Suivre ma candidature');
  const y = 78 + 80;
  s += txt(g, y, 'SUIVI DE CANDIDATURE', { size: 10, fill: C.clay, font: F_MONO, spacing: 1.6 });
  s += txt(g, y + 56, 'Votre dossier,', { size: 46, font: F_DISPLAY, fill: C.ink, spacing: -1.6 });
  s += txt(g, y + 106, 'à tout moment.', { size: 46, font: F_DISPLAY, fill: C.clay, italic: true, spacing: -1.6 });
  s += para(g, y + 150, 'Saisissez votre numéro de candidature et le code secret reçu lors de la soumission.', { size: 14, width: 42 });

  const cw = w > 700 ? 520 : w - 2 * g;
  const cy = y + 200;
  s += rect(g, cy, cw, 250, { rx: 20, fill: C.white, stroke: 'rgba(11,11,15,.13)' });
  s += txt(g + 28, cy + 40, 'NUMÉRO DE CANDIDATURE', { size: 8.5, fill: C.muted, font: F_MONO, spacing: 1.2 });
  s += rect(g + 28, cy + 50, cw - 56, 44, { rx: 10, stroke: 'rgba(11,11,15,.26)' });
  s += txt(g + 40, cy + 78, 'FS-2026-00012', { size: 13, fill: C.ink, font: F_MONO });
  s += txt(g + 28, cy + 124, 'CODE SECRET', { size: 8.5, fill: C.muted, font: F_MONO, spacing: 1.2 });
  s += rect(g + 28, cy + 134, cw - 56, 44, { rx: 10, stroke: 'rgba(11,11,15,.26)' });
  s += txt(g + 40, cy + 162, '•••• - ••••', { size: 13, fill: C.muted, font: F_MONO });
  s += btn(g + 28, cy + 194, 'Accéder à mon dossier', { w: cw - 56 });

  if (w > 700) {
    const px = g + cw + 60, pw = w - g - px;
    s += rect(px, cy - 20, pw, 290, { rx: 20, fill: C.paper2 });
    s += txt(px + 26, cy + 14, 'ÉTAT DU DOSSIER', { size: 9.5, fill: C.clay, font: F_MONO, spacing: 1.4 });
    s += txt(px + 26, cy + 48, 'En attente de vérification', { size: 18, font: F_DISPLAY, fill: C.ink });
    s += badge(px + 26, cy + 62, 'paiement déclaré', 'warn');
    ['Candidature reçue', 'Paiement déclaré', 'Vérification par l’administration', 'Décision']
      .forEach((h, i) => {
        s += circle(px + 32, cy + 118 + i * 34, 4, { fill: i < 2 ? C.ink : C.paper3 });
        s += txt(px + 48, cy + 122 + i * 34, h, { size: 11.5, fill: i < 2 ? C.ink : C.muted });
      });
  }
  s += footer(w, H - 320);
  return { w, h: H, body: s };
}

/* ------------------------------------------------------------------- frames */

const SCREENS = [
  { id: 'accueil-desktop', name: 'Accueil — desktop', w: 1440, render: () => screenHome(1440), note: 'Hero éditorial, arche photo, sceau circulaire, bandeau de chiffres.' },
  { id: 'accueil-mobile', name: 'Accueil — mobile', w: 390, render: () => screenHome(390), note: 'Même hiérarchie : visuel en premier, actions pleine largeur.' },
  { id: 'filieres-desktop', name: 'Nos filières', w: 1440, render: () => screenFilieres(1440), note: 'Liste éditoriale numérotée, vignette carrée, flèche au survol.' },
  { id: 'filiere-desktop', name: 'Fiche filière', w: 1440, render: () => screenFiliere(1440), note: 'Couverture verticale, contenu en deux colonnes, filets fins.' },
  { id: 'inscription-desktop', name: 'Inscription — étape 1', w: 1440, render: () => screenInscription(1440, 1), note: 'Stepper, carte de formulaire, encart d’aide et pièces attendues.' },
  { id: 'suivi-desktop', name: 'Suivi parent', w: 1440, render: () => screenSuivi(1440), note: 'Accès par référence + code secret, aperçu de l’état du dossier.' },
  { id: 'admin-dashboard', name: 'Admin — tableau de bord', w: 1440, render: () => screenAdmin(1440), note: 'Indicateurs, tableau des candidatures, navigation latérale encre.' },
  { id: 'admin-dossier', name: 'Admin — dossier de candidature', w: 1440, render: () => screenDossier(1440), note: 'Identité, pièces, preuve de paiement, décision, historique.' },
];

/** Disposition de la planche : 2 écrans par rangée, hauteurs réelles. */
const GAP_X = 80;
const GAP_Y = 120;
const PER_ROW = 2;

function layout() {
  const cache = new Map();
  const get = (sc) => {
    if (!cache.has(sc.id)) cache.set(sc.id, sc.render());
    return cache.get(sc.id);
  };
  const out = [];
  let y = 0;
  for (let i = 0; i < SCREENS.length; i += PER_ROW) {
    const row = SCREENS.slice(i, i + PER_ROW);
    let x = 0;
    let rowH = 0;
    row.forEach((sc) => {
      const r = get(sc);
      out.push(Object.assign({}, sc, { x, y, h: r.h, body: r.body }));
      x += sc.w + GAP_X;
      rowH = Math.max(rowH, r.h);
    });
    y += rowH + GAP_Y;
  }
  return out;
}

/** Feuille complète, une frame par écran. */
function boardSvg() {
  const frames = layout();
  const pad = 120;
  const W = Math.max(...frames.map((s) => s.x + s.w)) + pad;
  const H = Math.max(...frames.map((s) => s.y + s.h)) + pad;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none">
<title>Fanga School — maquettes « Atelier » (v2)</title>
<desc>Planche de 8 écrans (desktop et mobile) de la direction artistique Atelier. Importable dans Figma : chaque groupe est une frame nommée.</desc>
<rect width="${W}" height="${H}" fill="#D9D5CB"/>`;
  frames.forEach((sc) => {
    out += `<g id="${sc.id}" data-name="${esc(sc.name)}">
  <title>${esc(sc.name)} · ${sc.w}×${sc.h}</title>
  ${txt(sc.x, sc.y - 22, sc.name, { size: 20, font: F_SANS, weight: 600, fill: '#3A382F' })}
  ${txt(sc.x + sc.w, sc.y - 22, `${sc.w} × ${sc.h}`, { size: 13, font: F_MONO, fill: '#7C7A70', anchor: 'end' })}
  <g transform="translate(${sc.x} ${sc.y})">
    <clipPath id="clip-${sc.id}"><rect x="0" y="0" width="${sc.w}" height="${sc.h}" rx="18"/></clipPath>
    <g clip-path="url(#clip-${sc.id})">${sc.body}</g>
    <rect x="0.5" y="0.5" width="${sc.w - 1}" height="${sc.h - 1}" rx="18" fill="none" stroke="rgba(0,0,0,.14)"/>
  </g>
  ${txt(sc.x, sc.y + sc.h + 26, sc.note, { size: 13, font: F_SANS, fill: '#6B685E' })}
</g>`;
  });
  return out + '</svg>';
}

/** Frame isolée (téléchargement écran par écran). */
function singleSvg(id) {
  const sc = SCREENS.find((s) => s.id === id);
  if (!sc) return null;
  const { h, body } = sc.render();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sc.w}" height="${h}" viewBox="0 0 ${sc.w} ${h}" fill="none">
<title>${esc(sc.name)}</title>
<rect width="${sc.w}" height="${h}" fill="${C.paper}"/>${body}</svg>`;
}

module.exports = { boardSvg, singleSvg, SCREENS, colors: C };

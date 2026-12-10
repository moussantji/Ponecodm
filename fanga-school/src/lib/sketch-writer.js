'use strict';
/**
 * Écriture d'un fichier .sketch sans dépendre d'une bibliothèque tierce.
 *
 * Un .sketch est une archive zip contenant :
 *   document.json · meta.json · user.json · pages/<id>.json · previews/preview.png
 * L'encodage doit être strictement UTF-8 (json), sinon Figma refuse l'import :
 * on assemble donc le JSON nous-mêmes et on zippe avec JSZip (déjà présent).
 *
 * Le repère Sketch est en points CSS (y vers le bas), identique au SVG : les
 * coordonnées des maquettes sont donc réutilisables telles quelles.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const JSZip = require('jszip');

const uid = () => crypto.randomUUID().toUpperCase();

/** #RRGGBB + alpha → objet couleur Sketch (canaux 0..1). */
function color(hex, alpha = 1) {
  const h = String(hex || '#000000').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  return {
    _class: 'color',
    alpha,
    red: parseInt(full.slice(0, 2), 16) / 255,
    green: parseInt(full.slice(2, 4), 16) / 255,
    blue: parseInt(full.slice(4, 6), 16) / 255,
  };
}

const rectFrame = (x, y, w, h) => ({
  _class: 'rect', constrainProportions: false, x, y, width: w, height: h,
});

const exportOptions = () => ({
  _class: 'exportOptions', exportFormats: [], includedLayerIds: [], layerOptions: 0, shouldTrim: false,
});

const baseLayer = (extra) => Object.assign({
  do_objectID: uid(),
  booleanOperation: -1,
  exportOptions: exportOptions(),
  isFixedToViewport: false,
  isFlippedHorizontal: false,
  isFlippedVertical: false,
  isLocked: false,
  isVisible: true,
  layerListExpandedType: 0,
  nameIsFixed: false,
  resizingConstraint: 63,
  resizingType: 0,
  rotation: 0,
  shouldBreakMaskChain: false,
}, extra);

function fill(colorHex, alpha) {
  return {
    _class: 'fill',
    isEnabled: true,
    color: color(colorHex, alpha),
    fillType: 0,
    noiseIndex: 0,
    noiseIntensity: 0,
    patternFillType: 1,
    patternTileScale: 1,
    contextSettings: { _class: 'graphicsContextSettings', blendMode: 0, opacity: 1 },
  };
}

function border(colorHex, thickness, alpha = 1) {
  return {
    _class: 'border',
    isEnabled: true,
    color: color(colorHex, alpha),
    fillType: 0,
    position: 1,
    thickness,
    contextSettings: { _class: 'graphicsContextSettings', blendMode: 0, opacity: 1 },
  };
}

function style({ fills = [], borders = [] } = {}) {
  return {
    _class: 'style',
    do_objectID: uid(),
    endMarkerType: 0,
    miterLimit: 10,
    startMarkerType: 0,
    windingRule: 1,
    blur: { _class: 'blur', isEnabled: false, center: '{0.5, 0.5}', motionAngle: 0, radius: 10, saturation: 1, type: 0 },
    borderOptions: { _class: 'borderOptions', isEnabled: true, dashPattern: [], lineCapStyle: 0, lineJoinStyle: 0 },
    borders,
    fills,
    innerShadows: [],
    shadows: [],
    contextSettings: { _class: 'graphicsContextSettings', blendMode: 0, opacity: 1 },
  };
}

/** Rectangle (avec rayon d'arrondi optionnel). */
function rectLayer({ name, x, y, w, h, rx = 0, fillColor, fillAlpha = 1, strokeColor, strokeWidth = 1 }) {
  const points = [
    ['{0, 0}', '{1, 0}'],
    ['{1, 0}', '{1, 1}'],
    ['{1, 1}', '{0, 1}'],
    ['{0, 1}', '{0, 0}'],
  ].map(([curveTo, curveFrom]) => ({
    _class: 'curvePoint',
    cornerRadius: rx,
    curveFrom,
    curveMode: 1,
    curveTo,
    hasCurveFrom: false,
    hasCurveTo: false,
    point: curveFrom,
  }));

  const fills = fillColor ? [fill(fillColor, fillAlpha)] : [];
  const borders = strokeColor ? [border(strokeColor, strokeWidth)] : [];

  return baseLayer({
    _class: 'rectangle',
    name,
    frame: rectFrame(x, y, Math.max(0.5, w), Math.max(0.5, h)),
    edited: false,
    isClosed: true,
    pointRadiusBehaviour: 1,
    points,
    fixedRadius: rx,
    hasConvertedToNewRoundCorners: true,
    style: style({ fills, borders }),
  });
}

/** Ellipse. */
function ovalLayer({ name, x, y, w, h, fillColor, fillAlpha = 1, strokeColor, strokeWidth = 1 }) {
  const k = 0.22385762510000002;
  const pts = [
    ['{0.5, 0}', '{0.5, 0}'],
    ['{1, 0.5}', '{1, 0.5}'],
    ['{0.5, 1}', '{0.5, 1}'],
    ['{0, 0.5}', '{0, 0.5}'],
  ];
  const from = [`{${0.5 + k}, 0}`, `{1, ${0.5 - k}}`, `{${0.5 - k}, 1}`, `{0, ${0.5 + k}}`];
  const to = [`{${0.5 - k}, 0}`, `{1, ${0.5 + k}}`, `{${0.5 + k}, 1}`, `{0, ${0.5 - k}}`];

  return baseLayer({
    _class: 'oval',
    name,
    frame: rectFrame(x, y, Math.max(0.5, w), Math.max(0.5, h)),
    edited: false,
    isClosed: true,
    pointRadiusBehaviour: 1,
    points: pts.map(([point], i) => ({
      _class: 'curvePoint',
      cornerRadius: 0,
      curveFrom: from[i],
      curveMode: 2,
      curveTo: to[i],
      hasCurveFrom: true,
      hasCurveTo: true,
      point: point.replace(/^\{/, '{').replace(/\}$/, '}'),
    })),
    style: style({
      fills: fillColor ? [fill(fillColor, fillAlpha)] : [],
      borders: strokeColor ? [border(strokeColor, strokeWidth)] : [],
    }),
  });
}

/** Calque de texte éditable. */
function textLayer({ name, string, x, y, w, h, fontName, fontSize, colorHex, alpha = 1, align = 0 }) {
  const attr = {
    MSAttributedStringFontAttribute: { _class: 'fontDescriptor', attributes: { name: fontName, size: fontSize } },
    MSAttributedStringTextTransformAttribute: 0,
    MSAttributedStringColorAttribute: color(colorHex, alpha),
    textStyleVerticalAlignmentKey: 0,
    underlineStyle: 0,
    strikethroughStyle: 0,
    paragraphStyle: { _class: 'paragraphStyle', alignment: align },
    kerning: 0,
  };

  return baseLayer({
    _class: 'text',
    name: String(name || string).slice(0, 64),
    automaticallyDrawOnUnderlyingPath: false,
    dontSynchroniseWithSymbol: false,
    lineSpacingBehaviour: 2,
    textBehaviour: 0,
    glyphBounds: '{{0, 0}, {0, 0}}',
    frame: rectFrame(x, y, Math.max(4, w), Math.max(4, h)),
    attributedString: {
      _class: 'attributedString',
      string,
      // NB : length se compte en points de code (un emoji = 1, pas 2 unités UTF-16)
      attributes: [{ _class: 'stringAttribute', location: 0, length: Array.from(string).length, attributes: attr }],
    },
    style: Object.assign(style(), {
      textStyle: {
        _class: 'textStyle',
        verticalAlignment: 0,
        encodedAttributes: attr,
      },
    }),
  });
}

/** Planche (artboard). */
function artboard({ name, x, y, w, h, layers }) {
  return baseLayer({
    _class: 'artboard',
    name,
    frame: rectFrame(x, y, w, h),
    backgroundColor: color('#FFFFFF'),
    hasBackgroundColor: true,
    includeBackgroundColorInExport: true,
    horizontalRulerData: { _class: 'rulerData', base: 0, guides: [] },
    verticalRulerData: { _class: 'rulerData', base: 0, guides: [] },
    hasClickThrough: true,
    layers,
    resizesContent: false,
    style: style(),
  });
}

/** Assemble et écrit le fichier. */
async function writeSketch(outputFile, { name, artboards, preview }) {
  const pageId = uid();
  const page = baseLayer({
    _class: 'page',
    name: 'Maquettes',
    frame: rectFrame(0, 0, 0, 0),
    hasClickThrough: true,
    horizontalRulerData: { _class: 'rulerData', base: 0, guides: [] },
    verticalRulerData: { _class: 'rulerData', base: 0, guides: [] },
    layers: artboards,
    includeInCloudUpload: true,
  });

  const doc = {
    _class: 'document',
    do_objectID: uid(),
    assets: { _class: 'assetCollection', colors: [], gradients: [] },
    colorSpace: 0,
    currentPageIndex: 0,
    foreignLayerStyles: [],
    foreignSymbols: [],
    foreignTextStyles: [],
    layerStyles: { _class: 'sharedStyleContainer', objects: [] },
    layerTextStyles: { _class: 'sharedTextStyleContainer', objects: [] },
    layerSymbols: { _class: 'symbolContainer', objects: [] },
    pages: [{ _class: 'MSJSONFileReference', _ref_class: 'MSImmutablePage', _ref: `pages/${pageId}` }],
  };

  const meta = {
    app: 'com.bohemiancoding.sketch3',
    appVersion: '99.1',
    build: 166000,
    commit: 'fanga-school-maquettes',
    compatibilityVersion: 99,
    created: { app: 'com.bohemiancoding.sketch3', appVersion: '99.1', build: 166000, commit: 'fanga-school-maquettes', compatibilityVersion: 99, variant: 'NONAPPSTORE' },
    fonts: ['Sora-Bold', 'Sora-SemiBold', 'Sora-Regular', 'Inter-Regular', 'Inter-Medium', 'Inter-SemiBold', 'Inter-Bold'],
    pagesAndArtboards: {
      [pageId]: {
        name: 'Maquettes',
        artboards: artboards.reduce((acc, a) => { acc[a.do_objectID] = { name: a.name }; return acc; }, {}),
      },
    },
    saveHistory: ['NONAPPSTORE.166000'],
    variant: 'NONAPPSTORE',
    version: 137,
  };

  const user = {
    document: { pageListHeight: 110, pageListCollapsed: false },
    [pageId]: { scrollOrigin: '{0, 0}', zoomValue: 0.5 },
  };

  const zip = new JSZip();
  zip.file('document.json', JSON.stringify(doc));
  zip.file('meta.json', JSON.stringify(meta));
  zip.file('user.json', JSON.stringify(user));
  zip.folder('pages').file(`${pageId}.json`, JSON.stringify(page));
  zip.folder('previews');
  if (preview && fs.existsSync(preview)) {
    zip.file('previews/preview.png', fs.readFileSync(preview));
  }
  zip.folder('images');

  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, buf);
  return outputFile;
}

module.exports = { writeSketch, rectLayer, ovalLayer, textLayer, artboard, color };

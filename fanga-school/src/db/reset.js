'use strict';
/**
 * Réinitialisation de la base (ATTENTION : supprime toutes les données).
 *   node src/db/reset.js            → base vide, comptes administrateurs créés
 *   node src/db/reset.js --demo     → base vide + jeu de démonstration
 */
const fs = require('fs');
const path = require('path');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '../../storage/data');
if (!process.env.DATA_DIR && fs.existsSync(dataDir)) {
  for (const f of fs.readdirSync(dataDir)) {
    if (f.startsWith('fanga.db')) fs.unlinkSync(path.join(dataDir, f));
  }
  console.log('Base existante supprimée.');
}
// Le drapeau --demo est transmis au script d'initialisation
require('./seed');

'use strict';
/**
 * Initialisation de la base : schéma + données de référence + démonstration.
 *   node src/db/seed.js           → crée si nécessaire (idempotent)
 *   node src/db/seed.js --demo    → ajoute des candidatures fictives
 */
const fs = require('fs');
const path = require('path');
const { all, one, exec, now, uid, raw } = require('../lib/db');
const settings = require('../lib/settings');
const auth = require('../lib/auth');
const C = require('../lib/constants');
const { slugify } = require('../lib/helpers');

const DEMO = process.argv.includes('--demo');

raw.exec(fs.readFileSync(path.join(__dirname, '../lib/schema.sql'), 'utf8'));

// ---- Rôles & permissions -------------------------------------------------
const ROLES = [['super_admin', 'Super administrateur'], ['admin', 'Administrateur']];
for (const [code, name] of ROLES) {
  if (!one('SELECT id FROM roles WHERE code=?', [code])) exec('INSERT INTO roles (id,code,name) VALUES (?,?,?)', [uid(), code, name]);
}
const superRole = one("SELECT * FROM roles WHERE code='super_admin'");
const adminRole = one("SELECT * FROM roles WHERE code='admin'");

for (const [code, label, group] of C.PERMISSIONS) {
  if (!one('SELECT id FROM permissions WHERE code=?', [code])) {
    exec('INSERT INTO permissions (id,code,label,group_label) VALUES (?,?,?,?)', [uid(), code, label, group]);
  }
}
// Super admin : toutes les permissions
for (const p of all('SELECT id FROM permissions')) {
  exec('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?,?)', [superRole.id, p.id]);
}
// Admin par défaut : jeu limité
for (const p of all(`SELECT id FROM permissions WHERE code IN (${C.DEFAULT_ADMIN_PERMISSIONS.map(() => '?').join(',')})`, C.DEFAULT_ADMIN_PERMISSIONS)) {
  exec('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?,?)', [adminRole.id, p.id]);
}

settings.ensureDefaults();

// ---- Année scolaire ------------------------------------------------------
if (!one('SELECT id FROM academic_years')) {
  const y = new Date().getMonth() >= 8 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  exec('INSERT INTO academic_years (id,label,is_current,created_at) VALUES (?,?,?,?)', [uid(), `${y}-${y + 1}`, 1, now()]);
}

// ---- Niveaux -------------------------------------------------------------
if (!one('SELECT id FROM levels')) {
  const levels = ['Petite section', 'Moyenne section', 'Grande section', 'CI', 'CP', 'CE1', 'CE2', 'CM1', 'CM2'];
  levels.forEach((label, i) => exec('INSERT INTO levels (id,label,sort_order,is_active,created_at) VALUES (?,?,?,1,?)', [uid(), label, i + 1, now()]));
}

// ---- Documents requis ----------------------------------------------------
if (!one('SELECT id FROM required_documents')) {
  for (const d of C.DEFAULT_REQUIRED_DOCUMENTS) {
    exec('INSERT INTO required_documents (id,code,label,help_text,is_required,is_active,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?,?)',
      [uid(), d.code, d.label, d.help_text || '', d.is_required, d.sort_order, now(), now()]);
  }
}

// ---- Gabarits de notification -------------------------------------------
for (const t of C.DEFAULT_TEMPLATES) {
  if (!one('SELECT id FROM notification_templates WHERE event=? AND channel=?', [t.event, t.channel])) {
    exec('INSERT INTO notification_templates (id,event,channel,subject,body,is_active,updated_at) VALUES (?,?,?,?,?,1,?)',
      [uid(), t.event, t.channel, t.subject || '', t.body, now()]);
  }
}

// Les textes par défaut sont insérés une seule fois (jamais d'écrasement d'une saisie) :
// la page d'édition affiche le texte par défaut en valeur initiale (voir settings.content).
// Textes : les valeurs par défaut vivent dans constants.CONTENT_DEFAULTS et servent de
// repli en lecture. On n'écrit en base que si la clé n'existe pas encore.
for (const [k, v] of Object.entries(C.CONTENT_DEFAULTS)) {
  if (!one('SELECT key FROM content_pages WHERE key=?', [k])) settings.setContent(k, v);
}

// ---- Filières + galeries -------------------------------------------------
const FILIERES = [
  ['electromecanique', 'Électromécanique', 'Circuits, moteurs, installations : comprendre l’énergie qui fait fonctionner le monde.',
    "Les élèves apprennent à lire un schéma, câbler une lampe, monter un petit moteur et comprendre la sécurité électrique. Ils démontent des appareils hors d'usage pour observer leurs organes et remontent leurs propres prototypes.",
    'electromecanique.jpg'],
  ['textile', 'Textile', 'De la fibre au vêtement : coudre, mesurer, créer avec les tissus.',
    "Prise en main de la machine à coudre, tracé de patrons simples, couture main et machine. Les élèves réalisent des pochettes, tabliers et accessoires en pagne wax.",
    'textile.jpg'],
  ['menuiserie-metallique', 'Menuiserie métallique', 'Mesurer, couper, souder : fabriquer en métal en toute sécurité.',
    "Initiation au traçage, à la découpe et à l'assemblage. Les enfants construisent des structures simples (tabourets, petits portails, porte-outils) sous surveillance permanente et avec un équipement de protection adapté.",
    'menuiserie-metallique.jpg'],
  ['menuiserie-bois', 'Menuiserie bois', 'Poncer, assembler, finir : le bois comme premier matériau de création.',
    "Découverte des essences locales, des outils à main et des assemblages de base. Chaque élève repart avec un petit meuble ou un jouet en bois qu'il a lui-même réalisé.",
    'menuiserie-bois.jpg'],
  ['agro', 'Agro', 'Cultiver, observer, nourrir : le vivant comme terrain d’apprentissage.',
    "Potager pédagogique, compost, semis et entretien des cultures. Les élèves suivent la croissance des plantes et relient biologie, mathématiques et alimentation.",
    'agro.jpg'],
  ['poterie', 'Poterie', 'Façonner la terre : patience, geste et créativité.',
    "Modelage à la main et au tour, séchage, cuisson et décoration. La poterie développe la motricité fine, la concentration et le sens esthétique.",
    'poterie.jpg'],
];
let order = 0;
for (const [slug, name, short, desc, img] of FILIERES) {
  order += 1;
  if (one('SELECT id FROM filieres WHERE slug=?', [slug])) continue;
  const id = uid();
  exec('INSERT INTO filieres (id,slug,name,short_desc,description,cover_image,sort_order,is_active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?)',
    [id, slug, name, short, desc, `/uploads/demo/${img}`, order, now(), now()]);
  // réalisations fictives (contenus de démonstration, à remplacer par l'établissement)
  const ACH = [
    ['Lampe de poche recyclée', 'Assemblée par les élèves de CM1 à partir de matériaux récupérés : boîtier, pile, interrupteur et ampoule LED.', img],
    [`Atelier ${name.toLowerCase()}`, 'Séance hebdomadaire encadrée par un artisan-formateur et un enseignant.', img],
  ];
  ACH.forEach(([title, description], i) => {
    exec('INSERT INTO galleries (id,filiere_id,title,image_path,kind,description,published_at,sort_order,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [uid(), id, title, `/uploads/demo/${img}`, i === 0 ? 'achievement' : 'photo', description,
        new Date(Date.now() - (i + 1) * 864e5 * 12).toISOString(), i + 1, now()]);
  });
}

// ---- Comptes administrateurs de démonstration ----------------------------
const seedUsers = [
  { email: 'superadmin@fangaschool.test', name: 'Aïssata Traoré', role: superRole.id, pw: process.env.SEED_SUPER_PASSWORD || 'FangaSuper2026!' },
  { email: 'admin@fangaschool.test', name: 'Moussa Diallo', role: adminRole.id, pw: process.env.SEED_ADMIN_PASSWORD || 'FangaAdmin2026!' },
];
for (const u of seedUsers) {
  if (!one('SELECT id FROM users WHERE email=?', [u.email])) {
    exec('INSERT INTO users (id,full_name,email,password_hash,role_id,is_active,must_change_password,failed_attempts,created_at,updated_at) VALUES (?,?,?,?,?,1,1,0,?,?)',
      [uid(), u.name, u.email, auth.hashPassword(u.pw), u.role, now(), now()]);
  }
}

// ---- Classes de démonstration -------------------------------------------
const year = one('SELECT * FROM academic_years WHERE is_current=1');
if (!one('SELECT id FROM classes')) {
  for (const [name, cap] of [['CP A', 25], ['CE1 A', 30], ['CE2 A', 30], ['CM1 A', 28], ['CM2 A', 28]]) {
    const lvl = one('SELECT id FROM levels WHERE label=?', [name.split(' ')[0]]);
    exec('INSERT INTO classes (id,name,academic_year_id,level_id,capacity,is_archived,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?)',
      [uid(), name, year.id, lvl ? lvl.id : null, cap, now(), now()]);
  }
}

// ---- Candidatures de démonstration --------------------------------------
if (DEMO && !one("SELECT id FROM applications WHERE reference LIKE 'FS-%'")) {
  const levels = all('SELECT * FROM levels ORDER BY sort_order');
  const demoPeople = [
    ['Konaté', 'Fatoumata', 'fille', 0, 'submitted', 'pending', null, 'Bamako'],
    ['Coulibaly', 'Ibrahim', 'garcon', 1, 'payment_pending', 'pending', 'orange_money', 'Bamako'],
    ['Sangaré', 'Mariam', 'fille', 2, 'payment_confirmed', 'confirmed', 'moov_money', 'Ségou'],
    ['Touré', 'Oumar', 'garcon', 3, 'under_review', 'confirmed', 'orange_money', 'Bamako'],
    ['Diarra', 'Awa', 'fille', 4, 'accepted', 'confirmed', 'orange_money', 'Sikasso'],
    ['Keïta', 'Souleymane', 'garcon', 5, 'accepted', 'confirmed', 'moov_money', 'Bamako'],
    ['Traoré', 'Nafissatou', 'fille', 6, 'rejected', 'confirmed', 'orange_money', 'Kati'],
    ['Maïga', 'Abdoul', 'garcon', 2, 'docs_requested', 'confirmed', 'moov_money', 'Gao'],
    ['Sidibé', 'Rokia', 'fille', 1, 'draft', 'pending', null, 'Bamako'],
    ['Bah', 'Alpha', 'garcon', 7, 'payment_pending', 'pending', 'moov_money', 'Bamako'],
  ];
  let n = 0;
  for (const [last, first, gender, lvlIdx, status, payStatus, method, city] of demoPeople) {
    n += 1;
    const parentName = `${['Mamadou', 'Aminata', 'Seydou', 'Kadidia'][n % 4]} ${last}`;
    const parentId = uid();
    exec('INSERT INTO parents (id,full_name,relationship,phone,phone_alt,email,address,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [parentId, parentName, n % 2 ? 'Père' : 'Mère', `+223 7${6 + (n % 3)} ${10 + n} ${20 + n} ${30 + n}`, '',
        `parent${n}@example.test`, `${city}, Mali`, now(), now()]);
    const appId = uid();
    const reference = `FS-${year.label.slice(0, 4)}-${String(n).padStart(5, '0')}`;
    const submitted = ['draft'].includes(status) ? null : new Date(Date.now() - (12 - n) * 864e5).toISOString();
    exec(`INSERT INTO applications (id,reference,academic_year_id,status,payment_status,
      student_last_name,student_first_names,student_dob,student_gender,student_birth_place,student_address,previous_school,level_id,
      parent_id,payment_method,payment_amount,payment_proof_path,submitted_at,created_at,updated_at,
      rejection_reason,decided_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [appId, reference, year.id, status, payStatus, last, first,
        new Date(2018 - (n % 5), (n * 3) % 12, 5 + n).toISOString().slice(0, 10), gender, city, `${city}, Mali`,
        n % 3 === 0 ? 'École Les Palmiers' : '', levels[lvlIdx % levels.length].id, parentId,
        method, method ? 11000 : null, method ? 'demo/recu-demo.pdf' : null,
        submitted, submitted || now(), now(),
        status === 'rejected' ? 'Dossier incomplet après relance : acte de naissance illisible.' : null,
        status === 'rejected' || status === 'accepted' ? new Date(Date.now() - 3 * 864e5).toISOString() : null]);
    exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
      [uid(), appId, null, 'Parent', 'created', 'Dossier créé par le parent.', submitted || now()]);
    if (submitted) {
      exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
        [uid(), appId, null, 'Parent', 'submitted', 'Candidature soumise.', submitted]);
    }
    if (method) {
      exec('INSERT INTO payments (id,application_id,method,amount,proof_path,status,note,created_at) VALUES (?,?,?,?,?,?,?,?)',
        [uid(), appId, method, 11000, 'demo/recu-demo.pdf', payStatus, '', submitted || now()]);
    }
    // documents (placeholders PDF de démonstration)
    for (const doc of all('SELECT * FROM required_documents WHERE is_active=1 ORDER BY sort_order')) {
      if (status === 'draft' || (status === 'docs_requested' && doc.code === 'acte_naissance')) continue;
      if (doc.code === 'bulletin' && n % 2 === 0) continue;
      exec(`INSERT INTO application_documents (id,application_id,required_document_id,label_snapshot,file_path,original_name,mime_type,size_bytes,uploaded_at)
            VALUES (?,?,?,?,?,?,?,?,?)`,
        [uid(), appId, doc.id, doc.label, 'demo/doc-demo.pdf', `${doc.code}-${slugify(first)}.pdf`, 'application/pdf', 48213, submitted || now()]);
    }
    // admission + affectation pour les acceptés avec classe
    if (status === 'accepted') {
      const cls = all('SELECT * FROM classes ORDER BY name')[n % 3];
      if (cls) {
        exec('INSERT INTO enrollments (id,student_id,application_id,class_id,academic_year_id,enrolled_at) VALUES (?,?,?,?,?,?)',
          [uid(), appId, appId, cls.id, year.id, now()]);
        exec('UPDATE applications SET class_id=? WHERE id=?', [cls.id, appId]);
        exec('INSERT INTO application_events (id,application_id,actor_id,actor_name,event,message,created_at) VALUES (?,?,?,?,?,?,?)',
          [uid(), appId, null, 'Aïssata Traoré', 'class_assigned', `Classe ${cls.name} attribuée.`, now()]);
      }
    }
  }
  console.log('Démonstration : 10 candidatures fictives créées.');
}

console.log('Base initialisée :', all('SELECT COUNT(*) c FROM applications')[0].c, 'candidature(s).');
console.log('Super admin : superadmin@fangaschool.test / FangaSuper2026!');
console.log('Admin       : admin@fangaschool.test / FangaAdmin2026!');

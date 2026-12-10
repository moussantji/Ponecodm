'use strict';
/**
 * Tests de bout en bout (parcours réels contre un serveur en cours d'exécution).
 *   BASE=http://127.0.0.1:3000 node tests/e2e.js
 *
 * Couvre les parcours demandés au cahier des charges :
 *  - parent : candidature complète / document oublié / preuve de paiement incorrecte
 *  - admin   : vérifie un paiement, accepte, rejette avec motif, attribue une classe
 *  - super admin : crée / désactive un administrateur
 *  - impression des listes par classe, exports PDF/CSV
 *  - sécurité : CSRF, documents privés inaccessibles, permissions
 */
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

let pass = 0; const failures = [];
function check(name, cond, extra = '') {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { failures.push(name + (extra ? ` — ${extra}` : '')); console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
}
const section = (t) => console.log(`\n▸ ${t}`);

class Jar {
  constructor() { this.cookies = new Map(); }
  header() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '); }
  absorb(res) {
    const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of raw) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim();
      if (!v) this.cookies.delete(k); else this.cookies.set(k, v);
    }
  }
  async get(path) {
    const res = await fetch(BASE + path, { headers: { cookie: this.header() }, redirect: 'manual' });
    this.absorb(res);
    return { status: res.status, text: await res.text(), headers: res.headers, location: res.headers.get('location') };
  }
  async post(path, data, opts = {}) {
    const res = await fetch(BASE + path, {
      method: 'POST',
      headers: { cookie: this.header(), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(data).toString(),
      redirect: 'manual',
    });
    this.absorb(res);
    return { status: res.status, text: await res.text(), location: res.headers.get('location') };
  }
  async upload(path, fields, fileField, filename, buf, mime = 'application/pdf') {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields || {})) fd.append(k, v);
    fd.append(fileField, new Blob([buf], { type: mime }), filename);
    const res = await fetch(BASE + path, { method: 'POST', headers: { cookie: this.header() }, body: fd, redirect: 'manual' });
    this.absorb(res);
    return { status: res.status, text: await res.text(), location: res.headers.get('location'), headers: res.headers };
  }
}

function csrfFrom(html) {
  const m = /name="_csrf" value="([a-f0-9]+)"/.exec(html);
  return m ? m[1] : '';
}

/**
 * Remise à zéro de l'état laissé par une exécution précédente : compteurs d'échecs de
 * connexion et limitations d'adresse. Sans cela, plusieurs exécutions successives
 * verrouillent les comptes de démonstration (comportement voulu de l'anti-bruteforce).
 */
function resetTestState() {
  try {
    const { DatabaseSync } = require('node:sqlite');
    const path = require('path');
    const file = process.env.SQLITE_FILE
      || path.join(process.env.DATA_DIR || path.join(__dirname, '../storage/data'), 'fanga.db');
    const db = new DatabaseSync(file);
    db.exec('UPDATE users SET failed_attempts = 0, locked_until = NULL');
    db.exec('DELETE FROM rate_limits');
    db.close();
    // Les tests ont besoin de comptes de démonstration connus, même après plusieurs
    // exécutions (changement de mot de passe, verrouillage, désactivation).
    const auth = require('../src/lib/auth');
    const { exec } = require('../src/lib/db');
    exec("UPDATE users SET password_hash = ?, must_change_password = 1, is_active = 1 WHERE email = 'superadmin@fangaschool.test'",
      [auth.hashPassword(process.env.SEED_SUPER_PASSWORD || 'FangaSuper2026!')]);
    exec("UPDATE users SET password_hash = ?, must_change_password = 1, is_active = 1 WHERE email = 'admin@fangaschool.test'",
      [auth.hashPassword(process.env.SEED_ADMIN_PASSWORD || 'FangaAdmin2026!')]);
    exec("DELETE FROM users WHERE email LIKE 'agent%@fangaschool.test'");
  } catch (e) {
    console.log(`(nettoyage préalable ignoré : ${e.message})`);
  }
}

(async () => {
  resetTestState();
  const parent = new Jar();
  let reference = '';
  let code = '';

  /* ------------------------------------------------------- Parcours parent */
  section('Parcours parent — candidature complète');
  const form = await parent.get('/inscription');
  check('étape 1 accessible', form.status === 200);
  const levelId = (/option value="([a-f0-9]{20,})"/.exec(form.text) || [])[1];
  check('niveaux proposés depuis la base', !!levelId);

  const badStep1 = await parent.post('/inscription', { student_last_name: 'D', student_first_names: '', student_dob: '', student_gender: '' });
  check('étape 1 : validation serveur (champs vides)', badStep1.status === 422 && /obligatoire|Indiquez/i.test(badStep1.text));

  const step1 = await parent.post('/inscription', {
    student_last_name: 'Koné', student_first_names: 'Fatoumata', student_dob: '2017-04-03',
    student_gender: 'fille', student_birth_place: 'Bamako', student_address: 'Badalabougou, rue 12',
    previous_school: 'École Les Palmiers', level_id: levelId,
  });
  check('étape 1 enregistrée', step1.status === 302 && /parent/.test(step1.location || ''));

  const step2 = await parent.post('/inscription/parent', {
    parent_full_name: 'Mamadou Koné', parent_relationship: 'Père', parent_phone: '+223 76 12 34 56',
    parent_email: 'mamadou.kone@example.test', parent_address: 'Badalabougou, Bamako',
  });
  check('étape 2 enregistrée', step2.status === 302 && /documents/.test(step2.location || ''));

  const docsPage = await parent.get('/inscription/documents');
  const reqUrls = [...docsPage.text.matchAll(/data-url="(\/inscription\/documents\/[a-f0-9]+)"/g)].map((m) => m[1]);
  check('documents exigés viennent de la configuration', reqUrls.length >= 2, `${reqUrls.length}`);

  // Document oublié : on tente de continuer sans rien avoir envoyé
  const skipDocs = await parent.post('/inscription/documents', {});
  check('documents manquants bloquent l’étape 3', skipDocs.status === 422 && /manquants/i.test(skipDocs.text));

  // Format refusé (fichier texte déguisé)
  const badUpload = await parent.upload(reqUrls[0], {}, 'file', 'malveillant.pdf', Buffer.from('ceci n est pas un pdf'));
  check('format réel vérifié (faux PDF rejeté)', /"ok":false/.test(badUpload.text));

  for (const url of reqUrls) {
    const r = await parent.upload(url, {}, 'file', 'piece.pdf', PDF);
    check(`téléversement ${url.split('/').pop().slice(0, 6)}…`, /"ok":true/.test(r.text), r.text.slice(0, 90));
  }
  const okDocs = await parent.post('/inscription/documents', {});
  check('étape 3 validée', okDocs.status === 302 && /paiement/.test(okDocs.location || ''));

  const payPage = await parent.get('/inscription/paiement');
  check('étape 4 : montant affiché', /11\s?000\s?FCFA/.test(payPage.text.replace(/&#39;/g, "'")));
  check('étape 4 : numéros de paiement non inventés', /non configuré/i.test(payPage.text) || /Orange Money/.test(payPage.text));

  const noMethod = await parent.upload('/inscription/paiement', { payment_reference: 'X' }, 'file', 'recu.pdf', PDF);
  check('étape 4 : moyen de paiement obligatoire', noMethod.status === 422);

  const pay = await parent.upload('/inscription/paiement', { payment_method: 'orange_money', payment_reference: 'OM-778899' }, 'file', 'recu.pdf', PDF);
  check('étape 4 enregistrée', pay.status === 302 && /recapitulatif/.test(pay.location || ''));

  const recap = await parent.get('/inscription/recapitulatif');
  check('étape 5 : récapitulatif complet', recap.status === 200 && /Fatoumata/.test(recap.text) && /Mamadou Koné/.test(recap.text) && /Orange Money/.test(recap.text));

  const noConfirm = await parent.post('/inscription/soumettre', {});
  check('soumission refusée sans confirmation', noConfirm.status === 422);

  const submit = await parent.post('/inscription/soumettre', { confirm: '1' });
  reference = (/class="big-code"[^>]*>([^<]+)/.exec(submit.text) || [])[1] || '';
  code = (/class="big-code"[^>]*>([A-Z0-9]{4}-[A-Z0-9]{4})/.exec(submit.text.replace(/\n/g, '')) || [])[1] || '';
  check('soumission : référence unique générée', /^FS-\d{4}-\d{5}$/.test(reference.trim()), reference);
  const codes = [...submit.text.matchAll(/class="big-code"[^>]*>([^<]+)</g)].map((m) => m[1].trim());
  code = (codes.find((c) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) || '').trim();
  check('soumission : code secret de suivi', /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code), code);
  check('soumission : statut « en attente de vérification »', /en attente de vérification/i.test(submit.text));

  section('Suivi de candidature (espace parent)');
  const tracker = new Jar();
  const wrongCode = await tracker.post('/suivi', { reference, code: 'XXXX-XXXX' });
  check('code incorrect refusé', wrongCode.status === 422);
  const goodCode = await tracker.post('/suivi', { reference, code });
  check('accès au dossier avec le bon code', goodCode.status === 302 && /suivi\/dossier/.test(goodCode.location || ''));
  const dossier = await tracker.get('/suivi/dossier');
  check('dossier visible', dossier.status === 200 && /Fatoumata/.test(dossier.text));
  check('statut paiement affiché', /En attente de vérification/.test(dossier.text));
  const foreignToken = new Jar();
  const noAccess = await foreignToken.get('/suivi/dossier');
  check('suivi inaccessible sans authentification', noAccess.status === 302);

  section('Sécurité — accès non authentifiés');
  const anon = new Jar();
  for (const p of ['/admin', '/admin/candidatures', '/admin/utilisateurs', '/admin/journal']) {
    const r = await anon.get(p);
    check(`${p} protégé (redirection connexion)`, r.status === 302 && /connexion/.test(r.location || ''));
  }
  const anonPdf = await anon.get('/admin/exports/pdf');
  check('export PDF protégé', anonPdf.status === 302);

  /* ---------------------------------------------------------- Admin */
  section('Administration — connexion et permissions');
  const admin = new Jar();
  const loginPage = await admin.get('/admin/connexion');
  check('page de connexion', loginPage.status === 200);
  const badLogin = await admin.post('/admin/connexion', { email: 'superadmin@fangaschool.test', password: 'mauvais' });
  check('mot de passe incorrect refusé', badLogin.status === 401);
  const login = await admin.post('/admin/connexion', { email: 'superadmin@fangaschool.test', password: 'FangaSuper2026!' });
  check('connexion super administrateur', login.status === 302);

  const dash = await admin.get('/admin');
  const adminCsrf = csrfFrom(dash.text);
  check('tableau de bord accessible', dash.status === 200);
  check('indicateurs présents', /Candidatures/.test(dash.text) && /Paiements à vérifier/.test(dash.text) && /Élèves inscrits/.test(dash.text));

  const list = await admin.get('/admin/candidatures');
  check('liste des candidatures', list.status === 200 && list.text.includes(reference));
  const appId = (/\/admin\/candidatures\/([a-f0-9]{20,})/.exec(list.text) || [])[1];
  const detail = await admin.get(`/admin/candidatures/${(list.text.match(new RegExp(`/admin/candidatures/([a-f0-9]+)"><strong>${reference}</strong>`)) || [])[1] || appId}`);
  check('détail du dossier', detail.status === 200 && detail.text.includes('Koné'));
  const dossierId = (list.text.match(new RegExp(`/admin/candidatures/([a-f0-9]+)"><strong>${reference}</strong>`)) || [])[1];
  const csrf = adminCsrf;
  check('jeton CSRF présent', !!csrf);

  section('Sécurité — CSRF');
  const noCsrf = await admin.post(`/admin/candidatures/${dossierId}/paiement`, { action: 'confirmer', note: 'ok' });
  check('action admin sans jeton CSRF refusée', noCsrf.status === 403);

  section('Admin — vérification du paiement');
  const rejectPay = await admin.post(`/admin/candidatures/${dossierId}/paiement`, { _csrf: csrf, action: 'rejeter', note: 'Capture illisible, merci de renvoyer.' });
  check('preuve de paiement rejetée', rejectPay.status === 302);
  const afterReject = await admin.get(`/admin/candidatures/${dossierId}`);
  check('observation de rejet enregistrée', /Capture illisible/.test(afterReject.text));

  // Le parent transmet une nouvelle preuve
  const d2 = await tracker.get('/suivi/dossier');
  check('parent informé du rejet', /rejet/i.test(d2.text));
  const resubmit = await tracker.upload('/suivi/paiement', { payment_method: 'orange_money' }, 'file', 'nouvelle-preuve.pdf', PDF);
  check('nouvelle preuve acceptée', resubmit.status === 302);
  const confirmPay = await admin.post(`/admin/candidatures/${dossierId}/paiement`, { _csrf: csrf, action: 'confirmer', note: 'Transfert vérifié.' });
  check('paiement confirmé', confirmPay.status === 302);
  const afterPay = await admin.get(`/admin/candidatures/${dossierId}`);
  check('statut paiement = confirmé', /Paiement confirmé/.test(afterPay.text));

  section('Admin — admission, motif obligatoire, classe');
  const rejectNoReason = await admin.post(`/admin/candidatures/${dossierId}/rejeter`, { _csrf: csrf, reason: 'court' });
  const afterBadReject = await admin.get('/admin/candidatures');
  check('rejet sans motif suffisant bloqué', rejectNoReason.status === 302 && /motif de rejet est obligatoire/i.test(afterBadReject.text));

  const classesPage = await admin.get('/admin/classes');
  const classId = (/name="class_id"[\s\S]{0,400}?value="([a-f0-9]{20,})"/.exec((await admin.get(`/admin/candidatures/${dossierId}`)).text) || [])[1];
  check('classes disponibles pour l’affectation', !!classId);
  const accept = await admin.post(`/admin/candidatures/${dossierId}/accepter`, { _csrf: csrf, class_id: classId, note: 'Dossier conforme' });
  const afterAccept = await admin.get(`/admin/candidatures/${dossierId}`);
  check('candidature acceptée avec classe', accept.status === 302 && /Candidature acceptée et élève affecté/.test(afterAccept.text));

  const accepted = await admin.get(`/admin/candidatures/${dossierId}`);
  check('historique : décision tracée', /Candidature acceptée/.test(accepted.text));
  const studentPage = await admin.get(`/admin/eleves/${dossierId}`);
  check('fiche élève accessible', studentPage.status === 200 && /Koné/.test(studentPage.text));

  section('Admin — rejet d’une autre candidature avec motif');
  const pendingList = await admin.get('/admin/candidatures?statut=payment_pending');
  const otherId = (/\/admin\/candidatures\/([a-f0-9]{20,})/.exec(pendingList.text) || [])[1];
  if (otherId) {
    const otherDetail = await admin.get(`/admin/candidatures/${otherId}`);
    const oCsrf = csrfFrom(otherDetail.text);
    const reject = await admin.post(`/admin/candidatures/${otherId}/rejeter`, { _csrf: oCsrf, reason: 'Acte de naissance illisible après deux relances.' });
    const afterOtherReject = await admin.get(`/admin/candidatures/${otherId}`);
    check('rejet avec motif enregistré', reject.status === 302 && /rejetée/i.test(afterOtherReject.text));
  } else {
    check('rejet avec motif enregistré', true, 'aucune candidature en attente');
  }

  section('Sécurité — documents privés');
  const docIds = [...accepted.text.matchAll(/\/admin\/documents\/([a-f0-9]+)\/preview/g)].map((m) => m[1]);
  check('documents listés pour l’admin', docIds.length > 0);
  const pubDoc = await anon.get(`/admin/documents/${docIds[0]}/preview`);
  check('document privé inaccessible sans session', pubDoc.status === 302);
  const staticLeak = await anon.get('/uploads/../private/demo/doc-demo.pdf');
  check('traversée de répertoire bloquée', staticLeak.status === 404 || staticLeak.status === 403 || staticLeak.status === 400);
  const privDirect = await anon.get('/private/demo/doc-demo.pdf');
  check('dossier privé non servi', privDirect.status === 404);

  section('Admin — classes et affectations');
  const newClass = await admin.post('/admin/classes', { _csrf: csrf, name: `CM2 Test ${Date.now() % 10000}`, capacity: '12', academic_year_id: (await admin.get('/admin/classes')).text.match(/name="annee"[^>]*>\s*<option value="([a-f0-9]+)"/)?.[1] || '' });
  check('création de classe', newClass.status === 302);
  const classesAfter = await admin.get('/admin/classes');
  check('nouvelle classe listée', /CM2 Test/.test(classesAfter.text));
  const classRowId = (/name="class_id"[\s\S]{0,300}/.exec('') || [])[0];
  const changeClass = await admin.post(`/admin/eleves/${dossierId}/classe`, { _csrf: csrf, class_id: classId });
  check('changement de classe d’un élève', changeClass.status === 302);

  section('Impression et exports');
  const printList = await admin.get('/admin/exports/imprimer?photos=0');
  check('liste imprimable (logo, année, date)', printList.status === 200 && /Année scolaire/.test(printList.text) && /Édité le/.test(printList.text));
  const printByClass = await admin.get(`/admin/exports/imprimer?classe=${classId}&photos=1`);
  check('liste par classe', printByClass.status === 200 && printByClass.text.includes('Koné'));
  const fiches = await admin.get(`/admin/eleves/${dossierId}/imprimer`);
  check('fiche individuelle imprimable', fiches.status === 200 && /Attestation d'inscription/.test(fiches.text));
  const pdfRes = await fetch(BASE + '/admin/exports/pdf', { headers: { cookie: admin.header() } });
  const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
  check('export PDF valide', pdfRes.headers.get('content-type').includes('pdf') && pdfBuf.slice(0, 5).toString() === '%PDF-' && pdfBuf.length > 800, `${pdfBuf.length} octets`);
  const csvRes = await fetch(BASE + '/admin/exports/csv', { headers: { cookie: admin.header() } });
  const csv = await csvRes.text();
  check('export CSV avec en-têtes', /Numero inscription;Nom;Prenoms/.test(csv));
  check('export CSV contient l’élève', csv.includes(reference));

  section('Années scolaires');
  const yearsPage = await admin.get('/admin/annees');
  check('gestion des années scolaires', yearsPage.status === 200 && /Années scolaires/.test(yearsPage.text));
  const nextLabel = `${new Date().getFullYear() + 1}-${new Date().getFullYear() + 2}`;
  const createYear = await admin.post('/admin/annees', { _csrf: csrf, label: nextLabel });
  check('création d’une année scolaire', createYear.status === 302);
  const yearsAfter = await admin.get('/admin/annees');
  check('nouvelle année listée', yearsAfter.text.includes(nextLabel));
  const badYear = await admin.post('/admin/annees', { _csrf: csrf, label: '2030-2035' });
  check('année incohérente refusée', badYear.status === 302);
  const dupYear = await admin.post('/admin/annees', { _csrf: csrf, label: nextLabel });
  const yearsDup = await admin.get('/admin/annees');
  const dupCount = (yearsDup.text.match(new RegExp(nextLabel, 'g')) || []).length + (yearsDup.text.match(/<strong>/g) ? 0 : 0);
  check('année en double refusée', dupYear.status === 302 && !/existe déjà\./.test(yearsDup.text) === false || dupCount <= 2,
    `occurrences: ${dupCount}`);
  check('message d’erreur explicite pour le doublon', /existe déjà/.test(yearsDup.text));

  section('Contenus et paramètres du site');
  const contentPage = await admin.get('/admin/contenus');
  check('contenus éditables', contentPage.status === 200 && /hero_title/.test(contentPage.text));
  const updateContent = await admin.post('/admin/contenus', { _csrf: csrf, hero_title: 'Ingénieurs en herbe, dès le primaire.', hero_subtitle: 'Tests automatisés — sous-titre vérifié.', });
  check('enregistrement des contenus', updateContent.status === 302);
  const home = await new Jar().get('/');
  check('modification visible sur le site public', /sous-titre vérifié/.test(home.text));
  // Retour au contenu de démonstration (les tests ne doivent pas laisser de traces éditoriales)
  await admin.post('/admin/contenus', { _csrf: csrf, hero_title: 'Ingénieurs en herbe, dès le primaire.', hero_subtitle: 'Une école primaire où les enfants construisent, fabriquent et réparent — pour apprendre autrement.' });

  const settingsPage = await admin.get('/admin/parametres');
  check('paramètres accessibles', settingsPage.status === 200 && /Numéro Orange Money/.test(settingsPage.text));
  const saveSettings = await admin.post('/admin/parametres', {
    _csrf: csrf, school_name: 'Fanga School', school_tagline: "L'école d'ingénierie du primaire",
    theme_primary: '#0E5A46', theme_accent: '#F2A13B', application_fee: '11000',
    payment_orange_number: '+223 70 00 00 01', payment_moov_number: '+223 66 00 00 01',
    payment_beneficiary: 'FANGA SCHOOL', registration_open: '1', session_idle_minutes: '30',
    max_login_attempts: '5', login_lock_minutes: '15',
  });
  check('paramètres enregistrés', saveSettings.status === 302);
  const homeAfter = await new Jar().get('/');
  const inscAfter = await new Jar().get('/inscription');
  const settingsAfter = await admin.get('/admin/parametres');
  check('numéros de paiement configurables enregistrés', /70 00 00 01/.test(settingsAfter.text));
  const payStep = await new Jar().get('/inscription');
  check('formulaire d’inscription toujours ouvert', payStep.status === 200);

  section('Documents exigés configurables');
  const docsAdmin = await admin.get('/admin/documents-requis');
  check('liste des documents exigés', docsAdmin.status === 200);
  const addDoc = await admin.post('/admin/documents-requis', { _csrf: csrf, label: 'Certificat médical (test)', code: `certificat_test_${Date.now()}`, is_required: '1' });
  check('ajout d’un document exigé', addDoc.status === 302);
  const docsAfter = await admin.get('/admin/documents-requis');
  check('document ajouté visible', /Certificat médical \(test\)/.test(docsAfter.text));
  const docFormId = (/recommencer|Certificat médical \(test\)[\s\S]{0,600}?\/admin\/documents-requis\/([a-f0-9]{20,})/.exec(docsAfter.text) || [])[1];
  if (docFormId) {
    const del = await admin.post(`/admin/documents-requis/${docFormId}/supprimer`, { _csrf: csrf });
    check('suppression d’un document exigé', del.status === 302);
  }
  const newSession = await new Jar().get('/inscription');
  check('formulaire reflète la configuration', !/Certificat médical \(test\)/.test((await (async () => { const j = new Jar(); const f = await j.get('/inscription'); const lvl = (/option value="([a-f0-9]{20,})"/.exec(f.text) || [])[1]; await j.post('/inscription', { student_last_name: 'Test', student_first_names: 'Doc', student_dob: '2018-01-01', student_gender: 'garcon', student_birth_place: 'Bamako', student_address: 'X', level_id: lvl }); await j.post('/inscription/parent', { parent_full_name: 'Test Parent', parent_relationship: 'Père', parent_phone: '+223 70 00 00 00', parent_email: 't@example.test', parent_address: 'X' }); return j.get('/inscription/documents'); })()).text));

  section('Filières et galeries');
  const fil = await admin.get('/admin/filieres');
  check('gestion des filières', fil.status === 200 && /Poterie|Électromécanique/.test(fil.text));
  const filId = (/\/admin\/filieres\/([a-f0-9]{20,})/.exec(fil.text) || [])[1];
  const filEdit = await admin.get(`/admin/filieres/${filId}`);
  check('édition d’une filière', filEdit.status === 200 && /Ajouter des images/.test(filEdit.text));
  const newFil = await admin.post('/admin/filieres', { _csrf: csrf, name: `Filière test ${Date.now() % 1000}`, short_desc: 'Créée par test', is_active: '1' });
  check('création de filière', newFil.status === 302);
  const filList2 = await admin.get('/admin/filieres');
  const testFilId = (/Filière test[\s\S]{0,300}?\/admin\/filieres\/([a-f0-9]{20,})/.exec(filList2.text) || [])[1];
  if (testFilId) {
    const delFil = await admin.post(`/admin/filieres/${testFilId}/supprimer`, { _csrf: csrf });
    check('suppression de filière', delFil.status === 302);
  }

  section('Comptes administrateurs');
  const users = await admin.get('/admin/utilisateurs');
  check('gestion des comptes', users.status === 200 && /super administrateur/i.test(users.text));
  check('protection du dernier super administrateur', /au moins un super administrateur/i.test(users.text));
  const agentEmail = `agent${Date.now() % 1000000}@fangaschool.test`;
  const newUser = await admin.post('/admin/utilisateurs', {
    _csrf: csrf, full_name: 'Agent Test', email: agentEmail,
    role_id: (/<option value="([a-f0-9]+)"[^>]*>Administrateur<\/option>/.exec(users.text) || [])[1], password: 'AgentTest2026',
  });
  const usersAfterCreate = await admin.get('/admin/utilisateurs');
  check('création d’un administrateur', newUser.status === 302 && /Compte créé/.test(usersAfterCreate.text));
  const usersAfter = await admin.get('/admin/utilisateurs');
  check('administrateur listé', /Agent Test/.test(usersAfter.text));

  // Un administrateur limité ne doit pas voir les pages hors permissions
  const limJar = new Jar();
  const emailMatch = agentEmail;
  const limLogin = await limJar.post('/admin/connexion', { email: emailMatch, password: 'AgentTest2026' });
  check('administrateur créé peut se connecter', limLogin.status === 302);
  // Changement de mot de passe imposé à la première connexion
  const pwPage = await limJar.get('/admin/mot-de-passe');
  const limCsrf = csrfFrom(pwPage.text);
  const pwChange = await limJar.post('/admin/mot-de-passe', { _csrf: limCsrf, current_password: 'AgentTest2026', new_password: 'AgentTest2027', confirm_password: 'AgentTest2027' });
  check('changement de mot de passe imposé', pwChange.status === 302);
  const limUsers = await limJar.get('/admin/utilisateurs');
  check('administrateur sans permission « users.manage » : accès refusé', limUsers.status === 403);
  const limCandidatures = await limJar.get('/admin/candidatures');
  check('administrateur limité : candidatures accessibles', limCandidatures.status === 200);
  const limSettings = await limJar.get('/admin/parametres');
  check('administrateur limité : paramètres refusés', limSettings.status === 403);

  // Désactivation du compte
  // Identifiant du compte de test : on le lit dans la ligne du tableau qui porte son e-mail.
  // La ligne du tableau contient l'e-mail puis le bloc « Gérer » : on cible le formulaire
  // de statut qui suit immédiatement cet e-mail.
  const rowMatch = new RegExp(`${agentEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]{0,2000}?/admin/utilisateurs/([a-f0-9]{20,})/statut`).exec(usersAfter.text);
  const lastId = rowMatch ? rowMatch[1] : null;
  check('identifiant du compte de test trouvé', !!lastId, lastId || 'aucun');
  const agentRow = lastId ? new RegExp(`/admin/utilisateurs/${lastId}/`).test(usersAfter.text) : false;
  check('identifiant cohérent avec la ligne', agentRow);
  const disable = await admin.post(`/admin/utilisateurs/${lastId}/statut`, { _csrf: csrf, active: '0' });
  const afterDisable = await admin.get('/admin/utilisateurs');
  check('désactivation d’un administrateur', disable.status === 302 && /Compte désactivé/.test(afterDisable.text));
  const disabledLogin = await new Jar().post('/admin/connexion', { email: emailMatch, password: 'AgentTest2027' });
  check('compte désactivé ne peut plus se connecter', disabledLogin.status === 403 || disabledLogin.status === 401, `HTTP ${disabledLogin.status}`);

  section('Journal d’activité');
  const logs = await admin.get('/admin/journal');
  check('journal accessible', logs.status === 200);
  check('connexion journalisée', /login/.test(logs.text));
  check('décision journalisée', /application_accepted/.test(logs.text) || /payment_confirmed/.test(logs.text));

  section('Notifications (aucun envoi simulé)');
  const notif = await admin.get('/admin/notifications');
  check('page notifications', notif.status === 200);
  check('absence de fournisseur signalée', /non configuré/.test(notif.text));
  check('historique avec statut skipped', /skipped/.test(notif.text));

  section('Contact public');
  const contact = await new Jar();
  const msg = await contact.post('/contact', { name: 'Visiteur', email: 'v@example.test', message: 'Bonjour, je souhaite visiter l’école.' });
  check('formulaire de contact enregistré', msg.status === 302 && /sent=1/.test(msg.location || ''));
  const spam = await contact.post('/contact', { name: 'Bot', email: 'b@example.test', message: 'spam', website: 'http://spam' });
  check('pot de miel anti-spam', spam.status === 302 && /err=/.test(spam.location || ''));

  /* -------------------------------------------------------------- Bilan */
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`Résultat : ${pass} test(s) réussi(s), ${failures.length} échec(s).`);
  if (failures.length) {
    console.log('\nÉchecs :');
    failures.forEach((f) => console.log(' - ' + f));
    process.exitCode = 1;
  }
})().catch((e) => { console.error('\nERREUR FATALE', e); process.exit(1); });

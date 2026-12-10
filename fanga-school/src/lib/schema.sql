-- =====================================================================
-- FANGA SCHOOL — Schéma de base de données
-- Conçu pour SQLite (dev/démo) et transposable PostgreSQL (prod).
-- Toutes les dates sont stockées en ISO-8601 (TEXT), tous les ids en TEXT.
-- =====================================================================

CREATE TABLE IF NOT EXISTS roles (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,          -- 'super_admin' | 'admin'
  name          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS permissions (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,          -- ex: 'applications.view'
  label         TEXT NOT NULL,
  group_label   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id       TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
  id                    TEXT PRIMARY KEY,
  full_name             TEXT NOT NULL,
  email                 TEXT NOT NULL UNIQUE,
  password_hash         TEXT NOT NULL,
  role_id               TEXT NOT NULL REFERENCES roles(id),
  is_active             INTEGER NOT NULL DEFAULT 1,
  must_change_password  INTEGER NOT NULL DEFAULT 0,
  failed_attempts       INTEGER NOT NULL DEFAULT 0,
  locked_until          TEXT,
  last_login_at         TEXT,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_permissions (   -- dérogations individuelles
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, permission_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token    TEXT NOT NULL,
  ip            TEXT,
  user_agent    TEXT,
  created_at    TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL,
  expires_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS academic_years (
  id         TEXT PRIMARY KEY,
  label      TEXT NOT NULL UNIQUE,             -- '2026-2027'
  is_current INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS school_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS levels (              -- niveaux / classes souhaitées
  id            TEXT PRIMARY KEY,
  label         TEXT NOT NULL,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS filieres (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  short_desc    TEXT,
  description   TEXT,
  cover_image   TEXT,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS galleries (
  id          TEXT PRIMARY KEY,
  filiere_id  TEXT REFERENCES filieres(id) ON DELETE CASCADE,
  title       TEXT,
  image_path  TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'photo',   -- 'photo' | 'achievement'
  description TEXT,                            -- description de la réalisation
  published_at TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);

-- Documents exigés à l'inscription (configurable par l'administration)
CREATE TABLE IF NOT EXISTS required_documents (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  label       TEXT NOT NULL,
  help_text   TEXT,
  is_required INTEGER NOT NULL DEFAULT 1,
  is_active   INTEGER NOT NULL DEFAULT 1,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classes (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id),
  level_id         TEXT REFERENCES levels(id),
  capacity         INTEGER NOT NULL DEFAULT 30,
  is_archived      INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  UNIQUE(academic_year_id, name)
);

CREATE TABLE IF NOT EXISTS parents (
  id            TEXT PRIMARY KEY,
  full_name     TEXT NOT NULL,
  relationship  TEXT,
  phone         TEXT NOT NULL,
  phone_alt     TEXT,
  email         TEXT NOT NULL,
  address       TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_parents_phone ON parents(phone);
CREATE INDEX IF NOT EXISTS idx_parents_email ON parents(email);

CREATE TABLE IF NOT EXISTS applications (
  id                  TEXT PRIMARY KEY,
  reference           TEXT NOT NULL UNIQUE,   -- FS-2026-00001
  academic_year_id    TEXT REFERENCES academic_years(id),
  status              TEXT NOT NULL,          -- voir src/lib/constants.js
  payment_status      TEXT NOT NULL DEFAULT 'pending', -- pending|confirmed|rejected
  -- élève
  student_last_name   TEXT NOT NULL,
  student_first_names TEXT NOT NULL,
  student_dob         TEXT,
  student_gender      TEXT,
  student_birth_place TEXT,
  student_address     TEXT,
  previous_school     TEXT,
  level_id            TEXT REFERENCES levels(id),
  -- parent
  parent_id           TEXT REFERENCES parents(id),
  -- paiement
  payment_method      TEXT,                   -- orange_money | moov_money
  payment_amount      INTEGER,
  payment_reference   TEXT,
  payment_proof_path  TEXT,                   -- preuve privée
  payment_note        TEXT,
  payment_reviewed_by TEXT REFERENCES users(id),
  payment_reviewed_at TEXT,
  -- décision
  decision_note       TEXT,
  rejection_reason    TEXT,
  decided_by          TEXT REFERENCES users(id),
  decided_at          TEXT,
  class_id            TEXT REFERENCES classes(id),
  submitted_at        TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_app_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_app_year ON applications(academic_year_id);

CREATE TABLE IF NOT EXISTS application_documents (
  id                   TEXT PRIMARY KEY,
  application_id       TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  required_document_id TEXT REFERENCES required_documents(id),
  label_snapshot       TEXT NOT NULL,
  file_path            TEXT NOT NULL,          -- stockage PRIVÉ
  original_name        TEXT NOT NULL,
  mime_type            TEXT NOT NULL,
  size_bytes           INTEGER NOT NULL,
  uploaded_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appdoc_app ON application_documents(application_id);

CREATE TABLE IF NOT EXISTS application_requests (   -- corrections / pièces demandées
  id             TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  requested_by   TEXT REFERENCES users(id),
  message        TEXT NOT NULL,
  is_resolved    INTEGER NOT NULL DEFAULT 0,
  resolved_at    TEXT,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (                -- historique des preuves
  id             TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  method         TEXT NOT NULL,
  amount         INTEGER NOT NULL,
  proof_path     TEXT,
  status         TEXT NOT NULL DEFAULT 'pending',  -- pending|confirmed|rejected
  note           TEXT,
  reviewed_by    TEXT REFERENCES users(id),
  reviewed_at    TEXT,
  created_at     TEXT NOT NULL
);

-- Inscription effective d'un élève admis dans une classe (1 classe / année)
CREATE TABLE IF NOT EXISTS enrollments (
  id               TEXT PRIMARY KEY,
  student_id       TEXT NOT NULL,              -- = applications.id (dossier admis)
  application_id   TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  class_id         TEXT NOT NULL REFERENCES classes(id),
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id),
  enrolled_at      TEXT NOT NULL,
  UNIQUE(application_id, academic_year_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id             TEXT PRIMARY KEY,
  application_id TEXT REFERENCES applications(id) ON DELETE CASCADE,
  channel        TEXT NOT NULL,               -- email | sms
  recipient      TEXT,
  event          TEXT NOT NULL,
  subject        TEXT,
  body           TEXT NOT NULL,
  status         TEXT NOT NULL,               -- queued|sent|failed|skipped
  error          TEXT,
  sent_at        TEXT,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notification_templates (
  id         TEXT PRIMARY KEY,
  event      TEXT NOT NULL,
  channel    TEXT NOT NULL,
  subject    TEXT,
  body       TEXT NOT NULL,
  is_active  INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  UNIQUE(event, channel)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id         TEXT PRIMARY KEY,
  user_id    TEXT REFERENCES users(id),
  user_name  TEXT,
  action     TEXT NOT NULL,
  target     TEXT,
  details    TEXT,
  ip         TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT,
  message    TEXT NOT NULL,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS content_pages (        -- textes éditables du site
  key        TEXT PRIMARY KEY,
  value      TEXT
);

CREATE TABLE IF NOT EXISTS application_events (   -- suivi + historique dossier
  id             TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  actor_id       TEXT REFERENCES users(id),
  actor_name     TEXT,
  event          TEXT NOT NULL,
  message        TEXT,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key           TEXT PRIMARY KEY,
  count         INTEGER NOT NULL DEFAULT 0,
  window_start  TEXT NOT NULL
);

-- =====================================================================
-- Vue : un élève ne peut avoir qu'une seule inscription active par année.
-- Contrainte déjà portée par UNIQUE(application_id, academic_year_id) sur
-- enrollments ci-dessus.
-- =====================================================================

/**
 * SQLite schema, as ordered migrations. Never edit a released migration: add a new one.
 * Complex nested values are stored as JSON text columns (suffix `_json`).
 */
/** The ready AI served by the Study Quest server (see BUILTIN_AI_ID). */
export const BUILTIN_AI_INSERT = `INSERT OR IGNORE INTO ai_provider (id, kind, name, model, base_url, params_json, priority, enabled, monthly_budget_usd, created_at)
VALUES ('aip_studyquest', 'studyquest', 'IA do Study Quest', 'openai/gpt-oss-120b', NULL, '{}', -1, 1, NULL, '2026-12-09T00:00:00.000Z');`;

export const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: 'initial',
    sql: `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE profile (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  settings_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE subject (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  program_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE material (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subject(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  page_count INTEGER NOT NULL,
  status TEXT NOT NULL,
  warnings_json TEXT NOT NULL DEFAULT '[]',
  imported_at TEXT NOT NULL
);
CREATE INDEX idx_material_subject ON material(subject_id);
CREATE UNIQUE INDEX idx_material_sha ON material(subject_id, sha256);

CREATE TABLE material_page (
  material_id TEXT NOT NULL REFERENCES material(id) ON DELETE CASCADE,
  page INTEGER NOT NULL,
  text TEXT NOT NULL,
  confidence REAL NOT NULL,
  PRIMARY KEY (material_id, page)
);

CREATE TABLE track (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES subject(id) ON DELETE CASCADE,
  material_id TEXT REFERENCES material(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  origin TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_track_subject ON track(subject_id);

CREATE TABLE unit (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES track(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  difficulty INTEGER NOT NULL,
  importance INTEGER NOT NULL,
  est_minutes INTEGER NOT NULL,
  prerequisite_ids_json TEXT NOT NULL DEFAULT '[]',
  source_refs_json TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX idx_unit_track ON unit(track_id, ord);

CREATE TABLE concept (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES track(id) ON DELETE CASCADE,
  unit_id TEXT NOT NULL REFERENCES unit(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  definition TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  source_refs_json TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX idx_concept_unit ON concept(unit_id);

CREATE TABLE lesson (
  id TEXT PRIMARY KEY,
  unit_id TEXT NOT NULL REFERENCES unit(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  sections_json TEXT NOT NULL DEFAULT '[]',
  concept_ids_json TEXT NOT NULL DEFAULT '[]',
  est_minutes INTEGER NOT NULL,
  status TEXT NOT NULL,
  origin TEXT NOT NULL
);
CREATE INDEX idx_lesson_unit ON lesson(unit_id, ord);

CREATE TABLE question (
  id TEXT PRIMARY KEY,
  lesson_id TEXT REFERENCES lesson(id) ON DELETE SET NULL,
  unit_id TEXT NOT NULL REFERENCES unit(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  difficulty INTEGER NOT NULL,
  concept_ids_json TEXT NOT NULL DEFAULT '[]',
  variant_group TEXT,
  origin TEXT NOT NULL,
  validated INTEGER NOT NULL DEFAULT 0,
  data_json TEXT NOT NULL
);
CREATE INDEX idx_question_lesson ON question(lesson_id);
CREATE INDEX idx_question_unit ON question(unit_id);

CREATE TABLE attempt (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES question(id) ON DELETE CASCADE,
  session_id TEXT,
  context TEXT NOT NULL,
  answer_json TEXT NOT NULL,
  correct INTEGER NOT NULL,
  score REAL NOT NULL,
  time_ms INTEGER NOT NULL,
  hints_used INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_attempt_question ON attempt(question_id, created_at);
CREATE INDEX idx_attempt_created ON attempt(created_at);

CREATE TABLE concept_state (
  concept_id TEXT PRIMARY KEY REFERENCES concept(id) ON DELETE CASCADE,
  mastery REAL NOT NULL,
  stability REAL NOT NULL,
  due_at TEXT,
  last_review_at TEXT,
  reps INTEGER NOT NULL,
  lapses INTEGER NOT NULL,
  distinct_correct INTEGER NOT NULL
);
CREATE INDEX idx_concept_due ON concept_state(due_at);

CREATE TABLE lesson_progress (
  lesson_id TEXT PRIMARY KEY REFERENCES lesson(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  best_score REAL NOT NULL,
  attempts INTEGER NOT NULL,
  completed_at TEXT
);

CREATE TABLE xp_event (
  id TEXT PRIMARY KEY,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_xp_created ON xp_event(created_at);

CREATE TABLE achievement (
  key TEXT PRIMARY KEY,
  unlocked_at TEXT NOT NULL
);

CREATE TABLE study_session (
  id TEXT PRIMARY KEY,
  track_id TEXT,
  lesson_id TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  active_ms INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_session_started ON study_session(started_at);

CREATE TABLE study_plan (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES track(id) ON DELETE CASCADE,
  exam_id TEXT,
  config_json TEXT NOT NULL,
  plan_json TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_plan_track ON study_plan(track_id);

CREATE TABLE plan_item_done (
  plan_id TEXT NOT NULL REFERENCES study_plan(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  done_at TEXT NOT NULL,
  PRIMARY KEY (plan_id, item_key)
);

CREATE TABLE exam (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subject_id TEXT REFERENCES subject(id) ON DELETE SET NULL,
  date TEXT NOT NULL,
  time TEXT,
  unit_ids_json TEXT NOT NULL DEFAULT '[]',
  material_ids_json TEXT NOT NULL DEFAULT '[]',
  est_questions INTEGER,
  difficulty INTEGER,
  target_pct INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE mock_exam (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  config_json TEXT NOT NULL,
  question_ids_json TEXT NOT NULL,
  answers_json TEXT NOT NULL DEFAULT '{}',
  result_json TEXT,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE ai_provider (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  model TEXT NOT NULL,
  base_url TEXT,
  params_json TEXT NOT NULL DEFAULT '{}',
  priority INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  monthly_budget_usd REAL,
  created_at TEXT NOT NULL
);

CREATE TABLE ai_usage (
  id TEXT PRIMARY KEY,
  provider_id TEXT,
  task TEXT NOT NULL,
  model TEXT NOT NULL,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL,
  error_code TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_ai_usage_created ON ai_usage(created_at);
`,
  },
  {
    version: 2,
    name: 'class_tracks',
    sql: `
CREATE TABLE class_track (
  track_id TEXT PRIMARY KEY REFERENCES track(id) ON DELETE CASCADE,
  remote_id TEXT NOT NULL UNIQUE,
  class_id TEXT NOT NULL,
  class_name TEXT NOT NULL,
  version INTEGER NOT NULL,
  synced_at TEXT NOT NULL
);
CREATE INDEX idx_class_track_class ON class_track(class_id);
`,
  },
  {
    version: 3,
    name: 'builtin_ai',
    // The ready AI comes first for everyone; the student can turn it off or move it down.
    sql: BUILTIN_AI_INSERT,
  },
];

export const SCHEMA_VERSION = MIGRATIONS.at(-1)!.version;

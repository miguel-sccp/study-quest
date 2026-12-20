import type {
  Attempt,
  Concept,
  ConceptState,
  ContentOrigin,
  DateOnly,
  ID,
  Lesson,
  LessonProgress,
  Material,
  MaterialPage,
  Question,
  StudySession,
  Subject,
  Track,
  TrackStatus,
  Unit,
  XpEvent,
} from '../domain/types';
import { newId, nowIso } from '../util/id';
import type { Row, SqlDriver, SqlValue, Statement } from './db';
import { migrate } from './db';
import { BUILTIN_AI_INSERT } from './schema';

/** A full track as created by the structuring step (import or AI generation). */
export interface TrackTree {
  track: Track;
  units: Unit[];
  concepts: Concept[];
  lessons: Lesson[];
  questions: Question[];
}

/** A local track that came from a class (see storage/shared.ts). */
export interface ClassTrackLink {
  trackId: ID;
  remoteId: string;
  classId: string;
  className: string;
  version: number;
  syncedAt: string;
}

export interface Exam {
  id: ID;
  name: string;
  subjectId: ID | null;
  date: DateOnly;
  time: string | null;
  unitIds: ID[];
  materialIds: ID[];
  estQuestions: number | null;
  difficulty: number | null;
  targetPct: number | null;
  notes: string;
  createdAt: string;
}

export interface StoredPlan {
  id: ID;
  trackId: ID;
  examId: ID | null;
  config: unknown;
  plan: unknown;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface AiProviderRecord {
  id: ID;
  kind: string;
  name: string;
  model: string;
  baseUrl: string | null;
  params: Record<string, unknown>;
  priority: number;
  enabled: boolean;
  monthlyBudgetUsd: number | null;
  createdAt: string;
}

export interface MockExamRecord {
  id: ID;
  name: string;
  config: unknown;
  questionIds: ID[];
  answers: Record<string, unknown>;
  result: unknown | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

const j = (v: unknown) => JSON.stringify(v ?? null);
const p = <T>(v: SqlValue | undefined, fallback: T): T => {
  if (typeof v !== 'string') return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
};
const s = (v: SqlValue | undefined) => (v === null || v === undefined ? null : String(v));
const n = (v: SqlValue | undefined) => Number(v ?? 0);

/** Data access for every table. All JSON parsing is defensive (corrupt rows never crash the UI). */
export class Repo {
  constructor(readonly db: SqlDriver) {}

  static async open(db: SqlDriver): Promise<Repo> {
    await migrate(db);
    return new Repo(db);
  }

  // ── Settings / profile ─────────────────────────────────────────────────────
  async getSetting<T>(key: string, fallback: T): Promise<T> {
    const r = await this.db.select("SELECT value FROM meta WHERE key = ?", ['setting:' + key]);
    return r[0] ? p<T>(r[0].value, fallback) : fallback;
  }
  async setSetting(key: string, value: unknown): Promise<void> {
    await this.db.execute(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      ['setting:' + key, j(value)],
    );
  }

  // ── Subjects ───────────────────────────────────────────────────────────────
  async listSubjects(): Promise<Subject[]> {
    const rows = await this.db.select('SELECT * FROM subject ORDER BY created_at');
    return rows.map(toSubject);
  }
  async createSubject(name: string, color: string): Promise<Subject> {
    const subj: Subject = { id: newId('sub_'), name: name.trim(), color, programId: null, createdAt: nowIso() };
    await this.db.execute('INSERT INTO subject (id, name, color, program_id, created_at) VALUES (?,?,?,?,?)', [
      subj.id, subj.name, subj.color, null, subj.createdAt,
    ]);
    return subj;
  }
  async updateSubject(id: ID, patch: Partial<Pick<Subject, 'name' | 'color'>>): Promise<void> {
    const cur = (await this.db.select('SELECT * FROM subject WHERE id = ?', [id]))[0];
    if (!cur) throw new Error('Disciplina não encontrada');
    await this.db.execute('UPDATE subject SET name = ?, color = ? WHERE id = ?', [
      patch.name ?? s(cur.name), patch.color ?? s(cur.color), id,
    ]);
  }
  async deleteSubject(id: ID): Promise<void> {
    await this.db.execute('DELETE FROM subject WHERE id = ?', [id]);
  }

  // ── Materials ──────────────────────────────────────────────────────────────
  async findMaterialBySha(subjectId: ID, sha256: string): Promise<Material | null> {
    const r = await this.db.select('SELECT * FROM material WHERE subject_id = ? AND sha256 = ?', [subjectId, sha256]);
    return r[0] ? toMaterial(r[0]) : null;
  }
  async saveMaterial(m: Material, pages: MaterialPage[]): Promise<void> {
    await this.db.batch([
      {
        sql: `INSERT INTO material (id, subject_id, title, file_name, mime_type, size_bytes, sha256, page_count, status, warnings_json, imported_at)
              VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        params: [m.id, m.subjectId, m.title, m.fileName, m.mimeType, m.sizeBytes, m.sha256, m.pageCount, m.status, j(m.warnings), m.importedAt],
      },
      ...pages.map((pg) => ({
        sql: 'INSERT INTO material_page (material_id, page, text, confidence) VALUES (?,?,?,?)',
        params: [pg.materialId, pg.page, pg.text, pg.confidence],
      })),
    ]);
  }
  async setMaterialStatus(id: ID, status: Material['status']): Promise<void> {
    await this.db.execute('UPDATE material SET status = ? WHERE id = ?', [status, id]);
  }
  async listMaterials(subjectId?: ID): Promise<Material[]> {
    const rows = subjectId
      ? await this.db.select('SELECT * FROM material WHERE subject_id = ? ORDER BY imported_at DESC', [subjectId])
      : await this.db.select('SELECT * FROM material ORDER BY imported_at DESC');
    return rows.map(toMaterial);
  }
  async getMaterial(id: ID): Promise<Material | null> {
    const r = await this.db.select('SELECT * FROM material WHERE id = ?', [id]);
    return r[0] ? toMaterial(r[0]) : null;
  }
  async getMaterialPages(id: ID): Promise<MaterialPage[]> {
    const rows = await this.db.select('SELECT * FROM material_page WHERE material_id = ? ORDER BY page', [id]);
    return rows.map((r) => ({ materialId: String(r.material_id), page: n(r.page), text: String(r.text), confidence: n(r.confidence) }));
  }
  async deleteMaterial(id: ID): Promise<void> {
    await this.db.execute('DELETE FROM material WHERE id = ?', [id]);
  }

  // ── Tracks ─────────────────────────────────────────────────────────────────
  async saveTrackTree(t: TrackTree): Promise<void> {
    await this.db.batch(trackTreeStatements(t));
  }
  /** Replaces the units/lessons/questions of an existing track (structure review edits). */
  async replaceTrackTree(t: TrackTree): Promise<void> {
    await this.db.batch([{ sql: 'DELETE FROM track WHERE id = ?', params: [t.track.id] }, ...trackTreeStatements(t)]);
  }
  /**
   * Updates a track in place: rows that still exist are updated (keeping the student's progress,
   * attempts and review schedule), rows that disappeared are removed, new rows are added.
   */
  async syncTrackTree(t: TrackTree): Promise<void> {
    const tr = t.track;
    const list = (xs: { id: string }[]) => JSON.stringify(xs.map((x) => x.id));
    const keep = (table: string, where: string, xs: { id: string }[]): Statement => ({
      sql: `DELETE FROM ${table} WHERE ${where} AND id NOT IN (SELECT value FROM json_each(?))`,
      params: [tr.id, list(xs)],
    });
    await this.db.batch([
      { sql: 'PRAGMA defer_foreign_keys = ON' },
      {
        sql: `INSERT INTO track (id, subject_id, material_id, title, description, status, origin, created_at) VALUES (?,?,?,?,?,?,?,?)
              ON CONFLICT(id) DO UPDATE SET title = excluded.title, description = excluded.description, origin = excluded.origin`,
        params: [tr.id, tr.subjectId, tr.materialId, tr.title, tr.description, tr.status, tr.origin, tr.createdAt],
      },
      ...t.units.map((u) => unitStmt(u, true)),
      ...t.concepts.map((c) => conceptUpsertStmt(c)),
      ...t.lessons.map((l) => lessonStmt(l, true)),
      ...t.questions.map((q) => questionStmt(q, true)),
      keep('question', 'unit_id IN (SELECT id FROM unit WHERE track_id = ?)', t.questions),
      keep('lesson', 'unit_id IN (SELECT id FROM unit WHERE track_id = ?)', t.lessons),
      keep('concept', 'track_id = ?', t.concepts),
      keep('unit', 'track_id = ?', t.units),
    ]);
  }

  // ── Class tracks (downloaded from a class) ────────────────────────────────
  async listClassTracks(): Promise<ClassTrackLink[]> {
    const rows = await this.db.select('SELECT * FROM class_track ORDER BY class_name, synced_at');
    return rows.map((r) => ({
      trackId: String(r.track_id), remoteId: String(r.remote_id), classId: String(r.class_id), className: String(r.class_name),
      version: n(r.version), syncedAt: String(r.synced_at),
    }));
  }
  async saveClassTrack(tree: TrackTree, link: ClassTrackLink): Promise<void> {
    await this.syncTrackTree(tree);
    await this.db.execute(
      `INSERT INTO class_track (track_id, remote_id, class_id, class_name, version, synced_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(track_id) DO UPDATE SET class_name = excluded.class_name, version = excluded.version, synced_at = excluded.synced_at`,
      [link.trackId, link.remoteId, link.classId, link.className, link.version, link.syncedAt],
    );
  }

  async listTracks(subjectId?: ID): Promise<Track[]> {
    const rows = subjectId
      ? await this.db.select('SELECT * FROM track WHERE subject_id = ? ORDER BY created_at', [subjectId])
      : await this.db.select('SELECT * FROM track ORDER BY created_at');
    return rows.map(toTrack);
  }
  async getTrack(id: ID): Promise<Track | null> {
    const r = await this.db.select('SELECT * FROM track WHERE id = ?', [id]);
    return r[0] ? toTrack(r[0]) : null;
  }
  async getTrackTree(id: ID): Promise<TrackTree | null> {
    const track = await this.getTrack(id);
    if (!track) return null;
    const units = (await this.db.select('SELECT * FROM unit WHERE track_id = ? ORDER BY ord', [id])).map(toUnit);
    const concepts = (await this.db.select('SELECT * FROM concept WHERE track_id = ?', [id])).map(toConcept);
    const lessons = (
      await this.db.select('SELECT l.* FROM lesson l JOIN unit u ON u.id = l.unit_id WHERE u.track_id = ? ORDER BY u.ord, l.ord', [id])
    ).map(toLesson);
    const questions = (
      await this.db.select('SELECT q.* FROM question q JOIN unit u ON u.id = q.unit_id WHERE u.track_id = ?', [id])
    ).map(toQuestion);
    return { track, units, concepts, lessons, questions };
  }
  async setTrackStatus(id: ID, status: TrackStatus): Promise<void> {
    await this.db.execute('UPDATE track SET status = ? WHERE id = ?', [status, id]);
  }
  async renameTrack(id: ID, title: string): Promise<void> {
    await this.db.execute('UPDATE track SET title = ? WHERE id = ?', [title, id]);
  }
  async deleteTrack(id: ID): Promise<void> {
    await this.db.execute('DELETE FROM track WHERE id = ?', [id]);
  }

  async getLesson(id: ID): Promise<Lesson | null> {
    const r = await this.db.select('SELECT * FROM lesson WHERE id = ?', [id]);
    return r[0] ? toLesson(r[0]) : null;
  }
  async getUnit(id: ID): Promise<Unit | null> {
    const r = await this.db.select('SELECT * FROM unit WHERE id = ?', [id]);
    return r[0] ? toUnit(r[0]) : null;
  }
  async updateLessonContent(lesson: Lesson): Promise<void> {
    await this.db.execute(
      'UPDATE lesson SET title = ?, sections_json = ?, concept_ids_json = ?, est_minutes = ?, status = ?, origin = ? WHERE id = ?',
      [lesson.title, j(lesson.sections), j(lesson.conceptIds), lesson.estMinutes, lesson.status, lesson.origin, lesson.id],
    );
  }
  /** Atomically stores generated content for one unit (lessons, concepts and questions). */
  async saveGeneratedUnitContent(unitId: ID, data: { lessons: Lesson[]; concepts: Concept[]; questions: Question[]; unitPatch?: Partial<Unit> }): Promise<void> {
    const unit = await this.getUnit(unitId);
    if (!unit) throw new Error('Unidade não encontrada');
    const stmts: Statement[] = [];
    for (const c of data.concepts) stmts.push(conceptStmt(c, true));
    for (const l of data.lessons) stmts.push(lessonStmt(l, true));
    for (const q of data.questions) stmts.push(questionStmt(q, true));
    if (data.unitPatch) {
      const u = { ...unit, ...data.unitPatch };
      stmts.push({
        sql: 'UPDATE unit SET title = ?, summary = ?, difficulty = ?, importance = ?, est_minutes = ? WHERE id = ?',
        params: [u.title, u.summary, u.difficulty, u.importance, u.estMinutes, unitId],
      });
    }
    await this.db.batch(stmts);
  }
  async getQuestionsForLesson(lessonId: ID): Promise<Question[]> {
    return (await this.db.select('SELECT * FROM question WHERE lesson_id = ?', [lessonId])).map(toQuestion);
  }
  async getQuestionsForUnits(unitIds: ID[]): Promise<Question[]> {
    if (!unitIds.length) return [];
    const ph = unitIds.map(() => '?').join(',');
    return (await this.db.select(`SELECT * FROM question WHERE unit_id IN (${ph})`, unitIds)).map(toQuestion);
  }
  async getQuestion(id: ID): Promise<Question | null> {
    const r = await this.db.select('SELECT * FROM question WHERE id = ?', [id]);
    return r[0] ? toQuestion(r[0]) : null;
  }
  async getQuestions(ids: ID[]): Promise<Question[]> {
    if (!ids.length) return [];
    const ph = ids.map(() => '?').join(',');
    const rows = (await this.db.select(`SELECT * FROM question WHERE id IN (${ph})`, ids)).map(toQuestion);
    const byId = new Map(rows.map((q) => [q.id, q]));
    return ids.map((id) => byId.get(id)).filter((q): q is Question => !!q);
  }
  async upsertQuestion(q: Question): Promise<void> {
    await this.db.batch([questionStmt(q, true)]);
  }
  async deleteQuestion(id: ID): Promise<void> {
    await this.db.execute('DELETE FROM question WHERE id = ?', [id]);
  }

  // ── Learner state ──────────────────────────────────────────────────────────
  async getConceptStates(conceptIds?: ID[]): Promise<Map<ID, ConceptState>> {
    let rows: Row[];
    if (conceptIds) {
      if (!conceptIds.length) return new Map();
      const ph = conceptIds.map(() => '?').join(',');
      rows = await this.db.select(`SELECT * FROM concept_state WHERE concept_id IN (${ph})`, conceptIds);
    } else rows = await this.db.select('SELECT * FROM concept_state');
    return new Map(rows.map((r) => [String(r.concept_id), toConceptState(r)]));
  }
  async getTrackConceptStates(trackId: ID): Promise<Map<ID, ConceptState>> {
    const rows = await this.db.select(
      'SELECT cs.* FROM concept_state cs JOIN concept c ON c.id = cs.concept_id WHERE c.track_id = ?',
      [trackId],
    );
    return new Map(rows.map((r) => [String(r.concept_id), toConceptState(r)]));
  }
  async getLessonProgress(trackId: ID): Promise<Map<ID, LessonProgress>> {
    const rows = await this.db.select(
      `SELECT lp.* FROM lesson_progress lp JOIN lesson l ON l.id = lp.lesson_id JOIN unit u ON u.id = l.unit_id WHERE u.track_id = ?`,
      [trackId],
    );
    return new Map(rows.map((r) => [String(r.lesson_id), toLessonProgress(r)]));
  }
  async getOneLessonProgress(lessonId: ID): Promise<LessonProgress | null> {
    const r = await this.db.select('SELECT * FROM lesson_progress WHERE lesson_id = ?', [lessonId]);
    return r[0] ? toLessonProgress(r[0]) : null;
  }
  async getAttemptsForQuestions(questionIds: ID[]): Promise<Attempt[]> {
    if (!questionIds.length) return [];
    const ph = questionIds.map(() => '?').join(',');
    return (await this.db.select(`SELECT * FROM attempt WHERE question_id IN (${ph}) ORDER BY created_at`, questionIds)).map(toAttempt);
  }
  async recentAttempts(limit = 200): Promise<Attempt[]> {
    return (await this.db.select('SELECT * FROM attempt ORDER BY created_at DESC LIMIT ?', [limit])).map(toAttempt);
  }

  /** Writes everything produced by answering one question in a single transaction. */
  async saveAnswerOutcome(o: { attempt: Attempt; conceptStates: ConceptState[]; xp: XpEvent[] }): Promise<void> {
    const a = o.attempt;
    await this.db.batch([
      {
        sql: `INSERT INTO attempt (id, question_id, session_id, context, answer_json, correct, score, time_ms, hints_used, created_at)
              VALUES (?,?,?,?,?,?,?,?,?,?)`,
        params: [a.id, a.questionId, a.sessionId, a.context, j(a.answer), a.correct ? 1 : 0, a.score, a.timeMs, a.hintsUsed, a.createdAt],
      },
      ...o.conceptStates.map(conceptStateStmt),
      ...o.xp.map(xpStmt),
    ]);
  }
  async saveLessonProgress(lp: LessonProgress, xp: XpEvent[] = []): Promise<void> {
    await this.db.batch([
      {
        sql: `INSERT INTO lesson_progress (lesson_id, status, best_score, attempts, completed_at) VALUES (?,?,?,?,?)
              ON CONFLICT(lesson_id) DO UPDATE SET status = excluded.status, best_score = excluded.best_score,
              attempts = excluded.attempts, completed_at = excluded.completed_at`,
        params: [lp.lessonId, lp.status, lp.bestScore, lp.attempts, lp.completedAt],
      },
      ...xp.map(xpStmt),
    ]);
  }
  async addXp(events: XpEvent[]): Promise<void> {
    if (events.length) await this.db.batch(events.map(xpStmt));
  }
  async totalXp(): Promise<number> {
    const r = await this.db.select('SELECT COALESCE(SUM(amount), 0) AS t FROM xp_event');
    return n(r[0]?.t);
  }
  async xpSince(iso: string): Promise<XpEvent[]> {
    return (await this.db.select('SELECT * FROM xp_event WHERE created_at >= ? ORDER BY created_at', [iso])).map((r) => ({
      id: String(r.id), amount: n(r.amount), reason: String(r.reason) as XpEvent['reason'], refId: s(r.ref_id), createdAt: String(r.created_at),
    }));
  }
  async hasXpEvent(reason: string, refId: string): Promise<boolean> {
    const r = await this.db.select('SELECT 1 FROM xp_event WHERE reason = ? AND ref_id = ? LIMIT 1', [reason, refId]);
    return r.length > 0;
  }

  // ── Achievements ───────────────────────────────────────────────────────────
  async listAchievements(): Promise<{ key: string; unlockedAt: string }[]> {
    return (await this.db.select('SELECT * FROM achievement ORDER BY unlocked_at')).map((r) => ({ key: String(r.key), unlockedAt: String(r.unlocked_at) }));
  }
  async unlockAchievement(key: string): Promise<boolean> {
    const r = await this.db.execute('INSERT OR IGNORE INTO achievement (key, unlocked_at) VALUES (?, ?)', [key, nowIso()]);
    return r.changes > 0;
  }

  // ── Sessions (time actually studied) ───────────────────────────────────────
  async startSession(trackId: ID | null, lessonId: ID | null): Promise<StudySession> {
    const sess: StudySession = { id: newId('ses_'), trackId, lessonId, startedAt: nowIso(), endedAt: null, activeMs: 0 };
    await this.db.execute('INSERT INTO study_session (id, track_id, lesson_id, started_at, ended_at, active_ms) VALUES (?,?,?,?,?,?)', [
      sess.id, trackId, lessonId, sess.startedAt, null, 0,
    ]);
    return sess;
  }
  async updateSession(id: ID, activeMs: number, ended: boolean): Promise<void> {
    await this.db.execute('UPDATE study_session SET active_ms = ?, ended_at = ? WHERE id = ?', [
      Math.round(activeMs), ended ? nowIso() : null, id,
    ]);
  }
  /** Active minutes per local day, from `fromIso`. Keys are `YYYY-MM-DD`. */
  async sessionsSince(fromIso: string): Promise<StudySession[]> {
    return (await this.db.select('SELECT * FROM study_session WHERE started_at >= ? ORDER BY started_at', [fromIso])).map((r) => ({
      id: String(r.id), trackId: s(r.track_id), lessonId: s(r.lesson_id), startedAt: String(r.started_at), endedAt: s(r.ended_at), activeMs: n(r.active_ms),
    }));
  }

  // ── Study plans ────────────────────────────────────────────────────────────
  async saveStudyPlan(sp: StoredPlan): Promise<void> {
    await this.db.batch([
      { sql: "UPDATE study_plan SET status = 'archived' WHERE track_id = ? AND id != ?", params: [sp.trackId, sp.id] },
      {
        sql: `INSERT INTO study_plan (id, track_id, exam_id, config_json, plan_json, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)
              ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, plan_json = excluded.plan_json,
              exam_id = excluded.exam_id, status = excluded.status, updated_at = excluded.updated_at`,
        params: [sp.id, sp.trackId, sp.examId, j(sp.config), j(sp.plan), sp.status, sp.createdAt, sp.updatedAt],
      },
    ]);
  }
  async getActivePlan(trackId: ID): Promise<StoredPlan | null> {
    const r = await this.db.select("SELECT * FROM study_plan WHERE track_id = ? AND status = 'active' ORDER BY updated_at DESC LIMIT 1", [trackId]);
    return r[0] ? toPlan(r[0]) : null;
  }
  async listActivePlans(): Promise<StoredPlan[]> {
    return (await this.db.select("SELECT * FROM study_plan WHERE status = 'active' ORDER BY updated_at DESC")).map(toPlan);
  }
  async markPlanItemDone(planId: ID, key: string): Promise<void> {
    await this.db.execute('INSERT OR IGNORE INTO plan_item_done (plan_id, item_key, done_at) VALUES (?,?,?)', [planId, key, nowIso()]);
  }
  async planItemsDone(planId: ID): Promise<Map<string, string>> {
    const rows = await this.db.select('SELECT item_key, done_at FROM plan_item_done WHERE plan_id = ?', [planId]);
    return new Map(rows.map((r) => [String(r.item_key), String(r.done_at)]));
  }

  // ── Exams (provas) ─────────────────────────────────────────────────────────
  async listExams(): Promise<Exam[]> {
    return (await this.db.select('SELECT * FROM exam ORDER BY date')).map(toExam);
  }
  async saveExam(e: Exam): Promise<void> {
    await this.db.execute(
      `INSERT INTO exam (id, name, subject_id, date, time, unit_ids_json, material_ids_json, est_questions, difficulty, target_pct, notes, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, subject_id = excluded.subject_id, date = excluded.date, time = excluded.time,
       unit_ids_json = excluded.unit_ids_json, material_ids_json = excluded.material_ids_json, est_questions = excluded.est_questions,
       difficulty = excluded.difficulty, target_pct = excluded.target_pct, notes = excluded.notes`,
      [e.id, e.name, e.subjectId, e.date, e.time, j(e.unitIds), j(e.materialIds), e.estQuestions, e.difficulty, e.targetPct, e.notes, e.createdAt],
    );
  }
  async deleteExam(id: ID): Promise<void> {
    await this.db.execute('DELETE FROM exam WHERE id = ?', [id]);
  }

  // ── Mock exams (simulados) ─────────────────────────────────────────────────
  async saveMockExam(m: MockExamRecord): Promise<void> {
    await this.db.execute(
      `INSERT INTO mock_exam (id, name, config_json, question_ids_json, answers_json, result_json, started_at, finished_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET answers_json = excluded.answers_json, result_json = excluded.result_json,
       started_at = excluded.started_at, finished_at = excluded.finished_at`,
      [m.id, m.name, j(m.config), j(m.questionIds), j(m.answers), m.result === null ? null : j(m.result), m.startedAt, m.finishedAt, m.createdAt],
    );
  }
  async listMockExams(): Promise<MockExamRecord[]> {
    return (await this.db.select('SELECT * FROM mock_exam ORDER BY created_at DESC')).map(toMock);
  }
  async getMockExam(id: ID): Promise<MockExamRecord | null> {
    const r = await this.db.select('SELECT * FROM mock_exam WHERE id = ?', [id]);
    return r[0] ? toMock(r[0]) : null;
  }

  // ── AI providers (keys are NEVER stored here; they live in the OS keychain) ──
  async listAiProviders(): Promise<AiProviderRecord[]> {
    return (await this.db.select('SELECT * FROM ai_provider ORDER BY priority, created_at')).map((r) => ({
      id: String(r.id), kind: String(r.kind), name: String(r.name), model: String(r.model), baseUrl: s(r.base_url),
      params: p(r.params_json, {}), priority: n(r.priority), enabled: !!n(r.enabled),
      monthlyBudgetUsd: r.monthly_budget_usd === null ? null : n(r.monthly_budget_usd), createdAt: String(r.created_at),
    }));
  }
  async saveAiProvider(a: AiProviderRecord): Promise<void> {
    await this.db.execute(
      `INSERT INTO ai_provider (id, kind, name, model, base_url, params_json, priority, enabled, monthly_budget_usd, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, name = excluded.name, model = excluded.model, base_url = excluded.base_url,
       params_json = excluded.params_json, priority = excluded.priority, enabled = excluded.enabled, monthly_budget_usd = excluded.monthly_budget_usd`,
      [a.id, a.kind, a.name, a.model, a.baseUrl, j(a.params), a.priority, a.enabled ? 1 : 0, a.monthlyBudgetUsd, a.createdAt],
    );
  }
  async deleteAiProvider(id: ID): Promise<void> {
    await this.db.execute('DELETE FROM ai_provider WHERE id = ?', [id]);
  }
  async logAiUsage(u: { providerId: ID | null; task: string; model: string; tokensIn: number; tokensOut: number; costUsd: number; ok: boolean; errorCode: string | null }): Promise<void> {
    await this.db.execute(
      'INSERT INTO ai_usage (id, provider_id, task, model, tokens_in, tokens_out, cost_usd, ok, error_code, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [newId('aiu_'), u.providerId, u.task, u.model, u.tokensIn, u.tokensOut, u.costUsd, u.ok ? 1 : 0, u.errorCode, nowIso()],
    );
  }
  async aiSpendSince(iso: string, providerId?: ID): Promise<{ costUsd: number; calls: number; tokensIn: number; tokensOut: number }> {
    const r = providerId
      ? await this.db.select('SELECT COALESCE(SUM(cost_usd),0) c, COUNT(*) k, COALESCE(SUM(tokens_in),0) ti, COALESCE(SUM(tokens_out),0) tt FROM ai_usage WHERE created_at >= ? AND provider_id = ?', [iso, providerId])
      : await this.db.select('SELECT COALESCE(SUM(cost_usd),0) c, COUNT(*) k, COALESCE(SUM(tokens_in),0) ti, COALESCE(SUM(tokens_out),0) tt FROM ai_usage WHERE created_at >= ?', [iso]);
    return { costUsd: n(r[0]?.c), calls: n(r[0]?.k), tokensIn: n(r[0]?.ti), tokensOut: n(r[0]?.tt) };
  }

  // ── Backup ─────────────────────────────────────────────────────────────────
  static readonly BACKUP_TABLES = [
    'meta', 'profile', 'subject', 'material', 'material_page', 'track', 'unit', 'concept', 'lesson', 'question', 'attempt',
    'concept_state', 'lesson_progress', 'xp_event', 'achievement', 'study_session', 'study_plan', 'plan_item_done', 'exam',
    'mock_exam', 'ai_provider', 'ai_usage', 'class_track',
  ] as const;

  /** Portable JSON backup of every table (no API keys: they are not in the database). */
  async exportBackup(): Promise<{ format: 'study-quest-backup'; version: number; createdAt: string; tables: Record<string, Row[]> }> {
    const tables: Record<string, Row[]> = {};
    for (const t of Repo.BACKUP_TABLES) tables[t] = await this.db.select(`SELECT * FROM ${t}`);
    const v = await this.db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'");
    return { format: 'study-quest-backup', version: Number(v[0]?.value ?? 0), createdAt: nowIso(), tables };
  }

  /**
   * Tabelas que vão para a conta (sincronização entre aparelhos). Ficam de fora: o texto das
   * páginas dos PDFs (grande e só serve para gerar conteúdo) e as IAs configuradas neste aparelho.
   */
  static readonly SYNC_TABLES = Repo.BACKUP_TABLES.filter((t) => !['material_page', 'ai_provider', 'ai_usage'].includes(t));

  /** Cópia do progresso para a conta: igual ao backup, só com as SYNC_TABLES. */
  async exportSync(): Promise<{ format: 'study-quest-backup'; version: number; createdAt: string; tables: Record<string, Row[]> }> {
    const b = await this.exportBackup();
    const tables: Record<string, Row[]> = {};
    for (const t of Repo.SYNC_TABLES) tables[t] = b.tables[t] ?? [];
    return { ...b, tables };
  }

  /** Restores a backup, replacing all data, atomically (all or nothing). */
  async importBackup(backup: unknown, opts: { onlyTables?: readonly string[] } = {}): Promise<void> {
    const b = backup as { format?: string; version?: number; tables?: Record<string, Row[]> };
    if (!b || b.format !== 'study-quest-backup' || typeof b.tables !== 'object' || !b.tables) throw new Error('Arquivo de backup inválido.');
    const v = await this.db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'schema_version'");
    if ((b.version ?? 0) > Number(v[0]?.value ?? 0)) throw new Error('Backup criado por uma versão mais nova do Study Quest.');
    const replace: readonly string[] = opts.onlyTables ? Repo.BACKUP_TABLES.filter((t) => opts.onlyTables!.includes(t)) : Repo.BACKUP_TABLES;
    // Páginas dos PDFs que ficam neste aparelho: apagar o material apaga as páginas em cascata,
    // então guardo e devolvo as do material que continua existindo.
    const keepPages = replace.includes('material') && !replace.includes('material_page')
      ? (await this.db.select('SELECT * FROM material_page')).filter((r) =>
          (b.tables!.material ?? []).some((m) => m.id === r.material_id))
      : [];
    const stmts: Statement[] = [{ sql: 'PRAGMA defer_foreign_keys = ON' }];
    for (const t of [...replace].reverse()) if (t !== 'meta') stmts.push({ sql: `DELETE FROM ${t}` });
    for (const t of replace) {
      const rows = b.tables[t];
      if (!Array.isArray(rows)) continue;
      const cols = await this.columnsOf(t);
      for (const row of rows) {
        const keys = Object.keys(row).filter((k) => cols.has(k));
        if (!keys.length) continue;
        if (t === 'meta' && row.key === 'schema_version') continue;
        stmts.push({
          sql: `INSERT OR REPLACE INTO ${t} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
          params: keys.map((k) => row[k] ?? null),
        });
      }
    }
    for (const r of keepPages)
      stmts.push({ sql: 'INSERT OR IGNORE INTO material_page (material_id, page, text, confidence) VALUES (?,?,?,?)', params: [r.material_id ?? null, r.page ?? null, r.text ?? null, r.confidence ?? null] });
    // Backups from before the ready AI existed must not remove it.
    if (replace.includes('ai_provider') && (b.version ?? 0) < 3) stmts.push({ sql: BUILTIN_AI_INSERT });
    await this.db.batch(stmts);
  }

  private async columnsOf(table: string): Promise<Set<string>> {
    const rows = await this.db.select(`PRAGMA table_info(${table})`);
    return new Set(rows.map((r) => String(r.name)));
  }
}

// ── Statement builders ───────────────────────────────────────────────────────

function trackTreeStatements(t: TrackTree): Statement[] {
  const tr = t.track;
  return [
    {
      sql: 'INSERT INTO track (id, subject_id, material_id, title, description, status, origin, created_at) VALUES (?,?,?,?,?,?,?,?)',
      params: [tr.id, tr.subjectId, tr.materialId, tr.title, tr.description, tr.status, tr.origin, tr.createdAt],
    },
    ...t.units.map((u) => unitStmt(u, false)),
    ...t.concepts.map((c) => conceptStmt(c, false)),
    ...t.lessons.map((l) => lessonStmt(l, false)),
    ...t.questions.map((q) => questionStmt(q, false)),
  ];
}

function unitStmt(u: Unit, upsert: boolean): Statement {
  return {
    sql: `INSERT INTO unit (id, track_id, ord, title, summary, difficulty, importance, est_minutes, prerequisite_ids_json, source_refs_json)
          VALUES (?,?,?,?,?,?,?,?,?,?)
          ${upsert ? `ON CONFLICT(id) DO UPDATE SET ord = excluded.ord, title = excluded.title, summary = excluded.summary, difficulty = excluded.difficulty,
          importance = excluded.importance, est_minutes = excluded.est_minutes, prerequisite_ids_json = excluded.prerequisite_ids_json,
          source_refs_json = excluded.source_refs_json` : ''}`,
    params: [u.id, u.trackId, u.ord, u.title, u.summary, u.difficulty, u.importance, Math.round(u.estMinutes), j(u.prerequisiteIds), j(u.sourceRefs)],
  };
}
function conceptUpsertStmt(c: Concept): Statement {
  return {
    sql: `INSERT INTO concept (id, track_id, unit_id, name, definition, kind, source_refs_json) VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(id) DO UPDATE SET unit_id = excluded.unit_id, name = excluded.name, definition = excluded.definition,
          kind = excluded.kind, source_refs_json = excluded.source_refs_json`,
    params: [c.id, c.trackId, c.unitId, c.name, c.definition, c.kind, j(c.sourceRefs)],
  };
}
function conceptStmt(c: Concept, upsert: boolean): Statement {
  return {
    sql: `INSERT ${upsert ? 'OR REPLACE ' : ''}INTO concept (id, track_id, unit_id, name, definition, kind, source_refs_json) VALUES (?,?,?,?,?,?,?)`,
    params: [c.id, c.trackId, c.unitId, c.name, c.definition, c.kind, j(c.sourceRefs)],
  };
}
function lessonStmt(l: Lesson, upsert: boolean): Statement {
  return {
    sql: `INSERT INTO lesson (id, unit_id, ord, kind, title, sections_json, concept_ids_json, est_minutes, status, origin) VALUES (?,?,?,?,?,?,?,?,?,?)
          ${upsert ? `ON CONFLICT(id) DO UPDATE SET unit_id = excluded.unit_id, ord = excluded.ord, kind = excluded.kind, title = excluded.title, sections_json = excluded.sections_json,
          concept_ids_json = excluded.concept_ids_json, est_minutes = excluded.est_minutes, status = excluded.status, origin = excluded.origin` : ''}`,
    params: [l.id, l.unitId, l.ord, l.kind, l.title, j(l.sections), j(l.conceptIds), Math.round(l.estMinutes), l.status, l.origin],
  };
}
function questionStmt(q: Question, upsert: boolean): Statement {
  const { id, lessonId, unitId, type, difficulty, conceptIds, variantGroup, origin, validated, ...data } = q;
  return {
    sql: `INSERT INTO question (id, lesson_id, unit_id, type, difficulty, concept_ids_json, variant_group, origin, validated, data_json) VALUES (?,?,?,?,?,?,?,?,?,?)
          ${upsert ? `ON CONFLICT(id) DO UPDATE SET lesson_id = excluded.lesson_id, unit_id = excluded.unit_id, type = excluded.type, difficulty = excluded.difficulty,
          concept_ids_json = excluded.concept_ids_json, variant_group = excluded.variant_group, origin = excluded.origin,
          validated = excluded.validated, data_json = excluded.data_json` : ''}`,
    params: [id, lessonId, unitId, type, difficulty, j(conceptIds), variantGroup, origin, validated ? 1 : 0, j(data)],
  };
}
function conceptStateStmt(c: ConceptState): Statement {
  return {
    sql: `INSERT INTO concept_state (concept_id, mastery, stability, due_at, last_review_at, reps, lapses, distinct_correct) VALUES (?,?,?,?,?,?,?,?)
          ON CONFLICT(concept_id) DO UPDATE SET mastery = excluded.mastery, stability = excluded.stability, due_at = excluded.due_at,
          last_review_at = excluded.last_review_at, reps = excluded.reps, lapses = excluded.lapses, distinct_correct = excluded.distinct_correct`,
    params: [c.conceptId, c.mastery, c.stability, c.dueAt, c.lastReviewAt, c.reps, c.lapses, c.distinctCorrect],
  };
}
function xpStmt(x: XpEvent): Statement {
  return { sql: 'INSERT INTO xp_event (id, amount, reason, ref_id, created_at) VALUES (?,?,?,?,?)', params: [x.id, x.amount, x.reason, x.refId, x.createdAt] };
}

// ── Row mappers ──────────────────────────────────────────────────────────────

function toSubject(r: Row): Subject {
  return { id: String(r.id), name: String(r.name), color: String(r.color), programId: s(r.program_id), createdAt: String(r.created_at) };
}
function toMaterial(r: Row): Material {
  return {
    id: String(r.id), subjectId: String(r.subject_id), title: String(r.title), fileName: String(r.file_name), mimeType: String(r.mime_type),
    sizeBytes: n(r.size_bytes), sha256: String(r.sha256), pageCount: n(r.page_count), status: String(r.status) as Material['status'],
    warnings: p(r.warnings_json, []), importedAt: String(r.imported_at),
  };
}
function toTrack(r: Row): Track {
  return {
    id: String(r.id), subjectId: String(r.subject_id), materialId: s(r.material_id), title: String(r.title), description: String(r.description ?? ''),
    status: String(r.status) as TrackStatus, origin: String(r.origin) as ContentOrigin, createdAt: String(r.created_at),
  };
}
function toUnit(r: Row): Unit {
  return {
    id: String(r.id), trackId: String(r.track_id), ord: n(r.ord), title: String(r.title), summary: String(r.summary ?? ''),
    difficulty: clamp5(n(r.difficulty)), importance: clamp5(n(r.importance)), estMinutes: n(r.est_minutes),
    prerequisiteIds: p(r.prerequisite_ids_json, []), sourceRefs: p(r.source_refs_json, []),
  };
}
function toConcept(r: Row): Concept {
  return {
    id: String(r.id), trackId: String(r.track_id), unitId: String(r.unit_id), name: String(r.name), definition: String(r.definition ?? ''),
    kind: String(r.kind) as Concept['kind'], sourceRefs: p(r.source_refs_json, []),
  };
}
function toLesson(r: Row): Lesson {
  return {
    id: String(r.id), unitId: String(r.unit_id), ord: n(r.ord), kind: String(r.kind) as Lesson['kind'], title: String(r.title),
    sections: p(r.sections_json, []), conceptIds: p(r.concept_ids_json, []), estMinutes: n(r.est_minutes),
    status: String(r.status) as Lesson['status'], origin: String(r.origin) as ContentOrigin,
  };
}
function toQuestion(r: Row): Question {
  const data = p<Record<string, unknown>>(r.data_json, {});
  return {
    ...(data as object),
    id: String(r.id), lessonId: s(r.lesson_id), unitId: String(r.unit_id), type: String(r.type), difficulty: clamp5(n(r.difficulty)),
    conceptIds: p(r.concept_ids_json, []), variantGroup: s(r.variant_group), origin: String(r.origin) as ContentOrigin, validated: !!n(r.validated),
    prompt: String(data.prompt ?? ''), explanation: String(data.explanation ?? ''), hints: Array.isArray(data.hints) ? (data.hints as string[]) : [],
    sourceRefs: Array.isArray(data.sourceRefs) ? (data.sourceRefs as Question['sourceRefs']) : [],
  } as unknown as Question;
}
function toAttempt(r: Row): Attempt {
  return {
    id: String(r.id), questionId: String(r.question_id), sessionId: s(r.session_id), context: String(r.context) as Attempt['context'],
    answer: p(r.answer_json, { type: 'short_answer', text: '' }), correct: !!n(r.correct), score: n(r.score), timeMs: n(r.time_ms),
    hintsUsed: n(r.hints_used), createdAt: String(r.created_at),
  };
}
function toConceptState(r: Row): ConceptState {
  return {
    conceptId: String(r.concept_id), mastery: n(r.mastery), stability: n(r.stability), dueAt: s(r.due_at), lastReviewAt: s(r.last_review_at),
    reps: n(r.reps), lapses: n(r.lapses), distinctCorrect: n(r.distinct_correct),
  };
}
function toLessonProgress(r: Row): LessonProgress {
  return {
    lessonId: String(r.lesson_id), status: String(r.status) as LessonProgress['status'], bestScore: n(r.best_score), attempts: n(r.attempts),
    completedAt: s(r.completed_at),
  };
}
function toPlan(r: Row): StoredPlan {
  return {
    id: String(r.id), trackId: String(r.track_id), examId: s(r.exam_id), config: p(r.config_json, null), plan: p(r.plan_json, null),
    status: String(r.status) as StoredPlan['status'], createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  };
}
function toExam(r: Row): Exam {
  return {
    id: String(r.id), name: String(r.name), subjectId: s(r.subject_id), date: String(r.date), time: s(r.time), unitIds: p(r.unit_ids_json, []),
    materialIds: p(r.material_ids_json, []), estQuestions: r.est_questions === null ? null : n(r.est_questions),
    difficulty: r.difficulty === null ? null : n(r.difficulty), targetPct: r.target_pct === null ? null : n(r.target_pct),
    notes: String(r.notes ?? ''), createdAt: String(r.created_at),
  };
}
function toMock(r: Row): MockExamRecord {
  return {
    id: String(r.id), name: String(r.name), config: p(r.config_json, {}), questionIds: p(r.question_ids_json, []), answers: p(r.answers_json, {}),
    result: r.result_json === null ? null : p(r.result_json, null), startedAt: s(r.started_at), finishedAt: s(r.finished_at), createdAt: String(r.created_at),
  };
}
function clamp5(x: number): 1 | 2 | 3 | 4 | 5 {
  return Math.min(5, Math.max(1, Math.round(x) || 3)) as 1 | 2 | 3 | 4 | 5;
}

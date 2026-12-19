import { describe, expect, it } from 'vitest';
import initSqlJs from 'sql.js';
import { Repo, SqlJsDriver, SCHEMA_VERSION, StudyService, newId } from '../src';
import { memoryRepo, sampleTree } from './helpers';

describe('storage', () => {
  it('migrates and is idempotent', async () => {
    const { repo, driver } = await memoryRepo();
    await Repo.open(driver);
    const v = await repo.db.select<{ value: string }>("SELECT value FROM meta WHERE key='schema_version'");
    expect(Number(v[0]!.value)).toBe(SCHEMA_VERSION);
  });

  it('round-trips a full track tree including JSON fields', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    const back = await repo.getTrackTree(tree.track.id);
    expect(back!.units.map((u) => u.id)).toEqual(['u1', 'u2']);
    expect(back!.lessons.find((l) => l.id === 'l1')!.sections[0]!.body).toBe('Texto com $x^2$');
    const q1 = back!.questions.find((q) => q.id === 'q1')!;
    expect(q1.type).toBe('short_answer');
    expect((q1 as { accepted: string[] }).accepted).toEqual(['mitocôndria']);
  });

  it('a failing batch rolls back everything', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    await expect(repo.saveTrackTree(tree)).rejects.toThrow(); // duplicate ids
    expect((await repo.listTracks()).length).toBe(1);
  });

  it('deleting a subject cascades to its tracks, lessons and questions', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    await repo.deleteSubject(tree.track.subjectId);
    expect(await repo.getTrackTree(tree.track.id)).toBeNull();
    expect((await repo.db.select('SELECT * FROM question')).length).toBe(0);
  });

  it('persists to a file image and reopens with data intact (close & reopen app)', async () => {
    const SQL = await initSqlJs();
    const { repo, driver } = await memoryRepo();
    const tree = await sampleTree(repo);
    const study = new StudyService(repo);
    const q1 = tree.questions[0]!;
    await study.answer(q1, { type: 'short_answer', text: 'mitocondria' }, { context: 'lesson', sessionId: null, timeMs: 1000, hintsUsed: 0, firstTry: true });
    const image = driver.export();
    const reopened = await Repo.open(await SqlJsDriver.create(SQL, image));
    expect((await reopened.listTracks()).length).toBe(1);
    expect(await reopened.totalXp()).toBeGreaterThan(0);
    expect((await reopened.getConceptStates(['c1'])).get('c1')!.mastery).toBeGreaterThan(0.15);
  });

  it('backup export/import restores all data into a fresh database', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    await repo.setSetting('dailyGoal', 30);
    const backup = JSON.parse(JSON.stringify(await repo.exportBackup()));
    const { repo: fresh } = await memoryRepo();
    await fresh.createSubject('lixo', '#000'); // will be replaced
    await fresh.importBackup(backup);
    expect((await fresh.listSubjects()).map((s) => s.name)).toEqual(['Biologia']);
    expect((await fresh.getTrackTree(tree.track.id))!.questions.length).toBe(3);
    expect(await fresh.getSetting('dailyGoal', 0)).toBe(30);
    await expect(fresh.importBackup({ foo: 1 })).rejects.toThrow(/inválido/);
  });

  it('sync export leaves out PDF pages and AI setup, and import keeps this device\'s pages', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    await repo.saveMaterial(
      { id: 'mat1', subjectId: tree.track.subjectId, title: 'Apostila', fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 10, sha256: 'x', pageCount: 2, status: 'ready', warnings: [], importedAt: new Date().toISOString() } as never,
      [{ materialId: 'mat1', page: 1, text: 'página um', confidence: 1 }, { materialId: 'mat1', page: 2, text: 'página dois', confidence: 1 }],
    );
    await repo.setSetting('dailyGoal', 45);
    const sync = JSON.parse(JSON.stringify(await repo.exportSync()));
    expect(Object.keys(sync.tables)).not.toContain('material_page');
    expect(Object.keys(sync.tables)).not.toContain('ai_provider');
    // Outro aparelho: tem uma IA própria, que não pode sumir.
    const { repo: other } = await memoryRepo();
    const aisBefore = (await other.listAiProviders()).length;
    await other.importBackup(sync, { onlyTables: Repo.SYNC_TABLES });
    expect((await other.getTrackTree(tree.track.id))!.questions.length).toBe(3);
    expect(await other.getSetting('dailyGoal', 0)).toBe(45);
    expect((await other.listAiProviders()).length).toBe(aisBefore);
    // O mesmo aparelho recebendo de volta: as páginas dos PDFs continuam.
    await repo.importBackup(sync, { onlyTables: Repo.SYNC_TABLES });
    expect((await repo.db.select('SELECT * FROM material_page')).length).toBe(2);
    expect((await other.db.select('SELECT * FROM material_page')).length).toBe(0);
  });

  it('corrupt JSON in a row does not crash reads', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    await repo.db.execute("UPDATE lesson SET sections_json = '{broken' WHERE id = 'l1'");
    const l = await repo.getLesson('l1');
    expect(l!.sections).toEqual([]);
    void tree;
  });

  it('study plans: only one active per track; done items persist', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    const mk = (id: string) => ({ id, trackId: tree.track.id, examId: null, config: { a: 1 }, plan: { days: [] }, status: 'active' as const, createdAt: 'x', updatedAt: id });
    await repo.saveStudyPlan(mk('p1'));
    await repo.saveStudyPlan(mk('p2'));
    expect((await repo.getActivePlan(tree.track.id))!.id).toBe('p2');
    await repo.markPlanItemDone('p2', 'learn:l1');
    await repo.markPlanItemDone('p2', 'learn:l1');
    expect((await repo.planItemsDone('p2')).size).toBe(1);
    void newId;
  });
});

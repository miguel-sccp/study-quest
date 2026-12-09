import type { ID, Track } from '../domain/types';
import type { TrackTree } from './repo';

/**
 * A track as published to a class: self-contained, no material or subject of the author's device.
 * Students download it and study it locally; their progress never leaves the device.
 */
export interface SharedTrackPackage {
  format: 'study-quest-track';
  version: 1;
  track: Pick<Track, 'title' | 'description' | 'origin'>;
  units: TrackTree['units'];
  concepts: TrackTree['concepts'];
  lessons: TrackTree['lessons'];
  questions: TrackTree['questions'];
}

/** Hard limit of a published track, in characters of JSON (keeps the class database small). */
export const SHARED_TRACK_MAX_CHARS = 4_000_000;

export function packTrack(tree: TrackTree): SharedTrackPackage {
  const { title, description, origin } = tree.track;
  return {
    format: 'study-quest-track',
    version: 1,
    track: { title, description, origin },
    units: tree.units,
    concepts: tree.concepts,
    lessons: tree.lessons,
    questions: tree.questions,
  };
}

/** Throws a user-facing error when the value is not a usable package. */
export function checkPackage(value: unknown): SharedTrackPackage {
  const p = value as Partial<SharedTrackPackage> | null;
  const arrays = ['units', 'concepts', 'lessons', 'questions'] as const;
  if (!p || p.format !== 'study-quest-track' || typeof p.track?.title !== 'string' || arrays.some((k) => !Array.isArray(p[k]))) {
    throw new Error('A trilha recebida está num formato inválido.');
  }
  if ((p.version ?? 0) > 1) throw new Error('Esta trilha foi publicada por uma versão mais nova do Study Quest. Atualize o app.');
  if (!p.units!.length) throw new Error('A trilha recebida não tem unidades.');
  const units = new Set(p.units!.map((u) => u.id));
  const lessons = new Set(p.lessons!.map((l) => l.id));
  for (const c of p.concepts!) if (!units.has(c.unitId)) throw new Error('A trilha recebida tem um conceito sem unidade.');
  for (const l of p.lessons!) if (!units.has(l.unitId)) throw new Error('A trilha recebida tem uma lição sem unidade.');
  for (const q of p.questions!) {
    if (!units.has(q.unitId) || (q.lessonId !== null && !lessons.has(q.lessonId))) throw new Error('A trilha recebida tem uma questão sem lição.');
  }
  return p as SharedTrackPackage;
}

/**
 * Turns a package into a local tree. Every id gets a prefix tied to the publication, so a
 * class copy never collides with the author's own track on the same device, and downloading
 * an update maps to the same local ids (keeping the student's progress).
 */
export function localizePackage(pkg: SharedTrackPackage, opts: { prefix: string; subjectId: ID; createdAt: string }): TrackTree {
  const id = (x: string) => `${opts.prefix}${x}`;
  const ids = (xs: string[]) => xs.map(id);
  const trackId = id('track');
  return {
    track: { id: trackId, subjectId: opts.subjectId, materialId: null, title: pkg.track.title, description: pkg.track.description ?? '', status: 'active', origin: pkg.track.origin ?? 'manual', createdAt: opts.createdAt },
    units: pkg.units.map((u) => ({ ...u, id: id(u.id), trackId, prerequisiteIds: ids(u.prerequisiteIds ?? []) })),
    concepts: pkg.concepts.map((c) => ({ ...c, id: id(c.id), trackId, unitId: id(c.unitId) })),
    lessons: pkg.lessons.map((l) => ({ ...l, id: id(l.id), unitId: id(l.unitId), conceptIds: ids(l.conceptIds ?? []) })),
    questions: pkg.questions.map((q) => ({
      ...q,
      id: id(q.id),
      unitId: id(q.unitId),
      lessonId: q.lessonId === null ? null : id(q.lessonId),
      conceptIds: ids(q.conceptIds ?? []),
      variantGroup: q.variantGroup ? id(q.variantGroup) : null,
    })),
  };
}

/** Prefix for the local ids of a publication (see localizePackage). */
export function sharedPrefix(remoteTrackId: string): string {
  return `cls_${remoteTrackId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 32)}_`;
}

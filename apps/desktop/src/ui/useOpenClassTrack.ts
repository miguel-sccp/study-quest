import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { localizePackage, nowIso, sharedPrefix, type ClassTrackLink } from '@sq/core';
import { useApp } from '../lib/app';
import { downloadTrack, listClassTracks } from '../lib/cloud';
import { t } from '../lib/i18n';
import { SUBJECT_COLORS } from '../pages/Library';
import { useToast } from './kit';

/**
 * Atividade do tipo trilha: abre a trilha da turma dentro do app. Se ainda não está no aparelho
 * (ou o professor publicou uma versão nova), baixa antes e abre em seguida.
 */
export function useOpenClassTrack(classId: string, className: string) {
  const { repo } = useApp();
  const qc = useQueryClient();
  const nav = useNavigate();
  const toast = useToast();
  const local = useQuery({ queryKey: ['classTracks'], queryFn: () => repo.listClassTracks() });
  const remote = useQuery({ queryKey: ['cloud', 'tracks', classId], queryFn: () => listClassTracks([classId]) });
  return useMutation({
    mutationFn: async (remoteId: string) => {
      const existing = (local.data ?? (await repo.listClassTracks())).find((l) => l.remoteId === remoteId);
      const latest = (remote.data ?? (await listClassTracks([classId]))).find((r) => r.id === remoteId);
      if (!latest && !existing) throw new Error(t('Esta trilha não está mais disponível na turma.'));
      if (existing && (!latest || existing.version >= latest.version)) return existing.trackId;
      const { pkg, version } = await downloadTrack(remoteId);
      const subjects = await repo.listSubjects();
      const subjectId = existing ? (await repo.getTrack(existing.trackId))?.subjectId : undefined;
      const subject = subjectId
        ? { id: subjectId }
        : subjects.find((s) => s.name === className) ?? (await repo.createSubject(className, SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length]!));
      const tree = localizePackage(pkg, { prefix: sharedPrefix(remoteId), subjectId: subject.id, createdAt: nowIso() });
      const link: ClassTrackLink = { trackId: tree.track.id, remoteId, classId, className, version, syncedAt: nowIso() };
      await repo.saveClassTrack(tree, link);
      await qc.invalidateQueries();
      return tree.track.id;
    },
    onSuccess: (trackId) => nav(`/trilha/${trackId}`),
    onError: (e) => toast((e as Error).message, 'danger'),
  });
}

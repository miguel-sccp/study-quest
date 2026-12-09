/**
 * Achievements reward learning outcomes (mastery, recall over time, recovering from
 * mistakes), not clicks or time spent with the app open. Each is unlocked once.
 */
export interface AchievementStats {
  lessonsCompleted: number;
  bossesDefeated: number;
  unitsCleared: number;
  tracksCompleted: number;
  /** Concepts at the "proficient" target (mastery ≥ 0.8 with ≥ 2 distinct correct answers). */
  proficientConcepts: number;
  /** Concepts that were forgotten at least once and are proficient again. */
  recoveredConcepts: number;
  /** Correct answers in spaced-review sessions. */
  reviewsCorrect: number;
  mockTargetsHit: number;
  streak: number;
}

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  /** Progress toward the goal (current, goal). */
  progress: (s: AchievementStats) => [number, number];
}

const def = (key: string, title: string, description: string, stat: keyof AchievementStats, goal: number): AchievementDef => ({
  key,
  title,
  description,
  progress: (s) => [Math.min(s[stat], goal), goal],
});

export const ACHIEVEMENTS: AchievementDef[] = [
  def('first_lesson', 'Primeiro passo', 'Conclua sua primeira lição.', 'lessonsCompleted', 1),
  def('lessons_25', 'Ritmo de estudo', 'Conclua 25 lições.', 'lessonsCompleted', 25),
  def('first_boss', 'Chefe derrotado', 'Vença um desafio final de unidade.', 'bossesDefeated', 1),
  def('unit_cleared', 'Unidade completa', 'Conclua todas as etapas de uma unidade.', 'unitsCleared', 1),
  def('track_completed', 'Trilha concluída', 'Conclua todas as unidades de uma trilha.', 'tracksCompleted', 1),
  def('proficient_10', 'Base sólida', 'Domine 10 conceitos (acertos consistentes em formas diferentes).', 'proficientConcepts', 10),
  def('proficient_50', 'Repertório', 'Domine 50 conceitos.', 'proficientConcepts', 50),
  def('recovered_5', 'Volta por cima', 'Recupere 5 conceitos que você tinha esquecido.', 'recoveredConcepts', 5),
  def('reviews_50', 'Memória afiada', 'Acerte 50 questões em revisões espaçadas.', 'reviewsCorrect', 50),
  def('mock_target', 'Meta batida', 'Atinja a meta de acertos em um simulado.', 'mockTargetsHit', 1),
  def('streak_7', 'Uma semana firme', 'Cumpra a meta diária 7 dias seguidos.', 'streak', 7),
  def('streak_30', 'Hábito formado', 'Cumpra a meta diária 30 dias seguidos.', 'streak', 30),
];

export function earnedAchievements(s: AchievementStats): string[] {
  return ACHIEVEMENTS.filter((a) => {
    const [cur, goal] = a.progress(s);
    return cur >= goal;
  }).map((a) => a.key);
}

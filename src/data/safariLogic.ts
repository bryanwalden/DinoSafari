import { DINOSAURS, type Dinosaur } from './dinosaurs';

export type DifficultyMode = 'explorer' | 'master';

export interface SavedProgress {
  discovered: string[];
  encounters: Record<string, number>;
  firstTryIds: string[];
  bestStreak: number;
  muted: boolean;
  difficulty: DifficultyMode;
  voiceURI: string;
}

export const DEFAULT_PROGRESS: SavedProgress = {
  discovered: [],
  encounters: {},
  firstTryIds: [],
  bestStreak: 0,
  muted: false,
  difficulty: 'explorer',
  voiceURI: '',
};

export interface ExplorerRank {
  title: string;
  badge: string;
  nextMilestone: number;
  progressPct: number;
}

const VALID_DINO_IDS = new Set(DINOSAURS.map((d) => d.id));

export function parseSavedProgress(raw: string | null): SavedProgress {
  if (!raw) return { ...DEFAULT_PROGRESS, discovered: [], encounters: {}, firstTryIds: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const discovered = Array.isArray(parsed.discovered)
      ? Array.from(
          new Set(
            parsed.discovered.filter(
              (id): id is string => typeof id === 'string' && VALID_DINO_IDS.has(id)
            )
          )
        )
      : [];

    const firstTryIds = Array.isArray(parsed.firstTryIds)
      ? Array.from(
          new Set(
            parsed.firstTryIds.filter(
              (id): id is string => typeof id === 'string' && VALID_DINO_IDS.has(id)
            )
          )
        )
      : [];

    const encounters: Record<string, number> = {};
    if (parsed.encounters && typeof parsed.encounters === 'object') {
      for (const [k, v] of Object.entries(parsed.encounters)) {
        if (VALID_DINO_IDS.has(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          encounters[k] = Math.floor(v);
        }
      }
    }

    const bestStreak =
      typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak) && parsed.bestStreak >= 0
        ? Math.floor(parsed.bestStreak)
        : 0;

    return {
      discovered,
      encounters,
      firstTryIds,
      bestStreak,
      muted: Boolean(parsed.muted),
      difficulty: parsed.difficulty === 'master' ? 'master' : 'explorer',
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
    };
  } catch {
    return { ...DEFAULT_PROGRESS, discovered: [], encounters: {}, firstTryIds: [] };
  }
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickNextEncounter(
  recentIds: string[],
  discoveredIds: string[],
  difficulty: DifficultyMode
): { target: Dinosaur; choices: Dinosaur[] } {
  const recentSet = new Set(recentIds);
  const discoveredSet = new Set(discoveredIds);

  let pool = DINOSAURS.filter((d) => !recentSet.has(d.id));
  if (pool.length === 0) pool = [...DINOSAURS];

  const undiscoveredPool = pool.filter((d) => !discoveredSet.has(d.id));
  const pickFrom =
    undiscoveredPool.length > 0 && Math.random() < 0.72 ? undiscoveredPool : pool;

  const target = pickFrom[Math.floor(Math.random() * pickFrom.length)];
  const distractors: Dinosaur[] = [];

  if (difficulty === 'explorer') {
    const otherGroups = shuffleArray(
      Array.from(
        new Set(DINOSAURS.filter((d) => d.group !== target.group).map((d) => d.group))
      )
    );
    for (const grp of otherGroups) {
      if (distractors.length >= 3) break;
      const candidates = DINOSAURS.filter((d) => d.group === grp);
      distractors.push(candidates[Math.floor(Math.random() * candidates.length)]);
    }
  } else {
    const sameGroup = shuffleArray(
      DINOSAURS.filter((d) => d.group === target.group && d.id !== target.id)
    );
    const sameCount = Math.min(sameGroup.length, Math.random() < 0.5 ? 2 : 1);
    for (let i = 0; i < sameCount; i++) {
      distractors.push(sameGroup[i]);
    }
    const others = shuffleArray(
      DINOSAURS.filter(
        (d) => d.group !== target.group && !distractors.some((x) => x.id === d.id)
      )
    );
    while (distractors.length < 3 && others.length > 0) {
      const next = others.pop();
      if (next) distractors.push(next);
    }
  }

  return {
    target,
    choices: shuffleArray([target, ...distractors]),
  };
}

export function getExplorerRank(discoveredCount: number): ExplorerRank {
  const count = Math.max(0, Math.min(DINOSAURS.length, Math.floor(discoveredCount)));
  const progressPct = Math.round((count / DINOSAURS.length) * 100);

  if (count >= 148) {
    return { title: 'Apex Dino Master', badge: '👑', nextMilestone: 148, progressPct };
  }
  if (count >= 115) {
    return { title: 'Dino Legend', badge: '🏆', nextMilestone: 148, progressPct };
  }
  if (count >= 75) {
    return { title: 'Fossil Hunter', badge: '🦴', nextMilestone: 115, progressPct };
  }
  if (count >= 40) {
    return { title: 'Jungle Explorer', badge: '🧭', nextMilestone: 75, progressPct };
  }
  if (count >= 15) {
    return { title: 'Trail Tracker', badge: '🐾', nextMilestone: 40, progressPct };
  }
  return { title: 'Hatchling Spotter', badge: '🥚', nextMilestone: 15, progressPct };
}

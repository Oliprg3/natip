import { BreathPhase } from './biophysics';

export type AppMode = 'challenge' | 'sandbox';
export type GamePhaseState = 'title' | 'playing' | 'paused' | 'gameover';
export type GameOutcome = 'none' | 'victory' | 'defeat';

export interface StageConfig {
  stage: number;
  title: string;
  subtitle: string;
  breathsPerMinute: number;
  minInflation: number;
  maxInflation: number;
  targetCycles: number;
  tolerance: number;
  leakIntervalSec: number | null;
}

export const STAGES: StageConfig[] = [
  {
    stage: 1,
    title: 'Resting Tidal Rhythm',
    subtitle: 'Pull diaphragm down to inhale, push up to exhale along the wave.',
    breathsPerMinute: 12,
    minInflation: 0.22,
    maxInflation: 0.72,
    targetCycles: 4,
    tolerance: 0.24,
    leakIntervalSec: null,
  },
  {
    stage: 2,
    title: 'Boyle’s Law & Putty Seal',
    subtitle: 'Deeper breaths plus putty seal leaks — click the clay collar or press F to reseal.',
    breathsPerMinute: 15,
    minInflation: 0.16,
    maxInflation: 0.86,
    targetCycles: 5,
    tolerance: 0.22,
    leakIntervalSec: 11,
  },
  {
    stage: 3,
    title: 'Lab Presentation Mastery',
    subtitle: 'Precision high-volume respiration while keeping the seal airtight.',
    breathsPerMinute: 18,
    minInflation: 0.14,
    maxInflation: 0.94,
    targetCycles: 6,
    tolerance: 0.20,
    leakIntervalSec: 9,
  },
];

export interface ChallengeState {
  stage: number;
  elapsedSec: number;
  score: number;
  bestScore: number;
  oxygen: number; // 0 to 100
  cyclesCompleted: number;
  targetCycles: number;
  targetInflation: number;
  targetPhase: BreathPhase;
  inZone: boolean;
  accuracySum: number;
  sampleCount: number;
  accuracyPct: number;
  sealLeakActive: boolean;
  nextLeakCountdown: number;
  /** Tracks half-cycles so a full peak + trough scores 1 completed breath cycle */
  visitedPeak: boolean;
  visitedTrough: boolean;
  outcome: GameOutcome;
  /** Grace window at start of stage so simulation survives opening seconds without input */
  graceTimer: number;
}

export function getStageConfig(stage: number): StageConfig {
  const idx = Math.max(0, Math.min(STAGES.length - 1, stage - 1));
  return STAGES[idx];
}

export function getTargetWaveform(stage: number, elapsedSec: number): {
  targetInflation: number;
  targetPhase: BreathPhase;
} {
  const cfg = getStageConfig(stage);
  const periodSec = 60 / cfg.breathsPerMinute;
  // Start at neutral mid-point moving upward into an inhale so the first breath feels intuitive
  const omega = (2 * Math.PI) / periodSec;
  const sinVal = Math.sin(omega * elapsedSec);
  const cosVal = Math.cos(omega * elapsedSec);
  const mid = (cfg.minInflation + cfg.maxInflation) * 0.5;
  const amp = (cfg.maxInflation - cfg.minInflation) * 0.5;
  const targetInflation = mid + amp * sinVal;
  const targetPhase: BreathPhase =
    Math.abs(cosVal) < 0.12 ? 'Equilibrium' : cosVal > 0 ? 'Inhale' : 'Exhale';
  return { targetInflation, targetPhase };
}

export function createChallengeState(stage = 1, bestScore = 0): ChallengeState {
  const cfg = getStageConfig(stage);
  const wave = getTargetWaveform(stage, 0);
  return {
    stage: cfg.stage,
    elapsedSec: 0,
    score: 0,
    bestScore,
    oxygen: 100,
    cyclesCompleted: 0,
    targetCycles: cfg.targetCycles,
    targetInflation: wave.targetInflation,
    targetPhase: wave.targetPhase,
    inZone: true,
    accuracySum: 0,
    sampleCount: 0,
    accuracyPct: 100,
    sealLeakActive: false,
    nextLeakCountdown: cfg.leakIntervalSec ?? 999,
    visitedPeak: false,
    visitedTrough: false,
    outcome: 'none',
    graceTimer: 3.5,
  };
}

export interface ChallengeTickEvents {
  cycleCompleted: boolean;
  leakTriggered: boolean;
  outcomeChanged: GameOutcome;
}

export function stepChallenge(
  prev: ChallengeState,
  lungInflation: number,
  sealIntact: boolean,
  rawDt: number
): { next: ChallengeState; events: ChallengeTickEvents } {
  if (prev.outcome !== 'none') {
    return {
      next: prev,
      events: { cycleCompleted: false, leakTriggered: false, outcomeChanged: 'none' },
    };
  }

  const dt = Math.max(0.001, Math.min(0.05, rawDt));
  const cfg = getStageConfig(prev.stage);
  const elapsedSec = prev.elapsedSec + dt;
  const graceTimer = Math.max(0, prev.graceTimer - dt);

  const wave = getTargetWaveform(prev.stage, elapsedSec);
  const error = Math.abs(lungInflation - wave.targetInflation);
  const inZone = sealIntact && error <= cfg.tolerance;

  // Accuracy accumulator
  const instantAcc = sealIntact ? Math.max(0, 1 - error / 0.55) : 0.1;
  const accuracySum = prev.accuracySum + instantAcc * dt;
  const sampleCount = prev.sampleCount + dt;
  const accuracyPct = Math.round((accuracySum / Math.max(0.001, sampleCount)) * 100);

  // Oxygen vitality dynamics (protected during initial graceTimer, drains fairly when off-target or leaking)
  let oxygen = prev.oxygen;
  if (inZone) {
    oxygen = Math.min(100, oxygen + 7.5 * dt);
  } else if (graceTimer <= 0) {
    const leakPenalty = sealIntact ? 0 : 8.5;
    const errorPenalty = Math.max(0, (error - cfg.tolerance) * 26);
    oxygen = Math.max(0, oxygen - (4.2 + errorPenalty + leakPenalty) * dt);
  }

  // Score accumulation when matching target waveform
  let score = prev.score;
  if (inZone) {
    score += (45 + prev.stage * 15) * dt;
  }

  // Breath cycle tracking: must visit both upper inhale zone and lower exhale zone while accurate
  let visitedPeak = prev.visitedPeak;
  let visitedTrough = prev.visitedTrough;
  let cyclesCompleted = prev.cyclesCompleted;
  let cycleCompleted = false;

  const upperThresh = cfg.maxInflation - 0.13;
  const lowerThresh = cfg.minInflation + 0.13;

  if (sealIntact && lungInflation >= upperThresh && wave.targetInflation >= upperThresh - 0.08) {
    visitedPeak = true;
  }
  if (sealIntact && lungInflation <= lowerThresh && wave.targetInflation <= lowerThresh + 0.08) {
    visitedTrough = true;
  }

  if (visitedPeak && visitedTrough) {
    cyclesCompleted += 1;
    visitedPeak = false;
    visitedTrough = false;
    cycleCompleted = true;
    score += 250 * prev.stage;
  }

  // Putty seal leak scheduler (Stages 2+)
  let sealLeakActive = !sealIntact;
  let nextLeakCountdown = prev.nextLeakCountdown;
  let leakTriggered = false;

  if (cfg.leakIntervalSec !== null && sealIntact && graceTimer <= 0) {
    nextLeakCountdown -= dt;
    if (nextLeakCountdown <= 0) {
      sealLeakActive = true;
      leakTriggered = true;
      nextLeakCountdown = cfg.leakIntervalSec;
    }
  }

  // Outcome evaluation
  let outcome: GameOutcome = 'none';
  let outcomeChanged: GameOutcome = 'none';
  if (oxygen <= 0) {
    outcome = 'defeat';
    outcomeChanged = 'defeat';
  } else if (cyclesCompleted >= cfg.targetCycles) {
    outcome = 'victory';
    outcomeChanged = 'victory';
  }

  const roundedScore = Math.round(score);
  const bestScore = Math.max(prev.bestScore, roundedScore);

  return {
    next: {
      ...prev,
      elapsedSec,
      graceTimer,
      score: roundedScore,
      bestScore,
      oxygen,
      cyclesCompleted,
      targetInflation: wave.targetInflation,
      targetPhase: wave.targetPhase,
      inZone,
      accuracySum,
      sampleCount,
      accuracyPct,
      sealLeakActive,
      nextLeakCountdown,
      visitedPeak,
      visitedTrough,
      outcome,
    },
    events: {
      cycleCompleted,
      leakTriggered,
      outcomeChanged,
    },
  };
}

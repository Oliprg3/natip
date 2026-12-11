export const ATMOSPHERIC_KPA = 101.325;
export const REST_CAVITY_VOLUME_ML = 1800;
export const REST_LUNG_VOLUME_ML = 450;
export const MAX_CAVITY_DELTA_RATIO = 0.26; // +/- 26% chest cavity volume change

export type BreathPhase = 'Inhale' | 'Exhale' | 'Equilibrium' | 'Seal Leak';

export interface BiophysicsState {
  /** Normalized diaphragm displacement: +1 = pulled fully DOWN (inhale), -1 = pushed UP (exhale), 0 = rest */
  diaphragmDisplacement: number;
  /** Target displacement driven by user drag/keys/slider */
  targetDisplacement: number;
  /** Whether the neck clay/putty seal around the trachea tube is airtight */
  sealIntact: boolean;
  /** Total bottle interior volume in mL */
  cavityVolumeMl: number;
  /** Current air volume inside both lung balloons in mL */
  lungVolumeMl: number;
  /** Normalized lung inflation factor (0 = collapsed, ~0.35 = rest, 1.0 = full healthy inhale, >1.2 = overpressurized) */
  lungInflation: number;
  /** Pressure inside the bottle chamber surrounding the lungs in kPa */
  chamberPressureKpa: number;
  /** Pressure differential (chamber - atmospheric) in kPa; negative = vacuum pulling air IN */
  pressureDeltaKpa: number;
  /** Instantaneous airflow rate through trachea tube in mL/s; positive = inhaling */
  airflowMlPerSec: number;
  /** Trapped air volume in the bottle outside the balloons (used for Boyle's Law P*V readout) */
  trappedAirVolumeMl: number;
  /** Boyle's Law constant P * V in kPa*L for the trapped chamber air */
  boylesConstantKpaL: number;
  /** Current readable respiratory phase */
  phase: BreathPhase;
}

export interface BiophysicsInput {
  targetDisplacement: number;
  sealIntact: boolean;
}

export function createInitialBiophysicsState(): BiophysicsState {
  const restTrapped = REST_CAVITY_VOLUME_ML - REST_LUNG_VOLUME_ML;
  return {
    diaphragmDisplacement: 0,
    targetDisplacement: 0,
    sealIntact: true,
    cavityVolumeMl: REST_CAVITY_VOLUME_ML,
    lungVolumeMl: REST_LUNG_VOLUME_ML,
    lungInflation: 0.35,
    chamberPressureKpa: ATMOSPHERIC_KPA,
    pressureDeltaKpa: 0,
    airflowMlPerSec: 0,
    trappedAirVolumeMl: restTrapped,
    boylesConstantKpaL: (ATMOSPHERIC_KPA * restTrapped) / 1000,
    phase: 'Equilibrium',
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Advances the physical bell-jar / plastic bottle lung model by dt seconds.
 * Implements Boyle's Law (P1 * V1 = P2 * V2) for the sealed chamber air surrounding
 * the lung balloons, driving airflow through the trachea tube until pressure equilibrates
 * with lung elasticity. If sealIntact is false, ambient air leaks through the neck collar,
 * collapsing the pressure differential.
 */
export function stepBiophysics(
  prev: BiophysicsState,
  input: BiophysicsInput,
  rawDt: number
): BiophysicsState {
  const dt = clamp(rawDt, 0.001, 0.05);
  const clampedTarget = clamp(input.targetDisplacement, -1, 1);

  // Smooth mechanical inertia of rubber diaphragm sheet
  const followAlpha = 1 - Math.exp(-14 * dt);
  const diaphragmDisplacement =
    prev.diaphragmDisplacement + (clampedTarget - prev.diaphragmDisplacement) * followAlpha;

  // 1. Bottle cavity volume changes directly with diaphragm displacement
  const cavityVolumeMl =
    REST_CAVITY_VOLUME_ML * (1 + MAX_CAVITY_DELTA_RATIO * diaphragmDisplacement);

  // 2. Reference trapped air mass (at rest: V_trapped_rest = 1800 - 450 = 1350 mL at 101.325 kPa)
  const restTrappedMl = REST_CAVITY_VOLUME_ML - REST_LUNG_VOLUME_ML;
  const currentTrappedMl = Math.max(250, cavityVolumeMl - prev.lungVolumeMl);

  // Boyle's Law pressure if the chamber is sealed
  const sealedPressureKpa = ATMOSPHERIC_KPA * (restTrappedMl / currentTrappedMl);

  // If the putty seal is broken, chamber pressure bleeds rapidly back to atmospheric
  const chamberPressureKpa = input.sealIntact
    ? sealedPressureKpa
    : ATMOSPHERIC_KPA + (sealedPressureKpa - ATMOSPHERIC_KPA) * 0.02;

  const pressureDeltaKpa = chamberPressureKpa - ATMOSPHERIC_KPA;

  // 3. Airflow through the trachea tube responds to the pressure gradient between atmospheric
  // air inside the tube and the chamber pressure outside the balloons, balanced by balloon elastic recoil.
  const elasticRestVolumeMl = REST_LUNG_VOLUME_ML;
  // Elastic recoil back-pressure increases smoothly as latex balloons stretch beyond rest volume
  const lungElasticDeltaKpa =
    ((prev.lungVolumeMl - elasticRestVolumeMl) / 500) * 5.2;

  // Driving gradient into lungs = (P_atm - P_chamber) - elasticRecoil
  const drivingGradientKpa = -pressureDeltaKpa - lungElasticDeltaKpa;

  // Airway conductance (mL / s / kPa)
  const airwayConductance = 135;
  let airflowMlPerSec = drivingGradientKpa * airwayConductance;

  // When seal is broken, balloons relax back to resting uninflated volume
  if (!input.sealIntact) {
    const restDeflated = REST_LUNG_VOLUME_ML * 0.62;
    airflowMlPerSec = (restDeflated - prev.lungVolumeMl) * 4.5;
  }

  const nextLungVolumeMl = clamp(
    prev.lungVolumeMl + airflowMlPerSec * dt,
    180,
    1180
  );
  const actualAirflow = (nextLungVolumeMl - prev.lungVolumeMl) / dt;

  // Map lung volume (180..980 mL) -> normalized visual inflation (0..1.25)
  const lungInflation = clamp((nextLungVolumeMl - 180) / 740, 0.04, 1.32);

  // Recompute final trapped volume & Boyle's constant after lung expansion
  const finalTrappedMl = Math.max(250, cavityVolumeMl - nextLungVolumeMl);
  const finalSealedP = ATMOSPHERIC_KPA * (restTrappedMl / finalTrappedMl);
  const finalChamberP = input.sealIntact
    ? finalSealedP
    : ATMOSPHERIC_KPA + (finalSealedP - ATMOSPHERIC_KPA) * 0.02;
  const finalDeltaKpa = finalChamberP - ATMOSPHERIC_KPA;

  let phase: BreathPhase = 'Equilibrium';
  if (!input.sealIntact && Math.abs(diaphragmDisplacement) > 0.08) {
    phase = 'Seal Leak';
  } else if (actualAirflow > 18) {
    phase = 'Inhale';
  } else if (actualAirflow < -18) {
    phase = 'Exhale';
  }

  return {
    diaphragmDisplacement,
    targetDisplacement: clampedTarget,
    sealIntact: input.sealIntact,
    cavityVolumeMl,
    lungVolumeMl: nextLungVolumeMl,
    lungInflation,
    chamberPressureKpa: finalChamberP,
    pressureDeltaKpa: finalDeltaKpa,
    airflowMlPerSec: actualAirflow,
    trappedAirVolumeMl: finalTrappedMl,
    boylesConstantKpaL: (finalChamberP * finalTrappedMl) / 1000,
    phase,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATMOSPHERIC_KPA,
  createInitialBiophysicsState,
  stepBiophysics,
} from './biophysics';
import {
  createChallengeState,
  getTargetWaveform,
  stepChallenge,
} from './challenge';

test('pulling diaphragm down expands chest volume, drops pressure below atmospheric, and inflates lungs', () => {
  let state = createInitialBiophysicsState();
  const initialLung = state.lungVolumeMl;

  for (let i = 0; i < 40; i++) {
    state = stepBiophysics(state, { targetDisplacement: 0.9, sealIntact: true }, 0.03);
  }

  assert.ok(state.cavityVolumeMl > 2000, 'cavity volume should increase when pulling down');
  assert.ok(state.pressureDeltaKpa < 0, 'chamber pressure should drop below atmospheric');
  assert.ok(state.chamberPressureKpa < ATMOSPHERIC_KPA);
  assert.ok(state.lungVolumeMl > initialLung + 150, 'lung balloons should inflate substantially');
});

test('pushing diaphragm up shrinks cavity, raises pressure above atmospheric, and deflates lungs', () => {
  let state = createInitialBiophysicsState();
  // First inhale
  for (let i = 0; i < 30; i++) {
    state = stepBiophysics(state, { targetDisplacement: 0.85, sealIntact: true }, 0.03);
  }
  const inflatedLung = state.lungVolumeMl;

  // Then push diaphragm upward
  for (let i = 0; i < 40; i++) {
    state = stepBiophysics(state, { targetDisplacement: -0.9, sealIntact: true }, 0.03);
  }

  assert.ok(state.cavityVolumeMl < 1600, 'cavity volume should shrink when pushing up');
  assert.ok(state.pressureDeltaKpa > 0, 'chamber pressure should rise above atmospheric');
  assert.ok(state.lungVolumeMl < inflatedLung - 200, 'lung balloons should deflate');
});

test('broken putty seal prevents pressure differential and fails to inflate lungs', () => {
  let state = createInitialBiophysicsState();

  for (let i = 0; i < 45; i++) {
    state = stepBiophysics(state, { targetDisplacement: 1.0, sealIntact: false }, 0.03);
  }

  assert.ok(
    Math.abs(state.pressureDeltaKpa) < 2.0,
    'leaking chamber equalizes near atmospheric pressure'
  );
  assert.ok(
    state.lungVolumeMl < 360,
    'lungs fail to inflate when bottle neck putty seal is broken'
  );
  assert.equal(state.phase, 'Seal Leak');
});

test('challenge state survives initial grace period without input and eventually reaches defeat when idle', () => {
  let challenge = createChallengeState(1, 0);

  // First 3 seconds should keep oxygen positive
  for (let i = 0; i < 60; i++) {
    const res = stepChallenge(challenge, 0.35, true, 0.05);
    challenge = res.next;
  }
  assert.ok(challenge.oxygen > 50, 'should survive opening seconds without input');
  assert.equal(challenge.outcome, 'none');

  // Sustained failure with broken seal drains oxygen to defeat
  for (let i = 0; i < 400; i++) {
    const res = stepChallenge(challenge, 0.1, false, 0.05);
    challenge = res.next;
    if (challenge.outcome === 'defeat') break;
  }
  assert.equal(challenge.outcome, 'defeat');
  assert.equal(challenge.oxygen, 0);
});

test('challenge mode tracks breath cycles accurately to reach victory', () => {
  let challenge = createChallengeState(1, 0);
  let won = false;

  // Simulate player perfectly tracking target waveform for 30 seconds
  for (let i = 0; i < 600; i++) {
    const wave = getTargetWaveform(1, challenge.elapsedSec + 0.05);
    const res = stepChallenge(challenge, wave.targetInflation, true, 0.05);
    challenge = res.next;
    if (challenge.outcome === 'victory') {
      won = true;
      break;
    }
  }

  assert.equal(won, true, 'tracking the respiratory wave should complete cycles and win');
  assert.ok(challenge.score > 1000);
  assert.equal(challenge.cyclesCompleted, challenge.targetCycles);
});

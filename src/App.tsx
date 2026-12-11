/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BreathAudioEngine } from './audio/breathAudio';
import { GameHud } from './components/GameHud';
import {
  ObservationDrawer,
  ObservationRecord,
  OutcomeModal,
  PauseModal,
} from './components/Modals';
import { TitleScreen } from './components/TitleScreen';
import { createInitialBiophysicsState } from './physics/biophysics';
import {
  AppMode,
  ChallengeState,
  createChallengeState,
  GameOutcome,
  GamePhaseState,
  STAGES,
} from './physics/challenge';
import {
  CameraPreset,
  HudSnapshot,
  LungSceneController,
} from './three/LungSceneController';

const BEST_SCORE_STORAGE_KEY = 'breathlab3d_best_score';

function readInitialBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.round(score)));
  } catch {
    // Ignore storage quota errors
  }
}

const INITIAL_OBSERVATIONS: ObservationRecord[] = [
  {
    id: 1,
    action: 'Neutral Rest (Baseline)',
    cavityMl: 1800,
    pressureKpa: 101.3,
    deltaKpa: 0.0,
    lungPct: 33,
    seal: 'Airtight',
  },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<LungSceneController | null>(null);
  const audioRef = useRef<BreathAudioEngine | null>(null);

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [bestScore, setBestScore] = useState<number>(() => readInitialBestScore());
  const [gameState, setGameState] = useState<GamePhaseState>(
    autostart ? 'playing' : 'title'
  );
  const [appMode, setAppMode] = useState<AppMode>('challenge');
  const [muted, setMuted] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showCover, setShowCover] = useState(false);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [obsOpen, setObsOpen] = useState(false);
  const [observations, setObservations] =
    useState<ObservationRecord[]>(INITIAL_OBSERVATIONS);

  const [hudSnap, setHudSnap] = useState<HudSnapshot>(() => ({
    biophysics: createInitialBiophysicsState(),
    challenge: createChallengeState(1, readInitialBestScore()),
    hoveredTarget: null,
  }));

  const [finalOutcome, setFinalOutcome] = useState<{
    outcome: GameOutcome;
    snapshot: ChallengeState;
  }>({
    outcome: 'none',
    snapshot: createChallengeState(1, 0),
  });

  // Sync document.body.dataset.state immediately
  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const appModeRef = useRef(appMode);
  appModeRef.current = appMode;

  const handleStart = useCallback(
    (modeOverride?: AppMode, stageOverride?: number) => {
      const targetMode = modeOverride ?? appModeRef.current;
      const targetStage = stageOverride ?? 1;
      audioRef.current?.unlock();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setFinalOutcome({
        outcome: 'none',
        snapshot: createChallengeState(targetStage, bestScore),
      });
      setExplodeFactor(0);
      setShowCover(false);
      setObsOpen(false);
      setGameState('playing');
      document.body.dataset.state = 'playing';
      controllerRef.current?.startNewRun(targetMode, targetStage);
    },
    [bestScore]
  );

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'playing') {
        document.body.dataset.state = 'paused';
        controllerRef.current?.setGameState('paused');
        return 'paused';
      }
      if (prev === 'paused') {
        document.body.dataset.state = 'playing';
        controllerRef.current?.setGameState('playing');
        return 'playing';
      }
      return prev;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!audioRef.current) return;
    const nextMuted = audioRef.current.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleToggleLabels = useCallback(() => {
    setShowLabels((prev) => {
      const next = !prev;
      controllerRef.current?.setShowLabels(next);
      return next;
    });
  }, []);

  const callbacksRef = useRef({
    onHudUpdate: (snap: HudSnapshot) => {
      setHudSnap(snap);
    },
    onOutcome: (outcome: GameOutcome, finalSnapshot: ChallengeState) => {
      setBestScore((prev) => {
        const nextBest = Math.max(prev, finalSnapshot.bestScore);
        writeBestScore(nextBest);
        return nextBest;
      });
      setFinalOutcome({ outcome, snapshot: finalSnapshot });
      setGameState('gameover');
      document.body.dataset.state = 'gameover';
      controllerRef.current?.setGameState('gameover');
    },
    onTogglePause: handleTogglePause,
    onToggleMute: handleToggleMute,
    onToggleLabels: handleToggleLabels,
    onToggleHudDock: () => setDockCollapsed((prev) => !prev),
    onStartFromTitle: () => handleStart(),
  });

  // Update mutable ref methods cleanly
  callbacksRef.current.onTogglePause = handleTogglePause;
  callbacksRef.current.onToggleMute = handleToggleMute;
  callbacksRef.current.onToggleLabels = handleToggleLabels;
  callbacksRef.current.onStartFromTitle = () => handleStart();

  // Mount Three.js controller once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const audio = new BreathAudioEngine();
    audioRef.current = audio;

    const ctrl = new LungSceneController(
      mount,
      audio,
      {
        onHudUpdate: (s) => callbacksRef.current.onHudUpdate(s),
        onOutcome: (o, f) => callbacksRef.current.onOutcome(o, f),
        onTogglePause: () => callbacksRef.current.onTogglePause(),
        onToggleMute: () => callbacksRef.current.onToggleMute(),
        onToggleLabels: () => callbacksRef.current.onToggleLabels(),
        onToggleHudDock: () => callbacksRef.current.onToggleHudDock(),
        onStartFromTitle: () => callbacksRef.current.onStartFromTitle(),
      },
      readInitialBestScore()
    );
    controllerRef.current = ctrl;

    if (autostart) {
      ctrl.startNewRun('challenge', 1);
      document.body.dataset.state = 'playing';
    } else {
      ctrl.setGameState('title');
      document.body.dataset.state = 'title';
    }

    return () => {
      ctrl.dispose();
      audio.dispose();
      controllerRef.current = null;
      audioRef.current = null;
    };
  }, [autostart]);

  const registerLabelRef = useCallback(
    (id: string, el: HTMLDivElement | null) => {
      controllerRef.current?.setLabelElement(id, el);
    },
    []
  );

  const handleSwitchMode = (nextMode: AppMode) => {
    setAppMode(nextMode);
    setObsOpen(false);
    setExplodeFactor(0);
    setShowCover(false);
    controllerRef.current?.setAppMode(nextMode);
  };

  const handleRecordObservation = () => {
    const bio = hudSnap.biophysics;
    const actionLabel =
      bio.diaphragmDisplacement > 0.15
        ? 'Pulled Down (Inhale)'
        : bio.diaphragmDisplacement < -0.15
        ? 'Pushed Up (Exhale)'
        : 'Neutral Rest';
    const lungPct = Math.round(
      Math.min(100, Math.max(0, (bio.lungInflation / 1.05) * 100))
    );
    setObservations((prev) => [
      {
        id: Date.now(),
        action: actionLabel,
        cavityMl: Math.round(bio.cavityVolumeMl),
        pressureKpa: bio.chamberPressureKpa,
        deltaKpa: bio.pressureDeltaKpa,
        lungPct,
        seal: bio.sealIntact ? 'Airtight' : 'Broken (Leak)',
      },
      ...prev.slice(0, 11),
    ]);
  };

  const handleOutcomePrimary = () => {
    const isVictory = finalOutcome.outcome === 'victory';
    const nextStage =
      isVictory && finalOutcome.snapshot.stage < STAGES.length
        ? finalOutcome.snapshot.stage + 1
        : 1;
    handleStart('challenge', nextStage);
  };

  const handleBackToTitle = () => {
    setObsOpen(false);
    setGameState('title');
    document.body.dataset.state = 'title';
    controllerRef.current?.setGameState('title');
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0f1a24]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        data-testid="lung-canvas-mount"
        className="fixed inset-0 w-full h-full"
      />

      {gameState === 'title' && (
        <TitleScreen
          selectedMode={appMode}
          onSelectMode={(m) => setAppMode(m)}
          onStart={() => handleStart(appMode, 1)}
          bestScore={bestScore}
        />
      )}

      {gameState !== 'title' && (
        <GameHud
          appMode={appMode}
          biophysics={hudSnap.biophysics}
          challenge={hudSnap.challenge}
          muted={muted}
          showLabels={showLabels}
          showCover={showCover}
          explodeFactor={explodeFactor}
          dockCollapsed={dockCollapsed}
          hoveredTarget={hudSnap.hoveredTarget}
          onToggleDock={() => setDockCollapsed((p) => !p)}
          onToggleMute={handleToggleMute}
          onToggleLabels={handleToggleLabels}
          onTogglePause={handleTogglePause}
          onSwitchMode={handleSwitchMode}
          onHoldInhale={(held) =>
            controllerRef.current?.setVirtualHold(held ? 'inhale' : null)
          }
          onHoldExhale={(held) =>
            controllerRef.current?.setVirtualHold(held ? 'exhale' : null)
          }
          onResealPutty={() => controllerRef.current?.resealPutty()}
          onSandboxDisplacement={(val) =>
            controllerRef.current?.setSandboxDisplacement(val)
          }
          onSandboxSealToggle={() =>
            controllerRef.current?.setSandboxSealIntact(
              !hudSnap.biophysics.sealIntact
            )
          }
          onExplodeChange={(val) => {
            setExplodeFactor(val);
            controllerRef.current?.setExplodeFactor(val);
          }}
          onToggleCover={() => {
            const next = !showCover;
            setShowCover(next);
            controllerRef.current?.setShowCover(next);
          }}
          onCameraPreset={(p: CameraPreset) =>
            controllerRef.current?.setCameraPreset(p)
          }
          onOpenObservations={() => setObsOpen(true)}
          registerLabelRef={registerLabelRef}
        />
      )}

      {gameState === 'paused' && (
        <PauseModal
          onResume={handleTogglePause}
          onRestart={() => handleStart(appMode, hudSnap.challenge.stage)}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {gameState === 'gameover' && finalOutcome.outcome !== 'none' && (
        <OutcomeModal
          outcome={finalOutcome.outcome}
          snapshot={finalOutcome.snapshot}
          onPrimaryAction={handleOutcomePrimary}
          onBackToTitle={handleBackToTitle}
        />
      )}

      <ObservationDrawer
        open={obsOpen}
        biophysics={hudSnap.biophysics}
        records={observations}
        onRecordSnapshot={handleRecordObservation}
        onClose={() => setObsOpen(false)}
      />
    </main>
  );
}

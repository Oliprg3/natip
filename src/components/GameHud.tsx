import React, { useState } from 'react';
import { BiophysicsState } from '../physics/biophysics';
import { AppMode, ChallengeState, getStageConfig } from '../physics/challenge';
import { CameraPreset } from '../three/LungSceneController';

interface GameHudProps {
  appMode: AppMode;
  biophysics: BiophysicsState;
  challenge: ChallengeState;
  muted: boolean;
  showLabels: boolean;
  showCover: boolean;
  explodeFactor: number;
  dockCollapsed: boolean;
  hoveredTarget: 'diaphragm' | 'seal' | null;
  onToggleDock: () => void;
  onToggleMute: () => void;
  onToggleLabels: () => void;
  onTogglePause: () => void;
  onSwitchMode: (mode: AppMode) => void;
  onHoldInhale: (held: boolean) => void;
  onHoldExhale: (held: boolean) => void;
  onResealPutty: () => void;
  onSandboxDisplacement: (val: number) => void;
  onSandboxSealToggle: () => void;
  onExplodeChange: (val: number) => void;
  onToggleCover: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onOpenObservations: () => void;
  registerLabelRef: (id: string, el: HTMLDivElement | null) => void;
}

const LABEL_DEFS = [
  { id: 'tube', title: 'Trachea & Y-Tube', sub: 'Airway conduit' },
  { id: 'seal', title: 'Putty / Clay Seal', sub: 'Airtight collar' },
  { id: 'bottle', title: 'Plastic Bottle', sub: 'Chest cavity' },
  { id: 'lungs', title: 'Lung Balloons', sub: 'Expand via ΔP' },
  { id: 'diaphragm', title: 'Diaphragm Sheet', sub: 'Drag down to inhale' },
  { id: 'manometer', title: 'ΔP Manometer', sub: 'Chamber pressure' },
];

export const GameHud: React.FC<GameHudProps> = ({
  appMode,
  biophysics,
  challenge,
  muted,
  showLabels,
  showCover,
  explodeFactor,
  dockCollapsed,
  hoveredTarget,
  onToggleDock,
  onToggleMute,
  onToggleLabels,
  onTogglePause,
  onSwitchMode,
  onHoldInhale,
  onHoldExhale,
  onResealPutty,
  onSandboxDisplacement,
  onSandboxSealToggle,
  onExplodeChange,
  onToggleCover,
  onCameraPreset,
  onOpenObservations,
  registerLabelRef,
}) => {
  const [activePreset, setActivePreset] = useState<CameraPreset>('hero');
  const stageCfg = getStageConfig(challenge.stage);

  const oxygenInt = Math.round(challenge.oxygen);
  const deltaKpaStr =
    (biophysics.pressureDeltaKpa >= 0 ? '+' : '') +
    biophysics.pressureDeltaKpa.toFixed(1);
  const lungPct = Math.round(
    Math.min(100, Math.max(0, (biophysics.lungInflation / 1.05) * 100))
  );

  // Waveform gauge positions (0..100%)
  const currentMarkerPct = Math.min(98, Math.max(2, biophysics.lungInflation * 88));
  const targetMarkerPct = Math.min(98, Math.max(2, challenge.targetInflation * 88));
  const toleranceWidthPct = Math.min(48, stageCfg.tolerance * 176);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* 3D Projected Part Callout Labels */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {LABEL_DEFS.map((item) => (
          <div
            key={item.id}
            ref={(el) => registerLabelRef(item.id, el)}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="absolute top-0 left-0 px-2.5 py-1 rounded bg-[#0c1620]/90 border border-[#38bdf8]/45 shadow-md whitespace-nowrap transition-opacity duration-150"
          >
            <div className="text-[11px] font-semibold text-[#f1f5f9] leading-tight">
              {item.title}
            </div>
            <div className="text-[9px] text-[#7dd3fc] font-mono-tabular leading-tight">
              {item.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Top Perimeter Bar (wraps cleanly on narrow mobile screens without overlapping) */}
      <div className="fixed top-3 inset-x-3 sm:top-5 sm:inset-x-6 flex flex-wrap items-start justify-between gap-2.5 pointer-events-none">
        {/* Top-Left Status Cluster */}
        <div className="pointer-events-auto max-w-full">
          {appMode === 'challenge' ? (
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#0c1620]/92 border border-[#23384a] shadow-xl">
              {/* O2 Vitality */}
              <div className="flex items-center gap-2 pr-2.5 sm:pr-3 border-r border-[#23384a]">
                <svg viewBox="0 0 24 24" className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" aria-hidden="true">
                  <circle
                    cx="12"
                    cy="12"
                    r="10"
                    fill="#0b2538"
                    stroke={oxygenInt < 30 ? '#f97316' : '#38bdf8'}
                    strokeWidth="2"
                  />
                  <text
                    x="12"
                    y="15.5"
                    textAnchor="middle"
                    fill="#f0f9ff"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    O₂
                  </text>
                </svg>
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#7dd3fc] font-semibold">
                    Oxygen
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <div className="w-14 sm:w-20 h-2 rounded-full bg-[#162838] overflow-hidden">
                      <div
                        className="h-full transition-all duration-100"
                        style={{
                          width: `${oxygenInt}%`,
                          backgroundColor:
                            oxygenInt > 50
                              ? '#22c55e'
                              : oxygenInt > 25
                              ? '#f59e0b'
                              : '#ef4444',
                        }}
                      />
                    </div>
                    <span className="text-xs sm:text-sm font-bold font-mono-tabular text-white">
                      {oxygenInt}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Cycles Progress */}
              <div className="pr-2.5 sm:pr-3 border-r border-[#23384a]">
                <div className="text-[10px] uppercase tracking-widest text-[#94a3b8] font-semibold">
                  Stage {challenge.stage}
                </div>
                <div className="text-sm sm:text-lg font-bold font-mono-tabular text-[#f8fafc] leading-tight">
                  {challenge.cyclesCompleted} / {challenge.targetCycles}
                </div>
              </div>

              {/* Score */}
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#94a3b8] font-semibold">
                  Score
                </div>
                <div className="text-sm sm:text-lg font-bold font-mono-tabular text-[#38bdf8] leading-tight">
                  {Math.round(challenge.score)}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#0c1620]/92 border border-[#23384a] shadow-xl">
              <div className="pr-2.5 sm:pr-3 border-r border-[#23384a]">
                <div className="text-[10px] uppercase tracking-widest text-[#f59e0b] font-semibold">
                  Chamber Pressure
                </div>
                <div className="text-sm sm:text-base font-bold font-mono-tabular text-white">
                  {biophysics.chamberPressureKpa.toFixed(1)}{' '}
                  <span className="text-xs text-[#94a3b8]">kPa</span>{' '}
                  <span
                    className={`text-xs ${
                      biophysics.pressureDeltaKpa < -0.2
                        ? 'text-[#38bdf8]'
                        : biophysics.pressureDeltaKpa > 0.2
                        ? 'text-[#fb923c]'
                        : 'text-[#94a3b8]'
                    }`}
                  >
                    ({deltaKpaStr})
                  </span>
                </div>
              </div>

              <div className="pr-2.5 sm:pr-3 border-r border-[#23384a]">
                <div className="text-[10px] uppercase tracking-widest text-[#94a3b8] font-semibold">
                  Cavity Vol
                </div>
                <div className="text-sm sm:text-base font-bold font-mono-tabular text-[#f8fafc]">
                  {Math.round(biophysics.cavityVolumeMl)}{' '}
                  <span className="text-xs text-[#94a3b8]">mL</span>
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#94a3b8] font-semibold">
                  Lungs · P·V
                </div>
                <div className="text-sm sm:text-base font-bold font-mono-tabular text-[#fda4af]">
                  {lungPct}%{' '}
                  <span className="text-xs text-[#7dd3fc]">
                    · {biophysics.boylesConstantKpaL.toFixed(1)} kPa·L
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto ml-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSwitchMode(appMode === 'challenge' ? 'sandbox' : 'challenge');
            }}
            className="px-2.5 sm:px-3 h-9 sm:h-10 rounded-lg bg-[#0c1620]/92 hover:bg-[#152736] border border-[#23384a] text-xs font-semibold tracking-wide text-[#e2e8f0] cursor-pointer transition-colors"
            aria-label={
              appMode === 'challenge' ? 'Switch to Lab Sandbox' : 'Switch to Challenge Mode'
            }
          >
            {appMode === 'challenge' ? 'Lab Sandbox' : 'Challenge Mode'}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleLabels();
            }}
            aria-label={showLabels ? 'Hide 3D part labels' : 'Show 3D part labels'}
            title="Toggle Part Labels [L]"
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
              showLabels
                ? 'bg-[#0c2d42] border-[#38bdf8] text-[#7dd3fc]'
                : 'bg-[#0c1620]/92 border-[#23384a] text-[#94a3b8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7V4h16v3M9 20h6M12 4v16" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title="Toggle Audio [M]"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#0c1620]/92 hover:bg-[#152736] border border-[#23384a] text-[#cbd5e1] flex items-center justify-center cursor-pointer transition-colors"
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5 text-[#f87171]" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5 text-[#38bdf8]" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Pause simulation"
            title="Pause [P / Esc]"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#0c1620]/92 hover:bg-[#152736] border border-[#23384a] text-[#e2e8f0] flex items-center justify-center cursor-pointer transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Contextual Hover / Leak Alert Banner (non-blocking) */}
      {(challenge.sealLeakActive || (!biophysics.sealIntact && appMode === 'sandbox')) && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 pointer-events-auto">
          <div className="flex items-center gap-3 px-4 py-2 rounded-lg bg-[#451a03]/95 border border-[#f59e0b] shadow-lg">
            <span className="text-xs font-bold uppercase tracking-wider text-[#fbbf24]">
              Putty Seal Leak — Pressure Equalizing
            </span>
            <button
              type="button"
              onClick={onResealPutty}
              className="px-2.5 py-1 rounded bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0f172a] text-xs font-bold cursor-pointer"
            >
              Reseal Putty [F]
            </button>
          </div>
        </div>
      )}

      {hoveredTarget && !challenge.sealLeakActive && (
        <div className="fixed bottom-36 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="px-3 py-1 rounded bg-[#0c1620]/90 border border-[#38bdf8]/40 text-xs font-medium text-[#bae6fd]">
            {hoveredTarget === 'diaphragm'
              ? 'Drag vertically to pull or push the rubber diaphragm'
              : 'Click putty collar to toggle airtight seal'}
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 w-[min(900px,94vw)] flex flex-col items-center pointer-events-auto transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleDock();
          }}
          className="px-4 py-1 rounded-t-lg bg-[#0c1620]/95 border border-b-0 border-[#23384a] text-[11px] font-semibold tracking-wider uppercase text-[#94a3b8] hover:text-white cursor-pointer"
        >
          {dockCollapsed ? '▴ Show Controls [H]' : '▾ Hide Controls [H]'}
        </button>

        <div className="w-full rounded-xl bg-[#0c1620]/94 border border-[#23384a] px-4 py-3 shadow-2xl">
          {appMode === 'challenge' ? (
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              {/* Target Respiratory Waveform Tracker */}
              <div className="flex-1 w-full">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#e2e8f0]">
                    Target: <span className="text-[#38bdf8]">{challenge.targetPhase}</span>
                    <span className="text-[#64748b] ml-2">
                      ({stageCfg.breathsPerMinute} BPM)
                    </span>
                  </span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      challenge.inZone ? 'text-[#4ade80]' : 'text-[#fb923c]'
                    }`}
                  >
                    ΔP {deltaKpaStr} kPa · {challenge.inZone ? 'ON TARGET' : 'ADJUST'}
                  </span>
                </div>

                {/* Bar track */}
                <div className="relative h-6 rounded-md bg-[#132230] border border-[#223647] overflow-hidden">
                  {/* Target tolerance band */}
                  <div
                    className="absolute top-0 bottom-0 bg-[#0284c7]/30 border-x border-[#38bdf8]/60"
                    style={{
                      left: `calc(${targetMarkerPct}% - ${toleranceWidthPct / 2}%)`,
                      width: `${toleranceWidthPct}%`,
                    }}
                  />
                  {/* Center target line */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#7dd3fc]"
                    style={{ left: `${targetMarkerPct}%` }}
                  />
                  {/* Player lung inflation needle */}
                  <div
                    className="absolute top-0.5 bottom-0.5 w-2.5 -ml-1.25 rounded-sm transition-colors"
                    style={{
                      left: `${currentMarkerPct}%`,
                      backgroundColor: challenge.inZone ? '#4ade80' : '#f43f5e',
                    }}
                  />
                </div>
              </div>

              {/* Direct Tactile Breathe & Reseal Controls */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onPointerDown={() => onHoldInhale(true)}
                  onPointerUp={() => onHoldInhale(false)}
                  onPointerLeave={() => onHoldInhale(false)}
                  className="px-3.5 py-2 rounded-lg bg-[#0369a1] hover:bg-[#0284c7] active:bg-[#075985] text-white text-xs font-semibold cursor-pointer border border-[#38bdf8]/40"
                >
                  Pull Down · Inhale [↓]
                </button>
                <button
                  type="button"
                  onPointerDown={() => onHoldExhale(true)}
                  onPointerUp={() => onHoldExhale(false)}
                  onPointerLeave={() => onHoldExhale(false)}
                  className="px-3.5 py-2 rounded-lg bg-[#9a3412] hover:bg-[#c2410c] active:bg-[#7c2d12] text-white text-xs font-semibold cursor-pointer border border-[#fb923c]/40"
                >
                  Push Up · Exhale [↑]
                </button>
                <button
                  type="button"
                  onClick={onResealPutty}
                  disabled={!challenge.sealLeakActive}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    challenge.sealLeakActive
                      ? 'bg-[#d97706] hover:bg-[#f59e0b] text-[#0f172a] border-[#fde68a] cursor-pointer'
                      : 'bg-[#132230] text-[#475569] border-[#1e2f3e] cursor-default'
                  }`}
                >
                  Reseal [F]
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Row 1: Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex items-center gap-3 text-xs">
                  <span className="w-24 font-semibold text-[#cbd5e1] shrink-0">
                    Diaphragm
                  </span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.02}
                    value={biophysics.targetDisplacement}
                    onChange={(e) => onSandboxDisplacement(parseFloat(e.target.value))}
                    className="lab-slider flex-1"
                  />
                  <span className="w-16 text-right font-mono-tabular text-[#38bdf8]">
                    {biophysics.targetDisplacement >= 0 ? 'Pull ' : 'Push '}
                    {Math.round(Math.abs(biophysics.targetDisplacement) * 100)}%
                  </span>
                </label>

                <label className="flex items-center gap-3 text-xs">
                  <span className="w-24 font-semibold text-[#cbd5e1] shrink-0">
                    Explode View
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodeFactor}
                    onChange={(e) => onExplodeChange(parseFloat(e.target.value))}
                    className="lab-slider flex-1"
                  />
                  <span className="w-12 text-right font-mono-tabular text-[#94a3b8]">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                </label>
              </div>

              {/* Row 2: Apparatus & Camera Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1b2c3b]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onSandboxSealToggle}
                    className={`px-3 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
                      biophysics.sealIntact
                        ? 'bg-[#0c2d42] border-[#38bdf8]/60 text-[#7dd3fc]'
                        : 'bg-[#451a03] border-[#f59e0b] text-[#fbbf24]'
                    }`}
                  >
                    Putty Seal: {biophysics.sealIntact ? 'Airtight' : 'Broken (Leak)'}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleCover}
                    className={`px-3 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
                      showCover
                        ? 'bg-[#0c2d42] border-[#38bdf8]/60 text-[#7dd3fc]'
                        : 'bg-[#132230] border-[#263c4f] text-[#94a3b8]'
                    }`}
                  >
                    Protective Cover: {showCover ? 'On' : 'Off'}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenObservations}
                    className="px-3 py-1.5 rounded text-xs font-semibold bg-[#132230] hover:bg-[#1b3044] border border-[#263c4f] text-[#e2e8f0] cursor-pointer"
                  >
                    Observation Table
                  </button>
                </div>

                {/* Camera Presets */}
                <div className="flex items-center gap-1.5">
                  {(['hero', 'closeup', 'manometer', 'side'] as CameraPreset[]).map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setActivePreset(preset);
                          onCameraPreset(preset);
                        }}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold capitalize border cursor-pointer ${
                          activePreset === preset
                            ? 'bg-[#0284c7] border-[#38bdf8] text-white'
                            : 'bg-[#132230] border-[#23384a] text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

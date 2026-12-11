import React from 'react';
import { AppMode } from '../physics/challenge';

interface TitleScreenProps {
  selectedMode: AppMode;
  onSelectMode: (mode: AppMode) => void;
  onStart: () => void;
  bestScore: number;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedMode,
  onSelectMode,
  onStart,
  bestScore,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 md:p-14 pointer-events-none"
      aria-label="Title screen"
    >
      {/* Top spacer */}
      <div />

      {/* Left-third calm negative-space lockup */}
      <div className="max-w-[440px] pointer-events-auto">
        {/* Bespoke inline SVG Title Emblem & Lockup */}
        <div className="mb-6">
          <svg
            viewBox="0 0 380 128"
            className="w-full max-w-[360px] h-auto overflow-visible"
            role="img"
            aria-label="BreathLab 3D Biophysics Lung Model"
          >
            {/* Anatomical Trachea & Twin Lung Crest */}
            <g transform="translate(6, 12)">
              <rect
                x="0"
                y="0"
                width="68"
                height="86"
                rx="14"
                fill="rgba(16, 30, 42, 0.85)"
                stroke="#38bdf8"
                strokeWidth="1.75"
              />
              {/* Trachea tube */}
              <path
                d="M34 10 L34 34 M34 34 L21 44 M34 34 L47 44"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Left & Right lung lobes */}
              <path
                d="M21 43 C12 45 10 62 15 69 C20 75 28 70 28 58 C28 49 25 43 21 43 Z"
                fill="#e64860"
                stroke="#fda4af"
                strokeWidth="1.2"
              />
              <path
                d="M47 43 C56 45 58 62 53 69 C48 75 40 70 40 58 C40 49 43 43 47 43 Z"
                fill="#e64860"
                stroke="#fda4af"
                strokeWidth="1.2"
              />
              {/* Diaphragm arc */}
              <path
                d="M12 77 Q34 69 56 77"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </g>

            {/* Title Typography Lockup */}
            <text
              x="92"
              y="46"
              fill="#f1f5f9"
              fontFamily="Instrument Sans, sans-serif"
              fontWeight="700"
              fontSize="38"
              letterSpacing="-0.03em"
            >
              BREATHLAB
            </text>
            <text
              x="312"
              y="46"
              fill="#38bdf8"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
              fontSize="24"
            >
              3D
            </text>
            <line
              x1="92"
              y1="58"
              x2="346"
              y2="58"
              stroke="rgba(56, 189, 248, 0.38)"
              strokeWidth="1.5"
            />
            <text
              x="92"
              y="80"
              fill="#94a3b8"
              fontFamily="Instrument Sans, sans-serif"
              fontWeight="600"
              fontSize="14.5"
              letterSpacing="0.06em"
            >
              BIOPHYSICS LUNG MODEL
            </text>
            <text
              x="92"
              y="100"
              fill="#64748b"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="500"
              fontSize="11.5"
            >
              PRESSURE · VOLUME · BOYLE’S LAW
            </text>
          </svg>
        </div>

        {/* Mode selection buttons */}
        <div className="grid grid-cols-2 gap-2.5 mb-5" role="group" aria-label="Select lab mode">
          <button
            type="button"
            onClick={() => onSelectMode('challenge')}
            className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
              selectedMode === 'challenge'
                ? 'bg-[#0c2d42] border-[#38bdf8] text-[#f0f9ff]'
                : 'bg-[#101c26]/90 border-[#283b4c] text-[#94a3b8] hover:border-[#4b6982]'
            }`}
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-[#38bdf8]">
              Game Mode
            </div>
            <div className="text-sm font-semibold mt-0.5">Respiration Challenge</div>
          </button>

          <button
            type="button"
            onClick={() => onSelectMode('sandbox')}
            className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
              selectedMode === 'sandbox'
                ? 'bg-[#0c2d42] border-[#38bdf8] text-[#f0f9ff]'
                : 'bg-[#101c26]/90 border-[#283b4c] text-[#94a3b8] hover:border-[#4b6982]'
            }`}
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-[#f59e0b]">
              Open Lab
            </div>
            <div className="text-sm font-semibold mt-0.5">3D Apparatus Sandbox</div>
          </button>
        </div>

        {/* Primary Start CTA */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="px-7 py-3.5 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] active:bg-[#0369a1] text-white font-semibold text-base tracking-wide border border-[#7dd3fc]/50 shadow-lg transition-colors cursor-pointer"
          >
            {selectedMode === 'challenge' ? 'Start Challenge' : 'Open Lab Bench'}
          </button>

          {bestScore > 0 && (
            <div className="px-3.5 py-2 rounded-lg bg-[#101c26]/90 border border-[#233544]">
              <div className="text-[10px] uppercase tracking-widest text-[#64748b] font-semibold">
                Best Score
              </div>
              <div className="text-lg font-bold font-mono-tabular text-[#e2e8f0]">
                {bestScore}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Single flat, borderless control-hint line at bottom safe margin */}
      <div className="text-xs sm:text-sm text-[#e2e8f0] font-medium tracking-wide hud-text-shadow">
        Drag Diaphragm · W/S or ↑/↓ Breathe · F Reseal Putty · Orbit Drag · Esc Pause
      </div>
    </div>
  );
};

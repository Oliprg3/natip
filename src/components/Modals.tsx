import React from 'react';
import { BiophysicsState } from '../physics/biophysics';
import { ChallengeState, GameOutcome, STAGES } from '../physics/challenge';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onBackToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#060b11]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Simulation paused"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#0e1924] border border-[#2a4156] p-6 shadow-2xl">
        <h2 className="text-xl font-bold text-white tracking-tight">Simulation Paused</h2>
        <p className="text-sm text-[#94a3b8] mt-1">
          Press Escape or P at any time to resume the experiment.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] text-white font-semibold text-sm cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-lg bg-[#162635] hover:bg-[#1e3346] border border-[#2c4358] text-[#e2e8f0] font-semibold text-sm cursor-pointer"
          >
            Restart Stage
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2.5 rounded-lg bg-transparent hover:bg-[#162635] border border-[#23384a] text-[#94a3b8] font-semibold text-sm cursor-pointer"
          >
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
};

interface OutcomeModalProps {
  outcome: GameOutcome;
  snapshot: ChallengeState;
  onPrimaryAction: () => void;
  onBackToTitle: () => void;
}

export const OutcomeModal: React.FC<OutcomeModalProps> = ({
  outcome,
  snapshot,
  onPrimaryAction,
  onBackToTitle,
}) => {
  const isVictory = outcome === 'victory';
  const hasNextStage = isVictory && snapshot.stage < STAGES.length;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#060b11]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Stage clear' : 'Oxygen depleted'}
    >
      <div className="w-full max-w-md rounded-xl bg-[#0e1924] border border-[#2a4156] p-6 shadow-2xl">
        <div
          className={`text-xs font-bold uppercase tracking-widest ${
            isVictory ? 'text-[#4ade80]' : 'text-[#f87171]'
          }`}
        >
          {isVictory ? `Stage ${snapshot.stage} Complete` : 'Experiment Halted'}
        </div>
        <h2 className="text-2xl font-bold text-white mt-1">
          {isVictory ? 'Respiration Target Achieved' : 'Oxygen Saturation Depleted'}
        </h2>
        <p className="text-sm text-[#94a3b8] mt-1.5">
          {isVictory
            ? 'Pressure changes inside the bottle reliably drove airflow into and out of the lung balloons.'
            : 'Match the diaphragm movement to the target wave and seal any putty leaks promptly.'}
        </p>

        {/* Mastery / Progress Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5 mt-5">
          <div className="p-3 rounded-lg bg-[#132230] border border-[#223647]">
            <div className="text-[10px] uppercase tracking-wider text-[#64748b] font-semibold">
              Score
            </div>
            <div className="text-lg font-bold font-mono-tabular text-[#38bdf8] mt-0.5">
              {Math.round(snapshot.score)}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#132230] border border-[#223647]">
            <div className="text-[10px] uppercase tracking-wider text-[#64748b] font-semibold">
              Accuracy
            </div>
            <div className="text-lg font-bold font-mono-tabular text-white mt-0.5">
              {snapshot.accuracyPct}%
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#132230] border border-[#223647]">
            <div className="text-[10px] uppercase tracking-wider text-[#64748b] font-semibold">
              Cycles
            </div>
            <div className="text-lg font-bold font-mono-tabular text-[#4ade80] mt-0.5">
              {snapshot.cyclesCompleted}/{snapshot.targetCycles}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPrimaryAction}
            className="flex-1 py-2.5 px-4 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] text-white font-semibold text-sm cursor-pointer"
          >
            {hasNextStage ? `Next: Stage ${snapshot.stage + 1}` : 'Play Again'}
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="py-2.5 px-4 rounded-lg bg-[#162635] hover:bg-[#1e3346] border border-[#2c4358] text-[#cbd5e1] font-semibold text-sm cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};

export interface ObservationRecord {
  id: number;
  action: string;
  cavityMl: number;
  pressureKpa: number;
  deltaKpa: number;
  lungPct: number;
  seal: string;
}

interface ObservationDrawerProps {
  open: boolean;
  biophysics: BiophysicsState;
  records: ObservationRecord[];
  onRecordSnapshot: () => void;
  onClose: () => void;
}

export const ObservationDrawer: React.FC<ObservationDrawerProps> = ({
  open,
  biophysics,
  records,
  onRecordSnapshot,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#060b11]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Biophysics observation table"
    >
      <div className="w-full max-w-2xl rounded-xl bg-[#0e1924] border border-[#2a4156] p-5 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1f3344]">
          <div>
            <h2 className="text-lg font-bold text-white">
              Biophysics Observation Table & Boyle’s Law
            </h2>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Pulling the diaphragm down increases chest volume, dropping pressure below 101.3 kPa so air flows in.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded bg-[#162635] hover:bg-[#1f3548] text-xs font-semibold text-[#cbd5e1] cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Live snapshot action */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-[#1f3344]">
          <div className="text-xs font-mono-tabular text-[#cbd5e1]">
            Live: V={Math.round(biophysics.cavityVolumeMl)} mL · P=
            {biophysics.chamberPressureKpa.toFixed(1)} kPa · ΔP=
            {biophysics.pressureDeltaKpa.toFixed(1)} kPa · P·V=
            {biophysics.boylesConstantKpaL.toFixed(1)} kPa·L
          </div>
          <button
            type="button"
            onClick={onRecordSnapshot}
            className="px-3.5 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] text-white text-xs font-semibold cursor-pointer"
          >
            Record Observation
          </button>
        </div>

        {/* Table */}
        <div className="overflow-auto mt-3 flex-1">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="text-[#94a3b8] border-b border-[#223647]">
                <th className="py-2 pr-2 font-semibold">Diaphragm State</th>
                <th className="py-2 px-2 font-semibold">Cavity Vol</th>
                <th className="py-2 px-2 font-semibold">Chamber P</th>
                <th className="py-2 px-2 font-semibold">ΔP</th>
                <th className="py-2 px-2 font-semibold">Lungs</th>
                <th className="py-2 pl-2 font-semibold">Putty Seal</th>
              </tr>
            </thead>
            <tbody className="font-mono-tabular text-[#e2e8f0]">
              {records.map((r) => (
                <tr key={r.id} className="border-b border-[#182836]">
                  <td className="py-2 pr-2 font-sans">{r.action}</td>
                  <td className="py-2 px-2">{r.cavityMl} mL</td>
                  <td className="py-2 px-2">{r.pressureKpa.toFixed(1)} kPa</td>
                  <td className="py-2 px-2">
                    {r.deltaKpa >= 0 ? '+' : ''}
                    {r.deltaKpa.toFixed(1)} kPa
                  </td>
                  <td className="py-2 px-2">{r.lungPct}%</td>
                  <td className="py-2 pl-2 font-sans">{r.seal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

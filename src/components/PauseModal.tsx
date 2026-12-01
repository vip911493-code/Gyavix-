import React from 'react';
import { motion } from 'motion/react';
import { Home, Layers, Play, RotateCcw, Settings } from 'lucide-react';

interface PauseModalProps {
  levelNumber: number;
  levelName: string;
  isBoss?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onOpenLevels: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  levelNumber,
  levelName,
  isBoss = false,
  onResume,
  onRestart,
  onOpenLevels,
  onOpenSettings,
  onMainMenu,
}) => {
  const code = String(isBoss ? Math.max(1, levelNumber - 100) : levelNumber).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-30 safe-area-screen flex items-center justify-center bg-[#04070e]/88">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-sm bg-[#081020] border border-cyan-500/45 rounded-2xl p-6 shadow-[0_0_45px_rgba(6,182,212,0.18)]"
      >
        <div className="text-center pb-4 border-b border-cyan-500/20">
          <div className={`text-xs font-display font-semibold tracking-wider ${isBoss ? 'text-rose-400' : 'text-cyan-400'}`}>
            {isBoss ? `BOSS ARENA ${code}` : `SECTOR ${code}`} · {levelName.toUpperCase()}
          </div>
          <h2 className="font-display font-bold text-2xl text-slate-100 mt-1 tracking-wide">
            PAUSED
          </h2>
        </div>

        <div className="flex flex-col gap-2.5 mt-5">
          <button
            type="button"
            onClick={onResume}
            className="flex items-center justify-center gap-2 w-full min-h-[48px] py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 active:scale-[0.97] text-slate-950 font-display font-bold text-sm tracking-wide transition-all cursor-pointer touch-manipulation"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>RESUME</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex items-center justify-center gap-2 w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-[#0e1a30] hover:bg-[#142544] active:scale-[0.97] border border-slate-700 hover:border-amber-400/50 text-slate-100 font-display font-semibold text-sm transition-all cursor-pointer touch-manipulation"
          >
            <RotateCcw className="w-4 h-4 text-amber-400" />
            <span>{isBoss ? 'RESTART BOSS FIGHT' : 'RESTART SECTOR'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenLevels}
            className="flex items-center justify-center gap-2 w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-[#0e1a30] hover:bg-[#142544] active:scale-[0.97] border border-slate-700 hover:border-cyan-400/50 text-slate-100 font-display font-semibold text-sm transition-all cursor-pointer touch-manipulation"
          >
            <Layers className="w-4 h-4 text-cyan-400" />
            <span>SELECT SECTOR</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center justify-center gap-2 w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-[#0e1a30] hover:bg-[#142544] active:scale-[0.97] border border-slate-700 hover:border-slate-500 text-slate-100 font-display font-semibold text-sm transition-all cursor-pointer touch-manipulation"
          >
            <Settings className="w-4 h-4 text-sky-400" />
            <span>SETTINGS</span>
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="flex items-center justify-center gap-2 w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-transparent hover:bg-slate-900 active:scale-[0.97] border border-slate-800 text-slate-300 font-display font-semibold text-sm transition-all cursor-pointer touch-manipulation"
          >
            <Home className="w-4 h-4" />
            <span>MAIN MENU</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};

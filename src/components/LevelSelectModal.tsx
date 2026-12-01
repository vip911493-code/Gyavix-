import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Gem,
  Lock,
  Play,
  Star,
  X,
} from 'lucide-react';
import { CHAPTERS, LEVELS } from '../game/levels';
import {
  getCompletedCount,
  getLevelStat,
  getTotalStars,
  isLevelUnlocked,
} from '../game/storage';
import { SaveData } from '../game/types';

interface LevelSelectModalProps {
  saveData: SaveData;
  onSelectLevel: (levelId: string) => void;
  onClose: () => void;
}

const PAGE_SIZE = 10;

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  saveData,
  onSelectLevel,
  onClose,
}) => {
  const initialPage = saveData.highestUnlocked > PAGE_SIZE ? 1 : 0;
  const [page, setPage] = useState(initialPage);

  const totalPages = Math.ceil(LEVELS.length / PAGE_SIZE);
  const visibleLevels = LEVELS.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const totalStars = getTotalStars(saveData);
  const maxStars = LEVELS.length * 3;
  const completedCount = getCompletedCount(saveData);
  const completionPct = Math.round((completedCount / LEVELS.length) * 100);

  return (
    <div className="fixed inset-0 z-30 safe-area-screen flex items-center justify-center bg-[#04070e]/92">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-5xl max-h-[94dvh] flex flex-col bg-[#081020] border border-cyan-500/40 rounded-2xl p-4 sm:p-6 shadow-[0_0_50px_rgba(6,182,212,0.16)]"
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-cyan-500/20">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back from level selection"
              className="flex items-center gap-1 min-h-[40px] px-2.5 rounded-lg bg-[#0d1930] border border-slate-700 text-slate-200 hover:border-cyan-400 hover:text-white active:scale-95 text-xs font-display font-semibold cursor-pointer shrink-0 touch-manipulation"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>BACK</span>
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-lg sm:text-2xl text-slate-100 tracking-wide">
                  SECTOR SELECT
                </span>
                <span className="text-xs font-mono-num px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-300">
                  {LEVELS.length} SECTORS
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {page === 0
                  ? `${CHAPTERS[0].name} & ${CHAPTERS[1].name}`
                  : `${CHAPTERS[2].name} & ${CHAPTERS[3].name}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 bg-[#0c172c] border border-slate-700/80 rounded-lg px-3 py-1.5">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span className="font-mono-num text-xs sm:text-sm font-bold text-slate-100">
                {totalStars}/{maxStars}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 bg-[#0c172c] border border-slate-700/80 rounded-lg px-3 py-1.5">
              <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-300">
                {saveData.coins.toLocaleString()}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close level selection"
              className="flex items-center justify-center w-11 h-11 rounded-lg bg-[#0d1930] border border-slate-700 hover:border-cyan-400 text-slate-300 hover:text-white active:scale-95 transition-all cursor-pointer shrink-0 touch-manipulation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 10-slot Page Grid (5x2 on desktop/landscape mobile, 2x5 on portrait) */}
        <div className="flex-1 overflow-y-auto py-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
            {visibleLevels.map((lvl) => {
              const unlocked = isLevelUnlocked(saveData, lvl.number);
              const stat = getLevelStat(saveData, lvl.id);
              const numLabel = String(lvl.number).padStart(2, '0');

              return (
                <button
                  key={lvl.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && onSelectLevel(lvl.id)}
                  className={`group relative flex flex-col justify-between text-left rounded-xl p-3 border transition-all min-h-[132px] sm:min-h-[146px] ${
                    unlocked
                      ? stat.completed
                        ? 'bg-[#0c1a33] border-cyan-400/55 hover:border-cyan-300 hover:bg-[#102242] cursor-pointer shadow-[0_0_18px_rgba(34,211,238,0.1)]'
                        : 'bg-[#0e1b35] border-sky-400/75 hover:border-cyan-300 hover:bg-[#13264a] cursor-pointer shadow-[0_0_22px_rgba(56,189,248,0.16)]'
                      : 'bg-[#0a101d]/85 border-slate-800/90 opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-display font-bold text-base sm:text-lg leading-none ${
                          unlocked ? 'text-cyan-300' : 'text-slate-500'
                        }`}
                      >
                        {numLabel}
                      </span>

                      {!unlocked ? (
                        <Lock className="w-4 h-4 text-slate-500" />
                      ) : stat.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <span className="w-6 h-6 rounded-md bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center group-hover:bg-cyan-400 group-hover:text-slate-950 text-cyan-300 transition-colors">
                          <Play className="w-3 h-3 fill-current" />
                        </span>
                      )}
                    </div>

                    <div
                      className={`font-display font-bold text-xs sm:text-sm mt-2 leading-tight line-clamp-2 ${
                        unlocked ? 'text-slate-100' : 'text-slate-500'
                      }`}
                    >
                      {lvl.name}
                    </div>

                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {lvl.difficulty}
                    </div>
                  </div>

                  {/* Bottom Stats: Stars + Crystals + Best Score */}
                  <div className="mt-2.5 pt-2 border-t border-slate-800/80">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= stat.stars
                                ? 'text-amber-400 fill-amber-400'
                                : unlocked
                                  ? 'text-slate-700'
                                  : 'text-slate-800'
                            }`}
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-1 text-[11px] font-mono-num text-sky-300">
                        <Gem className="w-3 h-3" />
                        <span>
                          {stat.bestCrystals}/{lvl.crystals.length}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono-num mt-1">
                      <span className="text-slate-500">BEST</span>
                      <span className={stat.bestScore > 0 ? 'text-cyan-200 font-semibold' : 'text-slate-600'}>
                        {stat.bestScore > 0 ? stat.bestScore.toLocaleString() : unlocked ? 'READY' : 'LOCKED'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Pagination & Campaign Progress */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-cyan-500/20">
          {/* Progress Bar */}
          <div className="flex items-center gap-3 min-w-[180px]">
            <span className="font-mono-num text-xs font-bold text-cyan-300">
              {completionPct}%
            </span>
            <div className="w-28 sm:w-40 h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-sky-500 transition-all"
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <span className="text-xs text-slate-400">
              {completedCount}/{LEVELS.length} Cleared
            </span>
          </div>

          {/* Page Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              aria-label="Previous sectors page"
              className="flex items-center justify-center w-11 h-11 rounded-lg bg-[#0d1930] border border-cyan-500/35 text-cyan-200 disabled:opacity-35 disabled:cursor-not-allowed hover:border-cyan-300 active:scale-95 transition-all cursor-pointer touch-manipulation"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1.5">
              {Array.from({ length: totalPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-pressed={page === idx}
                  onClick={() => setPage(idx)}
                  className={`px-3 h-11 rounded-lg font-display font-bold text-xs active:scale-95 transition-all cursor-pointer touch-manipulation ${
                    page === idx
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-[#0d1930] border border-slate-700 text-slate-300 hover:border-cyan-400/60'
                  }`}
                >
                  {idx === 0 ? '01–10' : '11–20'}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              aria-label="Next sectors page"
              className="flex items-center justify-center w-11 h-11 rounded-lg bg-[#0d1930] border border-cyan-500/35 text-cyan-200 disabled:opacity-35 disabled:cursor-not-allowed hover:border-cyan-300 active:scale-95 transition-all cursor-pointer touch-manipulation"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

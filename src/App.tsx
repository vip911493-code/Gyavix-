import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { BossHudOverlay } from './components/BossHudOverlay';
import { BossSelectModal } from './components/BossSelectModal';
import { FailedModal } from './components/FailedModal';
import { GameHud } from './components/GameHud';
import { LevelSelectModal } from './components/LevelSelectModal';
import { MainMenu } from './components/MainMenu';
import { MobileControls } from './components/MobileControls';
import { PauseModal } from './components/PauseModal';
import { PowerBar } from './components/PowerBar';
import { RewardsModal } from './components/RewardsModal';
import { SettingsModal } from './components/SettingsModal';
import { ShopModal } from './components/ShopModal';
import { VictoryModal } from './components/VictoryModal';
import { MusicTrack, soundEngine } from './game/audio';
import { BOSS_DEFS, getBossLevelById, isBossUnlocked } from './game/bosses';
import {
  canClaimDailyToday,
  claimAchievementReward,
  claimDailyReward,
  DEFAULT_UNLOCKED_POWERS,
  equipShopItem,
  getClaimableAchievementsCount,
  getLevelCoins,
  POWER_DEFS,
  POWER_ORDER,
  purchaseShopItem,
  reconcileUnlockedPowers,
  SHOP_ITEMS,
} from './game/economy';
import {
  enterGameMode,
  exitImmersiveMode,
  isFullscreenActive,
  requestScreenWakeLock,
  useViewportOrientation,
} from './game/fullscreen';
import { GravitySceneEngine } from './game/GravitySceneEngine';
import { LEVELS } from './game/levels';
import {
  computeHighestUnlocked,
  DEFAULT_SAVE,
  getCompletedCount,
  getLevelStat,
  getTotalStars,
  loadSaveData,
  writeSaveData,
} from './game/storage';
import {
  AchievementDef,
  BossId,
  DailyRewardTier,
  FailSummary,
  GamePhase,
  GameSettings,
  GravityDir,
  HudSnapshot,
  PowerId,
  SaveData,
  ShopCategory,
  ShopItem,
  VictorySummary,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  levelId: LEVELS[0].id,
  levelNumber: LEVELS[0].number,
  levelName: LEVELS[0].name,
  objective: LEVELS[0].objective,
  score: 0,
  crystalsCollected: 0,
  totalCrystals: LEVELS[0].crystals.length,
  coinsCollected: 0,
  totalCoins: getLevelCoins(LEVELS[0]).length,
  sessionCoinsEarned: 0,
  gravity: LEVELS[0].initialGravity,
  elapsedTime: 0,
  deaths: 0,
  shields: 3,
  maxShields: 3,
  switchesActive: 0,
  totalSwitches: LEVELS[0].switches?.length ?? 0,
  portalLocked: Boolean(
    (LEVELS[0].portalUnlockSwitches && LEVELS[0].portalUnlockSwitches.length > 0) ||
      (LEVELS[0].portalRequiredCrystals && LEVELS[0].portalRequiredCrystals > 0),
  ),
  portalStatusNote: null,
  activeCueTitle: null,
  activeCueSubtitle: null,
  boss: null,
  powers: POWER_ORDER.map((id) => ({
    id,
    unlocked: DEFAULT_UNLOCKED_POWERS.includes(id),
    cooldownRemaining: 0,
    cooldownTotal: POWER_DEFS[id].cooldown,
    activeRemaining: 0,
    activeTotal: POWER_DEFS[id].duration,
  })),
  shieldActive: false,
  timeFrozen: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GravitySceneEngine | null>(null);
  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const saveDataRef = useRef<SaveData>(saveData);
  saveDataRef.current = saveData;

  const viewport = useViewportOrientation(saveData.settings.preferLandscape);
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [activeLevelIndex, setActiveLevelIndex] = useState(0);
  const [activeBossId, setActiveBossId] = useState<BossId | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [victorySummary, setVictorySummary] = useState<VictorySummary | null>(null);
  const [failSummary, setFailSummary] = useState<FailSummary | null>(null);
  const [showLevels, setShowLevels] = useState(false);
  const [showBosses, setShowBosses] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [shopInitialCategory, setShopInitialCategory] = useState<ShopCategory>('skins');
  const [showRewards, setShowRewards] = useState(false);
  const [rewardsInitialTab, setRewardsInitialTab] = useState<'daily' | 'achievements'>('daily');
  const [showSettings, setShowSettings] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [transitionVeil, setTransitionVeil] = useState<string | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const autoPausedByPortraitRef = useRef(false);
  const victoryAwardedRef = useRef(false);
  const portraitBlocked = viewport.isPortraitBlocked && saveData.settings.preferLandscape;

  const triggerTransitionVeil = useCallback((label?: string) => {
    if (transitionTimerRef.current !== null) {
      clearTimeout(transitionTimerRef.current);
    }
    setTransitionVeil(label ?? '');
    transitionTimerRef.current = window.setTimeout(() => {
      setTransitionVeil(null);
      transitionTimerRef.current = null;
    }, 280);
  }, []);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  // Sync sound engine & graphics quality with settings
  useEffect(() => {
    soundEngine.setSfxVolume(saveData.settings.sfxVolume);
    soundEngine.setSfxEnabled(saveData.settings.sfxEnabled);
    soundEngine.setMusicVolume(saveData.settings.musicVolume);
    soundEngine.setMusicEnabled(saveData.settings.musicEnabled);
    engineRef.current?.setCameraMode(saveData.settings.cameraMode);
    engineRef.current?.setGraphicsQuality(saveData.settings.graphicsQuality);
  }, [saveData.settings]);

  // Apply selected character skin, armor set, colors, and energy effect live
  useEffect(() => {
    engineRef.current?.setAppearance(saveData.equipped);
  }, [saveData.equipped]);

  // Sync unlocked Special Gravity Powers live
  useEffect(() => {
    engineRef.current?.setUnlockedPowers(saveData.unlockedPowers);
  }, [saveData.unlockedPowers]);

  const handleToggleFullscreen = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    if (viewport.isFullscreen) {
      void exitImmersiveMode();
    } else {
      void enterGameMode(saveData.settings.preferLandscape);
    }
  }, [viewport.isFullscreen, saveData.settings.preferLandscape]);

  const handleVictory = useCallback((summary: VictorySummary) => {
    if (victoryAwardedRef.current) return;
    victoryAwardedRef.current = true;

    const prev = saveDataRef.current;
    const isBoss = Boolean(summary.isBoss && summary.bossId);

    const newCoinIds = summary.collectedCoinIds.filter(
      (id) => !prev.claimedCoinIds.includes(id),
    );
    const newCrystalIds = summary.collectedCrystalIds.filter(
      (id) => !prev.claimedCrystalIds.includes(id),
    );

    const collectibleCoinsEarned = newCoinIds.length * 15;
    const skippedDuplicateCoins = summary.collectedCoinIds.length - newCoinIds.length;
    const skippedDuplicateCrystals =
      summary.collectedCrystalIds.length - newCrystalIds.length;

    let isNewBest = false;
    let crystalsEarned = newCrystalIds.length;
    let firstClearBonusCoins = 0;
    let completionCoinsEarned = 0;
    let duplicateRewardsPrevented =
      skippedDuplicateCoins > 0 || skippedDuplicateCrystals > 0;

    let nextLevelStats = prev.levelStats;
    let nextHighestUnlocked = prev.highestUnlocked;
    let nextClaimedClearBonuses = prev.claimedClearBonuses;
    let nextClaimedStarRewards = prev.claimedStarRewards;
    let nextBossStats = prev.bossStats;
    let nextDefeatedBossIds = prev.defeatedBossIds;

    if (isBoss && summary.bossId) {
      const bossDef = BOSS_DEFS.find((b) => b.id === summary.bossId);
      const prevBossStat = prev.bossStats[summary.bossId];
      isNewBest = summary.totalScore > (prevBossStat?.bestScore ?? 0);
      const alreadyDefeated =
        Boolean(prevBossStat?.defeated) || prev.defeatedBossIds.includes(summary.bossId);

      firstClearBonusCoins = !alreadyDefeated && bossDef ? bossDef.firstClearBonusCoins : 0;
      completionCoinsEarned = bossDef ? bossDef.rewardCoins : 250;
      crystalsEarned += !alreadyDefeated && bossDef
        ? bossDef.rewardCrystals
        : bossDef
          ? Math.max(1, Math.floor(bossDef.rewardCrystals / 3))
          : 2;
      duplicateRewardsPrevented = duplicateRewardsPrevented || alreadyDefeated;

      nextBossStats = {
        ...prev.bossStats,
        [summary.bossId]: {
          defeated: true,
          bestScore: Math.max(prevBossStat?.bestScore ?? 0, summary.totalScore),
          bestTime:
            prevBossStat?.bestTime && prevBossStat.bestTime > 0
              ? Math.min(prevBossStat.bestTime, summary.elapsedTime)
              : summary.elapsedTime,
          victories: (prevBossStat?.victories ?? 0) + 1,
        },
      };
      nextDefeatedBossIds = prev.defeatedBossIds.includes(summary.bossId)
        ? prev.defeatedBossIds
        : [...prev.defeatedBossIds, summary.bossId];
    } else {
      const prevStat = getLevelStat(prev, summary.levelId);
      isNewBest = summary.totalScore > prevStat.bestScore;
      const alreadyCleared = prev.claimedClearBonuses.includes(summary.levelId);
      firstClearBonusCoins = alreadyCleared ? 0 : 60 + summary.levelNumber * 10;

      const prevRewardedStars = prev.claimedStarRewards[summary.levelId] ?? 0;
      const deltaStars = Math.max(0, summary.stars - prevRewardedStars);
      completionCoinsEarned =
        deltaStars * 25 + newCrystalIds.length * 20 + (alreadyCleared ? 15 : 25);
      duplicateRewardsPrevented = duplicateRewardsPrevented || alreadyCleared;

      nextLevelStats = {
        ...prev.levelStats,
        [summary.levelId]: {
          completed: true,
          bestScore: Math.max(prevStat.bestScore, summary.totalScore),
          bestCrystals: Math.max(prevStat.bestCrystals, summary.crystalsCollected),
          bestTime:
            prevStat.bestTime > 0
              ? Math.min(prevStat.bestTime, summary.elapsedTime)
              : summary.elapsedTime,
          stars: Math.max(prevStat.stars, summary.stars),
        },
      };
      nextHighestUnlocked = computeHighestUnlocked(
        nextLevelStats,
        Math.max(prev.highestUnlocked, summary.levelNumber + 1),
      );
      nextClaimedClearBonuses = alreadyCleared
        ? prev.claimedClearBonuses
        : [...prev.claimedClearBonuses, summary.levelId];
      nextClaimedStarRewards = {
        ...prev.claimedStarRewards,
        [summary.levelId]: Math.max(prevRewardedStars, summary.stars),
      };
    }

    const coinsEarned =
      collectibleCoinsEarned + firstClearBonusCoins + completionCoinsEarned;

    const mergedGravityDirs = Array.from(
      new Set([...prev.stats.usedGravityDirs, ...summary.usedGravityDirs]),
    );

    const draftSave: SaveData = {
      ...prev,
      coins: prev.coins + coinsEarned,
      crystals: prev.crystals + crystalsEarned,
      highestUnlocked: nextHighestUnlocked,
      levelStats: nextLevelStats,
      bossStats: nextBossStats,
      defeatedBossIds: nextDefeatedBossIds,
      claimedClearBonuses: nextClaimedClearBonuses,
      claimedStarRewards: nextClaimedStarRewards,
      claimedCoinIds:
        newCoinIds.length > 0
          ? [...prev.claimedCoinIds, ...newCoinIds]
          : prev.claimedCoinIds,
      claimedCrystalIds:
        newCrystalIds.length > 0
          ? [...prev.claimedCrystalIds, ...newCrystalIds]
          : prev.claimedCrystalIds,
      stats: {
        totalCoinsCollected: prev.stats.totalCoinsCollected + newCoinIds.length,
        totalCoinsEarned: prev.stats.totalCoinsEarned + coinsEarned,
        totalCrystalsCollected:
          prev.stats.totalCrystalsCollected + newCrystalIds.length,
        totalGravityShifts: prev.stats.totalGravityShifts + summary.gravityShiftsUsed,
        zeroDeathClears:
          prev.stats.zeroDeathClears + (summary.deaths === 0 ? 1 : 0),
        usedGravityDirs: mergedGravityDirs,
      },
    };

    const reconciled = reconcileUnlockedPowers(draftSave);
    const updated: SaveData = {
      ...draftSave,
      unlockedPowers: reconciled.unlockedPowers,
      ownedItemIds: reconciled.ownedItemIds,
    };

    const prevClaimable = getClaimableAchievementsCount(prev);
    const nextClaimable = getClaimableAchievementsCount(updated);
    const newlyUnlockedAchievements = Math.max(0, nextClaimable - prevClaimable);

    writeSaveData(updated);
    saveDataRef.current = updated;
    setSaveData(updated);

    if (newlyUnlockedAchievements > 0) {
      window.setTimeout(() => {
        soundEngine.playAchievementUnlock();
      }, 280);
    }

    setVictorySummary({
      ...summary,
      isNewBest,
      coinsEarned,
      crystalsEarned,
      firstClearBonusCoins,
      collectibleCoinsEarned,
      completionCoinsEarned,
      duplicateRewardsPrevented,
      newlyUnlockedAchievements,
      newlyUnlockedPowers: reconciled.newlyUnlocked,
    });
    setFailSummary(null);
    setPhase('victory');
  }, []);

  const handleFailed = useCallback((summary: FailSummary) => {
    setVictorySummary(null);
    setFailSummary(summary);
    setPhase('failed');
  }, []);

  const launchLevel = useCallback(
    (levelIndex: number) => {
      const safeIdx = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
      const level = LEVELS[safeIdx] ?? LEVELS[0];
      soundEngine.unlock();
      soundEngine.playUiClick();

      if (saveData.settings.autoFullscreen) {
        void enterGameMode(saveData.settings.preferLandscape);
      } else {
        void requestScreenWakeLock();
      }

      victoryAwardedRef.current = false;
      autoPausedByPortraitRef.current = false;
      setActiveBossId(null);
      setActiveLevelIndex(safeIdx);
      setVictorySummary(null);
      setFailSummary(null);
      setShowLevels(false);
      setShowBosses(false);
      setShowShop(false);
      setShowRewards(false);
      setShowSettings(false);
      engineRef.current?.loadLevel(level, false);
      triggerTransitionVeil(`SECTOR ${String(level.number).padStart(2, '0')} · ${level.name.toUpperCase()}`);
      const shouldPauseForPortrait =
        window.innerHeight > window.innerWidth && saveData.settings.preferLandscape;
      if (shouldPauseForPortrait) {
        autoPausedByPortraitRef.current = true;
        engineRef.current?.setPhase('paused');
        setPhase('paused');
      } else {
        engineRef.current?.setPhase('playing');
        setPhase('playing');
      }
    },
    [saveData.settings.autoFullscreen, saveData.settings.preferLandscape, triggerTransitionVeil],
  );

  const launchBossLevel = useCallback(
    (bossId: BossId) => {
      const level = getBossLevelById(bossId);
      if (!level) return;
      soundEngine.unlock();
      soundEngine.playUiClick();

      if (saveData.settings.autoFullscreen) {
        void enterGameMode(saveData.settings.preferLandscape);
      } else {
        void requestScreenWakeLock();
      }

      victoryAwardedRef.current = false;
      autoPausedByPortraitRef.current = false;
      setActiveBossId(bossId);
      setVictorySummary(null);
      setFailSummary(null);
      setShowLevels(false);
      setShowBosses(false);
      setShowShop(false);
      setShowRewards(false);
      setShowSettings(false);
      engineRef.current?.loadLevel(level, false);
      triggerTransitionVeil(`BOSS ARENA · ${level.boss?.name ?? level.name.toUpperCase()}`);
      const shouldPauseForPortrait =
        window.innerHeight > window.innerWidth && saveData.settings.preferLandscape;
      if (shouldPauseForPortrait) {
        autoPausedByPortraitRef.current = true;
        engineRef.current?.setPhase('paused');
        setPhase('paused');
      } else {
        engineRef.current?.setPhase('playing');
        setPhase('playing');
      }
    },
    [saveData.settings.autoFullscreen, saveData.settings.preferLandscape, triggerTransitionVeil],
  );

  const handleRestart = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    if (saveData.settings.autoFullscreen) {
      void enterGameMode(saveData.settings.preferLandscape);
    }
    victoryAwardedRef.current = false;
    autoPausedByPortraitRef.current = false;
    setVictorySummary(null);
    setFailSummary(null);
    triggerTransitionVeil();
    engineRef.current?.resetLevelState(false);
    engineRef.current?.setPhase('playing');
    setPhase('playing');
  }, [saveData.settings.autoFullscreen, saveData.settings.preferLandscape, triggerTransitionVeil]);

  const handlePause = useCallback(() => {
    soundEngine.playUiClick();
    autoPausedByPortraitRef.current = false;
    engineRef.current?.setPhase('paused');
    setPhase('paused');
  }, []);

  const handleResume = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    if (saveData.settings.autoFullscreen) {
      void enterGameMode(saveData.settings.preferLandscape);
    } else {
      void requestScreenWakeLock();
    }
    autoPausedByPortraitRef.current = false;
    engineRef.current?.setPhase('playing');
    setPhase('playing');
  }, [saveData.settings.autoFullscreen, saveData.settings.preferLandscape]);

  const handleMainMenu = useCallback(() => {
    soundEngine.playUiClick();
    victoryAwardedRef.current = false;
    setActiveBossId(null);
    setVictorySummary(null);
    setFailSummary(null);
    setShowLevels(false);
    setShowBosses(false);
    setShowShop(false);
    setShowRewards(false);
    setShowSettings(false);
    triggerTransitionVeil();
    engineRef.current?.loadLevel(LEVELS[0], true);
    engineRef.current?.setPhase('menu');
    setPhase('menu');
  }, [triggerTransitionVeil]);

  const callbacksRef = useRef({
    onHudUpdate: setHud,
    onVictory: handleVictory,
    onFailed: handleFailed,
    onPauseRequest: handlePause,
    onRestartRequest: handleRestart,
    onContextLost: setContextLost,
  });

  callbacksRef.current = {
    onHudUpdate: setHud,
    onVictory: handleVictory,
    onFailed: handleFailed,
    onPauseRequest: handlePause,
    onRestartRequest: handleRestart,
    onContextLost: setContextLost,
  };

  // Mount Three.js engine once in isolated container
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new GravitySceneEngine(mount, {
      onHudUpdate: (snap) => callbacksRef.current.onHudUpdate(snap),
      onVictory: (sum) => callbacksRef.current.onVictory(sum),
      onFailed: (sum) => callbacksRef.current.onFailed(sum),
      onPauseRequest: () => callbacksRef.current.onPauseRequest(),
      onRestartRequest: () => callbacksRef.current.onRestartRequest(),
      onContextLost: (lost) => callbacksRef.current.onContextLost(lost),
    });

    engine.setCameraMode(saveData.settings.cameraMode);
    engine.setGraphicsQuality(saveData.settings.graphicsQuality);
    engine.setAppearance(saveData.equipped);
    engine.setUnlockedPowers(saveData.unlockedPowers);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const continueIndex = Math.max(
    0,
    Math.min(LEVELS.length - 1, saveData.highestUnlocked - 1),
  );
  const continueLevel = LEVELS[continueIndex] ?? LEVELS[0];

  // Enter fullscreen landscape + wake lock on first pointerup anywhere, and retry if exited
  useEffect(() => {
    const onPointerUp = (e: PointerEvent) => {
      soundEngine.unlock();
      if (!saveData.settings.autoFullscreen) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          '[data-fullscreen-toggle="true"], [data-no-autofullscreen="true"], input, select',
        )
      ) {
        return;
      }
      if (!isFullscreenActive()) {
        void enterGameMode(saveData.settings.preferLandscape);
      } else {
        void requestScreenWakeLock();
      }
    };
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    return () => window.removeEventListener('pointerup', onPointerUp);
  }, [saveData.settings.autoFullscreen, saveData.settings.preferLandscape]);

  // Auto-pause on visibilitychange (tab/app switch), suspend/resume audio, and re-acquire WakeLock on return
  useEffect(() => {
    const onVisibilityChange = () => {
      soundEngine.setAppHidden(document.hidden);
      if (document.hidden) {
        if (phase === 'playing') {
          autoPausedByPortraitRef.current = false;
          engineRef.current?.setPhase('paused');
          setPhase('paused');
        }
      } else if (saveData.settings.autoFullscreen || phase === 'playing') {
        void requestScreenWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [phase, saveData.settings.autoFullscreen]);

  // Pause game while in portrait orientation and resume automatically when rotated back to landscape
  useEffect(() => {
    (window as Window & { gamePaused?: boolean }).gamePaused =
      portraitBlocked || phase === 'paused';
    if (portraitBlocked && phase === 'playing') {
      autoPausedByPortraitRef.current = true;
      engineRef.current?.setPhase('paused');
      setPhase('paused');
    } else if (!portraitBlocked && autoPausedByPortraitRef.current) {
      autoPausedByPortraitRef.current = false;
      if (!document.hidden && phase === 'paused') {
        engineRef.current?.setPhase('playing');
        setPhase('playing');
      }
    }
  }, [portraitBlocked, phase]);

  const anyModalOpen =
    showLevels || showBosses || showShop || showRewards || showSettings;

  // Suspend background WebGL rendering while fullscreen modals (such as Shop 3D preview) are open
  useEffect(() => {
    engineRef.current?.setRenderSuspended(anyModalOpen);
  }, [anyModalOpen]);

  // Route adaptive background music track across menu, gameplay, boss battles, and victory
  useEffect(() => {
    let track: MusicTrack = 'menu';
    if (phase === 'victory') {
      track = 'victory';
    } else if (phase === 'failed') {
      track = 'silent';
    } else if (phase === 'playing' || phase === 'paused') {
      track = activeBossId ? 'boss' : 'gameplay';
    } else {
      track = 'menu';
    }
    const mutedOrFiltered = phase === 'paused' || anyModalOpen || portraitBlocked;
    soundEngine.setMusicTrack(track, mutedOrFiltered);
  }, [phase, activeBossId, anyModalOpen, portraitBlocked]);

  // Keyboard shortcuts for Menu / Pause / Modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (portraitBlocked) return;
      if (anyModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setShowLevels(false);
          setShowBosses(false);
          setShowShop(false);
          setShowRewards(false);
          setShowSettings(false);
        }
        return;
      }
      if (phase === 'menu') {
        const activeTag = document.activeElement?.tagName;
        if (
          activeTag === 'BUTTON' ||
          activeTag === 'INPUT' ||
          activeTag === 'A' ||
          document.activeElement?.getAttribute('role') === 'button'
        ) {
          return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          launchLevel(continueIndex);
        }
      } else if (phase === 'paused') {
        if (e.code === 'Escape') {
          e.preventDefault();
          handleResume();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, anyModalOpen, launchLevel, continueIndex, handleResume, portraitBlocked]);

  const updateSettings = (patch: Partial<GameSettings>) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setSaveData((prev) => {
      const next: SaveData = {
        ...prev,
        settings: { ...prev.settings, ...patch },
      };
      writeSaveData(next);
      return next;
    });
  };

  const resetProgress = () => {
    soundEngine.playUiClick();
    const fresh = structuredClone(DEFAULT_SAVE);
    fresh.settings = { ...saveData.settings };
    writeSaveData(fresh);
    saveDataRef.current = fresh;
    setSaveData(fresh);
  };

  const toggleMute = () => {
    const currentlyOn = saveData.settings.sfxEnabled || saveData.settings.musicEnabled;
    const nextEnabled = !currentlyOn;
    updateSettings({
      sfxEnabled: nextEnabled,
      musicEnabled: nextEnabled,
      ...(nextEnabled && saveData.settings.sfxVolume <= 0.01 ? { sfxVolume: 0.75 } : {}),
      ...(nextEnabled && saveData.settings.musicVolume <= 0.01 ? { musicVolume: 0.45 } : {}),
    });
  };

  const handlePurchaseItem = (item: ShopItem): { ok: boolean; reason?: string } => {
    soundEngine.unlock();
    const res = purchaseShopItem(saveDataRef.current, item);
    if (!res.ok) {
      return { ok: false, reason: res.reason };
    }
    soundEngine.playPurchase();
    writeSaveData(res.updated);
    saveDataRef.current = res.updated;
    setSaveData(res.updated);
    return { ok: true };
  };

  const handleEquipItem = (item: ShopItem): void => {
    soundEngine.unlock();
    const updated = equipShopItem(saveDataRef.current, item);
    soundEngine.playEquip();
    writeSaveData(updated);
    saveDataRef.current = updated;
    setSaveData(updated);
  };

  const handleClaimDaily = (): DailyRewardTier | null => {
    soundEngine.unlock();
    const res = claimDailyReward(saveDataRef.current);
    if (!res) return null;
    soundEngine.playRewardClaim();
    writeSaveData(res.updated);
    saveDataRef.current = res.updated;
    setSaveData(res.updated);
    return res.claimed;
  };

  const handleClaimAchievement = (achId: string): AchievementDef | null => {
    soundEngine.unlock();
    const res = claimAchievementReward(saveDataRef.current, achId);
    if (!res) return null;
    soundEngine.playRewardClaim();
    writeSaveData(res.updated);
    saveDataRef.current = res.updated;
    setSaveData(res.updated);
    return res.achievement;
  };

  const showTouchControls =
    phase === 'playing' && saveData.settings.touchControls !== 'off';

  const currentLevel =
    (activeBossId ? getBossLevelById(activeBossId) : null) ??
    LEVELS[activeLevelIndex] ??
    LEVELS[0];
  const totalStars = getTotalStars(saveData);
  const completedCount = getCompletedCount(saveData);
  const equippedSkinName =
    SHOP_ITEMS.find((i) => i.skinId === saveData.equipped.skinId)?.name ??
    'Aegis Vanguard';
  const dailyAvailable = canClaimDailyToday(saveData);
  const claimableRewardsCount =
    (dailyAvailable ? 1 : 0) + getClaimableAchievementsCount(saveData);

  const nextBossForVictory =
    victorySummary?.isBoss && victorySummary.bossId
      ? (() => {
          const idx = BOSS_DEFS.findIndex((b) => b.id === victorySummary.bossId);
          const candidate = idx >= 0 ? BOSS_DEFS[idx + 1] : undefined;
          return candidate && isBossUnlocked(saveData, candidate) ? candidate : null;
        })()
      : null;

  return (
    <div className="fixed inset-0 w-[100vw] h-[100dvh] overflow-hidden bg-[#060a12] select-none overscroll-none touch-none">
      {/* Isolated 100% Fullscreen WebGL Viewport Container (never rotated with CSS) */}
      <div
        ref={mountRef}
        className="fixed inset-0 w-[100vw] h-[100dvh] z-0 overscroll-none touch-none"
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 safe-area-screen flex items-center justify-center bg-[#060a12] text-center">
          <div className="max-w-sm bg-[#0b1322] border border-slate-700 rounded-xl p-6">
            <h2 className="font-display font-bold text-lg text-slate-100">
              Graphics Context Paused
            </h2>
            <p className="text-sm text-slate-400 mt-2">
              Your device temporarily suspended WebGL rendering. Reload or return to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-5 py-2.5 rounded-lg bg-cyan-500 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* Main Menu */}
      {phase === 'menu' && !anyModalOpen && (
        <MainMenu
          coins={saveData.coins}
          crystals={saveData.crystals}
          totalStars={totalStars}
          completedCount={completedCount}
          continueLevelNumber={continueLevel.number}
          continueLevelName={continueLevel.name}
          equippedSkinName={equippedSkinName}
          claimableRewardsCount={claimableRewardsCount}
          dailyAvailable={dailyAvailable}
          defeatedBossCount={saveData.defeatedBossIds.length}
          audioEnabled={saveData.settings.sfxEnabled || saveData.settings.musicEnabled}
          viewport={viewport}
          onPlay={() => launchLevel(continueIndex)}
          onOpenLevels={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setShowLevels(true);
          }}
          onOpenCharacters={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setShopInitialCategory('skins');
            setShowShop(true);
          }}
          onOpenShop={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setShopInitialCategory('armor');
            setShowShop(true);
          }}
          onOpenAchievements={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setRewardsInitialTab('achievements');
            setShowRewards(true);
          }}
          onOpenDailyRewards={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setRewardsInitialTab('daily');
            setShowRewards(true);
          }}
          onOpenBosses={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setShowBosses(true);
          }}
          onOpenSettings={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setShowSettings(true);
          }}
          onToggleMute={toggleMute}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {/* Active Gameplay HUD, Boss Bar, Special Powers & Controls */}
      {phase === 'playing' && (
        <>
          <GameHud
            hud={hud}
            coins={saveData.coins}
            audioEnabled={saveData.settings.sfxEnabled || saveData.settings.musicEnabled}
            viewport={viewport}
            onPause={handlePause}
            onRestart={handleRestart}
            onToggleMute={toggleMute}
            onToggleFullscreen={handleToggleFullscreen}
          />
          <BossHudOverlay
            boss={hud.boss}
            shieldActive={hud.shieldActive}
            timeFrozen={hud.timeFrozen}
            viewport={viewport}
            onSkipIntro={() => engineRef.current?.skipBossIntro()}
          />
          <PowerBar
            powers={hud.powers}
            viewport={viewport}
            introBlocking={Boolean(hud.boss?.introActive)}
            onTriggerPower={(id: PowerId) => engineRef.current?.triggerPower(id)}
          />
          <MobileControls
            activeGravity={hud.gravity}
            sensitivity={saveData.settings.joystickSensitivity}
            visible={showTouchControls}
            viewport={viewport}
            onJoystickMove={(x, y) => engineRef.current?.setJoystick(x, y)}
            onShiftGravity={(dir: GravityDir) => engineRef.current?.shiftGravity(dir)}
            onJump={() => engineRef.current?.triggerJump()}
          />
        </>
      )}

      {/* Pause, Victory, Failed & Sub-Modals */}
      {phase === 'paused' && !anyModalOpen && (
        <PauseModal
          levelNumber={currentLevel.number}
          levelName={currentLevel.name}
          isBoss={Boolean(activeBossId)}
          onResume={handleResume}
          onRestart={handleRestart}
          onOpenLevels={() => {
            soundEngine.playUiClick();
            if (activeBossId) {
              setShowBosses(true);
            } else {
              setShowLevels(true);
            }
          }}
          onOpenSettings={() => {
            soundEngine.playUiClick();
            setShowSettings(true);
          }}
          onMainMenu={handleMainMenu}
        />
      )}

      {phase === 'victory' && victorySummary && !anyModalOpen && (
        <VictoryModal
          summary={victorySummary}
          hasNextLevel={
            victorySummary.isBoss
              ? Boolean(nextBossForVictory)
              : activeLevelIndex + 1 < LEVELS.length
          }
          onNextLevel={() => {
            if (victorySummary.isBoss && nextBossForVictory) {
              launchBossLevel(nextBossForVictory.id);
            } else {
              launchLevel(activeLevelIndex + 1);
            }
          }}
          onReplay={handleRestart}
          onOpenShop={() => {
            soundEngine.playUiClick();
            setShopInitialCategory('skins');
            setShowShop(true);
          }}
          onOpenRewards={() => {
            soundEngine.playUiClick();
            setRewardsInitialTab('achievements');
            setShowRewards(true);
          }}
          onMainMenu={handleMainMenu}
        />
      )}

      {phase === 'failed' && failSummary && !anyModalOpen && (
        <FailedModal
          summary={failSummary}
          onRetry={handleRestart}
          onOpenLevels={() => {
            soundEngine.playUiClick();
            if (failSummary.isBoss) {
              setShowBosses(true);
            } else {
              setShowLevels(true);
            }
          }}
          onMainMenu={handleMainMenu}
        />
      )}

      {showLevels && (
        <LevelSelectModal
          saveData={saveData}
          onSelectLevel={(id) => {
            const idx = LEVELS.findIndex((l) => l.id === id);
            launchLevel(idx >= 0 ? idx : 0);
          }}
          onClose={() => {
            soundEngine.playUiClick();
            setShowLevels(false);
          }}
        />
      )}

      {showBosses && (
        <BossSelectModal
          saveData={saveData}
          onSelectBoss={launchBossLevel}
          onClose={() => {
            soundEngine.playUiClick();
            setShowBosses(false);
          }}
        />
      )}

      {showShop && (
        <ShopModal
          saveData={saveData}
          initialCategory={shopInitialCategory}
          onPurchase={handlePurchaseItem}
          onEquip={handleEquipItem}
          onClose={() => {
            soundEngine.playUiClick();
            setShowShop(false);
          }}
        />
      )}

      {showRewards && (
        <RewardsModal
          saveData={saveData}
          initialTab={rewardsInitialTab}
          onClaimDaily={handleClaimDaily}
          onClaimAchievement={handleClaimAchievement}
          onClose={() => {
            soundEngine.playUiClick();
            setShowRewards(false);
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={saveData.settings}
          isFullscreen={viewport.isFullscreen}
          onUpdate={updateSettings}
          onToggleFullscreen={handleToggleFullscreen}
          onResetProgress={resetProgress}
          onClose={() => {
            soundEngine.playUiClick();
            setShowSettings(false);
          }}
        />
      )}

      {/* Smooth Level / Sector Launch Curtain */}
      {transitionVeil !== null && (
        <div className="fixed inset-0 z-40 pointer-events-none flex items-center justify-center bg-[#04070e]/40 transition-opacity duration-200">
          {transitionVeil && (
            <span className="font-display font-bold text-sm sm:text-lg tracking-[0.22em] text-cyan-300 drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]">
              {transitionVeil}
            </span>
          )}
        </div>
      )}

      {/* Portrait Guard Overlay (pauses gameplay until landscape without CSS canvas rotation) */}
      {portraitBlocked && (
        <div
          id="rotate-msg"
          role="dialog"
          aria-modal="true"
          aria-label="Rotate your phone to landscape"
          className="fixed inset-0 z-[99999] safe-area-screen flex flex-col items-center justify-center gap-5 bg-[#050a18]/98 text-center px-6 overscroll-none touch-none"
        >
          <div className="w-20 h-20 rounded-2xl bg-cyan-500/12 border border-cyan-400/45 flex items-center justify-center shadow-[0_0_32px_rgba(34,211,238,0.2)]">
            <RotateCw className="w-10 h-10 text-cyan-300 animate-spin" style={{ animationDuration: '4s' }} />
          </div>
          <div className="max-w-xs space-y-2">
            <h2 className="font-display font-bold text-xl text-cyan-300 tracking-wide">
              Rotate Your Phone to Landscape
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              GRAVITY MASTER runs in landscape mode so touch joystick and gravity controls stay aligned.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void enterGameMode(true)}
            className="px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm tracking-wide transition-colors cursor-pointer"
          >
            Enter Fullscreen Landscape
          </button>
        </div>
      )}
    </div>
  );
}

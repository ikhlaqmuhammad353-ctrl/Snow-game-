import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw, Smartphone, X } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { GarageModal } from './components/GarageModal';
import { PauseModal, RushCompleteModal, WaveCompleteModal } from './components/Overlays';
import { TitleScreen } from './components/TitleScreen';
import { usePWAInstall } from './hooks/usePWAInstall';
import { SnowPlowEngine } from './three/SnowPlowEngine';
import {
  FloatingPop,
  GameMode,
  GamePhase,
  HudSnapshot,
  MapId,
  TruckThemeId,
  UpgradeId,
  getWaveConfig,
} from './types/game';

const INITIAL_HUD: HudSnapshot = {
  phase: GamePhase.TITLE,
  gameMode: GameMode.CAREER,
  mapId: MapId.CABIN_YARD,
  score: 0,
  bestScore: 0,
  rushBestScore: 0,
  isNewBest: false,
  coins: 0,
  combo: 1,
  maxComboReached: 1,
  maxComboCap: 4,
  comboTimerRatio: 0,
  streakCount: 0,
  wave: 1,
  waveTitle: getWaveConfig(1).title,
  clearedPercent: 0,
  targetPercent: getWaveConfig(1).targetPercent,
  timeRemaining: 60,
  boostCharge: 1,
  isBoosting: false,
  nearGarage: false,
  upgrades: {
    [UpgradeId.BLADE_WIDTH]: 1,
    [UpgradeId.ENGINE_TORQUE]: 1,
    [UpgradeId.SALT_SPREADER]: 1,
    [UpgradeId.COMBO_THERMOS]: 1,
    [UpgradeId.SNOW_MAGNET]: 1,
  },
  flashDealUpgradeId: null,
  consecutiveWavesCleared: 0,
  activePowerUps: {
    lavaFrenzy: 0,
    giantTruck: 0,
    magnetStorm: 0,
    comboFreeze: 0,
    cocoaHappyHour: 0,
  },
  selectedTheme: TruckThemeId.CLASSIC_ORANGE,
  unlockedThemes: [TruckThemeId.CLASSIC_ORANGE],
  fairyLightsLit: 0,
  fairyLightsTotal: 4,
  sideMissions: [],
  photoMode: false,
  filter8k: false,
  graphicsQuality: 'high',
  muted: false,
  musicMuted: false,
  totalTilesCleared: 0,
  waveCoinsEarned: 0,
  timeOfDayLabel: 'Winter Morning',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnowPlowEngine | null>(null);
  const garageReturnPhaseRef = useRef<GamePhase>(GamePhase.PLAYING);
  const popTimersRef = useRef<number[]>([]);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [pops, setPops] = useState<FloatingPop[]>([]);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [rotateHintDismissed, setRotateHintDismissed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showIOSTip, setShowIOSTip] = useState(false);

  const { isInstallable, isInstalled, isIOS, install: handleInstallPWA } = usePWAInstall();

  const handleInstallApp = useCallback(async () => {
    if (isIOS) {
      setShowIOSTip(true);
      window.setTimeout(() => setShowIOSTip(false), 6500);
    } else {
      await handleInstallPWA();
    }
  }, [isIOS, handleInstallPWA]);

  const handleFloatingPop = useCallback((pop: FloatingPop) => {
    setPops((prev) => [...prev.slice(-3), pop]);
    const timer = window.setTimeout(() => {
      setPops((prev) => prev.filter((item) => item.id !== pop.id));
    }, 850);
    popTimersRef.current.push(timer);
  }, []);

  // Intercept Android hardware back button to navigate game menus instead of leaving app
  useEffect(() => {
    if (hud.phase !== GamePhase.TITLE) {
      if (!window.history.state || window.history.state.gameActive !== true) {
        window.history.pushState({ gameActive: true }, '');
      }
    }
  }, [hud.phase]);

  useEffect(() => {
    const handlePopState = () => {
      if (hud.photoMode) {
        engineRef.current?.togglePhotoMode(false);
        window.history.pushState({ gameActive: true }, '');
        return;
      }
      if (hud.phase === GamePhase.GARAGE) {
        engineRef.current?.setPhase(garageReturnPhaseRef.current);
        window.history.pushState({ gameActive: true }, '');
        return;
      }
      if (hud.phase === GamePhase.PAUSED) {
        engineRef.current?.setPhase(GamePhase.PLAYING);
        window.history.pushState({ gameActive: true }, '');
        return;
      }
      if (hud.phase === GamePhase.PLAYING) {
        engineRef.current?.setPhase(GamePhase.PAUSED);
        window.history.pushState({ gameActive: true }, '');
        return;
      }
      if (hud.phase === GamePhase.WAVE_COMPLETE || hud.phase === GamePhase.RUSH_COMPLETE) {
        engineRef.current?.returnToTitle();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [hud.phase, hud.photoMode]);

  useEffect(() => {
    const checkOrientation = () => {
      const portraitNarrow =
        window.innerHeight > window.innerWidth && window.innerWidth < 768;
      setIsPortraitMobile(portraitNarrow);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SnowPlowEngine(mount, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onFloatingPop: handleFloatingPop,
    });
    engineRef.current = engine;

    return () => {
      popTimersRef.current.forEach((t) => clearTimeout(t));
      popTimersRef.current = [];
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleFloatingPop]);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleToggleMusic = useCallback(() => {
    engineRef.current?.toggleMusicMute();
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void>;
      webkitFullscreenElement?: Element | null;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) {
          void document.exitFullscreen().catch(() => {});
        } else if (doc.webkitExitFullscreen) {
          void doc.webkitExitFullscreen();
        }
      } else if (root.requestFullscreen) {
        void root.requestFullscreen().catch(() => {});
      } else if (root.webkitRequestFullscreen) {
        void root.webkitRequestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted embeds
    }
  }, []);

  const handleTogglePhotoMode = useCallback(() => {
    engineRef.current?.togglePhotoMode();
  }, []);

  const handleToggle8kFilter = useCallback(() => {
    engineRef.current?.toggle8kFilter();
  }, []);

  const handleToggleGraphics = useCallback(() => {
    engineRef.current?.toggleGraphicsQuality();
  }, []);

  const handleUnstuck = useCallback(() => {
    engineRef.current?.unstuckTruck();
  }, []);

  const handleOpenGarage = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || hud.gameMode === GameMode.TIME_RUSH) return;
    if (hud.phase === GamePhase.PLAYING || hud.phase === GamePhase.WAVE_COMPLETE) {
      garageReturnPhaseRef.current = hud.phase;
      engine.setPhase(GamePhase.GARAGE);
    }
  }, [hud.phase, hud.gameMode]);

  const handleCloseGarage = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPhase(garageReturnPhaseRef.current);
  }, []);

  const handlePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (hud.phase === GamePhase.PLAYING) {
      engine.setPhase(GamePhase.PAUSED);
    } else if (hud.phase === GamePhase.PAUSED) {
      engine.setPhase(GamePhase.PLAYING);
    }
  }, [hud.phase]);

  // Global keyboard shortcuts for modals & quick actions
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (e.code === 'KeyM') {
        engineRef.current?.toggleMute();
        return;
      }

      if (e.code === 'KeyH' && hud.phase !== GamePhase.TITLE && !hud.photoMode) {
        setDockCollapsed((prev) => !prev);
        return;
      }

      if (e.code === 'KeyU' && !hud.photoMode && hud.gameMode !== GameMode.TIME_RUSH) {
        if (hud.phase === GamePhase.PLAYING) {
          garageReturnPhaseRef.current = GamePhase.PLAYING;
          engineRef.current?.setPhase(GamePhase.GARAGE);
        } else if (hud.phase === GamePhase.GARAGE) {
          engineRef.current?.setPhase(garageReturnPhaseRef.current);
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (hud.photoMode) {
          engineRef.current?.togglePhotoMode(false);
          return;
        }
        if (hud.phase === GamePhase.PLAYING) {
          engineRef.current?.setPhase(GamePhase.PAUSED);
        } else if (hud.phase === GamePhase.PAUSED) {
          engineRef.current?.setPhase(GamePhase.PLAYING);
        } else if (hud.phase === GamePhase.GARAGE) {
          engineRef.current?.setPhase(garageReturnPhaseRef.current);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase, hud.photoMode, hud.gameMode]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#162238]">
      {/* Isolated Full-Bleed WebGL Viewport (optional crisp 8K visual clarity filter) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full transition-[filter] duration-200"
        style={hud.filter8k ? { filter: 'contrast(1.06) saturate(1.14)' } : undefined}
      />

      {hud.phase === GamePhase.TITLE && (
        <TitleScreen
          selectedMap={hud.mapId}
          selectedMode={hud.gameMode}
          onSelectMap={(id) => engineRef.current?.selectMap(id, false)}
          onSelectMode={(mode) => engineRef.current?.setGameMode(mode, false)}
          onStart={handleStart}
          bestScore={hud.bestScore}
          rushBestScore={hud.rushBestScore}
          muted={hud.muted}
          musicMuted={hud.musicMuted}
          filter8k={hud.filter8k}
          graphicsQuality={hud.graphicsQuality}
          isFullscreen={isFullscreen}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          onInstall={handleInstallApp}
          onToggleMute={handleToggleMute}
          onToggleMusic={handleToggleMusic}
          onToggle8kFilter={handleToggle8kFilter}
          onToggleGraphics={handleToggleGraphics}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      <GameHud
        hud={hud}
        pops={pops}
        dockCollapsed={dockCollapsed}
        isFullscreen={isFullscreen}
        onToggleDock={() => setDockCollapsed((prev) => !prev)}
        onOpenGarage={handleOpenGarage}
        onToggleMute={handleToggleMute}
        onToggleMusic={handleToggleMusic}
        onToggleFullscreen={handleToggleFullscreen}
        onTogglePhotoMode={handleTogglePhotoMode}
        onToggle8kFilter={handleToggle8kFilter}
        onUnstuck={handleUnstuck}
        onPause={handlePause}
        onRestart={() => engineRef.current?.restartRun()}
        onZoom={(delta) => engineRef.current?.adjustZoom(delta)}
        onTouchInput={(x, y, boost, throttle, steer) =>
          engineRef.current?.setTouchInput(x, y, boost, throttle, steer)
        }
      />

      {/* iOS Safari Add to Home Screen Instructions Banner */}
      {showIOSTip && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-2xl border border-sky-300/60 bg-[#142036]/96 px-4 py-2.5 text-xs font-bold text-sky-100 shadow-2xl animate-bounce">
          <Smartphone className="h-4 w-4 text-sky-300 shrink-0" />
          <span>Tap Safari’s Share button ⬆️ then select <strong>“Add to Home Screen”</strong></span>
          <button
            type="button"
            onClick={() => setShowIOSTip(false)}
            className="ml-1 rounded-md p-1 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Dismiss iOS install tip"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Subtle Dismissible Rotate-to-Landscape Hint on Narrow Portrait Mobile */}
      {isPortraitMobile && !rotateHintDismissed && !hud.photoMode && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-xl border border-amber-300/45 bg-[#142036]/94 px-3 py-1.5 text-[11px] font-semibold text-amber-100 shadow-lg whitespace-nowrap">
          <RotateCw className="h-3.5 w-3.5 text-amber-300 shrink-0" />
          <span>Rotate to Landscape for Best View</span>
          <button
            type="button"
            onClick={() => setRotateHintDismissed(true)}
            className="ml-1 rounded-md p-0.5 text-slate-300 hover:bg-slate-700/60 hover:text-white cursor-pointer"
            aria-label="Dismiss rotate hint"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {hud.phase === GamePhase.GARAGE && (
        <GarageModal
          hud={hud}
          onBuyUpgrade={(id) => engineRef.current?.buyUpgrade(id)}
          onSelectTheme={(id) => engineRef.current?.selectOrUnlockTheme(id)}
          onClose={handleCloseGarage}
        />
      )}

      {hud.phase === GamePhase.PAUSED && (
        <PauseModal
          hud={hud}
          onResume={() => engineRef.current?.setPhase(GamePhase.PLAYING)}
          onUnstuck={handleUnstuck}
          onRestart={() => engineRef.current?.restartRun()}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
          onToggleMute={handleToggleMute}
          onToggleMusic={handleToggleMusic}
          onToggleGraphics={handleToggleGraphics}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          onInstall={handleInstallApp}
        />
      )}

      {hud.phase === GamePhase.WAVE_COMPLETE && (
        <WaveCompleteModal
          hud={hud}
          onNextWave={() => engineRef.current?.startNextWave()}
          onSelectMapNextWave={(id) => engineRef.current?.selectMap(id, true, true)}
          onOpenGarage={handleOpenGarage}
          onPlayAgain={() => engineRef.current?.restartRun()}
        />
      )}

      {hud.phase === GamePhase.RUSH_COMPLETE && (
        <RushCompleteModal
          hud={hud}
          onPlayAgain={() => engineRef.current?.restartRun()}
          onSelectMapAndPlay={(id) => {
            engineRef.current?.selectMap(id, false);
            engineRef.current?.restartRun();
          }}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </div>
  );
}

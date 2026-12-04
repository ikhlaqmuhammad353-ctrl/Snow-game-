import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Coins,
  EyeOff,
  Flame,
  Gamepad2,
  Infinity as InfinityIcon,
  LocateFixed,
  Magnet,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  RotateCcw,
  Snowflake,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  FloatingPop,
  GameMode,
  GamePhase,
  HudSnapshot,
  MAP_DEFS,
  UPGRADE_DEFS,
  getUpgradeCost,
} from '../types/game';

interface GameHudProps {
  hud: HudSnapshot;
  pops: FloatingPop[];
  dockCollapsed: boolean;
  isFullscreen: boolean;
  onToggleDock: () => void;
  onOpenGarage: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleFullscreen: () => void;
  onTogglePhotoMode: () => void;
  onToggle8kFilter: () => void;
  onUnstuck: () => void;
  onPause: () => void;
  onRestart: () => void;
  onZoom: (delta: number) => void;
  onTouchInput: (
    x: number,
    y: number,
    boost: boolean,
    throttle?: number,
    steer?: number,
  ) => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  pops,
  dockCollapsed,
  isFullscreen,
  onToggleDock,
  onOpenGarage,
  onToggleMute,
  onToggleMusic,
  onToggleFullscreen,
  onTogglePhotoMode,
  onToggle8kFilter,
  onUnstuck,
  onPause,
  onRestart,
  onZoom,
  onTouchInput,
}) => {
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const [showOnScreenPad, setShowOnScreenPad] = useState(false);
  const [steerMode, setSteerMode] = useState<'stick' | 'lr'>('stick');
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  const [tasksCollapsed, setTasksCollapsed] = useState(false);

  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const touchVec = useRef({ x: 0, y: 0 });
  const touchBoostRef = useRef(false);
  const touchGasRef = useRef(false);
  const touchBrakeRef = useRef(false);
  const steerLeftRef = useRef(false);
  const steerRightRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: coarse)');
    const sync = () => setIsCoarsePointer(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  if (hud.phase === GamePhase.TITLE) return null;

  // Clean Photo / Scenic View Mode: hide all gameplay HUD panels & controls
  if (hud.photoMode) {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none select-none">
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-2xl border border-slate-300/30 bg-[#142036]/90 px-3.5 py-2 shadow-xl pointer-events-auto">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggle8kFilter();
            }}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold tracking-wide cursor-pointer ${
              hud.filter8k
                ? 'border-amber-300/70 bg-amber-400/20 text-amber-200'
                : 'border-slate-400/25 bg-slate-900/70 text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>8K {hud.filter8k ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePhotoMode();
            }}
            className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>Exit Photo Mode</span>
          </button>
        </div>
      </div>
    );
  }

  const affordableCount = UPGRADE_DEFS.reduce((acc, def) => {
    const lvl = hud.upgrades[def.id];
    const cost = getUpgradeCost(def, lvl, hud.flashDealUpgradeId);
    return acc + (lvl < def.maxLevel && hud.coins >= cost ? 1 : 0);
  }, 0);

  const progressRatio = Math.min(100, (hud.clearedPercent / Math.max(1, hud.targetPercent)) * 100);
  const rushRatio = Math.min(100, Math.max(0, (hud.timeRemaining / 60) * 100));
  const rushSecondsLeft = Math.max(0, Math.ceil(hud.timeRemaining));
  const currentMap = MAP_DEFS.find((m) => m.id === hud.mapId) ?? MAP_DEFS[0];
  const displayBest = hud.gameMode === GameMode.TIME_RUSH ? hud.rushBestScore : hud.bestScore;

  const { lavaFrenzy, giantTruck, magnetStorm, comboFreeze, cocoaHappyHour } = hud.activePowerUps;

  const comboTierColor =
    lavaFrenzy > 0
      ? 'border-orange-400/85 bg-orange-500/25 text-orange-100'
      : comboFreeze > 0
      ? 'border-cyan-300/80 bg-cyan-500/22 text-cyan-100'
      : hud.combo >= 5
      ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
      : hud.combo >= 2.5
      ? 'border-sky-300/60 bg-sky-500/20 text-sky-100'
      : 'border-slate-400/30 bg-[#152138]/90 text-slate-200';

  const emitTouch = () => {
    const throttle = (touchGasRef.current ? 1 : 0) - (touchBrakeRef.current ? 1 : 0);
    const steer = (steerRightRef.current ? 1 : 0) - (steerLeftRef.current ? 1 : 0);
    onTouchInput(
      touchVec.current.x,
      touchVec.current.y,
      touchBoostRef.current,
      throttle,
      steer,
    );
  };

  const handleJoyMove = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = 36;
    let dx = (clientX - cx) / maxR;
    let dy = (clientY - cy) / maxR;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    touchVec.current = { x: dx, y: dy };
    setJoyKnob({ x: dx * maxR, y: dy * maxR });
    emitTouch();
  };

  const resetJoy = () => {
    joyPointerId.current = null;
    touchVec.current = { x: 0, y: 0 };
    setJoyKnob({ x: 0, y: 0 });
    emitTouch();
  };

  const bindSteerBtn = (side: 'left' | 'right') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      if (side === 'left') steerLeftRef.current = true;
      else steerRightRef.current = true;
      emitTouch();
    },
    onPointerUp: () => {
      if (side === 'left') steerLeftRef.current = false;
      else steerRightRef.current = false;
      emitTouch();
    },
    onPointerCancel: () => {
      if (side === 'left') steerLeftRef.current = false;
      else steerRightRef.current = false;
      emitTouch();
    },
    onLostPointerCapture: () => {
      if (side === 'left') steerLeftRef.current = false;
      else steerRightRef.current = false;
      emitTouch();
    },
  });

  const bindPedalBtn = (kind: 'gas' | 'brake' | 'turbo') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      if (kind === 'gas') touchGasRef.current = true;
      else if (kind === 'brake') touchBrakeRef.current = true;
      else touchBoostRef.current = true;
      emitTouch();
    },
    onPointerUp: () => {
      if (kind === 'gas') touchGasRef.current = false;
      else if (kind === 'brake') touchBrakeRef.current = false;
      else touchBoostRef.current = false;
      emitTouch();
    },
    onPointerCancel: () => {
      if (kind === 'gas') touchGasRef.current = false;
      else if (kind === 'brake') touchBrakeRef.current = false;
      else touchBoostRef.current = false;
      emitTouch();
    },
    onLostPointerCapture: () => {
      if (kind === 'gas') touchGasRef.current = false;
      else if (kind === 'brake') touchBrakeRef.current = false;
      else touchBoostRef.current = false;
      emitTouch();
    },
  });

  const padVisible = showOnScreenPad || isCoarsePointer;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Floating Score / Combo Pops */}
      {pops.map((pop) => (
        <div
          key={pop.id}
          className="absolute -translate-x-1/2 -translate-y-1/2 font-extrabold tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] transition-all duration-700"
          style={{
            left: pop.x,
            top: pop.y,
            color:
              pop.tone === 'star'
                ? '#fde047'
                : pop.tone === 'combo'
                ? '#38bdf8'
                : pop.tone === 'bank'
                ? '#fb923c'
                : '#f8fafc',
            fontSize: pop.tone === 'combo' ? '1.05rem' : '0.88rem',
          }}
        >
          {pop.text}
        </div>
      ))}

      {/* Sleek Compact Horizontal Top HUD Bar (Top-Left Stats + Top-Right Utilities) */}
      <div
        className="absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 flex items-start justify-between gap-2"
        style={{
          paddingLeft: 'env(safe-area-inset-left, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
      >
        {/* Top-Left: Mode Progress / Timer, Coins, Score, Combo & Career Side Tasks */}
        <div className="flex flex-col gap-1.5 min-w-0 max-w-[53vw] sm:max-w-none">
          <div className="flex flex-wrap items-center gap-1.5">
            {hud.gameMode === GameMode.TIME_RUSH ? (
              <div
                className={`rounded-xl border px-2.5 py-1.5 shadow-lg min-w-[144px] sm:min-w-[186px] ${
                  rushSecondsLeft <= 10
                    ? 'border-rose-400/75 bg-[#2a1624]/92'
                    : 'border-amber-300/35 bg-[#142036]/90'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-200">
                  <span className="flex items-center gap-1 truncate">
                    <Timer className="h-3 w-3 text-amber-300 shrink-0" />
                    <span className="truncate">60s Rush · {currentMap.name}</span>
                  </span>
                  <span
                    className={`tabular-nums font-black shrink-0 ${
                      rushSecondsLeft <= 10 ? 'text-rose-300' : 'text-white'
                    }`}
                  >
                    {rushSecondsLeft}s
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-900/85">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        rushSecondsLeft <= 10
                          ? 'bg-gradient-to-r from-rose-400 to-amber-300'
                          : 'bg-gradient-to-r from-amber-300 to-emerald-300'
                      }`}
                      style={{ width: `${rushRatio}%` }}
                    />
                  </div>
                  <span className="hidden md:inline text-[10px] font-medium text-sky-200/90 tabular-nums">
                    {Math.floor(hud.clearedPercent)}%
                  </span>
                </div>
              </div>
            ) : hud.gameMode === GameMode.ZEN ? (
              <div className="rounded-xl border border-emerald-300/30 bg-[#142036]/90 px-2.5 py-1.5 shadow-lg min-w-[140px] sm:min-w-[178px]">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-200">
                  <span className="flex items-center gap-1 truncate">
                    <InfinityIcon className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">Zen · {currentMap.name}</span>
                  </span>
                  <span className="tabular-nums font-bold text-amber-200 shrink-0">
                    {hud.fairyLightsLit}/{hud.fairyLightsTotal} Lit
                  </span>
                </div>
                <div className="mt-1 text-[10px] font-medium text-slate-300/90 tabular-nums">
                  Endless · {hud.totalTilesCleared.toLocaleString()} Tiles Cleared
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-300/20 bg-[#142036]/90 px-2.5 py-1.5 shadow-lg min-w-[140px] sm:min-w-[188px]">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-sky-200">
                  <span className="flex items-center gap-1 truncate">
                    <Snowflake className="h-3 w-3 text-sky-300 shrink-0" />
                    <span className="truncate">
                      W{hud.wave} · {currentMap.name}
                    </span>
                  </span>
                  <span className="tabular-nums font-bold text-white shrink-0">
                    {Math.floor(hud.clearedPercent)}/{hud.targetPercent}%
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-900/85">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-amber-300 transition-all duration-150"
                      style={{ width: `${progressRatio}%` }}
                    />
                  </div>
                  <span className="hidden md:inline text-[10px] font-medium text-amber-200/90 tabular-nums">
                    {hud.fairyLightsLit}/{hud.fairyLightsTotal} Lit
                  </span>
                </div>
              </div>
            )}

            {/* Compact Coins, Score & Turbo Strip */}
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-300/20 bg-[#142036]/90 px-2.5 py-1.5 shadow-lg">
              <div className="flex items-center gap-1 text-xs sm:text-sm font-extrabold text-amber-300 tabular-nums">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                <span>{hud.coins.toLocaleString()}</span>
              </div>

              <div className="h-4 w-px bg-slate-600/50" />

              <div className="flex items-baseline gap-1.5">
                <span className="text-xs sm:text-sm font-extrabold text-slate-100 tabular-nums">
                  {hud.score.toLocaleString()}
                </span>
                {displayBest > 0 && (
                  <span className="hidden lg:inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300/85 tabular-nums">
                    <Trophy className="h-2.5 w-2.5" />
                    {displayBest.toLocaleString()}
                  </span>
                )}
              </div>

              <div className="hidden sm:block h-4 w-px bg-slate-600/50" />

              <div className="hidden sm:flex items-center gap-1.5">
                <Zap className={`h-3.5 w-3.5 ${hud.isBoosting ? 'text-amber-300' : 'text-sky-300'}`} />
                <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-75 ${
                      hud.isBoosting ? 'bg-amber-300' : 'bg-sky-400'
                    }`}
                    style={{ width: `${Math.round(hud.boostCharge * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Combo Multiplier Compact Card */}
            <div
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 shadow-lg ${comboTierColor}`}
            >
              <span className="text-xs sm:text-sm font-black tabular-nums leading-none">
                {hud.combo}x
              </span>
              <div className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-950/60">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    comboFreeze > 0
                      ? 'bg-cyan-300'
                      : lavaFrenzy > 0
                      ? 'bg-orange-400'
                      : 'bg-amber-300'
                  }`}
                  style={{ width: `${Math.round(hud.comboTimerRatio * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Hot Cocoa Happy Hour + Active Power-Ups Strip */}
          {(cocoaHappyHour > 0 ||
            lavaFrenzy > 0 ||
            giantTruck > 0 ||
            magnetStorm > 0 ||
            comboFreeze > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {cocoaHappyHour > 0 && (
                <div className="flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-[#3a2214]/92 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 shadow-lg tabular-nums">
                  <Coffee className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <span>Hot Cocoa 2x Coins &amp; Score · {Math.ceil(cocoaHappyHour)}s</span>
                </div>
              )}
              {lavaFrenzy > 0 && (
                <div className="flex items-center gap-1 rounded-xl border border-orange-400/75 bg-[#361912]/92 px-2.5 py-1 text-[11px] font-extrabold text-orange-200 shadow-lg tabular-nums">
                  <Flame className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                  <span>Lava Blade · {Math.ceil(lavaFrenzy)}s</span>
                </div>
              )}
              {giantTruck > 0 && (
                <div className="flex items-center gap-1 rounded-xl border border-emerald-400/70 bg-[#122b26]/92 px-2.5 py-1 text-[11px] font-extrabold text-emerald-200 shadow-lg tabular-nums">
                  <Maximize2 className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                  <span>Giant 1.5x · {Math.ceil(giantTruck)}s</span>
                </div>
              )}
              {magnetStorm > 0 && (
                <div className="flex items-center gap-1 rounded-xl border border-sky-400/75 bg-[#12263b]/92 px-2.5 py-1 text-[11px] font-extrabold text-sky-200 shadow-lg tabular-nums">
                  <Magnet className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                  <span>Magnet Storm · {Math.ceil(magnetStorm)}s</span>
                </div>
              )}
              {comboFreeze > 0 && (
                <div className="flex items-center gap-1 rounded-xl border border-cyan-300/75 bg-[#112c38]/92 px-2.5 py-1 text-[11px] font-extrabold text-cyan-200 shadow-lg tabular-nums">
                  <Snowflake className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                  <span>Combo Freeze · {Math.ceil(comboFreeze)}s</span>
                </div>
              )}
            </div>
          )}

          {/* Slim Collapsible Side Tasks Strip (Career Mode) */}
          {hud.gameMode === GameMode.CAREER && hud.sideMissions.length > 0 && !dockCollapsed && (
            <div className="pointer-events-auto self-start rounded-xl border border-slate-300/18 bg-[#142036]/88 px-2.5 py-1 shadow-lg">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTasksCollapsed((c) => !c);
                }}
                className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300/95 cursor-pointer"
              >
                <span>Tasks</span>
                {tasksCollapsed ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronUp className="h-3 w-3" />
                )}
              </button>

              {!tasksCollapsed && (
                <div className="mt-1 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  {hud.sideMissions.map((m) => (
                    <div key={m.id} className="flex items-center gap-1 text-[11px]">
                      <CheckCircle2
                        className={`h-3 w-3 shrink-0 ${
                          m.completed ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      />
                      <span
                        className={`truncate max-w-[155px] ${
                          m.completed ? 'text-emerald-300 line-through opacity-85' : 'text-slate-200'
                        }`}
                      >
                        {m.label}
                      </span>
                      <span
                        className={`font-bold tabular-nums ${
                          m.completed ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {m.completed ? `+${m.rewardCoins}` : `${m.progress}/${m.target}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Compact Horizontal Utility Bar */}
        <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 pointer-events-auto shrink-0 max-w-[44vw] sm:max-w-none">
          {hud.gameMode !== GameMode.TIME_RUSH && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenGarage();
              }}
              className="relative flex items-center gap-1 rounded-xl border border-amber-400/50 bg-[#142036]/92 px-2.5 py-1.5 text-xs font-bold text-amber-200 shadow-lg hover:bg-amber-500/25 cursor-pointer"
              title="Garage & Upgrades (U)"
            >
              <Wrench className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden md:inline">Garage</span>
              {hud.flashDealUpgradeId && (
                <span className="rounded bg-rose-500 px-1 py-0.2 text-[9px] font-black text-white">
                  -50%
                </span>
              )}
              {affordableCount > 0 && (
                <span className="rounded bg-amber-400 px-1 py-0.2 text-[10px] font-black text-slate-950 tabular-nums">
                  {affordableCount}
                </span>
              )}
            </button>
          )}

          <div className="hidden sm:flex items-center rounded-xl border border-slate-300/20 bg-[#142036]/92 shadow-lg">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onZoom(-0.14);
              }}
              className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Zoom out"
              title="Zoom Out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <div className="h-3.5 w-px bg-slate-600/50" />
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onZoom(0.14);
              }}
              className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Zoom in"
              title="Zoom In"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggle8kFilter();
            }}
            className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-extrabold shadow-lg cursor-pointer ${
              hud.filter8k
                ? 'border-amber-300/70 bg-amber-400/20 text-amber-200'
                : 'border-slate-300/20 bg-[#142036]/92 text-slate-300 hover:text-white'
            }`}
            title="Toggle 8K Ultra Crisp Filter"
          >
            <Sparkles className={`h-3.5 w-3.5 ${hud.filter8k ? 'text-amber-300' : 'text-sky-300'}`} />
            <span>8K</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePhotoMode();
            }}
            className="flex items-center gap-1 rounded-xl border border-slate-300/20 bg-[#142036]/92 p-1.5 sm:px-2.5 sm:py-1.5 text-xs font-semibold text-slate-200 shadow-lg hover:border-amber-300/40 hover:text-amber-200 cursor-pointer"
            title="Photo / Clean Scenic View Mode"
            aria-label="Enter Photo Mode"
          >
            <Camera className="h-3.5 w-3.5 text-sky-300" />
            <span className="hidden lg:inline">Photo</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setShowOnScreenPad((prev) => !prev);
            }}
            className={`hidden sm:flex items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-semibold shadow-lg cursor-pointer ${
              showOnScreenPad
                ? 'border-sky-300/50 bg-sky-500/20 text-sky-200'
                : 'border-slate-300/20 bg-[#142036]/92 text-slate-300 hover:text-white'
            }`}
            title="Toggle On-Screen Touch/Click Controls"
          >
            <Gamepad2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onUnstuck();
            }}
            className="flex items-center rounded-xl border border-slate-300/20 bg-[#142036]/92 p-1.5 text-slate-200 shadow-lg hover:border-sky-300/50 hover:text-sky-200 cursor-pointer"
            title="Unstuck / Reset Truck Position"
            aria-label="Unstuck Reset Position"
          >
            <LocateFixed className="h-3.5 w-3.5 text-sky-300" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="flex items-center rounded-xl border border-slate-300/20 bg-[#142036]/92 p-1.5 text-slate-200 shadow-lg hover:border-amber-300/40 hover:text-amber-200 cursor-pointer"
            title="Restart / New Shift"
            aria-label="Restart Shift"
          >
            <RotateCcw className="h-3.5 w-3.5 text-sky-300" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMusic();
            }}
            className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-bold shadow-lg cursor-pointer ${
              !hud.musicMuted
                ? 'border-sky-300/45 bg-[#142036]/92 text-sky-200 hover:border-sky-300/75'
                : 'border-slate-300/20 bg-[#142036]/92 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle Ambient Winter Music"
            aria-label={hud.musicMuted ? 'Unmute music' : 'Mute music'}
          >
            <Music className={`h-3.5 w-3.5 ${hud.musicMuted ? 'text-slate-400' : 'text-sky-300'}`} />
            <span className="hidden xl:inline">{hud.musicMuted ? 'Off' : 'Music'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="flex items-center rounded-xl border border-slate-300/20 bg-[#142036]/92 p-1.5 text-slate-200 shadow-lg hover:border-amber-300/40 hover:text-amber-200 cursor-pointer"
            title="Mute / Unmute Sound Effects (M)"
            aria-label={hud.muted ? 'Unmute sound effects' : 'Mute sound effects'}
          >
            {hud.muted ? (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-amber-300" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            className="flex items-center rounded-xl border border-slate-300/20 bg-[#142036]/92 p-1.5 text-slate-200 shadow-lg hover:border-amber-300/40 hover:text-amber-200 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-sky-300" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="flex items-center rounded-xl border border-slate-300/20 bg-[#142036]/92 p-1.5 text-slate-200 shadow-lg hover:border-amber-300/40 hover:text-white cursor-pointer"
            title="Pause (Esc)"
            aria-label="Pause"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>

          {hud.gameMode === GameMode.CAREER && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleDock();
              }}
              className="hidden sm:flex items-center rounded-xl border border-slate-300/20 bg-[#142036]/92 p-1.5 text-slate-300 shadow-lg hover:text-white cursor-pointer"
              title="Toggle Side Tasks (H)"
              aria-label="Toggle Side Tasks"
            >
              {dockCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Contextual Garage Pad Prompt */}
      {hud.nearGarage && hud.phase === GamePhase.PLAYING && hud.gameMode !== GameMode.TIME_RUSH && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            className="flex items-center gap-2 rounded-xl border border-amber-300/60 bg-[#1a2842]/95 px-3.5 py-2 text-xs font-bold text-amber-200 shadow-lg hover:bg-[#223455] cursor-pointer whitespace-nowrap"
          >
            <Wrench className="h-4 w-4 text-amber-300" />
            <span>Garage Bay · Tap or U</span>
          </button>
        </div>
      )}

      {/* Landscape Two-Thumb Touch Controls */}
      {padVisible && (
        <>
          <div
            className="absolute bottom-3 left-3 sm:bottom-5 sm:left-5 flex flex-col items-start gap-1.5 pointer-events-auto touch-none"
            style={{ paddingLeft: 'env(safe-area-inset-left, 0px)' }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                resetJoy();
                steerLeftRef.current = false;
                steerRightRef.current = false;
                setSteerMode((m) => (m === 'stick' ? 'lr' : 'stick'));
              }}
              className="rounded-lg border border-slate-300/25 bg-[#142036]/88 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200 hover:text-white cursor-pointer"
            >
              {steerMode === 'stick' ? 'Mode: Stick' : 'Mode: L / R'}
            </button>

            {steerMode === 'stick' ? (
              <div
                ref={joyRef}
                onPointerDown={(e) => {
                  e.preventDefault();
                  joyPointerId.current = e.pointerId;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handleJoyMove(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (joyPointerId.current === e.pointerId) {
                    handleJoyMove(e.clientX, e.clientY);
                  }
                }}
                onPointerUp={(e) => {
                  if (joyPointerId.current === e.pointerId) resetJoy();
                }}
                onPointerCancel={(e) => {
                  if (joyPointerId.current === e.pointerId) resetJoy();
                }}
                onLostPointerCapture={() => resetJoy()}
                className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-full border-2 border-slate-300/40 bg-[#142036]/75 cursor-grab active:cursor-grabbing touch-none shadow-lg"
                title="Drag to steer"
              >
                <div
                  className="absolute left-1/2 top-1/2 h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-amber-300/95 shadow-md pointer-events-none"
                  style={{
                    transform: `translate(calc(-50% + ${joyKnob.x}px), calc(-50% + ${joyKnob.y}px))`,
                  }}
                />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  {...bindSteerBtn('left')}
                  className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-slate-300/35 bg-[#142036]/82 text-amber-200 shadow-lg active:bg-amber-400 active:text-slate-950 cursor-pointer touch-none"
                  aria-label="Steer Left"
                >
                  <ArrowLeft className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  {...bindSteerBtn('right')}
                  className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-slate-300/35 bg-[#142036]/82 text-amber-200 shadow-lg active:bg-amber-400 active:text-slate-950 cursor-pointer touch-none"
                  aria-label="Steer Right"
                >
                  <ArrowRight className="h-7 w-7" />
                </button>
              </div>
            )}
          </div>

          <div
            className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5 flex flex-col items-end gap-2 pointer-events-auto touch-none"
            style={{ paddingRight: 'env(safe-area-inset-right, 0px)' }}
          >
            <button
              type="button"
              {...bindPedalBtn('turbo')}
              className="flex h-12 px-4 items-center justify-center gap-1.5 rounded-2xl border-2 border-amber-300/70 bg-[#142036]/85 text-xs font-black tracking-wide text-amber-200 shadow-lg active:bg-amber-400 active:text-slate-950 cursor-pointer touch-none"
              aria-label="Turbo Boost"
            >
              <Zap className="h-4 w-4 text-amber-300" />
              <span>TURBO</span>
            </button>

            <div className="flex items-end gap-2">
              <button
                type="button"
                {...bindPedalBtn('brake')}
                className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 border-rose-400/55 bg-[#142036]/85 text-[10px] font-extrabold text-rose-200 shadow-lg active:bg-rose-500 active:text-white cursor-pointer touch-none"
                aria-label="Brake or Reverse"
              >
                <ArrowDown className="h-5 w-5" />
                <span>REV</span>
              </button>

              <button
                type="button"
                {...bindPedalBtn('gas')}
                className="flex h-18 w-16 flex-col items-center justify-center rounded-2xl border-2 border-emerald-400/65 bg-[#142036]/88 text-[11px] font-black text-emerald-200 shadow-lg active:bg-emerald-400 active:text-slate-950 cursor-pointer touch-none"
                aria-label="Gas Pedal"
              >
                <ArrowUp className="h-6 w-6" />
                <span>GAS</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

import React, { useEffect } from 'react';
import {
  Download,
  Gauge,
  Infinity as InfinityIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Music,
  Snowflake,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GAME_MODE_DEFS, GameMode, GraphicsQuality, MAP_DEFS, MapId } from '../types/game';

interface TitleScreenProps {
  selectedMap: MapId;
  selectedMode: GameMode;
  onSelectMap: (id: MapId) => void;
  onSelectMode: (mode: GameMode) => void;
  onStart: () => void;
  bestScore: number;
  rushBestScore: number;
  muted: boolean;
  musicMuted: boolean;
  filter8k: boolean;
  graphicsQuality: GraphicsQuality;
  isFullscreen: boolean;
  isInstallable?: boolean;
  isInstalled?: boolean;
  onInstall?: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggle8kFilter: () => void;
  onToggleGraphics: () => void;
  onToggleFullscreen: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedMap,
  selectedMode,
  onSelectMap,
  onSelectMode,
  onStart,
  bestScore,
  rushBestScore,
  muted,
  musicMuted,
  filter8k,
  graphicsQuality,
  isFullscreen,
  isInstallable,
  isInstalled,
  onInstall,
  onToggleMute,
  onToggleMusic,
  onToggle8kFilter,
  onToggleGraphics,
  onToggleFullscreen,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStart]);

  const activeBest = selectedMode === GameMode.TIME_RUSH ? rushBestScore : bestScore;
  const activeBestLabel = selectedMode === GameMode.TIME_RUSH ? '60s Rush Best' : 'Career Best';

  const renderModeIcon = (mode: GameMode) => {
    if (mode === GameMode.ZEN) return <InfinityIcon className="h-3.5 w-3.5 text-emerald-300 shrink-0" />;
    if (mode === GameMode.TIME_RUSH) return <Timer className="h-3.5 w-3.5 text-amber-300 shrink-0" />;
    return <Snowflake className="h-3.5 w-3.5 text-sky-300 shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto p-3.5 sm:p-7 pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(14, 24, 42, 0.72) 0%, rgba(14, 24, 42, 0.36) 52%, rgba(14, 24, 42, 0.08) 100%)',
      }}
    >
      {/* Top Bar: Install PWA, Download index.html, 8K Filter, Music, SFX, Fullscreen */}
      <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
        {isInstallable && !isInstalled && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onInstall?.();
            }}
            className="flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-400/20 px-2.5 py-1.5 text-xs font-bold tracking-wide text-amber-200 transition-colors hover:bg-amber-400/30 cursor-pointer"
            title="Install Cozy Plow for Offline / Fullscreen Play"
          >
            <Download className="h-3.5 w-3.5 text-amber-300" />
            <span>Install App</span>
          </button>
        )}
        <a
          href="/download-index.html"
          download="index.html"
          className="flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-[#152138]/88 px-2.5 py-1.5 text-xs font-semibold tracking-wide text-sky-200 transition-colors hover:border-sky-300/70 hover:text-white cursor-pointer"
          title="Download complete self-contained index.html production build"
        >
          <Download className="h-3.5 w-3.5 text-sky-300" />
          <span>Save index.html</span>
        </a>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleGraphics();
          }}
          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold tracking-wide transition-colors cursor-pointer ${
            graphicsQuality === 'fast'
              ? 'border-emerald-300/60 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-400/25 bg-[#152138]/88 text-slate-200 hover:border-amber-300/45'
          }`}
          title="Switch Graphics Preset (Cozy High vs Smooth Fast 60 FPS)"
        >
          <Gauge className={`h-3.5 w-3.5 ${graphicsQuality === 'fast' ? 'text-emerald-300' : 'text-sky-300'}`} />
          <span>{graphicsQuality === 'high' ? 'High' : 'Fast'}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggle8kFilter();
          }}
          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold tracking-wide transition-colors cursor-pointer ${
            filter8k
              ? 'border-amber-300/65 bg-amber-400/20 text-amber-200'
              : 'border-slate-400/25 bg-[#152138]/88 text-slate-200 hover:border-amber-300/45'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          <span>8K</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMusic();
          }}
          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
            !musicMuted
              ? 'border-sky-300/45 bg-[#152138]/88 text-sky-100 hover:border-sky-300/70'
              : 'border-slate-400/25 bg-[#152138]/88 text-slate-400 hover:text-slate-200'
          }`}
          aria-label={musicMuted ? 'Unmute winter music' : 'Mute winter music'}
        >
          <Music className={`h-3.5 w-3.5 ${musicMuted ? 'text-slate-400' : 'text-sky-300'}`} />
          <span>{musicMuted ? 'Music Off' : 'Music On'}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="flex items-center gap-1.5 rounded-xl border border-slate-400/25 bg-[#152138]/88 px-2.5 py-1.5 text-xs font-semibold tracking-wide text-slate-200 transition-colors hover:border-amber-300/50 hover:text-amber-200 cursor-pointer"
          aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5 text-slate-400" /> : <Volume2 className="h-3.5 w-3.5 text-amber-300" />}
          <span>{muted ? 'SFX Off' : 'SFX On'}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleFullscreen();
          }}
          className="flex items-center gap-1.5 rounded-xl border border-slate-400/25 bg-[#152138]/88 px-2.5 py-1.5 text-xs font-semibold tracking-wide text-slate-200 transition-colors hover:border-amber-300/50 hover:text-amber-200 cursor-pointer"
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5 text-amber-300" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5 text-sky-300" />
          )}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
        </button>
      </div>

      {/* Live Orbiting 3D Backdrop + Translucent Hero & Selectors */}
      <div className="my-auto flex flex-col lg:flex-row landscape:flex-row lg:items-center landscape:items-center justify-between gap-4 sm:gap-6 pointer-events-auto">
        <div className="max-w-md shrink-0">
          <div className="mb-2">
            <svg
              viewBox="0 0 360 104"
              className="w-full max-w-[250px] sm:max-w-[305px] drop-shadow-[0_6px_24px_rgba(0,0,0,0.48)]"
              aria-label="Cozy Plow"
            >
              <g transform="translate(8, 8)">
                <rect
                  x="0"
                  y="0"
                  width="82"
                  height="82"
                  rx="20"
                  fill="#1d2d4a"
                  stroke="#f5b841"
                  strokeWidth="2.5"
                />
                <path
                  d="M15 44 L41 18 L67 44"
                  fill="none"
                  stroke="#f8fafc"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="41" cy="40" r="8" fill="#fb923c" />
                <circle cx="41" cy="40" r="4" fill="#fde68a" />
                <path
                  d="M18 60 Q41 72 64 58"
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                <circle cx="22" cy="24" r="2.2" fill="#93c5fd" />
                <circle cx="62" cy="22" r="2.6" fill="#e0f2fe" />
              </g>

              <text
                x="106"
                y="43"
                fill="#f8fafc"
                fontSize="38"
                fontWeight="800"
                letterSpacing="0.01em"
              >
                COZY
              </text>
              <text
                x="106"
                y="82"
                fill="#fbbf24"
                fontSize="38"
                fontWeight="800"
                letterSpacing="0.03em"
              >
                PLOW
              </text>
            </svg>
          </div>

          <p className="mb-3.5 text-xs sm:text-sm leading-relaxed text-slate-100/90 max-w-sm drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
            Carve crisp winter snowdrifts, light cozy yard lanterns, and play Career Waves, endless Zen, or 60s Time Rush.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-500 px-6 py-3 text-sm sm:text-base font-extrabold tracking-wide text-slate-950 shadow-[0_10px_28px_rgba(245,158,11,0.38)] transition-transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <span>Start Plowing</span>
              <span className="rounded-md bg-slate-950/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                Enter
              </span>
            </button>

            {activeBest > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-[#152138]/88 px-3 py-2 text-xs font-bold text-amber-300 tabular-nums">
                <Trophy className="h-3.5 w-3.5 text-amber-300" />
                <span>{activeBestLabel}:</span>
                <span className="text-white">{activeBest.toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Translucent Mode + Map Selectors */}
        <div className="w-full max-w-md landscape:max-w-sm lg:max-w-md flex flex-col gap-3 rounded-2xl border border-slate-300/18 bg-[#121e33]/72 p-3 sm:p-3.5 shadow-2xl">
          {/* Game Mode Selector */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
              <Timer className="h-3.5 w-3.5" />
              <span>Game Mode</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {GAME_MODE_DEFS.map((gm) => {
                const active = selectedMode === gm.id;
                return (
                  <button
                    key={gm.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectMode(gm.id);
                    }}
                    className={`rounded-xl border p-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-300/85 bg-amber-400/22 text-white shadow-md'
                        : 'border-slate-400/20 bg-[#152138]/80 text-slate-300 hover:border-sky-300/45 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-[11px] sm:text-xs font-extrabold">
                      {renderModeIcon(gm.id)}
                      <span className="truncate">{gm.name}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] leading-snug text-slate-300/85 line-clamp-2">
                      {gm.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selectable Winter Map Cards */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <MapPin className="h-3.5 w-3.5" />
              <span>Winter Location</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {MAP_DEFS.map((m) => {
                const active = selectedMap === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectMap(m.id);
                    }}
                    className={`rounded-xl border p-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-300/85 bg-amber-400/22 text-white shadow-md'
                        : 'border-slate-400/20 bg-[#152138]/80 text-slate-300 hover:border-sky-300/45 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: m.accentCss }}
                      />
                      <span className="truncate">{m.name}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] leading-snug text-slate-300/85 line-clamp-2">
                      {m.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Single Flat Control-Hint Line */}
      <div className="text-[11px] sm:text-xs font-medium tracking-wide text-slate-200/85 shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
        WASD / Arrows Drive · Space Turbo · U Garage · M Sound · Esc Pause
      </div>
    </div>
  );
};

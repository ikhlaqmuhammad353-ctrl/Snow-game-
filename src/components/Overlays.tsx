import {
  Award,
  Download,
  Gauge,
  Home,
  LocateFixed,
  MapPin,
  Music,
  Play,
  RotateCcw,
  Snowflake,
  Tag,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { GAME_MODE_DEFS, GameMode, HudSnapshot, MAP_DEFS, MapId, UPGRADE_DEFS, getWaveConfig } from '../types/game';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onUnstuck: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleGraphics: () => void;
  isInstallable?: boolean;
  isInstalled?: boolean;
  onInstall?: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  onResume,
  onUnstuck,
  onRestart,
  onReturnTitle,
  onToggleMute,
  onToggleMusic,
  onToggleGraphics,
  isInstallable,
  isInstalled,
  onInstall,
}) => {
  const modeDef = GAME_MODE_DEFS.find((m) => m.id === hud.gameMode) ?? GAME_MODE_DEFS[0];
  const activeBest = hud.gameMode === GameMode.TIME_RUSH ? hud.rushBestScore : hud.bestScore;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/55 overflow-y-auto">
      <div className="w-full max-w-sm rounded-2xl border border-slate-300/25 bg-[#142036]/96 p-5 sm:p-6 text-center shadow-2xl">
        <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-400/20 text-sky-300">
          <Snowflake className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-extrabold text-white">Shift Paused</h2>
        <p className="mt-1 text-xs text-slate-300">
          {hud.gameMode === GameMode.CAREER
            ? `Wave ${hud.wave}: ${hud.waveTitle} · ${Math.floor(hud.clearedPercent)}% Cleared`
            : hud.gameMode === GameMode.TIME_RUSH
            ? `${modeDef.name} · ${Math.max(0, Math.ceil(hud.timeRemaining))}s Remaining`
            : `${modeDef.name} · ${hud.totalTilesCleared.toLocaleString()} Tiles Cleared`}
        </p>
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/80 px-3 py-1 text-xs font-bold text-amber-300 tabular-nums">
          <Trophy className="h-3.5 w-3.5" />
          <span>Best Score: {activeBest.toLocaleString()}</span>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            <Play className="h-4 w-4" />
            <span>Resume Plowing</span>
          </button>

          <button
            type="button"
            onClick={onUnstuck}
            className="flex items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
          >
            <LocateFixed className="h-4 w-4 text-sky-300" />
            <span>Unstuck / Reset Position</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleMusic}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-400/25 bg-slate-900/75 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-sky-200 cursor-pointer"
            >
              <Music className={`h-4 w-4 ${hud.musicMuted ? 'text-slate-400' : 'text-sky-300'}`} />
              <span>{hud.musicMuted ? 'Music Off' : 'Music On'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-400/25 bg-slate-900/75 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-amber-200 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
              <span>{hud.muted ? 'SFX Off' : 'SFX On'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleGraphics}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-400/25 bg-slate-900/75 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-300/45 hover:text-emerald-200 cursor-pointer"
          >
            <Gauge className={`h-4 w-4 ${hud.graphicsQuality === 'fast' ? 'text-emerald-300' : 'text-amber-300'}`} />
            <span>
              Graphics: {hud.graphicsQuality === 'high' ? 'Cozy High' : 'Smooth Fast (60 FPS)'}
            </span>
          </button>

          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={onInstall}
              className="flex items-center justify-center gap-2 rounded-xl border border-amber-300/50 bg-amber-400/20 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/30 cursor-pointer"
            >
              <Download className="h-4 w-4 text-amber-300" />
              <span>Install Cozy Plow App</span>
            </button>
          )}

          <a
            href="/download-index.html"
            download="index.html"
            className="flex items-center justify-center gap-2 rounded-xl border border-sky-400/35 bg-slate-900/75 px-4 py-2 text-xs font-semibold text-sky-200 hover:border-sky-300/70 hover:text-white cursor-pointer"
          >
            <Download className="h-4 w-4 text-sky-300" />
            <span>Save Standalone index.html</span>
          </a>

          <button
            type="button"
            onClick={onRestart}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-400/25 bg-slate-900/75 px-5 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 text-sky-300" />
            <span>Play Again (Restart)</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="flex items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/15 px-5 py-2 text-xs sm:text-sm font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>Title Screen &amp; Modes</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface WaveCompleteModalProps {
  hud: HudSnapshot;
  onNextWave: () => void;
  onSelectMapNextWave: (mapId: MapId) => void;
  onOpenGarage: () => void;
  onPlayAgain: () => void;
}

export const WaveCompleteModal: React.FC<WaveCompleteModalProps> = ({
  hud,
  onNextWave,
  onSelectMapNextWave,
  onOpenGarage,
  onPlayAgain,
}) => {
  const currentCfg = getWaveConfig(hud.wave);
  const nextCfg = getWaveConfig(hud.wave + 1);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/55">
      <div className="w-full max-w-md rounded-2xl border border-amber-300/45 bg-[#142036]/96 p-5 sm:p-6 text-center shadow-2xl">
        <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
          <Award className="h-6 w-6" />
        </div>
        <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
          Wave {hud.wave} Shift Summary
        </div>
        <h2 className="mt-1 text-2xl font-extrabold text-white">
          {currentCfg.title} Complete
        </h2>

        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-400/20 bg-slate-900/75 p-3.5">
          <div className="rounded-lg bg-slate-950/45 p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Snow Cleared
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-sky-300 tabular-nums">
              {Math.min(100, Math.round(hud.clearedPercent))}%
            </div>
          </div>

          <div className="rounded-lg bg-slate-950/45 p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Max Combo
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-emerald-300 tabular-nums">
              {hud.maxComboReached}x
            </div>
          </div>

          <div className="rounded-lg bg-slate-950/45 p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Coins Earned
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-amber-300 tabular-nums">
              +{hud.waveCoinsEarned}
            </div>
          </div>

          <div className="rounded-lg bg-slate-950/45 p-2.5">
            <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Trophy className="h-3 w-3 text-amber-300" />
              <span>Best Score</span>
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-white tabular-nums">
              {hud.bestScore.toLocaleString()}
            </div>
            {hud.isNewBest && (
              <div className="mt-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
                New Best!
              </div>
            )}
          </div>
        </div>

        {/* Between-Wave Map Switcher */}
        <div className="mt-3.5">
          <div className="mb-1.5 flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <MapPin className="h-3 w-3 text-sky-300" />
            <span>Switch Location for Wave {nextCfg.wave}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {MAP_DEFS.map((m) => {
              const active = hud.mapId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMapNextWave(m.id)}
                  className={`rounded-xl border px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    active
                      ? 'border-amber-300/75 bg-amber-400/20 text-amber-200'
                      : 'border-slate-400/20 bg-slate-900/75 text-slate-300 hover:border-sky-300/45 hover:text-white'
                  }`}
                >
                  {m.name}
                </button>
              );
            })}
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-300">
          Next up: <span className="font-bold text-white">Wave {nextCfg.wave} — {nextCfg.title}</span> ({nextCfg.targetPercent}% clear goal)
        </p>

        {hud.flashDealUpgradeId && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-amber-400/65 bg-amber-400/15 px-3 py-1 text-[11px] font-extrabold text-amber-200">
            <Tag className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            <span>
              Garage Flash Deal: 50% Off{' '}
              {UPGRADE_DEFS.find((u) => u.id === hud.flashDealUpgradeId)?.name}!
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onOpenGarage}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
          >
            <Wrench className="h-4 w-4" />
            <span>Garage{hud.flashDealUpgradeId ? ' (-50%)' : ''}</span>
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-400/25 bg-slate-900/75 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Play Again</span>
          </button>
          <button
            type="button"
            onClick={onNextWave}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            <Snowflake className="h-4 w-4" />
            <span>Next Wave</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface RushCompleteModalProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onSelectMapAndPlay: (mapId: MapId) => void;
  onReturnTitle: () => void;
}

export const RushCompleteModal: React.FC<RushCompleteModalProps> = ({
  hud,
  onPlayAgain,
  onSelectMapAndPlay,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/55">
      <div className="w-full max-w-md rounded-2xl border border-amber-300/45 bg-[#142036]/96 p-5 sm:p-6 text-center shadow-2xl">
        <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
          <Timer className="h-6 w-6" />
        </div>
        <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
          60s Time Rush Complete
        </div>
        <h2 className="mt-1 text-2xl font-extrabold text-white tabular-nums">
          {hud.score.toLocaleString()} pts
        </h2>
        {hud.isNewBest && (
          <div className="mt-1 inline-block rounded-lg bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
            New 60s Rush Record!
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-400/20 bg-slate-900/75 p-3.5">
          <div className="rounded-lg bg-slate-950/45 p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Tiles Cleared
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-sky-300 tabular-nums">
              {hud.totalTilesCleared.toLocaleString()}
            </div>
          </div>

          <div className="rounded-lg bg-slate-950/45 p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Max Combo
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-emerald-300 tabular-nums">
              {hud.maxComboReached}x
            </div>
          </div>

          <div className="rounded-lg bg-slate-950/45 p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Coins Collected
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-amber-300 tabular-nums">
              +{hud.coins}
            </div>
          </div>

          <div className="rounded-lg bg-slate-950/45 p-2.5">
            <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Trophy className="h-3 w-3 text-amber-300" />
              <span>60s Best</span>
            </div>
            <div className="mt-0.5 text-lg font-extrabold text-white tabular-nums">
              {hud.rushBestScore.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Map Quick Switcher */}
        <div className="mt-3.5">
          <div className="mb-1.5 flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <MapPin className="h-3 w-3 text-sky-300" />
            <span>Rush Location</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {MAP_DEFS.map((m) => {
              const active = hud.mapId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMapAndPlay(m.id)}
                  className={`rounded-xl border px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    active
                      ? 'border-amber-300/75 bg-amber-400/20 text-amber-200'
                      : 'border-slate-400/20 bg-slate-900/75 text-slate-300 hover:border-sky-300/45 hover:text-white'
                  }`}
                >
                  {m.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onReturnTitle}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-400/25 bg-slate-900/75 px-4 py-2.5 text-xs font-bold text-slate-200 hover:text-white cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Main Menu</span>
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Sprint Again</span>
          </button>
        </div>
      </div>
    </div>
  );
};

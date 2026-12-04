import React from 'react';
import { Check, Coins, Crown, Lock, Palette, Tag, Wrench, X } from 'lucide-react';
import {
  HudSnapshot,
  TRUCK_THEMES,
  TruckThemeId,
  UPGRADE_DEFS,
  UpgradeId,
  getUpgradeCost,
} from '../types/game';

interface GarageModalProps {
  hud: HudSnapshot;
  onBuyUpgrade: (id: UpgradeId) => void;
  onSelectTheme: (id: TruckThemeId) => void;
  onClose: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  hud,
  onBuyUpgrade,
  onSelectTheme,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-3 sm:p-4 pointer-events-auto bg-slate-950/45">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-300/35 bg-[#142036]/96 p-4 sm:p-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-400/20 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 shrink-0">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                Timberbrook Plow Garage
              </h2>
              <p className="text-xs text-slate-300">
                Upgrades &amp; paint colors apply live to your snowplow truck
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-900/90 px-3 py-1.5 text-sm font-extrabold text-amber-300 tabular-nums">
              <Coins className="h-4 w-4 text-amber-400" />
              <span>{hud.coins.toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-400/25 bg-slate-900/75 p-2 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close Garage"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Truck Color Themes */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <span className="flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-amber-300" />
              <span>Truck Paint Themes</span>
            </span>
            {!hud.unlockedThemes.includes(TruckThemeId.VIP_GOLDEN) && (
              <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-300/90 normal-case tracking-normal tabular-nums">
                <Crown className="h-3 w-3" />
                <span>VIP Gold: {hud.consecutiveWavesCleared}/3 Waves or 15x Combo</span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {TRUCK_THEMES.map((theme) => {
              const unlocked = hud.unlockedThemes.includes(theme.id);
              const equipped = hud.selectedTheme === theme.id;
              const isMilestone = Boolean(theme.milestoneOnly);
              const canAfford = !isMilestone && hud.coins >= theme.cost;

              return (
                <button
                  key={theme.id}
                  type="button"
                  disabled={!unlocked && !canAfford}
                  onClick={() => onSelectTheme(theme.id)}
                  className={`flex flex-col items-start gap-2 rounded-xl border p-2.5 text-left transition-colors ${
                    equipped
                      ? 'border-amber-400 bg-amber-400/15'
                      : unlocked
                      ? 'border-slate-400/25 bg-slate-900/75 hover:border-slate-300/50 cursor-pointer'
                      : canAfford
                      ? 'border-amber-300/35 bg-slate-900/75 hover:bg-slate-800/90 cursor-pointer'
                      : 'border-slate-600/20 bg-slate-900/45 opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className="h-5 w-5 rounded-full border border-white/40 shadow-sm shrink-0"
                      style={{
                        background: theme.metallic
                          ? 'linear-gradient(135deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)'
                          : theme.swatchCss,
                      }}
                    />
                    {equipped ? (
                      <span className="flex items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                        <Check className="h-3 w-3" />
                        ON
                      </span>
                    ) : unlocked ? (
                      <span className="text-[10px] font-bold text-sky-300">EQUIP</span>
                    ) : isMilestone ? (
                      <span className="flex items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                        <Crown className="h-3 w-3 opacity-90" />
                        VIP
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[11px] font-extrabold text-amber-300 tabular-nums">
                        <Lock className="h-3 w-3 opacity-80" />
                        {theme.cost}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-white leading-tight">
                    {theme.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Performance Upgrades Grid */}
        <div className="mt-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Wrench className="h-3.5 w-3.5 text-sky-300" />
            <span>Performance Upgrades</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {UPGRADE_DEFS.map((def) => {
              const level = hud.upgrades[def.id];
              const isMax = level >= def.maxLevel;
              const isFlashDeal = !isMax && hud.flashDealUpgradeId === def.id;
              const normalCost = getUpgradeCost(def, level);
              const cost = getUpgradeCost(def, level, hud.flashDealUpgradeId);
              const canAfford = !isMax && hud.coins >= cost;

              return (
                <div
                  key={def.id}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                    isFlashDeal
                      ? 'border-amber-400/75 bg-amber-500/12 shadow-md'
                      : 'border-slate-400/20 bg-slate-900/75'
                  }`}
                >
                  <div>
                    {isFlashDeal && (
                      <div className="mb-1.5 inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
                        <Tag className="h-3 w-3" />
                        <span>50% Off Flash Deal</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{def.name}</span>
                      <span className="text-xs font-semibold text-sky-300 tabular-nums">
                        {def.effectLabel(level)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300/85">{def.subtitle}</p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    {/* Level Pips */}
                    <div className="flex items-center gap-1">
                      {Array.from({ length: def.maxLevel }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-2 w-4 rounded-sm ${
                            idx < level ? 'bg-amber-400' : 'bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyUpgrade(def.id)}
                      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold tabular-nums transition-colors ${
                        isMax
                          ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                          : canAfford
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                          : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {isMax ? (
                        <span>MAXED</span>
                      ) : (
                        <>
                          <Coins className="h-3.5 w-3.5" />
                          {isFlashDeal && (
                            <span className="line-through opacity-55 text-[11px]">{normalCost}</span>
                          )}
                          <span>{cost}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-amber-400 px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            Back to Roads (U / Esc)
          </button>
        </div>
      </div>
    </div>
  );
};

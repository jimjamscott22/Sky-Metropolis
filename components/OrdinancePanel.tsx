/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useMemo, useState } from 'react';
import {
  DisasterType,
  OrdinanceCategory,
  OrdinanceConfig,
  OrdinanceId,
  PolicyModifiers,
} from '../types';
import { DISASTER_SETTINGS, ORDINANCES } from '../constants';

interface OrdinancePanelProps {
  isOpen: boolean;
  onClose: () => void;
  activeOrdinances: OrdinanceId[];
  onToggleOrdinance: (id: OrdinanceId) => void;
  onRepealAll: () => void;
  policyModifiers: PolicyModifiers;
  netDailyIncome: number;
  netDailyPopGrowth: number;
}

type CategoryFilter = 'all' | OrdinanceCategory;

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: 'All Laws',
  economy: 'Economy',
  civic: 'Civic',
  safety: 'Safety',
};

const DISASTER_LABELS: Record<DisasterType, string> = {
  fire: 'Fire',
  storm: 'Storm',
  earthquake: 'Quake',
  meteor: 'Meteor',
};

const formatSignedPercent = (decimal: number): string => {
  const pct = Math.round(decimal * 100);
  if (pct > 0) return `+${pct}%`;
  return `${pct}%`;
};

const getOrdinanceEffects = (ordinance: OrdinanceConfig): { label: string; tone: 'positive' | 'negative' | 'neutral' }[] => {
  const effects: { label: string; tone: 'positive' | 'negative' | 'neutral' }[] = [];

  if (ordinance.incomeMultiplier !== 0) {
    effects.push({
      label: `Income ${formatSignedPercent(ordinance.incomeMultiplier)}`,
      tone: ordinance.incomeMultiplier > 0 ? 'positive' : 'negative',
    });
  }

  if (ordinance.popGrowthMultiplier !== 0) {
    effects.push({
      label: `Growth ${formatSignedPercent(ordinance.popGrowthMultiplier)}`,
      tone: ordinance.popGrowthMultiplier > 0 ? 'positive' : 'negative',
    });
  }

  if (ordinance.disasterChanceMultiplier !== 0) {
    effects.push({
      label: `Disaster risk ${formatSignedPercent(ordinance.disasterChanceMultiplier)}`,
      tone: ordinance.disasterChanceMultiplier < 0 ? 'positive' : 'negative',
    });
  }

  if (ordinance.disasterWeightModifiers) {
    (Object.keys(ordinance.disasterWeightModifiers) as DisasterType[]).forEach((dtype) => {
      const factor = ordinance.disasterWeightModifiers?.[dtype];
      if (typeof factor === 'number' && factor !== 1) {
        const delta = factor - 1;
        effects.push({
          label: `${DISASTER_LABELS[dtype]} ${formatSignedPercent(delta)}`,
          tone: delta < 0 ? 'positive' : 'negative',
        });
      }
    });
  }

  if (ordinance.dailyCost > 0) {
    effects.push({
      label: `Upkeep -$${ordinance.dailyCost}/day`,
      tone: 'neutral',
    });
  }

  return effects;
};

const OrdinancePanel: React.FC<OrdinancePanelProps> = ({
  isOpen,
  onClose,
  activeOrdinances,
  onToggleOrdinance,
  onRepealAll,
  policyModifiers,
  netDailyIncome,
  netDailyPopGrowth,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('all');

  const activeSet = useMemo(() => new Set(activeOrdinances), [activeOrdinances]);

  const filteredOrdinances = useMemo(() => {
    if (filter === 'all') return ORDINANCES;
    return ORDINANCES.filter((o) => o.category === filter);
  }, [filter]);

  const hazardShares = useMemo(() => {
    const weights = policyModifiers.disasterWeights;
    const total =
      weights.fire + weights.storm + weights.earthquake + weights.meteor || 1;
    return (['fire', 'storm', 'earthquake', 'meteor'] as DisasterType[]).map((dtype) => ({
      type: dtype,
      label: DISASTER_LABELS[dtype],
      pct: Math.round((weights[dtype] / total) * 100),
    }));
  }, [policyModifiers.disasterWeights]);

  if (!isOpen) return null;

  const incomeModDelta = policyModifiers.incomeMultiplier - 1;
  const popModDelta = policyModifiers.popGrowthMultiplier - 1;
  const disasterModDelta = policyModifiers.disasterChanceMultiplier - 1;
  const baseRiskPct = (DISASTER_SETTINGS.CHANCE_PER_TICK * 100).toFixed(0);
  const currentRiskPct = (policyModifiers.effectiveDisasterChance * 100).toFixed(1);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-6 bg-slate-950/55 backdrop-blur-sm pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ordinance-panel-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col bg-slate-900/95 text-slate-100 rounded-2xl border border-slate-700/90 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 md:px-6 md:py-5 border-b border-slate-800">
          <div>
            <h2
              id="ordinance-panel-title"
              className="text-lg md:text-xl font-bold tracking-tight text-white"
            >
              City Ordinances
            </h2>
            <p className="text-xs md:text-sm text-slate-400 mt-0.5">
              Enact or repeal municipal laws to shape daily revenue, citizen growth, and disaster exposure.
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            aria-label="Close City Ordinances panel"
          >
            Close
          </button>
        </div>

        {/* Live Policy Impact Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-800 border-b border-slate-800 bg-slate-950/60">
          <div className="px-4 py-3 md:px-5">
            <div className="text-[11px] font-medium text-slate-400">Net Daily Income</div>
            <div
              className={`mt-1 text-base md:text-lg font-bold font-mono tabular-nums ${
                netDailyIncome >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {netDailyIncome >= 0 ? `+$${netDailyIncome.toLocaleString()}` : `-$${Math.abs(netDailyIncome).toLocaleString()}`}
              <span className="text-xs font-normal text-slate-400">/day</span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
              Rate {incomeModDelta === 0 ? 'Base' : formatSignedPercent(incomeModDelta)}
              {policyModifiers.totalDailyCost > 0 ? ` · -$${policyModifiers.totalDailyCost} upkeep` : ''}
            </div>
          </div>

          <div className="px-4 py-3 md:px-5">
            <div className="text-[11px] font-medium text-slate-400">Population Growth</div>
            <div className="mt-1 text-base md:text-lg font-bold font-mono tabular-nums text-sky-300">
              +{netDailyPopGrowth.toLocaleString()}
              <span className="text-xs font-normal text-slate-400">/day</span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
              Rate {popModDelta === 0 ? 'Base' : formatSignedPercent(popModDelta)}
            </div>
          </div>

          <div className="px-4 py-3 md:px-5">
            <div className="text-[11px] font-medium text-slate-400">Disaster Risk</div>
            <div
              className={`mt-1 text-base md:text-lg font-bold font-mono tabular-nums ${
                disasterModDelta < 0
                  ? 'text-emerald-400'
                  : disasterModDelta > 0
                  ? 'text-amber-400'
                  : 'text-slate-100'
              }`}
            >
              {currentRiskPct}%
              <span className="text-xs font-normal text-slate-400">/day</span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
              {disasterModDelta === 0
                ? `Base ${baseRiskPct}%`
                : `${formatSignedPercent(disasterModDelta)} vs ${baseRiskPct}%`}
            </div>
          </div>

          <div className="px-4 py-3 md:px-5">
            <div className="text-[11px] font-medium text-slate-400">Hazard Odds Mix</div>
            <div className="mt-1 text-xs font-mono tabular-nums text-slate-200 leading-relaxed">
              {hazardShares.map((h, i) => (
                <React.Fragment key={h.type}>
                  {i > 0 && <span className="text-slate-600 mx-1">·</span>}
                  <span>
                    {h.label} {h.pct}%
                  </span>
                </React.Fragment>
              ))}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
              {activeOrdinances.length} {activeOrdinances.length === 1 ? 'law' : 'laws'} enacted
            </div>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-6 border-b border-slate-800 bg-slate-900">
          <div className="flex items-center gap-1 p-1 bg-slate-950/80 rounded-lg border border-slate-800">
            {(['all', 'economy', 'civic', 'safety'] as CategoryFilter[]).map((cat) => {
              const isActive = filter === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isActive
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          {activeOrdinances.length > 0 && (
            <button
              onClick={onRepealAll}
              className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-red-500/60 bg-slate-800/80 hover:bg-red-950/40 text-xs font-semibold text-slate-300 hover:text-red-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              Repeal All ({activeOrdinances.length})
            </button>
          )}
        </div>

        {/* Ordinance Grid */}
        <div className="flex-1 overflow-y-auto p-5 md:p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredOrdinances.map((ordinance) => {
              const isEnacted = activeSet.has(ordinance.id);
              const effects = getOrdinanceEffects(ordinance);

              return (
                <div
                  key={ordinance.id}
                  className={`flex flex-col justify-between p-4 rounded-xl border transition-colors ${
                    isEnacted
                      ? 'bg-cyan-950/35 border-cyan-500/60'
                      : 'bg-slate-950/50 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold text-white leading-snug">
                        {ordinance.name}
                      </h3>
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                          isEnacted ? 'text-cyan-300' : 'text-slate-500'
                        }`}
                      >
                        {CATEGORY_LABELS[ordinance.category]}
                        <span aria-hidden="true" className="mx-1 text-slate-600">·</span>
                        {isEnacted ? 'Enacted' : 'Inactive'}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                      {ordinance.summary}
                    </p>

                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums">
                      {effects.map((eff, idx) => (
                        <React.Fragment key={eff.label}>
                          {idx > 0 && <span aria-hidden="true" className="text-slate-600">·</span>}
                          <span
                            className={
                              eff.tone === 'positive'
                                ? 'text-emerald-300'
                                : eff.tone === 'negative'
                                ? 'text-amber-300'
                                : 'text-slate-300'
                            }
                          >
                            {eff.label}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4">
                    <button
                      onClick={() => onToggleOrdinance(ordinance.id)}
                      aria-pressed={isEnacted}
                      className={`w-full min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        isEnacted
                          ? 'bg-slate-800 hover:bg-red-950/70 text-slate-100 hover:text-red-200 border border-slate-600 hover:border-red-500/60'
                          : 'bg-cyan-600 hover:bg-cyan-500 text-white border border-cyan-500/50'
                      }`}
                    >
                      {isEnacted ? 'Repeal Law' : 'Enact Law'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrdinancePanel;

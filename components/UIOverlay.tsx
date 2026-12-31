/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useEffect, useRef } from 'react';
import { BuildingType, CityStats, AIGoal, NewsItem, ToolType, DisasterEvent, TileData } from '../types';
import { BUILDINGS, DISASTER_CONFIGS, getRepairCost } from '../constants';

interface UIOverlayProps {
  stats: CityStats;
  selectedTool: ToolType;
  onSelectTool: (type: ToolType) => void;
  currentGoal: AIGoal | null;
  newsFeed: NewsItem[];
  onClaimReward: () => void;
  isGeneratingGoal: boolean;
  aiEnabled: boolean;
  damagedCount: number;
  destroyedCount: number;
  totalRepairCost: number;
  onRepairAll: () => void;
  activeDisaster: DisasterEvent | null;
  onDismissDisaster: () => void;
  hoveredTile: TileData | null;
  isMuted: boolean;
  onToggleMute: () => void;
  activeOrdinancesCount: number;
  netDailyIncome: number;
  onOpenPolicies: () => void;
}

const tools: ToolType[] = [
  'PAN',
  BuildingType.None, // Bulldoze
  'REPAIR',
  BuildingType.Road,
  BuildingType.Residential,
  BuildingType.Commercial,
  BuildingType.Industrial,
  BuildingType.Park,
];

const ToolButton: React.FC<{
  type: ToolType;
  isSelected: boolean;
  onClick: () => void;
  money: number;
  brokenCount?: number;
}> = ({ type, isSelected, onClick, money, brokenCount = 0 }) => {
  const isPan = type === 'PAN';
  const isRepair = type === 'REPAIR';
  const isBulldoze = type === BuildingType.None;

  if (isPan) {
    return (
      <button
        onClick={onClick}
        className={`
          relative flex flex-col items-center justify-center rounded-lg border-2 transition-all shadow-lg backdrop-blur-sm flex-shrink-0
          w-14 h-14 md:w-16 md:h-16 cursor-pointer
          ${isSelected ? 'border-cyan-300 bg-cyan-500/25 scale-110 z-10' : 'border-gray-600 bg-gray-900/80 hover:bg-gray-800'}
        `}
        title="Strictly pan mode — move camera freely without placing buildings (Esc)"
      >
        <div className={`w-6 h-6 md:w-8 md:h-8 rounded mb-0.5 md:mb-1 border border-black/30 shadow-inner flex items-center justify-center ${isSelected ? 'bg-cyan-400 text-gray-950' : 'bg-slate-700 text-slate-100'}`}>
          <svg className="w-4 h-4 md:w-5 md:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2" />
            <path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" />
            <path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8" />
            <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
          </svg>
        </div>
        <span className="text-[8px] md:text-[10px] font-bold text-white uppercase tracking-wider drop-shadow-md leading-none">Pan</span>
        <span className="text-[8px] md:text-[9px] font-mono leading-none text-cyan-300">ESC</span>
      </button>
    );
  }

  if (isRepair) {
    return (
      <button
        onClick={onClick}
        className={`
          relative flex flex-col items-center justify-center rounded-lg border-2 transition-all shadow-lg backdrop-blur-sm flex-shrink-0
          w-14 h-14 md:w-16 md:h-16 cursor-pointer
          ${isSelected ? 'border-amber-300 bg-amber-500/25 scale-110 z-10' : brokenCount > 0 ? 'border-amber-500/80 bg-amber-950/80 hover:bg-amber-900/80' : 'border-gray-600 bg-gray-900/80 hover:bg-gray-800'}
        `}
        title="Repair damaged (50% cost) or rebuild destroyed (80% cost) structures"
      >
        {brokenCount > 0 && (
          <span className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-red-600 border border-white text-[10px] font-black text-white flex items-center justify-center shadow">
            {brokenCount}
          </span>
        )}
        <div className="w-6 h-6 md:w-8 md:h-8 rounded mb-0.5 md:mb-1 border border-black/30 shadow-inner flex items-center justify-center bg-amber-500 text-gray-950">
          <svg className="w-4 h-4 md:w-5 md:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
          </svg>
        </div>
        <span className="text-[8px] md:text-[10px] font-bold text-white uppercase tracking-wider drop-shadow-md leading-none">Repair</span>
        <span className="text-[8px] md:text-[9px] font-mono leading-none text-amber-300">50–80%</span>
      </button>
    );
  }

  const config = BUILDINGS[type];
  const canAfford = money >= config.cost;
  const bgColor = config.color;

  return (
    <button
      onClick={onClick}
      disabled={!isBulldoze && !canAfford}
      className={`
        relative flex flex-col items-center justify-center rounded-lg border-2 transition-all shadow-lg backdrop-blur-sm flex-shrink-0
        w-14 h-14 md:w-16 md:h-16
        ${isSelected ? 'border-white bg-white/20 scale-110 z-10' : 'border-gray-600 bg-gray-900/80 hover:bg-gray-800'}
        ${!isBulldoze && !canAfford ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
      `}
      title={config.description}
    >
      <div className="w-6 h-6 md:w-8 md:h-8 rounded mb-0.5 md:mb-1 border border-black/30 shadow-inner flex items-center justify-center overflow-hidden" style={{ backgroundColor: isBulldoze ? 'transparent' : bgColor }}>
        {isBulldoze && <div className="w-full h-full bg-red-600 text-white flex justify-center items-center font-bold text-base md:text-lg">✕</div>}
        {type === BuildingType.Road && <div className="w-full h-2 bg-gray-800 transform -rotate-45"></div>}
      </div>
      <span className="text-[8px] md:text-[10px] font-bold text-white uppercase tracking-wider drop-shadow-md leading-none">{config.name}</span>
      {config.cost > 0 && (
        <span className={`text-[8px] md:text-[10px] font-mono leading-none ${canAfford ? 'text-green-300' : 'text-red-400'}`}>${config.cost}</span>
      )}
    </button>
  );
};

const UIOverlay: React.FC<UIOverlayProps> = ({
  stats,
  selectedTool,
  onSelectTool,
  currentGoal,
  newsFeed,
  onClaimReward,
  isGeneratingGoal,
  aiEnabled,
  damagedCount,
  destroyedCount,
  totalRepairCost,
  onRepairAll,
  activeDisaster,
  onDismissDisaster,
  hoveredTile,
  isMuted,
  onToggleMute,
  activeOrdinancesCount,
  netDailyIncome,
  onOpenPolicies,
}) => {
  const newsRef = useRef<HTMLDivElement>(null);
  const brokenCount = damagedCount + destroyedCount;

  // Auto-scroll news
  useEffect(() => {
    if (newsRef.current) {
      newsRef.current.scrollTop = newsRef.current.scrollHeight;
    }
  }, [newsFeed]);

  const hoveredBroken =
    hoveredTile &&
    hoveredTile.buildingType !== BuildingType.None &&
    hoveredTile.condition &&
    hoveredTile.condition !== 'intact';

  const hoveredRepairCost = hoveredBroken
    ? getRepairCost(hoveredTile.buildingType, hoveredTile.condition)
    : 0;

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2 md:p-4 font-sans z-10">
      
      {/* Top Bar: Stats, Disaster Alert & Goal */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-start pointer-events-auto gap-2 w-full max-w-full">
        
        {/* Stats + Recovery Status */}
        <div className="flex flex-col gap-2 w-full md:w-auto">
          <div className="bg-gray-900/90 text-white p-2 md:p-3 rounded-xl border border-gray-700 shadow-2xl backdrop-blur-md flex gap-3 md:gap-5 items-center justify-between md:justify-start w-full md:w-auto">
            <div className="flex flex-col">
              <span className="text-[8px] md:text-[10px] text-gray-400 uppercase font-bold tracking-widest">Treasury</span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg md:text-2xl font-black text-green-400 font-mono tabular-nums drop-shadow-md">${stats.money.toLocaleString()}</span>
                {netDailyIncome !== 0 && (
                  <span className={`text-[10px] md:text-xs font-mono tabular-nums font-semibold ${netDailyIncome > 0 ? 'text-emerald-300' : 'text-red-400'}`}>
                    {netDailyIncome > 0 ? `+$${netDailyIncome}` : `-$${Math.abs(netDailyIncome)}`}/d
                  </span>
                )}
              </div>
            </div>
            <div className="w-px h-6 md:h-8 bg-gray-700"></div>
            <div className="flex flex-col">
              <span className="text-[8px] md:text-[10px] text-gray-400 uppercase font-bold tracking-widest">Citizens</span>
              <span className="text-base md:text-xl font-bold text-blue-300 font-mono tabular-nums drop-shadow-md">{stats.population.toLocaleString()}</span>
            </div>
            <div className="w-px h-6 md:h-8 bg-gray-700"></div>
            <div className="flex flex-col items-end">
              <span className="text-[8px] md:text-[10px] text-gray-400 uppercase font-bold tracking-widest">Day</span>
              <span className="text-base md:text-lg font-bold text-white font-mono tabular-nums">{stats.day}</span>
            </div>
            <div className="w-px h-6 md:h-8 bg-gray-700"></div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={onOpenPolicies}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  activeOrdinancesCount > 0
                    ? 'bg-cyan-950/80 hover:bg-cyan-900/80 border-cyan-500/60 text-cyan-200'
                    : 'bg-gray-800 hover:bg-gray-700 border-gray-600 text-gray-200 hover:text-white'
                }`}
                title="Open City Ordinances panel to enact or repeal laws"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v18" />
                  <path d="M5 7h14" />
                  <path d="M5 7l-2 6h4l-2-6z" />
                  <path d="M19 7l-2 6h4l-2-6z" />
                  <path d="M8 21h8" />
                </svg>
                <span>Policies</span>
                {activeOrdinancesCount > 0 && (
                  <span className="font-mono tabular-nums text-cyan-300">({activeOrdinancesCount})</span>
                )}
              </button>
              <button
                onClick={onToggleMute}
                className="p-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-600 text-gray-300 hover:text-white transition-colors cursor-pointer shrink-0"
                title={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
              >
                {isMuted ? (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Persistent Damage & Repair-All Bar when buildings need attention */}
          {brokenCount > 0 && (
            <div className="bg-amber-950/90 text-amber-100 px-3 py-2 rounded-xl border border-amber-500/60 shadow-xl backdrop-blur-md flex items-center justify-between gap-3">
              <div className="flex flex-col text-xs leading-tight">
                <span className="font-bold text-amber-300 uppercase tracking-wider text-[10px]">
                  City Damage Report
                </span>
                <span className="font-mono text-[11px]">
                  {damagedCount > 0 ? `${damagedCount} damaged` : ''}
                  {damagedCount > 0 && destroyedCount > 0 ? ' • ' : ''}
                  {destroyedCount > 0 ? `${destroyedCount} destroyed` : ''}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {selectedTool !== 'REPAIR' && (
                  <button
                    onClick={() => onSelectTool('REPAIR')}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] uppercase tracking-wide transition-colors cursor-pointer"
                  >
                    Repair Tool
                  </button>
                )}
                <button
                  onClick={onRepairAll}
                  disabled={stats.money < 5}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-[11px] uppercase tracking-wide transition-colors cursor-pointer"
                  title="Repair and reconstruct structures (cheapest damaged repaired first if low on funds)"
                >
                  Repair All (${totalRepairCost.toLocaleString()})
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Active Disaster Alert Banner */}
        {activeDisaster && (
          <div className="w-full md:max-w-sm bg-red-950/95 text-white rounded-xl border-2 border-red-500 shadow-[0_0_25px_rgba(239,68,68,0.45)] backdrop-blur-md p-3 animate-fade-in">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: DISASTER_CONFIGS[activeDisaster.type].color }}
                />
                <span className="text-xs font-black uppercase tracking-widest text-red-300">
                  Disaster Alert: {activeDisaster.title}
                </span>
              </div>
              <button
                onClick={onDismissDisaster}
                className="text-red-300 hover:text-white text-xs font-bold px-1 cursor-pointer"
                aria-label="Dismiss disaster alert"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-red-100 mt-1 leading-snug">
              {activeDisaster.description}
            </p>
            <div className="mt-2 flex items-center justify-between text-[11px] font-mono bg-black/30 px-2.5 py-1.5 rounded-lg border border-red-800/60">
              <span className="text-amber-300">
                {activeDisaster.damagedCount} damaged, {activeDisaster.destroyedCount} destroyed
              </span>
              <button
                onClick={() => {
                  onSelectTool('REPAIR');
                  onDismissDisaster();
                }}
                className="text-emerald-300 hover:text-emerald-200 font-bold underline underline-offset-2 cursor-pointer"
              >
                Fix Now
              </button>
            </div>
          </div>
        )}

        {/* AI Goal Panel */}
        <div className={`w-full md:w-80 bg-indigo-900/90 text-white rounded-xl border-2 border-indigo-500/50 shadow-[0_0_20px_rgba(99,102,241,0.4)] backdrop-blur-md overflow-hidden transition-all ${!aiEnabled ? 'opacity-80 grayscale-[0.5]' : ''}`}>
          <div className="bg-indigo-800/80 px-3 md:px-4 py-1.5 md:py-2 flex justify-between items-center border-b border-indigo-600">
            <span className="font-bold uppercase text-[10px] md:text-xs tracking-widest flex items-center gap-2 shadow-sm">
              {aiEnabled ? (
                <>
                  <span className={`w-2 h-2 rounded-full ${isGeneratingGoal ? 'bg-yellow-400 animate-ping' : 'bg-cyan-400 animate-pulse'}`}></span>
                  AI Advisor
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-green-400"></span>
                  Sandbox
                </>
              )}
            </span>
            {isGeneratingGoal && aiEnabled && <span className="text-[10px] animate-pulse text-yellow-300 font-mono">Thinking...</span>}
          </div>
          
          <div className="p-3 md:p-4">
            {aiEnabled ? (
              currentGoal ? (
                <>
                  <p className="text-xs md:text-sm font-medium text-indigo-100 mb-2 md:mb-3 leading-tight drop-shadow">"{currentGoal.description}"</p>
                  
                  <div className="flex justify-between items-center mt-1 md:mt-2 bg-indigo-950/60 p-1.5 md:p-2 rounded-lg border border-indigo-700/50">
                    <div className="text-[10px] md:text-xs text-gray-300">
                      Goal: <span className="font-mono font-bold text-white">
                        {currentGoal.targetType === 'building_count' ? BUILDINGS[currentGoal.buildingType!].name : 
                         currentGoal.targetType === 'money' ? '$' : 'Pop.'} {currentGoal.targetValue}
                      </span>
                    </div>
                    <div className="text-[10px] md:text-xs text-yellow-300 font-bold font-mono bg-yellow-900/50 px-2 py-0.5 rounded border border-yellow-600/50">
                      +${currentGoal.reward}
                    </div>
                  </div>
  
                  {currentGoal.completed && (
                    <button
                      onClick={onClaimReward}
                      className="mt-2 md:mt-3 w-full bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white font-bold py-1.5 md:py-2 px-4 rounded shadow-[0_0_15px_rgba(34,197,94,0.6)] transition-all animate-bounce text-xs md:text-sm uppercase tracking-wide border border-green-400/50 cursor-pointer"
                    >
                      Collect Reward
                    </button>
                  )}
                </>
              ) : (
                <div className="text-xs md:text-sm text-gray-400 py-2 italic flex items-center gap-2">
                  <svg className="animate-spin h-3 w-3 md:h-4 md:w-4 text-indigo-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Analyzing city data...
                </div>
              )
            ) : (
              <div className="text-xs md:text-sm text-indigo-200/70 py-1">
                 <p className="mb-1">Free play active.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Bar: Tools & News */}
      <div className="flex flex-col-reverse md:flex-row md:justify-between md:items-end pointer-events-auto mt-auto gap-2 w-full max-w-full">
        
        <div className="flex flex-col gap-1.5 w-full md:w-auto">
          {/* Hovered Broken Tile Tooltip */}
          {hoveredBroken && hoveredTile && (
            <div className="self-start bg-gray-950/90 text-white px-3 py-1.5 rounded-xl border border-amber-500/50 text-xs font-mono shadow-lg flex items-center gap-2">
              <span className={`font-bold uppercase ${hoveredTile.condition === 'destroyed' ? 'text-red-400' : 'text-amber-400'}`}>
                {hoveredTile.condition === 'destroyed' ? 'Destroyed' : 'Damaged'} {BUILDINGS[hoveredTile.buildingType].name}
              </span>
              {hoveredTile.disasterType && (
                <span className="text-gray-400">({DISASTER_CONFIGS[hoveredTile.disasterType].title})</span>
              )}
              <span className="text-emerald-300 font-bold">
                • {hoveredTile.condition === 'destroyed' ? 'Rebuild' : 'Repair'}: ${hoveredRepairCost}
              </span>
              <span className="text-gray-400">• Bulldoze: $5</span>
            </div>
          )}

          {/* Toolbar */}
          <div className="flex gap-1 md:gap-2 bg-gray-900/80 p-1 md:p-2 rounded-2xl border border-gray-600/50 backdrop-blur-xl shadow-2xl w-full md:w-auto overflow-x-auto no-scrollbar justify-start md:justify-start">
            <div className="flex gap-1 md:gap-2 min-w-max px-1">
              {tools.map((type) => (
                <ToolButton
                  key={type}
                  type={type}
                  isSelected={selectedTool === type}
                  onClick={() => onSelectTool(type)}
                  money={stats.money}
                  brokenCount={type === 'REPAIR' ? brokenCount : 0}
                />
              ))}
            </div>
            <div className="text-[8px] text-gray-500 uppercase writing-mode-vertical flex items-center justify-center font-bold tracking-widest border-l border-gray-700 pl-1 ml-1 select-none">Build</div>
          </div>
        </div>

        {/* News Feed */}
        <div className="w-full md:w-80 h-32 md:h-48 bg-black/80 text-white rounded-xl border border-gray-700/80 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden relative">
          <div className="bg-gray-800/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-300 border-b border-gray-600 flex justify-between items-center">
            <span>City Feed</span>
            <span className={`w-1.5 h-1.5 rounded-full ${aiEnabled ? 'bg-red-500 animate-pulse' : 'bg-gray-500'}`}></span>
          </div>
          
          {/* Scanline effect */}
          <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(to_bottom,rgba(255,255,255,0)_50%,rgba(0,0,0,0.1)_50%)] bg-[length:100%_4px] opacity-30 z-20"></div>
          
          <div ref={newsRef} className="flex-1 overflow-y-auto p-2 md:p-3 space-y-2 text-[10px] md:text-xs font-mono scroll-smooth mask-image-b z-10">
            {newsFeed.length === 0 && <div className="text-gray-500 italic text-center mt-10">No active news stream.</div>}
            {newsFeed.map((news) => (
              <div key={news.id} className={`
                border-l-2 pl-2 py-1 transition-all animate-fade-in leading-tight relative
                ${news.type === 'positive' ? 'border-green-500 text-green-200 bg-green-900/20' : ''}
                ${news.type === 'negative' ? 'border-red-500 text-red-200 bg-red-900/20' : ''}
                ${news.type === 'neutral' ? 'border-blue-400 text-blue-100 bg-blue-900/20' : ''}
              `}>
                <span className="opacity-70 text-[8px] absolute top-0.5 right-1">{new Date(Number(news.id.split('.')[0])).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                {news.text}
              </div>
            ))}
          </div>
        </div>

      </div>
      
      {/* Credits */}
      <div className="absolute bottom-1 right-2 md:right-4 text-[8px] md:text-[9px] text-white/30 font-mono text-right pointer-events-auto hover:text-white/60 transition-colors">
        <a href="https://x.com/ammaar" target="_blank" rel="noreferrer">Created by @ammaar</a>
      </div>
    </div>
  );
};

export default UIOverlay;
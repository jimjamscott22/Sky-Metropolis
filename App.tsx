/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Grid,
  TileData,
  BuildingType,
  CityStats,
  AIGoal,
  NewsItem,
  ToolType,
  DisasterEvent,
  DisasterType,
  TileCondition,
  OrdinanceId,
} from './types';
import {
  GRID_SIZE,
  BUILDINGS,
  TICK_RATE_MS,
  INITIAL_MONEY,
  DISASTER_SETTINGS,
  DISASTER_CONFIGS,
  getRepairCost,
  ORDINANCES_BY_ID,
  calculatePolicyModifiers,
} from './constants';
import IsoMap from './components/IsoMap';
import UIOverlay from './components/UIOverlay';
import StartScreen from './components/StartScreen';
import OrdinancePanel from './components/OrdinancePanel';
import { generateCityGoal, generateNewsEvent } from './services/geminiService';
import {
  playBuildSound,
  playBulldozeSound,
  playRepairSound,
  playRewardSound,
  playDisasterSound,
  playPolicySound,
  setSoundMuted,
} from './utils/sound';

// Initialize empty grid
const createInitialGrid = (): Grid => {
  const grid: Grid = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    const row: TileData[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      row.push({ x, y, buildingType: BuildingType.None, condition: 'intact' });
    }
    grid.push(row);
  }
  return grid;
};

const pickWeightedDisasterType = (
  weights?: Record<DisasterType, number>
): DisasterType => {
  const configs = Object.values(DISASTER_CONFIGS);
  const getWeight = (type: DisasterType, fallback: number) =>
    weights ? weights[type] : fallback;
  const totalWeight = configs.reduce(
    (sum, cfg) => sum + getWeight(cfg.type, cfg.weight),
    0
  );
  let roll = Math.random() * totalWeight;
  for (const cfg of configs) {
    roll -= getWeight(cfg.type, cfg.weight);
    if (roll <= 0) return cfg.type;
  }
  return 'fire';
};

function App() {
  // --- Game State ---
  const [gameStarted, setGameStarted] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true);

  const [grid, setGrid] = useState<Grid>(createInitialGrid);
  const [stats, setStats] = useState<CityStats>({ money: INITIAL_MONEY, population: 0, day: 1 });
  const [selectedTool, setSelectedTool] = useState<ToolType>(BuildingType.Road);
  const [hoveredTile, setHoveredTile] = useState<TileData | null>(null);
  const [isMuted, setIsMuted] = useState(false);

  // --- Disaster State ---
  const [activeDisaster, setActiveDisaster] = useState<DisasterEvent | null>(null);

  // --- Ordinance Policy State ---
  const [activeOrdinances, setActiveOrdinances] = useState<OrdinanceId[]>([]);
  const [isPolicyPanelOpen, setIsPolicyPanelOpen] = useState(false);

  // --- AI State ---
  const [currentGoal, setCurrentGoal] = useState<AIGoal | null>(null);
  const [isGeneratingGoal, setIsGeneratingGoal] = useState(false);
  const [newsFeed, setNewsFeed] = useState<NewsItem[]>([]);

  // Refs for accessing state inside intervals without dependencies
  const gridRef = useRef(grid);
  const statsRef = useRef(stats);
  const goalRef = useRef(currentGoal);
  const aiEnabledRef = useRef(aiEnabled);
  const activeOrdinancesRef = useRef(activeOrdinances);
  const isPolicyPanelOpenRef = useRef(isPolicyPanelOpen);
  const lastDisasterDayRef = useRef(0);

  // Sync refs
  useEffect(() => { gridRef.current = grid; }, [grid]);
  useEffect(() => { statsRef.current = stats; }, [stats]);
  useEffect(() => { goalRef.current = currentGoal; }, [currentGoal]);
  useEffect(() => { aiEnabledRef.current = aiEnabled; }, [aiEnabled]);
  useEffect(() => { activeOrdinancesRef.current = activeOrdinances; }, [activeOrdinances]);
  useEffect(() => { isPolicyPanelOpenRef.current = isPolicyPanelOpen; }, [isPolicyPanelOpen]);

  // Derived city policy modifiers
  const policyModifiers = useMemo(
    () => calculatePolicyModifiers(activeOrdinances),
    [activeOrdinances]
  );

  // Derived city damage & live daily projection metrics
  const { damagedCount, destroyedCount, totalRepairCost, netDailyIncome, netDailyPopGrowth } = useMemo(() => {
    let damaged = 0;
    let destroyed = 0;
    let totalCost = 0;
    let baseIncome = 0;
    let basePopGrowth = 0;

    grid.forEach((row) =>
      row.forEach((tile) => {
        if (tile.buildingType !== BuildingType.None) {
          if (tile.condition && tile.condition !== 'intact') {
            if (tile.condition === 'damaged') damaged += 1;
            if (tile.condition === 'destroyed') destroyed += 1;
            totalCost += getRepairCost(tile.buildingType, tile.condition);
          } else {
            const cfg = BUILDINGS[tile.buildingType];
            baseIncome += cfg.incomeGen;
            basePopGrowth += cfg.popGen;
          }
        }
      })
    );

    const projectedIncome =
      Math.round(baseIncome * policyModifiers.incomeMultiplier) - policyModifiers.totalDailyCost;
    const projectedPop =
      basePopGrowth > 0
        ? Math.max(1, Math.round(basePopGrowth * policyModifiers.popGrowthMultiplier))
        : 0;

    return {
      damagedCount: damaged,
      destroyedCount: destroyed,
      totalRepairCost: totalCost,
      netDailyIncome: projectedIncome,
      netDailyPopGrowth: projectedPop,
    };
  }, [grid, policyModifiers]);

  // --- AI Logic Wrappers ---

  const addNewsItem = useCallback((item: NewsItem) => {
    setNewsFeed((prev) => [...prev.slice(-12), item]); // Keep last few
  }, []);

  const fetchNewGoal = useCallback(async () => {
    if (isGeneratingGoal || !aiEnabledRef.current) return;
    setIsGeneratingGoal(true);
    await new Promise((r) => setTimeout(r, 500));

    const newGoal = await generateCityGoal(statsRef.current, gridRef.current);
    if (newGoal) {
      setCurrentGoal(newGoal);
    } else {
      if (aiEnabledRef.current) setTimeout(fetchNewGoal, 5000);
    }
    setIsGeneratingGoal(false);
  }, [isGeneratingGoal]);

  const fetchNews = useCallback(
    async (recentEvent: string | null = null) => {
      if (!aiEnabledRef.current) return;
      if (!recentEvent && Math.random() > 0.15) return;
      const news = await generateNewsEvent(statsRef.current, recentEvent);
      if (news) addNewsItem(news);
    },
    [addNewsItem]
  );

  // --- Random Disaster Engine ---
  const triggerRandomDisaster = useCallback(
    (currentGrid: Grid, currentDay: number) => {
      const intactTiles = currentGrid
        .flat()
        .filter((t) => t.buildingType !== BuildingType.None && (!t.condition || t.condition === 'intact'));

      if (intactTiles.length < DISASTER_SETTINGS.MIN_BUILDINGS_FOR_DISASTER) return;

      // Prefer non-road buildings when available so disasters create clear visual stakes
      const intactBuildings = intactTiles.filter((t) => t.buildingType !== BuildingType.Road);
      const candidatePool = intactBuildings.length >= 2 ? intactBuildings : intactTiles;

      const policyMods = calculatePolicyModifiers(activeOrdinancesRef.current);
      const disasterType = pickWeightedDisasterType(policyMods.disasterWeights);
      const cfg = DISASTER_CONFIGS[disasterType];
      const desiredCount = Math.min(
        candidatePool.length,
        cfg.minTargets + Math.floor(Math.random() * (cfg.maxTargets - cfg.minTargets + 1))
      );

      const selected: TileData[] = [];
      const usedKeys = new Set<string>();

      if (disasterType === 'fire' || disasterType === 'meteor') {
        // Pick an epicenter and spread to orthogonal neighbors
        const epicenter = candidatePool[Math.floor(Math.random() * candidatePool.length)];
        selected.push(epicenter);
        usedKeys.add(`${epicenter.x},${epicenter.y}`);

        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        const neighborTargets = dirs
          .map(([dx, dy]) => currentGrid[epicenter.y + dy]?.[epicenter.x + dx])
          .filter(
            (t): t is TileData =>
              !!t &&
              t.buildingType !== BuildingType.None &&
              (!t.condition || t.condition === 'intact') &&
              !usedKeys.has(`${t.x},${t.y}`)
          );

        while (selected.length < desiredCount && neighborTargets.length > 0) {
          const idx = Math.floor(Math.random() * neighborTargets.length);
          const nextTile = neighborTargets.splice(idx, 1)[0];
          selected.push(nextTile);
          usedKeys.add(`${nextTile.x},${nextTile.y}`);
        }
      }

      // Fill any remaining target slots from candidate pool
      const remainingPool = candidatePool.filter((t) => !usedKeys.has(`${t.x},${t.y}`));
      while (selected.length < desiredCount && remainingPool.length > 0) {
        const idx = Math.floor(Math.random() * remainingPool.length);
        const pick = remainingPool.splice(idx, 1)[0];
        selected.push(pick);
        usedKeys.add(`${pick.x},${pick.y}`);
      }

      if (selected.length === 0) return;

      const newGrid = currentGrid.map((row) => [...row]);
      let newDamaged = 0;
      let newDestroyed = 0;
      const affectedCoords: { x: number; y: number }[] = [];

      selected.forEach((tile, index) => {
        let outcome: TileCondition;
        if (disasterType === 'meteor') {
          outcome = index === 0 || Math.random() < cfg.destroyChance ? 'destroyed' : 'damaged';
        } else {
          outcome = Math.random() < cfg.destroyChance ? 'destroyed' : 'damaged';
        }

        if (outcome === 'destroyed') newDestroyed += 1;
        else newDamaged += 1;

        newGrid[tile.y][tile.x] = {
          ...tile,
          condition: outcome,
          disasterType,
        };
        affectedCoords.push({ x: tile.x, y: tile.y });
      });

      lastDisasterDayRef.current = currentDay;
      setGrid(newGrid);
      playDisasterSound(disasterType);

      const event: DisasterEvent = {
        id: `${Date.now()}-${Math.random()}`,
        type: disasterType,
        title: cfg.title,
        description: cfg.description,
        damagedCount: newDamaged,
        destroyedCount: newDestroyed,
        affectedTiles: affectedCoords,
        timestamp: Date.now(),
      };
      setActiveDisaster(event);

      const summary = `${cfg.title} struck the city! ${newDamaged} damaged, ${newDestroyed} destroyed.`;
      addNewsItem({
        id: `${Date.now()}.${Math.random()}`,
        text: `${summary} Use the Repair tool to restore affected buildings.`,
        type: 'negative',
      });

      if (aiEnabledRef.current) {
        fetchNews(summary);
      }
    },
    [addNewsItem, fetchNews]
  );

  // --- Initial Setup ---
  useEffect(() => {
    if (!gameStarted) return;

    addNewsItem({
      id: Date.now().toString(),
      text: 'Welcome to SkyMetropolis. Terrain generation complete.',
      type: 'positive',
    });

    if (aiEnabled) {
      // @google/genai-api-key-fix: The API key's availability is a hard requirement and should not be checked in the UI.
      fetchNewGoal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStarted]);

  // --- Keyboard Shortcuts ---
  useEffect(() => {
    if (!gameStarted) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPolicyPanelOpenRef.current) {
          setIsPolicyPanelOpen(false);
        } else {
          setSelectedTool('PAN');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameStarted]);

  // --- Game Loop ---
  useEffect(() => {
    if (!gameStarted) return;

    const intervalId = setInterval(() => {
      // 1. Calculate income/pop gen (only intact structures operate)
      let dailyIncome = 0;
      let dailyPopGrowth = 0;
      let intactTotalCount = 0;
      const buildingCounts: Record<string, number> = {};

      gridRef.current.flat().forEach((tile) => {
        if (tile.buildingType !== BuildingType.None && (!tile.condition || tile.condition === 'intact')) {
          const config = BUILDINGS[tile.buildingType];
          dailyIncome += config.incomeGen;
          dailyPopGrowth += config.popGen;
          intactTotalCount += 1;
          buildingCounts[tile.buildingType] = (buildingCounts[tile.buildingType] || 0) + 1;
        }
      });

      // Cap population growth by intact residential count
      const resCount = buildingCounts[BuildingType.Residential] || 0;
      const maxPop = resCount * 50;

      // Apply enacted city ordinance modifiers
      const policyMods = calculatePolicyModifiers(activeOrdinancesRef.current);
      const adjustedIncome =
        Math.round(dailyIncome * policyMods.incomeMultiplier) - policyMods.totalDailyCost;
      const adjustedPopGrowth =
        dailyPopGrowth > 0
          ? Math.max(1, Math.round(dailyPopGrowth * policyMods.popGrowthMultiplier))
          : 0;

      // 2. Update Stats
      const nextDay = statsRef.current.day + 1;
      setStats((prev) => {
        let newPop = prev.population + adjustedPopGrowth;
        if (newPop > maxPop) newPop = maxPop;
        if (resCount === 0 && prev.population > 0) newPop = Math.max(0, prev.population - 5);

        const newStats = {
          money: Math.max(0, prev.money + adjustedIncome),
          population: newPop,
          day: prev.day + 1,
        };

        // 3. Check Goal Completion
        const goal = goalRef.current;
        if (aiEnabledRef.current && goal && !goal.completed) {
          let isMet = false;
          if (goal.targetType === 'money' && newStats.money >= goal.targetValue) isMet = true;
          if (goal.targetType === 'population' && newStats.population >= goal.targetValue) isMet = true;
          if (goal.targetType === 'building_count' && goal.buildingType) {
            if ((buildingCounts[goal.buildingType] || 0) >= goal.targetValue) isMet = true;
          }

          if (isMet) {
            setCurrentGoal({ ...goal, completed: true });
          }
        }

        return newStats;
      });

      // 4. Random Disaster Check (adjusted by enacted safety/deregulation laws)
      const canDisasterOccur =
        nextDay >= DISASTER_SETTINGS.MIN_DAY_FOR_DISASTER &&
        intactTotalCount >= DISASTER_SETTINGS.MIN_BUILDINGS_FOR_DISASTER &&
        nextDay - lastDisasterDayRef.current >= DISASTER_SETTINGS.COOLDOWN_DAYS;

      if (canDisasterOccur && Math.random() < policyMods.effectiveDisasterChance) {
        triggerRandomDisaster(gridRef.current, nextDay);
      } else {
        // 5. Trigger ambient news
        fetchNews(null);
      }
    }, TICK_RATE_MS);

    return () => clearInterval(intervalId);
  }, [fetchNews, gameStarted, triggerRandomDisaster]);

  // --- Interaction Logic ---

  const handleTileClick = useCallback(
    (x: number, y: number) => {
      if (!gameStarted) return;

      const currentGrid = gridRef.current;
      const currentStats = statsRef.current;
      const tool = selectedTool;

      if (tool === 'PAN') return;

      if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE) return;

      const currentTile = currentGrid[y][x];
      const currentCondition = currentTile.condition ?? 'intact';

      // Repair / Reconstruction Tool
      if (tool === 'REPAIR') {
        if (currentTile.buildingType === BuildingType.None || currentCondition === 'intact') {
          return;
        }
        const repairCost = getRepairCost(currentTile.buildingType, currentCondition);
        const buildingName = BUILDINGS[currentTile.buildingType].name;

        if (currentStats.money >= repairCost) {
          const newGrid = currentGrid.map((row) => [...row]);
          newGrid[y][x] = {
            ...currentTile,
            condition: 'intact',
            disasterType: undefined,
          };
          setGrid(newGrid);
          setStats((prev) => ({ ...prev, money: prev.money - repairCost }));
          playRepairSound();

          const actionWord = currentCondition === 'destroyed' ? 'reconstructed' : 'repaired';
          addNewsItem({
            id: `${Date.now()}.${Math.random()}`,
            text: `${buildingName} ${actionWord} for $${repairCost}.`,
            type: 'positive',
          });
        } else {
          addNewsItem({
            id: `${Date.now()}.${Math.random()}`,
            text: `Need $${repairCost} to ${currentCondition === 'destroyed' ? 'rebuild' : 'repair'} ${buildingName}.`,
            type: 'negative',
          });
        }
        return;
      }

      // Bulldoze logic (works on intact, damaged, and destroyed rubble)
      if (tool === BuildingType.None) {
        if (currentTile.buildingType !== BuildingType.None) {
          const demolishCost = 5;
          if (currentStats.money >= demolishCost) {
            const newGrid = currentGrid.map((row) => [...row]);
            newGrid[y][x] = {
              x: currentTile.x,
              y: currentTile.y,
              buildingType: BuildingType.None,
              condition: 'intact',
            };
            setGrid(newGrid);
            setStats((prev) => ({ ...prev, money: prev.money - demolishCost }));
            playBulldozeSound();
          } else {
            addNewsItem({
              id: Date.now().toString(),
              text: 'Cannot afford demolition costs.',
              type: 'negative',
            });
          }
        }
        return;
      }

      // Hint if user clicks a damaged/destroyed tile with a normal build tool
      if (currentTile.buildingType !== BuildingType.None && currentCondition !== 'intact') {
        const repairCost = getRepairCost(currentTile.buildingType, currentCondition);
        const name = BUILDINGS[currentTile.buildingType].name;
        addNewsItem({
          id: `${Date.now()}.${Math.random()}`,
          text: `${name} is ${currentCondition}. Select Repair ($${repairCost}) or Bulldoze ($5).`,
          type: 'neutral',
        });
        return;
      }

      // Placement Logic
      const buildingConfig = BUILDINGS[tool];
      if (currentTile.buildingType === BuildingType.None) {
        if (currentStats.money >= buildingConfig.cost) {
          setStats((prev) => ({ ...prev, money: prev.money - buildingConfig.cost }));

          const newGrid = currentGrid.map((row) => [...row]);
          newGrid[y][x] = {
            ...currentTile,
            buildingType: tool,
            condition: 'intact',
            disasterType: undefined,
          };
          setGrid(newGrid);
          playBuildSound();
        } else {
          addNewsItem({
            id: Date.now().toString() + Math.random(),
            text: `Treasury insufficient for ${buildingConfig.name}.`,
            type: 'negative',
          });
        }
      }
    },
    [selectedTool, addNewsItem, gameStarted]
  );

  const handleRepairAll = useCallback(() => {
    const currentGrid = gridRef.current;
    let remainingBudget = statsRef.current.money;

    // Collect broken tiles and sort: damaged before destroyed, then cheapest first
    const brokenTiles: { tile: TileData; cost: number }[] = [];
    currentGrid.forEach((row) =>
      row.forEach((tile) => {
        if (tile.buildingType !== BuildingType.None && tile.condition && tile.condition !== 'intact') {
          brokenTiles.push({
            tile,
            cost: getRepairCost(tile.buildingType, tile.condition),
          });
        }
      })
    );

    if (brokenTiles.length === 0) return;

    brokenTiles.sort((a, b) => {
      if (a.tile.condition !== b.tile.condition) {
        return a.tile.condition === 'damaged' ? -1 : 1;
      }
      return a.cost - b.cost;
    });

    const newGrid = currentGrid.map((row) => [...row]);
    let repairedCount = 0;
    let spent = 0;

    for (const item of brokenTiles) {
      if (remainingBudget >= item.cost) {
        remainingBudget -= item.cost;
        spent += item.cost;
        repairedCount += 1;
        newGrid[item.tile.y][item.tile.x] = {
          ...item.tile,
          condition: 'intact',
          disasterType: undefined,
        };
      }
    }

    if (repairedCount === 0) {
      addNewsItem({
        id: `${Date.now()}.${Math.random()}`,
        text: `Treasury too low to repair any damaged structures.`,
        type: 'negative',
      });
      return;
    }

    setGrid(newGrid);
    setStats((prev) => ({ ...prev, money: prev.money - spent }));
    playRepairSound();

    if (repairedCount === brokenTiles.length) {
      setActiveDisaster(null);
      addNewsItem({
        id: `${Date.now()}.${Math.random()}`,
        text: `City crews restored all ${repairedCount} structures for $${spent.toLocaleString()}.`,
        type: 'positive',
      });
    } else {
      addNewsItem({
        id: `${Date.now()}.${Math.random()}`,
        text: `Repaired ${repairedCount}/${brokenTiles.length} structures for $${spent.toLocaleString()} (insufficient funds for rest).`,
        type: 'neutral',
      });
    }
  }, [addNewsItem]);

  const handleClaimReward = () => {
    if (currentGoal && currentGoal.completed) {
      setStats((prev) => ({ ...prev, money: prev.money + currentGoal.reward }));
      playRewardSound();
      addNewsItem({
        id: Date.now().toString(),
        text: `Goal achieved! $${currentGoal.reward} deposited to treasury.`,
        type: 'positive',
      });
      setCurrentGoal(null);
      fetchNewGoal();
    }
  };

  const handleToggleOrdinance = useCallback(
    (id: OrdinanceId) => {
      const ordinance = ORDINANCES_BY_ID[id];
      if (!ordinance) return;

      const isCurrentlyActive = activeOrdinancesRef.current.includes(id);
      const nextOrdinances = isCurrentlyActive
        ? activeOrdinancesRef.current.filter((item) => item !== id)
        : [...activeOrdinancesRef.current, id];

      setActiveOrdinances(nextOrdinances);
      playPolicySound(!isCurrentlyActive);

      const actionText = isCurrentlyActive ? 'repealed' : 'enacted';
      const summary = `City Hall ${actionText} ${ordinance.name}.`;
      addNewsItem({
        id: `${Date.now()}.${Math.random()}`,
        text: summary,
        type: isCurrentlyActive ? 'neutral' : 'positive',
      });

      if (aiEnabledRef.current) {
        fetchNews(summary);
      }
    },
    [addNewsItem, fetchNews]
  );

  const handleRepealAllOrdinances = useCallback(() => {
    if (activeOrdinancesRef.current.length === 0) return;
    setActiveOrdinances([]);
    playPolicySound(false);
    addNewsItem({
      id: `${Date.now()}.${Math.random()}`,
      text: 'City Hall repealed all active municipal ordinances.',
      type: 'neutral',
    });
  }, [addNewsItem]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  }, []);

  const handleStart = (enabled: boolean) => {
    setAiEnabled(enabled);
    setGameStarted(true);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden selection:bg-transparent selection:text-transparent bg-sky-900">
      {/* 3D Rendering Layer - Always visible now, providing background for start screen */}
      <IsoMap
        grid={grid}
        onTileClick={handleTileClick}
        hoveredTool={selectedTool}
        population={stats.population}
        activeDisaster={activeDisaster}
        onHoverTileChange={setHoveredTile}
      />

      {/* Start Screen Overlay */}
      {!gameStarted && <StartScreen onStart={handleStart} />}

      {/* UI Layer */}
      {gameStarted && (
        <UIOverlay
          stats={stats}
          selectedTool={selectedTool}
          onSelectTool={setSelectedTool}
          currentGoal={currentGoal}
          newsFeed={newsFeed}
          onClaimReward={handleClaimReward}
          isGeneratingGoal={isGeneratingGoal}
          aiEnabled={aiEnabled}
          damagedCount={damagedCount}
          destroyedCount={destroyedCount}
          totalRepairCost={totalRepairCost}
          onRepairAll={handleRepairAll}
          activeDisaster={activeDisaster}
          onDismissDisaster={() => setActiveDisaster(null)}
          hoveredTile={hoveredTile}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          activeOrdinancesCount={activeOrdinances.length}
          netDailyIncome={netDailyIncome}
          onOpenPolicies={() => setIsPolicyPanelOpen(true)}
        />
      )}

      {/* Ordinance Policy Panel */}
      {gameStarted && (
        <OrdinancePanel
          isOpen={isPolicyPanelOpen}
          onClose={() => setIsPolicyPanelOpen(false)}
          activeOrdinances={activeOrdinances}
          onToggleOrdinance={handleToggleOrdinance}
          onRepealAll={handleRepealAllOrdinances}
          policyModifiers={policyModifiers}
          netDailyIncome={netDailyIncome}
          netDailyPopGrowth={netDailyPopGrowth}
        />
      )}

      {/* CSS for animations and utility */}
      <style>{`
        @keyframes fade-in { from { opacity: 0; transform: translateX(-10px); } to { opacity: 1; transform: translateX(0); } }
        .animate-fade-in { animation: fade-in 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        
        .mask-image-b { -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 15%); mask-image: linear-gradient(to bottom, transparent 0%, black 15%); }
        
        /* Vertical text for toolbar label */
        .writing-mode-vertical { writing-mode: vertical-rl; text-orientation: mixed; }
        
        /* Custom scrollbar for news */
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: rgba(0,0,0,0.2); }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 2px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.3); }
      `}</style>
    </div>
  );
}

export default App;
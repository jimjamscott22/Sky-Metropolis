/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { BuildingConfig, BuildingType, DisasterType, TileCondition } from './types';

// Map Settings
export const GRID_SIZE = 15;

// Game Settings
export const TICK_RATE_MS = 2000; // Game loop updates every 2 seconds
export const INITIAL_MONEY = 1000;

// Disaster Settings
export const DISASTER_SETTINGS = {
  MIN_DAY_FOR_DISASTER: 6,
  MIN_BUILDINGS_FOR_DISASTER: 3,
  COOLDOWN_DAYS: 10,
  CHANCE_PER_TICK: 0.14,
};

export interface DisasterConfig {
  type: DisasterType;
  title: string;
  description: string;
  color: string;
  weight: number;
  minTargets: number;
  maxTargets: number;
  destroyChance: number;
}

export const DISASTER_CONFIGS: Record<DisasterType, DisasterConfig> = {
  fire: {
    type: 'fire',
    title: 'Urban Fire',
    description: 'A blaze broke out and spread across nearby blocks!',
    color: '#f97316',
    weight: 35,
    minTargets: 1,
    maxTargets: 3,
    destroyChance: 0.35,
  },
  storm: {
    type: 'storm',
    title: 'Severe Lightning Storm',
    description: 'High winds and lightning struck city structures!',
    color: '#38bdf8',
    weight: 30,
    minTargets: 1,
    maxTargets: 3,
    destroyChance: 0.25,
  },
  earthquake: {
    type: 'earthquake',
    title: 'Seismic Tremor',
    description: 'An earthquake rattled foundations across the island!',
    color: '#eab308',
    weight: 25,
    minTargets: 2,
    maxTargets: 4,
    destroyChance: 0.4,
  },
  meteor: {
    type: 'meteor',
    title: 'Micro-Meteor Strike',
    description: 'A rogue space rock impacted the city center!',
    color: '#ef4444',
    weight: 10,
    minTargets: 1,
    maxTargets: 3,
    destroyChance: 0.85,
  },
};

export const getRepairCost = (
  buildingType: BuildingType,
  condition?: TileCondition
): number => {
  if (buildingType === BuildingType.None || !condition || condition === 'intact') {
    return 0;
  }
  const baseCost = BUILDINGS[buildingType].cost;
  if (condition === 'damaged') {
    return Math.max(5, Math.round(baseCost * 0.5));
  }
  // Destroyed: 80% reconstruction cost (20% material salvage)
  return Math.max(10, Math.round(baseCost * 0.8));
};

export const BUILDINGS: Record<BuildingType, BuildingConfig> = {
  [BuildingType.None]: {
    type: BuildingType.None,
    cost: 0,
    name: 'Bulldoze',
    description: 'Clear a tile ($5)',
    color: '#ef4444', // Used for UI
    popGen: 0,
    incomeGen: 0,
  },
  [BuildingType.Road]: {
    type: BuildingType.Road,
    cost: 10,
    name: 'Road',
    description: 'Connects buildings.',
    color: '#374151', // gray-700
    popGen: 0,
    incomeGen: 0,
  },
  [BuildingType.Residential]: {
    type: BuildingType.Residential,
    cost: 100,
    name: 'House',
    description: '+5 Pop/day',
    color: '#f87171', // red-400
    popGen: 5,
    incomeGen: 0,
  },
  [BuildingType.Commercial]: {
    type: BuildingType.Commercial,
    cost: 200,
    name: 'Shop',
    description: '+$15/day',
    color: '#60a5fa', // blue-400
    popGen: 0,
    incomeGen: 15,
  },
  [BuildingType.Industrial]: {
    type: BuildingType.Industrial,
    cost: 400,
    name: 'Factory',
    description: '+$40/day',
    color: '#facc15', // yellow-400
    popGen: 0,
    incomeGen: 40,
  },
  [BuildingType.Park]: {
    type: BuildingType.Park,
    cost: 50,
    name: 'Park',
    description: 'Looks nice.',
    color: '#4ade80', // green-400
    popGen: 1,
    incomeGen: 0,
  },
};
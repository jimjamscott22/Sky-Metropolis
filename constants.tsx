/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import {
  BuildingConfig,
  BuildingType,
  DisasterType,
  OrdinanceConfig,
  OrdinanceId,
  PolicyModifiers,
  TileCondition,
} from './types';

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

export const ORDINANCES: OrdinanceConfig[] = [
  {
    id: 'tax_incentives',
    name: 'Business Tax Incentives',
    category: 'economy',
    summary: 'Offer targeted commercial credits to boost shop and factory revenue, though rapid expansion strains city services.',
    dailyCost: 10,
    incomeMultiplier: 0.25,
    popGrowthMultiplier: 0.1,
    disasterChanceMultiplier: 0.1,
  },
  {
    id: 'green_energy',
    name: 'Green Energy Mandate',
    category: 'civic',
    summary: 'Transition buildings to clean microgrids and scrubbers, attracting eco-minded residents while cutting fire and storm hazards.',
    dailyCost: 15,
    incomeMultiplier: -0.1,
    popGrowthMultiplier: 0.25,
    disasterChanceMultiplier: -0.25,
    disasterWeightModifiers: {
      fire: 0.65,
      storm: 0.65,
    },
  },
  {
    id: 'industrial_deregulation',
    name: 'Industrial Deregulation',
    category: 'economy',
    summary: 'Relax zoning and safety rules to maximize output, slowing residential appeal and elevating urban fire risk.',
    dailyCost: 0,
    incomeMultiplier: 0.35,
    popGrowthMultiplier: -0.15,
    disasterChanceMultiplier: 0.35,
    disasterWeightModifiers: {
      fire: 1.6,
      earthquake: 1.25,
    },
  },
  {
    id: 'homestead_grant',
    name: 'Urban Homestead Grant',
    category: 'civic',
    summary: 'Subsidize relocation for incoming households to rapidly accelerate daily population growth.',
    dailyCost: 12,
    incomeMultiplier: 0,
    popGrowthMultiplier: 0.4,
    disasterChanceMultiplier: 0,
  },
  {
    id: 'fire_codes',
    name: 'Municipal Fire Codes',
    category: 'safety',
    summary: 'Mandate sprinkler systems and firebreaks across all blocks, sharply reducing urban fire outbreaks.',
    dailyCost: 10,
    incomeMultiplier: -0.05,
    popGrowthMultiplier: 0.05,
    disasterChanceMultiplier: -0.2,
    disasterWeightModifiers: {
      fire: 0.35,
    },
  },
  {
    id: 'seismic_retrofit',
    name: 'Seismic Retrofit Act',
    category: 'safety',
    summary: 'Reinforce foundations and utilities to absorb seismic shocks and reduce earthquake damage risk.',
    dailyCost: 14,
    incomeMultiplier: -0.05,
    popGrowthMultiplier: 0,
    disasterChanceMultiplier: -0.2,
    disasterWeightModifiers: {
      earthquake: 0.35,
    },
  },
  {
    id: 'storm_hardening',
    name: 'Stormwater & Grid Hardening',
    category: 'safety',
    summary: 'Bury power lines and build coastal surge drains to protect districts from severe lightning storms.',
    dailyCost: 12,
    incomeMultiplier: 0,
    popGrowthMultiplier: 0,
    disasterChanceMultiplier: -0.18,
    disasterWeightModifiers: {
      storm: 0.35,
    },
  },
  {
    id: 'austerity_levy',
    name: 'Municipal Tax Levy',
    category: 'economy',
    summary: 'Increase local property assessments to strengthen daily treasury inflows at the cost of slower citizen arrivals.',
    dailyCost: 0,
    incomeMultiplier: 0.2,
    popGrowthMultiplier: -0.25,
    disasterChanceMultiplier: 0,
  },
];

export const ORDINANCES_BY_ID: Record<OrdinanceId, OrdinanceConfig> = ORDINANCES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<OrdinanceId, OrdinanceConfig>
);

export const calculatePolicyModifiers = (activeIds: OrdinanceId[]): PolicyModifiers => {
  let totalDailyCost = 0;
  let incomeDelta = 0;
  let popDelta = 0;
  let disasterChanceDelta = 0;

  const disasterWeights: Record<DisasterType, number> = {
    fire: DISASTER_CONFIGS.fire.weight,
    storm: DISASTER_CONFIGS.storm.weight,
    earthquake: DISASTER_CONFIGS.earthquake.weight,
    meteor: DISASTER_CONFIGS.meteor.weight,
  };

  for (const id of activeIds) {
    const ordinance = ORDINANCES_BY_ID[id];
    if (!ordinance) continue;

    totalDailyCost += ordinance.dailyCost;
    incomeDelta += ordinance.incomeMultiplier;
    popDelta += ordinance.popGrowthMultiplier;
    disasterChanceDelta += ordinance.disasterChanceMultiplier;

    if (ordinance.disasterWeightModifiers) {
      (Object.keys(ordinance.disasterWeightModifiers) as DisasterType[]).forEach((dtype) => {
        const factor = ordinance.disasterWeightModifiers?.[dtype];
        if (typeof factor === 'number') {
          disasterWeights[dtype] = Math.max(2, disasterWeights[dtype] * factor);
        }
      });
    }
  }

  const incomeMultiplier = Math.max(0.25, 1 + incomeDelta);
  const popGrowthMultiplier = Math.max(0.2, 1 + popDelta);
  const disasterChanceMultiplier = Math.max(0.15, Math.min(2.5, 1 + disasterChanceDelta));
  const effectiveDisasterChance = Math.max(
    0.02,
    Math.min(0.5, DISASTER_SETTINGS.CHANCE_PER_TICK * disasterChanceMultiplier)
  );

  return {
    totalDailyCost,
    incomeMultiplier,
    popGrowthMultiplier,
    disasterChanceMultiplier,
    effectiveDisasterChance,
    disasterWeights,
  };
};
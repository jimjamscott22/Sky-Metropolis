/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
export enum BuildingType {
  None = 'None',
  Road = 'Road',
  Residential = 'Residential',
  Commercial = 'Commercial',
  Industrial = 'Industrial',
  Park = 'Park',
}

export type TileCondition = 'intact' | 'damaged' | 'destroyed';

export type DisasterType = 'fire' | 'earthquake' | 'storm' | 'meteor';

export type ToolType = BuildingType | 'REPAIR' | 'PAN';

export interface BuildingConfig {
  type: BuildingType;
  cost: number;
  name: string;
  description: string;
  color: string; // Main color for 3D material
  popGen: number; // Population generation per tick
  incomeGen: number; // Money generation per tick
}

export interface TileData {
  x: number;
  y: number;
  buildingType: BuildingType;
  condition?: TileCondition;
  disasterType?: DisasterType;
  // Suggested by AI for visual variety later
  variant?: number;
}

export type Grid = TileData[][];

export interface CityStats {
  money: number;
  population: number;
  day: number;
}

export interface AIGoal {
  description: string;
  targetType: 'population' | 'money' | 'building_count';
  targetValue: number;
  buildingType?: BuildingType; // If target is building_count
  reward: number;
  completed: boolean;
}

export interface NewsItem {
  id: string;
  text: string;
  type: 'positive' | 'negative' | 'neutral';
}

export interface DisasterEvent {
  id: string;
  type: DisasterType;
  title: string;
  description: string;
  damagedCount: number;
  destroyedCount: number;
  affectedTiles: { x: number; y: number }[];
  timestamp: number;
}
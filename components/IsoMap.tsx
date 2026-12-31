/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Canvas, useFrame, useThree, ThreeElements } from '@react-three/fiber';
import { MapControls, Environment, SoftShadows, Instance, Instances, Float, useTexture, Outlines, OrthographicCamera } from '@react-three/drei';
import * as THREE from 'three';
import { MathUtils } from 'three';
import { Grid, BuildingType, TileData, TileCondition, ToolType, DisasterEvent } from '../types';
import { GRID_SIZE, BUILDINGS, DISASTER_CONFIGS } from '../constants';

// Fix for TypeScript not recognizing R3F elements in JSX
declare global {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements {}
  }
}

// --- Constants & Helpers ---
const WORLD_OFFSET = GRID_SIZE / 2 - 0.5;
const gridToWorld = (x: number, y: number) => [x - WORLD_OFFSET, 0, y - WORLD_OFFSET] as [number, number, number];

// Deterministic random based on coordinates
const getHash = (x: number, y: number) => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
const getRandomRange = (min: number, max: number) => Math.random() * (max - min) + min;

// Shared Geometries
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylinderGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
const coneGeo = new THREE.ConeGeometry(1, 1, 4);
const sphereGeo = new THREE.SphereGeometry(1, 8, 8);
const octaGeo = new THREE.OctahedronGeometry(0.14, 0);
const ringGeo = new THREE.RingGeometry(0.35, 0.5, 24);

// --- 1. Advanced Procedural Buildings ---

// FIX: Wrap component in React.memo to ensure TypeScript recognizes it as a component that accepts a 'key' prop.
const WindowBlock = React.memo(({ position, scale }: { position: [number, number, number], scale: [number, number, number] }) => (
  <mesh geometry={boxGeo} position={position} scale={scale}>
    <meshStandardMaterial color="#bfdbfe" emissive="#bfdbfe" emissiveIntensity={0.2} roughness={0.1} metalness={0.8} />
  </mesh>
));

const SmokeStack = ({ position }: { position: [number, number, number] }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.children.forEach((child, i) => {
        const cloud = child as THREE.Mesh;
        cloud.position.y += 0.01 + i * 0.005;
        cloud.scale.addScalar(0.005);
        
        const material = cloud.material as THREE.MeshStandardMaterial;
        if (material) {
          material.opacity -= 0.005;
          if (cloud.position.y > 1.5) {
            cloud.position.y = 0;
            cloud.scale.setScalar(0.1 + Math.random() * 0.1);
            material.opacity = 0.6;
          }
        }
      });
    }
  });

  return (
    <group position={position}>
      <mesh geometry={cylinderGeo} castShadow receiveShadow position={[0, 0.5, 0]} scale={[0.2, 1, 0.2]}>
        <meshStandardMaterial color="#4b5563" />
      </mesh>
      <group ref={ref} position={[0, 1, 0]}>
        {[0, 1, 2].map(i => (
          <mesh key={i} geometry={sphereGeo} position={[Math.random()*0.1, i*0.4, Math.random()*0.1]} scale={0.2}>
            <meshStandardMaterial color="#d1d5db" transparent opacity={0.6} flatShading />
          </mesh>
        ))}
      </group>
    </group>
  );
};

const DamageSmoke = React.memo(({ position, intense = true }: { position: [number, number, number]; intense?: boolean }) => {
  const ref = useRef<THREE.Group>(null);
  const puffCount = intense ? 4 : 2;

  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.children.forEach((child, i) => {
      const cloud = child as THREE.Mesh;
      cloud.position.y += (0.55 + i * 0.15) * delta;
      cloud.scale.addScalar(0.28 * delta);

      const mat = cloud.material as THREE.MeshStandardMaterial;
      if (mat) {
        mat.opacity -= (intense ? 0.35 : 0.4) * delta;
        if (cloud.position.y > (intense ? 1.5 : 1.0) || mat.opacity <= 0.02) {
          cloud.position.y = 0;
          cloud.position.x = (Math.sin(i * 2.3) * 0.15);
          cloud.position.z = (Math.cos(i * 1.9) * 0.15);
          cloud.scale.setScalar(intense ? 0.14 : 0.09);
          mat.opacity = intense ? 0.65 : 0.4;
        }
      }
    });
  });

  return (
    <group ref={ref} position={position}>
      {Array.from({ length: puffCount }).map((_, i) => (
        <mesh
          key={i}
          geometry={sphereGeo}
          position={[Math.sin(i * 2.3) * 0.12, i * 0.32, Math.cos(i * 1.9) * 0.12]}
          scale={intense ? 0.14 + i * 0.03 : 0.1}
        >
          <meshStandardMaterial
            color={i === 0 && intense ? '#f97316' : '#374151'}
            emissive={i === 0 && intense ? '#ea580c' : '#000000'}
            emissiveIntensity={i === 0 && intense ? 0.7 : 0}
            transparent
            opacity={intense ? 0.65 : 0.4}
            flatShading
          />
        </mesh>
      ))}
    </group>
  );
});

const HazardBeacon = React.memo(({ height, condition }: { height: number; condition: TileCondition }) => {
  const ref = useRef<THREE.Mesh>(null);
  const color = condition === 'destroyed' ? '#ef4444' : '#f59e0b';

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.position.y = height + Math.sin(t * 4) * 0.08;
    ref.current.rotation.y = t * 2.2;
  });

  return (
    <mesh ref={ref} geometry={octaGeo} position={[0, height, 0]}>
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.85} roughness={0.25} />
    </mesh>
  );
});

const RubbleMesh = React.memo(({ x, y, isRoad = false }: { x: number; y: number; isRoad?: boolean }) => {
  const hash = getHash(x, y);
  const rubbleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4b5563', flatShading: true, roughness: 0.95 }), []);
  const charredMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1f2937', flatShading: true, roughness: 1 }), []);
  const rebarMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#78350f', flatShading: true, roughness: 0.8 }), []);

  return (
    <group position={[0, -0.28, 0]}>
      {/* Scorched foundation */}
      <mesh receiveShadow position={[0, 0.02, 0]} scale={[isRoad ? 0.85 : 0.88, 0.05, isRoad ? 0.85 : 0.88]} geometry={boxGeo} material={charredMat} />
      {/* Debris chunks */}
      <mesh castShadow receiveShadow position={[-0.18, 0.1, 0.12]} rotation={[0.3, hash * 2, 0.4]} scale={[0.28, 0.16, 0.25]} geometry={boxGeo} material={rubbleMat} />
      <mesh castShadow receiveShadow position={[0.16, 0.12, -0.14]} rotation={[-0.25, hash * 4, -0.35]} scale={[0.25, 0.2, 0.22]} geometry={boxGeo} material={rubbleMat} />
      {!isRoad && (
        <>
          <mesh castShadow receiveShadow position={[0.02, 0.09, 0.18]} rotation={[0.45, 0.8, 0.15]} scale={[0.32, 0.12, 0.18]} geometry={boxGeo} material={charredMat} />
          <mesh castShadow receiveShadow position={[-0.08, 0.18, -0.05]} rotation={[0.6, 0.3, -0.7]} scale={[0.05, 0.45, 0.05]} geometry={boxGeo} material={rebarMat} />
        </>
      )}
      <DamageSmoke position={[0, 0.15, 0]} intense={false} />
      <HazardBeacon height={isRoad ? 0.65 : 0.85} condition="destroyed" />
    </group>
  );
});

interface BuildingMeshProps {
  type: BuildingType;
  baseColor: string;
  x: number;
  y: number;
  condition?: TileCondition;
  opacity?: number;
  transparent?: boolean;
}

const ProceduralBuilding = React.memo(({ type, baseColor, x, y, condition = 'intact', opacity = 1, transparent = false }: BuildingMeshProps) => {
  const hash = getHash(x, y);
  const variant = Math.floor(hash * 100); // 0-99
  const rotation = Math.floor(hash * 4) * (Math.PI / 2);
  const isDamaged = condition === 'damaged';
  const isDestroyed = condition === 'destroyed';
  
  // Color variation (charred/darkened if damaged)
  const color = useMemo(() => {
    const c = new THREE.Color(baseColor);
    c.offsetHSL(hash * 0.1 - 0.05, 0, hash * 0.2 - 0.1);
    if (isDamaged) {
      c.multiplyScalar(0.55);
    }
    return c;
  }, [baseColor, hash, isDamaged]);

  const mainMat = useMemo(() => new THREE.MeshStandardMaterial({ color, flatShading: true, opacity, transparent, roughness: isDamaged ? 0.98 : 0.8 }), [color, opacity, transparent, isDamaged]);
  const accentMat = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.7), flatShading: true, opacity, transparent }), [color, opacity, transparent]);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.5).offsetHSL(0,0,-0.1), flatShading: true, opacity, transparent }), [color, opacity, transparent]);

  const commonProps = { castShadow: true, receiveShadow: true };

  // Buildings are built assuming y=0 is ground level within their group
  // Adjust vertical position to sit on top of ground tile (approx -0.3)
  const yOffset = -0.3;

  if (isDestroyed && !transparent) {
    return <RubbleMesh x={x} y={y} isRoad={type === BuildingType.Road} />;
  }

  // Damaged Road overlay
  if (type === BuildingType.Road) {
    if (isDamaged && !transparent) {
      return (
        <group position={[0, -0.27, 0]}>
          <mesh castShadow position={[-0.18, 0.05, 0.15]} scale={[0.14, 0.08, 0.14]} geometry={coneGeo}>
            <meshStandardMaterial color="#f97316" flatShading />
          </mesh>
          <mesh castShadow position={[0.18, 0.05, -0.15]} scale={[0.14, 0.08, 0.14]} geometry={coneGeo}>
            <meshStandardMaterial color="#f97316" flatShading />
          </mesh>
          <HazardBeacon height={0.55} condition="damaged" />
        </group>
      );
    }
    return null;
  }

  const tiltX = isDamaged && !transparent ? 0.06 : 0;
  const tiltZ = isDamaged && !transparent ? -0.05 : 0;
  const beaconHeight = type === BuildingType.Commercial && variant < 40 ? 2.4 : type === BuildingType.Park ? 1.1 : 1.45;

  return (
    <group>
      <group rotation={[tiltX, rotation, tiltZ]} position={[0, yOffset, 0]}>
      {(() => {
        switch (type) {
          case BuildingType.Residential:
            if (variant < 33) {
              // Cozy Cottage
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.3, 0]} scale={[0.7, 0.6, 0.6]} />
                  <mesh {...commonProps} material={roofMat} geometry={coneGeo} position={[0, 0.75, 0]} scale={[0.6, 0.4, 0.6]} rotation={[0, Math.PI/4, 0]} />
                  <WindowBlock position={[0.2, 0.3, 0.31]} scale={[0.15, 0.2, 0.05]} />
                  <WindowBlock position={[-0.2, 0.3, 0.31]} scale={[0.15, 0.2, 0.05]} />
                  <mesh {...commonProps} material={accentMat} geometry={boxGeo} position={[0, 0.1, 0.32]} scale={[0.15, 0.2, 0.05]} />
                </>
              );
            } else if (variant < 66) {
              // Modern Boxy
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[-0.1, 0.35, 0]} scale={[0.6, 0.7, 0.8]} />
                  <mesh {...commonProps} material={accentMat} geometry={boxGeo} position={[0.25, 0.25, 0.1]} scale={[0.4, 0.5, 0.6]} />
                  <WindowBlock position={[-0.1, 0.5, 0.41]} scale={[0.4, 0.2, 0.05]} />
                </>
              );
            } else {
              // Townhouse
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.5, 0]} scale={[0.5, 1, 0.6]} />
                  <mesh {...commonProps} material={roofMat} geometry={boxGeo} position={[0, 1.05, 0]} scale={[0.55, 0.1, 0.65]} />
                  <WindowBlock position={[0, 0.7, 0.31]} scale={[0.3, 0.2, 0.05]} />
                  <WindowBlock position={[0, 0.3, 0.31]} scale={[0.3, 0.2, 0.05]} />
                </>
              );
            }

          case BuildingType.Commercial:
            if (variant < 40) {
              // High-rise
              const height = 1.5 + hash * 1.5;
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, height/2, 0]} scale={[0.7, height, 0.7]} />
                  {Array.from({ length: Math.floor(height * 3) }).map((_, i) => (
                    <WindowBlock key={i} position={[0, 0.2 + i * 0.3, 0]} scale={[0.72, 0.15, 0.72]} />
                  ))}
                  <mesh {...commonProps} material={accentMat} geometry={boxGeo} position={[0, height + 0.1, 0]} scale={[0.5, 0.2, 0.5]} />
                </>
              );
            } else if (variant < 70) {
              // Shop
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.4, 0]} scale={[0.9, 0.8, 0.8]} />
                  <WindowBlock position={[0, 0.3, 0.41]} scale={[0.8, 0.4, 0.05]} />
                  <mesh {...commonProps} material={new THREE.MeshStandardMaterial({ color: hash > 0.5 ? '#ef4444' : '#3b82f6' })} geometry={boxGeo} position={[0, 0.55, 0.5]} scale={[0.9, 0.1, 0.2]} rotation={[Math.PI/6, 0, 0]} />
                </>
              );
            } else {
              // Corner store
               return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[-0.2, 0.5, -0.2]} scale={[0.5, 1, 0.5]} />
                  <mesh {...commonProps} material={accentMat} geometry={boxGeo} position={[0.1, 0.3, 0.1]} scale={[0.7, 0.6, 0.7]} />
                  <WindowBlock position={[0.1, 0.3, 0.46]} scale={[0.6, 0.3, 0.05]} />
                  <mesh {...commonProps} material={new THREE.MeshStandardMaterial({color: '#9ca3af'})} geometry={boxGeo} position={[0.2, 0.65, 0.2]} scale={[0.2, 0.1, 0.2]} />
                </>
               )
            }

          case BuildingType.Industrial:
            if (variant < 50) {
              // Factory
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[0, 0.4, 0]} scale={[0.9, 0.8, 0.8]} />
                  <mesh {...commonProps} material={roofMat} geometry={boxGeo} position={[-0.2, 0.9, 0]} scale={[0.4, 0.2, 0.8]} rotation={[0,0,Math.PI/4]} />
                  <mesh {...commonProps} material={roofMat} geometry={boxGeo} position={[0.2, 0.9, 0]} scale={[0.4, 0.2, 0.8]} rotation={[0,0,Math.PI/4]} />
                  <SmokeStack position={[0.3, 0.4, 0.3]} />
                </>
              );
            } else {
              // Warehouse
              return (
                <>
                  <mesh {...commonProps} material={mainMat} geometry={boxGeo} position={[-0.2, 0.3, 0]} scale={[0.5, 0.6, 0.9]} />
                  <mesh {...commonProps} material={accentMat} geometry={cylinderGeo} position={[0.25, 0.4, -0.2]} scale={[0.2, 0.8, 0.2]} />
                  <mesh {...commonProps} material={accentMat} geometry={cylinderGeo} position={[0.25, 0.4, 0.25]} scale={[0.2, 0.8, 0.2]} />
                  <mesh {...commonProps} material={new THREE.MeshStandardMaterial({color: '#6b7280'})} geometry={boxGeo} position={[0.25, 0.7, 0]} scale={[0.05, 0.05, 0.5]} />
                </>
              );
            }

          case BuildingType.Park:
            const treeCount = 1 + Math.floor(hash * 3);
            const positions = [[-0.2, -0.2], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2]];
            
            return (
              <group position={[0, -yOffset - 0.29, 0]}> {/* Adjust park base to sit exactly on top of ground tile */}
                <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
                    <planeGeometry args={[0.9, 0.9]} />
                    <meshStandardMaterial color="#86efac" />
                </mesh>
                
                {variant < 30 && (
                    <group position={[0,0.05,0]}>
                        <mesh material={new THREE.MeshStandardMaterial({color: '#cbd5e1'})} geometry={cylinderGeo} scale={[0.4, 0.1, 0.4]} castShadow receiveShadow />
                        <mesh material={new THREE.MeshStandardMaterial({color: '#3b82f6', roughness: 0.1})} geometry={cylinderGeo} position={[0, 0.06, 0]} scale={[0.3, 0.05, 0.3]} />
                    </group>
                )}

                {Array.from({length: treeCount}).map((_, i) => {
                    const pos = positions[i % positions.length];
                    const scale = 0.5 + getHash(x+i, y-i) * 0.5;
                    const treeColor = new THREE.Color("#166534").offsetHSL(0, 0, getHash(x,y+i)*0.2);
                    return (
                    <group key={i} position={[pos[0], 0, pos[1]]} scale={scale} rotation={[0, getHash(i,x)*Math.PI, 0]}>
                        <mesh castShadow receiveShadow material={new THREE.MeshStandardMaterial({ color: '#78350f' })} geometry={cylinderGeo} position={[0, 0.15, 0]} scale={[0.1, 0.3, 0.1]} />
                        <mesh castShadow receiveShadow material={new THREE.MeshStandardMaterial({ color: treeColor, flatShading: true })} geometry={coneGeo} position={[0, 0.4, 0]} scale={[0.4, 0.5, 0.4]} />
                        <mesh castShadow receiveShadow material={new THREE.MeshStandardMaterial({ color: treeColor, flatShading: true })} geometry={coneGeo} position={[0, 0.65, 0]} scale={[0.3, 0.4, 0.3]} />
                    </group>
                    )
                })}
              </group>
            );
          default:
            return null;
        }
      })()}
      </group>
      {isDamaged && !transparent && (
        <>
          <DamageSmoke position={[0, type === BuildingType.Park ? 0.25 : 0.65, 0]} intense={true} />
          <HazardBeacon height={beaconHeight} condition="damaged" />
        </>
      )}
    </group>
  );
});

// --- 2. Dynamic Systems (Traffic, Citizens, Environment) ---

const carColors = ['#ef4444', '#3b82f6', '#eab308', '#ffffff', '#1f2937', '#f97316'];

const TrafficSystem = ({ grid }: { grid: Grid }) => {
  const roadTiles = useMemo(() => {
    const roads: {x: number, y: number}[] = [];
    grid.forEach(row => row.forEach(tile => {
      if (tile.buildingType === BuildingType.Road && tile.condition !== 'destroyed') {
        roads.push({x: tile.x, y: tile.y});
      }
    }));
    return roads;
  }, [grid]);

  const carCount = Math.min(roadTiles.length, 30);
  const carsRef = useRef<THREE.InstancedMesh>(null);
  const carsState = useRef<Float32Array>(new Float32Array(0)); 
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colors = useMemo(() => new Float32Array(0), []);

  useEffect(() => {
    if (roadTiles.length < 2) return;
    carsState.current = new Float32Array(carCount * 6);
    const newColors = new Float32Array(carCount * 3);

    for (let i = 0; i < carCount; i++) {
      const startNode = roadTiles[Math.floor(Math.random() * roadTiles.length)];
      carsState.current[i*6 + 0] = startNode.x;
      carsState.current[i*6 + 1] = startNode.y;
      carsState.current[i*6 + 2] = startNode.x;
      carsState.current[i*6 + 3] = startNode.y;
      carsState.current[i*6 + 4] = 1; // force pick new target
      carsState.current[i*6 + 5] = getRandomRange(0.01, 0.03); // speed

      const color = new THREE.Color(carColors[Math.floor(Math.random() * carColors.length)]);
      newColors[i*3] = color.r; newColors[i*3+1] = color.g; newColors[i*3+2] = color.b;
    }

    if (carsRef.current) {
        carsRef.current.instanceColor = new THREE.InstancedBufferAttribute(newColors, 3);
    }
  }, [roadTiles, carCount]);

  useFrame(() => {
    if (!carsRef.current || roadTiles.length < 2 || carsState.current.length === 0) return;

    for (let i = 0; i < carCount; i++) {
      const idx = i * 6;
      let curX = carsState.current[idx];
      let curY = carsState.current[idx+1];
      let tarX = carsState.current[idx+2];
      let tarY = carsState.current[idx+3];
      let progress = carsState.current[idx+4];
      const speed = carsState.current[idx+5];

      progress += speed;

      if (progress >= 1) {
        curX = tarX;
        curY = tarY;
        progress = 0;
        
        const neighbors = roadTiles.filter(t => 
          (Math.abs(t.x - curX) === 1 && t.y === curY) || 
          (Math.abs(t.y - curY) === 1 && t.x === curX)
        );

        if (neighbors.length > 0) {
            // Simple pathfinding: avoid going back immediately
            const valid = neighbors.length > 1 
                ? neighbors.filter(n => Math.abs(n.x - carsState.current[idx]) > 0.1 || Math.abs(n.y - carsState.current[idx+1]) > 0.1)
                : neighbors;
            
            const next = valid.length > 0 
                ? valid[Math.floor(Math.random() * valid.length)]
                : neighbors[0];
            
            tarX = next.x;
            tarY = next.y;
        } else {
            const rnd = roadTiles[Math.floor(Math.random() * roadTiles.length)];
            curX = rnd.x; curY = rnd.y; tarX = rnd.x; tarY = rnd.y;
        }
      }

      carsState.current[idx] = curX;
      carsState.current[idx+1] = curY;
      carsState.current[idx+2] = tarX;
      carsState.current[idx+3] = tarY;
      carsState.current[idx+4] = progress;

      // Interpolate position
      const gx = MathUtils.lerp(curX, tarX, progress);
      const gy = MathUtils.lerp(curY, tarY, progress);

      // Determine driving side offset
      const dx = tarX - curX;
      const dy = tarY - curY;
      const angle = Math.atan2(dy, dx);
      
      // Offset to right side relative to movement
      const offsetAmt = 0.15;
      // Normals: (-dy, dx)
      const len = Math.sqrt(dx*dx + dy*dy) || 1;
      const offX = (-dy/len) * offsetAmt;
      const offY = (dx/len) * offsetAmt;

      const [wx, _, wz] = gridToWorld(gx + offX, gy + offY);

      // Road surface is approx -0.3. Car height 0.15.
      dummy.position.set(wx, -0.3 + 0.075, wz);
      dummy.rotation.set(0, -angle, 0);
      // Car dimensions (Length(X), Height(Y), Width(Z) assuming 0 rotation aligns with X)
      dummy.scale.set(0.5, 0.15, 0.3); 
      
      dummy.updateMatrix();
      carsRef.current.setMatrixAt(i, dummy.matrix);
    }
    carsRef.current.instanceMatrix.needsUpdate = true;
  });

  if (roadTiles.length < 2) return null;

  return (
    <instancedMesh ref={carsRef} args={[boxGeo, undefined, carCount]} castShadow>
      <meshStandardMaterial roughness={0.5} metalness={0.3} />
    </instancedMesh>
  );
};

const clothesColors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#ffffff'];

const PopulationSystem = ({ population, grid }: { population: number, grid: Grid }) => {
    const agentCount = Math.min(Math.floor(population / 2), 300); 
    const meshRef = useRef<THREE.InstancedMesh>(null);
    
    // Find tiles where people can walk (Roads, Parks, empty ground)
    const walkableTiles = useMemo(() => {
        const tiles: {x: number, y: number}[] = [];
        grid.forEach(row => row.forEach(tile => {
          if (tile.buildingType === BuildingType.Road || tile.buildingType === BuildingType.Park || tile.buildingType === BuildingType.None) {
            tiles.push({x: tile.x, y: tile.y});
          }
        }));
        return tiles;
    }, [grid]);
    
    const agentsState = useRef<Float32Array>(new Float32Array(0));
    const dummy = useMemo(() => new THREE.Object3D(), []);
    
    useEffect(() => {
        if (agentCount === 0 || walkableTiles.length === 0) return;
        agentsState.current = new Float32Array(agentCount * 6);
        const newColors = new Float32Array(agentCount * 3);

        for(let i=0; i<agentCount; i++) {
            const t = walkableTiles[Math.floor(Math.random() * walkableTiles.length)];
            // Spawn with random offset in tile
            const x = t.x + getRandomRange(-0.4, 0.4);
            const y = t.y + getRandomRange(-0.4, 0.4);

            agentsState.current[i*6+0] = x;
            agentsState.current[i*6+1] = y;
            
            // Initial target
            const tt = walkableTiles[Math.floor(Math.random() * walkableTiles.length)];
            agentsState.current[i*6+2] = tt.x + getRandomRange(-0.4, 0.4);
            agentsState.current[i*6+3] = tt.y + getRandomRange(-0.4, 0.4);
            
            agentsState.current[i*6+4] = getRandomRange(0.005, 0.015); // speed
            agentsState.current[i*6+5] = Math.random() * Math.PI * 2; // anim

            const c = new THREE.Color(clothesColors[Math.floor(Math.random() * clothesColors.length)]);
            newColors[i*3] = c.r; newColors[i*3+1] = c.g; newColors[i*3+2] = c.b;
        }

        if (meshRef.current) {
            meshRef.current.instanceColor = new THREE.InstancedBufferAttribute(newColors, 3);
        }
    }, [agentCount, walkableTiles]);

    useFrame((state) => {
        if (!meshRef.current || agentCount === 0 || agentsState.current.length === 0) return;
        const time = state.clock.elapsedTime;

        for(let i=0; i<agentCount; i++) {
            const idx = i*6;
            let x = agentsState.current[idx];
            let y = agentsState.current[idx+1];
            let tx = agentsState.current[idx+2];
            let ty = agentsState.current[idx+3];
            const speed = agentsState.current[idx+4];
            const animOffset = agentsState.current[idx+5];

            const dx = tx - x;
            const dy = ty - y;
            const dist = Math.sqrt(dx*dx + dy*dy);

            if (dist < 0.1) {
                // Pick new random target from walkable
                if (walkableTiles.length > 0) {
                    const tt = walkableTiles[Math.floor(Math.random() * walkableTiles.length)];
                    tx = tt.x + getRandomRange(-0.4, 0.4);
                    ty = tt.y + getRandomRange(-0.4, 0.4);
                    agentsState.current[idx+2] = tx;
                    agentsState.current[idx+3] = ty;
                }
            } else {
                x += (dx/dist) * speed;
                y += (dy/dist) * speed;
                agentsState.current[idx] = x;
                agentsState.current[idx+1] = y;
            }

            const [wx, _, wz] = gridToWorld(x, y);

            // Walking bounce
            const bounce = Math.abs(Math.sin(time * 10 + animOffset)) * 0.03;

            // Person dimensions
            const height = 0.2;
            const width = 0.08;
            // Ground level approx -0.3 to -0.4
            const groundY = -0.35; 

            dummy.position.set(wx, groundY + height/2 + bounce, wz);
            dummy.rotation.set(0, -Math.atan2(dy, dx), 0);
            dummy.scale.set(width, height, width);
            
            dummy.updateMatrix();
            meshRef.current.setMatrixAt(i, dummy.matrix);
        }
        meshRef.current.instanceMatrix.needsUpdate = true;
    });

    if (agentCount === 0) return null;

    return (
        <instancedMesh ref={meshRef} args={[boxGeo, undefined, agentCount]} castShadow>
            <meshStandardMaterial roughness={0.8} />
        </instancedMesh>
    )
};

// Clouds & Birds
const Cloud = ({ position, scale, speed }: { position: [number, number, number], scale: number, speed: number }) => {
    const group = useRef<THREE.Group>(null);
    useFrame((state, delta) => {
        if (group.current) {
            group.current.position.x += speed * delta;
            if (group.current.position.x > GRID_SIZE * 1.5) group.current.position.x = -GRID_SIZE * 1.5;
        }
    });

    const bubbles = useMemo(() => Array.from({length: 5 + Math.random() * 5}).map(() => ({
        pos: [getRandomRange(-1,1), getRandomRange(-0.5, 0.5), getRandomRange(-1,1)] as [number, number, number],
        scale: getRandomRange(0.5, 1.2)
    })), []);

    return (
        <group ref={group} position={position} scale={scale}>
            {bubbles.map((b, i) => (
                <mesh key={i} geometry={sphereGeo} position={b.pos} scale={b.scale} castShadow>
                    <meshStandardMaterial color="white" flatShading opacity={0.9} transparent />
                </mesh>
            ))}
        </group>
    )
}

const Bird = ({ position, speed, offset }: { position: [number, number, number], speed: number, offset: number }) => {
    const ref = useRef<THREE.Group>(null);
    useFrame((state) => {
        if(ref.current) {
            const time = state.clock.elapsedTime + offset;
            ref.current.position.x = position[0] + Math.sin(time * speed) * GRID_SIZE;
            ref.current.position.z = position[1] + Math.cos(time * speed) * GRID_SIZE/2;
            ref.current.rotation.y = -time * speed + Math.PI;
            ref.current.scale.y = 1 + Math.sin(time * 15) * 0.3;
        }
    });

    return (
        <group ref={ref} position={[position[0], position[2], position[1]]}>
            <mesh geometry={boxGeo} scale={[0.2, 0.05, 0.05]} position={[0.1,0,0]} rotation={[0, Math.PI/4, 0]}><meshBasicMaterial color="#333" /></mesh>
            <mesh geometry={boxGeo} scale={[0.2, 0.05, 0.05]} position={[-0.1,0,0]} rotation={[0, -Math.PI/4, 0]}><meshBasicMaterial color="#333" /></mesh>
        </group>
    )
}

const EnvironmentEffects = () => {
    return (
        <group raycast={() => null}>
             {/* Clouds */}
            <Cloud position={[-12, 8, 4]} scale={1.5} speed={0.3} />
            <Cloud position={[5, 9, -8]} scale={1.2} speed={0.5} />
            <Cloud position={[15, 7, 10]} scale={1.8} speed={0.2} />
            
            {/* Birds */}
            <group position={[0, 0, 0]} scale={0.8}>
                <Bird position={[0, 0, 10]} speed={0.6} offset={0} />
                <Bird position={[0, 0, 10]} speed={0.6} offset={1.2} />
                <Bird position={[0, 0, 10]} speed={0.6} offset={2.5} />
            </group>

            {/* Water */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]} receiveShadow>
                <planeGeometry args={[GRID_SIZE * 4, GRID_SIZE * 4]} />
                <meshStandardMaterial color="#3b82f6" roughness={0.1} metalness={0.5} opacity={0.8} transparent />
            </mesh>
        </group>
    )
};


// --- 3. Main Map Component ---

const RoadMarkings = React.memo(({ x, y, grid, yOffset }: { x: number; y: number; grid: Grid; yOffset: number }) => {
  const lineMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fbbf24' }), []);
  const lineGeo = useMemo(() => new THREE.PlaneGeometry(0.1, 0.5), []);

  const hasUp = y > 0 && grid[y - 1][x].buildingType === BuildingType.Road;
  const hasDown = y < GRID_SIZE - 1 && grid[y + 1][x].buildingType === BuildingType.Road;
  const hasLeft = x > 0 && grid[y][x - 1].buildingType === BuildingType.Road;
  const hasRight = x < GRID_SIZE - 1 && grid[y][x + 1].buildingType === BuildingType.Road;

  const connections = [hasUp, hasDown, hasLeft, hasRight].filter(Boolean).length;
  
  // Isolated road piece: draw a default line
  if (connections === 0) {
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, yOffset, 0]} geometry={lineGeo} material={lineMaterial} />
    );
  }

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, yOffset, 0]}>
      {/* Center point for junctions to fill the gap, lifted slightly to avoid z-fighting */}
      {(hasUp || hasDown) && (hasLeft || hasRight) && (
        <mesh position={[0, 0, 0.005]} material={lineMaterial}>
           <planeGeometry args={[0.12, 0.12]} />
        </mesh>
      )}

      {hasUp && <mesh position={[0, 0.25, 0]} geometry={lineGeo} material={lineMaterial} />}
      {hasDown && <mesh position={[0, -0.25, 0]} geometry={lineGeo} material={lineMaterial} />}
      {hasLeft && <mesh position={[-0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} geometry={lineGeo} material={lineMaterial} />}
      {hasRight && <mesh position={[0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} geometry={lineGeo} material={lineMaterial} />}
    </group>
  );
});

interface GroundTileProps {
    type: BuildingType;
    condition?: TileCondition;
    x: number;
    y: number;
    grid: Grid;
    isPanMode: boolean;
    onHover: (x: number, y: number) => void;
    onLeave: () => void;
    onClick: (x: number, y: number) => void;
}

// Ground Tile: Handles pointer events and forms base terrain
const GroundTile = React.memo(({ type, condition = 'intact', x, y, grid, isPanMode, onHover, onLeave, onClick }: GroundTileProps) => {
  const [wx, _, wz] = gridToWorld(x, y);
  
  let color = '#10b981';
  // Base level for tiles, slightly varying
  let topY = -0.3; 
  let thickness = 0.5;
  
  if (type === BuildingType.None) {
    const noise = getHash(x, y);
    color = noise > 0.7 ? '#059669' : noise > 0.3 ? '#10b981' : '#34d399';
    topY = -0.3 - noise * 0.1; // Slight height variation for grass
  } else if (type === BuildingType.Road) {
    color = condition === 'destroyed' ? '#27272a' : condition === 'damaged' ? '#3f3f46' : '#374151';
    topY = -0.29; // slightly higher
  } else {
    color = condition === 'destroyed' ? '#52525b' : condition === 'damaged' ? '#9ca3af' : '#d1d5db'; // charred concrete when damaged
    topY = -0.28;
  }

  const centerY = topY - thickness/2;

  return (
    <mesh 
        position={[wx, centerY, wz]} 
        receiveShadow castShadow
        onPointerEnter={(e) => { e.stopPropagation(); onHover(x, y); }}
        onPointerOut={(e) => { e.stopPropagation(); onLeave(); }}
        onClick={(e) => {
            if (isPanMode) return;
            e.stopPropagation();
            if (e.button === 0 && e.delta <= 5) onClick(x, y);
        }}
    >
      <boxGeometry args={[1, thickness, 1]} />
      <meshStandardMaterial color={color} flatShading roughness={1} />
      {type === BuildingType.Road && condition !== 'destroyed' && (
        <RoadMarkings x={x} y={y} grid={grid} yOffset={thickness / 2 + 0.001} />
      )}
    </mesh>
  );
});

// Selection/Hover Cursor
const Cursor = ({ x, y, color }: { x: number, y: number, color: string }) => {
  const [wx, _, wz] = gridToWorld(x, y);
  return (
    <mesh position={[wx, -0.25, wz]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial color={color} transparent opacity={0.4} side={THREE.DoubleSide} depthTest={false} />
      <Outlines thickness={0.05} color="white" />
    </mesh>
  );
};

// Expanding shockwave rings when a disaster hits
const DisasterImpactRings = ({ disaster }: { disaster: DisasterEvent | null }) => {
  const groupRef = useRef<THREE.Group>(null);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (disaster) {
      startRef.current = performance.now();
    }
  }, [disaster]);

  useFrame(() => {
    if (!groupRef.current || !disaster) return;
    const elapsed = (performance.now() - startRef.current) / 1000;
    const duration = 1.8;
    const progress = Math.min(elapsed / duration, 1);

    groupRef.current.visible = progress < 1;
    if (progress < 1) {
      const scale = 0.6 + progress * 2.2;
      groupRef.current.children.forEach((child) => {
        const mesh = child as THREE.Mesh;
        mesh.scale.set(scale, scale, 1);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        if (mat) mat.opacity = (1 - progress) * 0.85;
      });
    }
  });

  if (!disaster) return null;
  const ringColor = DISASTER_CONFIGS[disaster.type].color;

  return (
    <group ref={groupRef} raycast={() => null}>
      {disaster.affectedTiles.map((t, idx) => {
        const [wx, _, wz] = gridToWorld(t.x, t.y);
        return (
          <mesh key={`${disaster.id}-${idx}`} position={[wx, -0.22, wz]} rotation={[-Math.PI / 2, 0, 0]} geometry={ringGeo}>
            <meshBasicMaterial color={ringColor} transparent opacity={0.85} side={THREE.DoubleSide} depthTest={false} />
          </mesh>
        );
      })}
    </group>
  );
};

// Damped world shake on disaster impact
const DisasterShakeGroup = ({ disasterId, children }: { disasterId?: string; children: React.ReactNode }) => {
  const groupRef = useRef<THREE.Group>(null);
  const intensityRef = useRef(0);

  useEffect(() => {
    if (disasterId) {
      intensityRef.current = 0.22;
    }
  }, [disasterId]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    if (intensityRef.current > 0.002) {
      const t = state.clock.elapsedTime * 45;
      groupRef.current.position.x = Math.sin(t) * intensityRef.current;
      groupRef.current.position.z = Math.cos(t * 1.3) * intensityRef.current;
      intensityRef.current = MathUtils.damp(intensityRef.current, 0, 6, delta);
    } else if (groupRef.current.position.x !== 0 || groupRef.current.position.z !== 0) {
      groupRef.current.position.set(0, 0, 0);
    }
  });

  return <group ref={groupRef}>{children}</group>;
};


interface IsoMapProps {
  grid: Grid;
  onTileClick: (x: number, y: number) => void;
  hoveredTool: ToolType;
  population: number;
  activeDisaster?: DisasterEvent | null;
  onHoverTileChange?: (tile: TileData | null) => void;
}

const IsoMap: React.FC<IsoMapProps> = ({ grid, onTileClick, hoveredTool, population, activeDisaster = null, onHoverTileChange }) => {
  const [hoveredTile, setHoveredTile] = useState<{x: number, y: number} | null>(null);

  const handleHover = useCallback((x: number, y: number) => {
    setHoveredTile({ x, y });
  }, []);

  const handleLeave = useCallback(() => {
    setHoveredTile(null);
  }, []);

  const currentHoveredData = hoveredTile ? grid[hoveredTile.y]?.[hoveredTile.x] ?? null : null;

  useEffect(() => {
    if (onHoverTileChange) {
      onHoverTileChange(currentHoveredData);
    }
  }, [currentHoveredData, onHoverTileChange]);

  // Preview Logic
  const isPanMode = hoveredTool === 'PAN';
  const isRepairTool = hoveredTool === 'REPAIR';
  const isBulldoze = hoveredTool === BuildingType.None;
  const hoveredCondition = currentHoveredData?.condition ?? 'intact';
  const isHoveredBroken = !!currentHoveredData && currentHoveredData.buildingType !== BuildingType.None && hoveredCondition !== 'intact';

  const showBuildPreview =
    !isPanMode &&
    !isRepairTool &&
    !isBulldoze &&
    hoveredTile &&
    currentHoveredData?.buildingType === BuildingType.None;

  const showRepairPreview =
    isRepairTool &&
    hoveredTile &&
    isHoveredBroken &&
    hoveredCondition === 'destroyed' &&
    currentHoveredData.buildingType !== BuildingType.Road;

  const previewColor = showBuildPreview
    ? BUILDINGS[hoveredTool as BuildingType].color
    : showRepairPreview && currentHoveredData
    ? BUILDINGS[currentHoveredData.buildingType].color
    : 'white';

  const previewPos = hoveredTile ? gridToWorld(hoveredTile.x, hoveredTile.y) : [0,0,0];

  const cursorColor = isBulldoze
    ? '#ef4444'
    : isRepairTool
    ? isHoveredBroken
      ? hoveredCondition === 'damaged'
        ? '#10b981'
        : '#38bdf8'
      : '#64748b'
    : showBuildPreview
    ? '#ffffff'
    : '#000000';

  return (
    <div className={`absolute inset-0 bg-sky-900 touch-none ${isPanMode ? 'cursor-grab active:cursor-grabbing' : ''}`}>
      <Canvas shadows dpr={[1, 1.5]} gl={{ antialias: true }}>
        <OrthographicCamera makeDefault zoom={45} position={[20, 20, 20]} near={-100} far={200} />
        
        <MapControls 
          enableRotate={true}
          enableZoom={true}
          minZoom={20}
          maxZoom={120}
          maxPolarAngle={Math.PI / 2.2}
          minPolarAngle={0.1}
          target={[0,-0.5,0]}
        />

        <ambientLight intensity={0.5} color="#cceeff" />
        <directionalLight
          castShadow
          position={[15, 20, 10]}
          intensity={2}
          color="#fffbeb"
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-15} shadow-camera-right={15}
          shadow-camera-top={15} shadow-camera-bottom={-15}
        >
        </directionalLight>
        <Environment preset="city" />

        <EnvironmentEffects />

        <DisasterShakeGroup disasterId={activeDisaster?.id}>
          <group>
            {grid.map((row, y) =>
              row.map((tile, x) => {
                // Calculate world position once per tile
                const [wx, _, wz] = gridToWorld(x, y);
                const tileCondition = tile.condition ?? 'intact';
                
                return (
                <React.Fragment key={`${x}-${y}`}>
                  <GroundTile 
                      type={tile.buildingType} 
                      condition={tileCondition}
                      x={x} y={y} 
                      grid={grid}
                      isPanMode={isPanMode}
                      onHover={handleHover}
                      onLeave={handleLeave}
                      onClick={onTileClick}
                  />
                  
                  {/* Building visual - apply world position to group to align with ground tile */}
                  <group position={[wx, 0, wz]} raycast={() => null}>
                      {tile.buildingType !== BuildingType.None && (
                        <ProceduralBuilding 
                          type={tile.buildingType} 
                          baseColor={BUILDINGS[tile.buildingType].color} 
                          x={x} y={y} 
                          condition={tileCondition}
                        />
                      )}
                  </group>
                </React.Fragment>
              )})
            )}

            {/* Visual Elements - disable pointer events */}
            <group raycast={() => null}>
              <TrafficSystem grid={grid} />
              <PopulationSystem population={population} grid={grid} />
              <DisasterImpactRings disaster={activeDisaster} />

              {/* Build / Repair Preview */}
              {showBuildPreview && hoveredTile && (
                <group position={[previewPos[0], 0, previewPos[2]]}>
                  <Float speed={3} rotationIntensity={0} floatIntensity={0.1} floatingRange={[0, 0.1]}>
                    <ProceduralBuilding 
                      type={hoveredTool as BuildingType} 
                      baseColor={previewColor} 
                      x={hoveredTile.x} 
                      y={hoveredTile.y} 
                      transparent 
                      opacity={0.7} 
                    />
                  </Float>
                </group>
              )}

              {showRepairPreview && hoveredTile && currentHoveredData && (
                <group position={[previewPos[0], 0.35, previewPos[2]]}>
                  <Float speed={3} rotationIntensity={0} floatIntensity={0.1} floatingRange={[0, 0.1]}>
                    <ProceduralBuilding 
                      type={currentHoveredData.buildingType} 
                      baseColor={previewColor} 
                      x={hoveredTile.x} 
                      y={hoveredTile.y} 
                      transparent 
                      opacity={0.55} 
                    />
                  </Float>
                </group>
              )}

              {/* Highlight */}
              {hoveredTile && !isPanMode && (
                <Cursor 
                  x={hoveredTile.x} 
                  y={hoveredTile.y} 
                  color={cursorColor} 
                />
              )}
            </group>
          </group>
        </DisasterShakeGroup>
        
        <SoftShadows size={10} samples={8} />
      </Canvas>
    </div>
  );
};

export default IsoMap;
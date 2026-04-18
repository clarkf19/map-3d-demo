'use client';

import React, { useMemo, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text, Line, Html } from '@react-three/drei';
import * as THREE from 'three';

interface GraphNode {
  id: string;
  floorY: number;
  floorName: string;
  x: number;
  y: number;
  z: number;
  type: 'corridor' | 'room' | 'staircase' | 'start' | 'exit';
  name?: string;
  neighbors: Set<string>;
}

type MapGraph = Map<string, GraphNode>;

const findPath = (startId: string, endId: string, graph: MapGraph): [number, number, number][] => {
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const q = new Set<string>();

  for (const key of graph.keys()) {
    dist.set(key, Infinity);
    q.add(key);
  }
  dist.set(startId, 0);

  while (q.size > 0) {
    let u: string | null = null;
    let minDist = Infinity;
    for (const key of q) {
      const d = dist.get(key)!;
      if (d < minDist) {
        minDist = d;
        u = key;
      }
    }
    if (!u || minDist === Infinity) break;
    if (u === endId) break;

    q.delete(u);
    const uNode = graph.get(u)!;

    for (const neighbor of uNode.neighbors) {
      if (!q.has(neighbor)) continue;
      const vNode = graph.get(neighbor)!;
      const alt = minDist + Math.hypot(uNode.x - vNode.x, uNode.y - vNode.y, uNode.z - vNode.z);
      if (alt < dist.get(neighbor)!) {
        dist.set(neighbor, alt);
        prev.set(neighbor, u);
      }
    }
  }

  const pathIds: string[] = [];
  let curr: string | undefined = endId;
  while (curr) {
    pathIds.unshift(curr);
    curr = prev.get(curr);
  }

  if (pathIds[0] !== startId) return [];

  return pathIds.map(id => {
    const n = graph.get(id)!;
    return [n.x, n.y + 0.5, n.z];
  });
};

const AnimatedPath = ({ points, sphereRef }: { points: [number, number, number][], sphereRef: React.MutableRefObject<any> }) => {
  const lineRef = useRef<any>(null);
  const progressRef = useRef(0);
  
  const vecPoints = useMemo(() => points.map(p => new THREE.Vector3(...p)), [points]);
  
  const pathCurve = useMemo(() => {
    if (vecPoints.length < 2) return null;
    const lengths = [0];
    let length = 0;
    for (let i = 1; i < vecPoints.length; i++) {
      length += vecPoints[i].distanceTo(vecPoints[i-1]);
      lengths.push(length);
    }
    return { lengths, totalLength: length };
  }, [vecPoints]);

  const getPointAt = React.useCallback((distance: number, target: THREE.Vector3) => {
    if (!pathCurve) return;
    if (distance <= 0) return target.copy(vecPoints[0]);
    if (distance >= pathCurve.totalLength) return target.copy(vecPoints[vecPoints.length - 1]);

    for (let i = 1; i < pathCurve.lengths.length; i++) {
      if (pathCurve.lengths[i] >= distance) {
        const p1 = vecPoints[i - 1];
        const p2 = vecPoints[i];
        const segDist = distance - pathCurve.lengths[i - 1];
        const segLength = pathCurve.lengths[i] - pathCurve.lengths[i - 1];
        const t = segDist / segLength;
        return target.copy(p1).lerp(p2, t);
      }
    }
    return target.copy(vecPoints[vecPoints.length - 1]);
  }, [vecPoints, pathCurve]);

  useEffect(() => {
    if (pathCurve) {
      progressRef.current = 0;
      if (lineRef.current?.material) {
        lineRef.current.material.dashOffset = pathCurve.totalLength;
      }
    }
  }, [pathCurve]);

  useFrame((state, delta) => {
    if (!pathCurve) return;
    const speed = 7;
    
    if (lineRef.current?.material && lineRef.current.material.dashOffset > 0) {
      lineRef.current.material.dashOffset = Math.max(0, lineRef.current.material.dashOffset - delta * speed);
    }

    if (sphereRef.current) {
      if (progressRef.current < pathCurve.totalLength) {
        progressRef.current += delta * speed;
      }
      const currentDist = Math.min(progressRef.current, pathCurve.totalLength);
      getPointAt(currentDist, sphereRef.current.position);
    }
  });

  if (!pathCurve) return null;

  return (
    <group>
      <Line
        ref={lineRef}
        points={vecPoints}
        color="#c9a24c"
        lineWidth={4}
        dashed={true}
        dashSize={pathCurve.totalLength}
        gapSize={pathCurve.totalLength}
        dashOffset={pathCurve.totalLength}
        toneMapped={false}
      />
      <mesh ref={sphereRef}>
        <sphereGeometry args={[0.4, 16, 16]} />
        <meshBasicMaterial color="#ffeba8" toneMapped={false} />
        <pointLight color="#c9a24c" intensity={2} distance={10} />
      </mesh>
    </group>
  );
};

const customParchmentMaterial = new THREE.MeshStandardMaterial({
  color: 0xf5e6c8,
  roughness: 0.9,
  metalness: 0.05,
  side: THREE.DoubleSide
});

customParchmentMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    `#include <common>`,
    `#include <common>
    varying vec2 vMyUv;`
  ).replace(
    `#include <uv_vertex>`,
    `#include <uv_vertex>
    vMyUv = uv;`
  );

  shader.fragmentShader = shader.fragmentShader.replace(
    `#include <common>`,
    `#include <common>
    varying vec2 vMyUv;
    
    vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
    float snoise(vec2 v){
      const vec4 C = vec4(0.211324865405187, 0.366025403784439,
               -0.577350269189626, 0.024390243902439);
      vec2 i  = floor(v + dot(v, C.yy) );
      vec2 x0 = v -   i + dot(i, C.xx);
      vec2 i1;
      i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz;
      x12.xy -= i1;
      i = mod(i, 289.0);
      vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
      + i.x + vec3(0.0, i1.x, 1.0 ));
      vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
        dot(x12.zw,x12.zw)), 0.0);
      m = m*m ;
      m = m*m ;
      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;
      m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
      vec3 g;
      g.x  = a0.x  * x0.x  + h.x  * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }
    `
  ).replace(
    `#include <map_fragment>`,
    `#include <map_fragment>
    
    float noiseVal = snoise(vMyUv * 3.0) * 0.5 + 0.5;
    float noiseVal2 = snoise(vMyUv * 10.0) * 0.5 + 0.5;
    
    vec3 darkEdge = diffuseColor.rgb * 0.82; 
    vec3 lightEdge = diffuseColor.rgb * 1.05; 
    
    diffuseColor.rgb = mix(darkEdge, lightEdge, noiseVal * 0.7 + noiseVal2 * 0.3);
    
    float edgeDistX = abs(vMyUv.x - 0.5) * 2.0;
    float edgeDistY = abs(vMyUv.y - 0.5) * 2.0;
    float edgeDist = max(edgeDistX, edgeDistY);
    float edgeDarkness = smoothstep(0.8, 1.0, edgeDist);
    
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5, edgeDarkness);
    `
  ).replace(
    `#include <normal_fragment_maps>`,
    `#include <normal_fragment_maps>
    
    float eps = 0.01;
    
    float nx = snoise(vMyUv * 3.0 + vec2(eps, 0.0)) - snoise(vMyUv * 3.0 - vec2(eps, 0.0));
    float ny = snoise(vMyUv * 3.0 + vec2(0.0, eps)) - snoise(vMyUv * 3.0 - vec2(0.0, eps));
    
    nx += (snoise(vMyUv * 15.0 + vec2(eps, 0.0)) - snoise(vMyUv * 15.0 - vec2(eps, 0.0))) * 0.3;
    ny += (snoise(vMyUv * 15.0 + vec2(0.0, eps)) - snoise(vMyUv * 15.0 - vec2(0.0, eps))) * 0.3;
    
    vec3 bump = vec3(-nx, -ny, 1.0) * 2.0;
    normal = normalize(normal + bump);
    `
  );
};

const InteractiveRoom = ({ x, floorY, z, name, nodeId, clickHandlerRef, isStartExit = false }: any) => {
  const [hovered, setHovered] = useState(false);
  const scale = hovered ? 1.05 : 1;
  const yOffset = hovered ? 0.1 : 0;
  const textCol = hovered ? "#c9a24c" : "#4a3b2c";
  
  return (
    <group 
       position={[x, floorY + (isStartExit ? 0.1 : 0.4) + yOffset, z]} 
       onClick={(e) => { e.stopPropagation(); clickHandlerRef.current?.(nodeId); }}
       onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
       onPointerOut={(e) => { e.stopPropagation(); setHovered(false); document.body.style.cursor = 'auto'; }}
    >
      <mesh receiveShadow castShadow scale={scale} material={customParchmentMaterial}><boxGeometry args={isStartExit ? [3, 0.2, 3, 8, 1, 8] : [3, 0.8, 3, 16, 1, 16]} /></mesh>
      <mesh visible={false}>
        <boxGeometry args={[4.5, 2, 4.5]} />
      </mesh>
      {name && (
        <Text
          position={[0, isStartExit ? 0.11 : 0.41, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.4}
          color={textCol}
          anchorX="center"
          anchorY="middle"
        >
          {name}
        </Text>
      )}
    </group>
  );
};

const CameraController = ({ viewMode, selectedFloorY, sphereRef, controlsRef, focusPos }: any) => {
  useFrame((state, delta) => {
    if (!controlsRef.current) return;
    
    let targetCameraPos = new THREE.Vector3();
    let targetControlsPos = new THREE.Vector3();
    const lerpSpeed = 2.5; 
    
    if (viewMode === 'global') {
      targetCameraPos.set(40, 60, 80);
      targetControlsPos.set(5, 30, 5);
    } else if (viewMode === 'focus' && focusPos) {
      targetControlsPos.copy(focusPos);
      targetCameraPos.set(focusPos.x + 8, focusPos.y + 12, focusPos.z + 12);
    } else if (viewMode === 'floor' && selectedFloorY !== null) {
      targetCameraPos.set(0, selectedFloorY + 25, 30);
      targetControlsPos.set(0, selectedFloorY, 0);
    } else if (viewMode === 'navigation' && sphereRef.current) {
      const spherePos = sphereRef.current.position;
      targetControlsPos.copy(spherePos);
      targetCameraPos.set(spherePos.x + 8, spherePos.y + 12, spherePos.z + 12);
    }
    
    state.camera.position.lerp(targetCameraPos, delta * lerpSpeed);
    controlsRef.current.target.lerp(targetControlsPos, delta * lerpSpeed);
    controlsRef.current.update();
  });
  
  return null;
};

// --- DATA ---
const floors = [
    { 
      name: 'Ground', 
      y: 0, 
      path: [
        'start:Main Entrance', 
        'forward:3',
        'save',
        'right',
        'forward:4',
        'room:right:SPIT Office',
        'forward:5',
        'room:right:Staircase',
        'forward:5',
        'room:left:Canteen',
        'forward:5',
        'room:left:Restrooms',
        'forward:4',
        'exit:Exit',
        'restore',
        'left',
        'forward:2',
        'room:left:Main Stair',
        'forward:4',
        'room:left:003',
        'forward:4',
        'room:left:002',
        'forward:3',
        'right',
        'forward:5',
        'room:left:001',
        'room:end:2nd Entrance'
      ] 
    },
    { 
      name: '1st', 
      y: 10, 
      path: [
        'start:Center', 
        'forward:2', 
        'room:left:TPO Office', 
        'room:right:104', 
        'forward:2',
        'save',
        'right',
        'forward:5',
        'right',
        'forward:4',
        'room:left:105',
        'forward:4',
        'room:left:106',
        'room:right:107',
        'restore',
        'left',
        'forward:5',
        'left',
        'forward:4',
        'room:left:Staircase',
        'right',
        'forward:4',
        'room:left:103',
        'forward:4',
        'right',
        'forward:4',
        'room:left:102 Staff',
        'forward:3',
        'right',
        'forward:4',
        'room:left:101'
      ] 
    },
    { 
      name: '2nd', 
      y: 20, 
      path: [
        'start:Center', 
        'forward:2', 
        'room:left:Library', 
        'room:right:204', 
        'forward:2',
        'save',
        'right',
        'forward:5',
        'right',
        'forward:4',
        'room:left:205',
        'forward:4',
        'room:left:206',
        'room:right:207',
        'restore',
        'left',
        'forward:5',
        'left',
        'forward:4',
        'room:left:Staircase',
        'right',
        'forward:4',
        'room:left:203',
        'forward:4',
        'right',
        'forward:4',
        'room:left:202',
        'forward:3',
        'right',
        'forward:4',
        'room:left:201'
      ] 
    },
    { 
      name: '3rd', 
      y: 30, 
      path: [
        'start:Staircase', 
        'save',
        'forward:5',
        'room:end:Canteen',
        'restore',
        'save',
        'left',
        'forward:5',
        'room:left:302',
        'room:right:303',
        'right',
        'forward:4',
        'room:end:301',
        'restore',
        'right',
        'forward:4',
        'room:left:304',
        'room:right:305',
        'forward:4',
        'room:left:306',
        'room:right:307',
        'forward:4',
        'room:left:308',
        'room:right:309',
        'forward:4',
        'left',
        'forward:3',
        'right',
        'forward:3',
        'room:right:Alt Staircase',
        'room:left:BEE Lab'
      ] 
    },
    { 
      name: '4th', 
      y: 40, 
      path: [
        'start:Staircase', 
        'save',
        'forward:5',
        'restore',
        'save',
        'left',
        'forward:5',
        'room:left:402',
        'room:right:403',
        'right',
        'forward:4',
        'room:end:401',
        'restore',
        'right',
        'forward:4',
        'room:left:404',
        'room:right:405',
        'forward:4',
        'room:left:406',
        'room:right:407',
        'forward:4',
        'room:left:408',
        'room:right:409',
        'forward:4',
        'left',
        'forward:3',
        'right',
        'forward:3',
        'room:right:Alt Staircase'
      ] 
    },
    { 
      name: '5th', 
      y: 50, 
      path: [
        'start:Staircase', 
        'save',
        'forward:5',
        'restore',
        'save',
        'left',
        'forward:5',
        'room:left:502',
        'room:right:503',
        'right',
        'forward:4',
        'room:end:501',
        'restore',
        'right',
        'forward:4',
        'room:left:504',
        'room:right:505',
        'forward:4',
        'room:left:506',
        'room:right:507',
        'forward:4',
        'room:left:508',
        'room:right:509',
        'forward:4',
        'left',
        'forward:3',
        'right',
        'forward:3',
        'room:right:Alt Staircase',
        'room:left:Apple Lab'
      ] 
    },
    { 
      name: '6th', 
      y: 60, 
      path: [
        'start:Staircase', 
        'save',
        'forward:5',
        'restore',
        'save',
        'left',
        'forward:5',
        'room:left:602',
        'room:right:603',
        'right',
        'forward:4',
        'room:end:601',
        'restore',
        'right',
        'forward:4',
        'room:left:604',
        'room:right:605',
        'forward:4',
        'room:left:606',
        'room:right:607',
        'forward:4',
        'room:left:608',
        'room:right:609',
        'forward:4',
        'left',
        'forward:3',
        'right',
        'forward:3',
        'room:right:Alt Staircase',
        'room:left:Large Faculty Cabin'
      ] 
    },
    { 
      name: '7th', 
      y: 70, 
      path: [
        'start:Staircase', 
        'save',
        'forward:5',
        'restore',
        'left',
        'forward:4',
        'room:left:703',
        'forward:4',
        'room:left:702',
        'right',
        'forward:4',
        'room:end:701'
      ] 
    }
];

export default function AetherMap3D() {
  const [viewMode, setViewMode] = useState<'global' | 'floor' | 'navigation' | 'focus'>('global');
  const [selectedFloorY, setSelectedFloorY] = useState<number | null>(null);
  const controlsRef = useRef<any>(null);
  const sphereRef = useRef<any>(null);
  
  const [startNodeId, setStartNodeId] = useState<string | null>(null);
  const [endNodeId, setEndNodeId] = useState<string | null>(null);
  const [activePath, setActivePath] = useState<[number, number, number][]>([]);
  const [focusPos, setFocusPos] = useState<THREE.Vector3 | null>(null);
  const clickHandlerRef = useRef<((id: string) => void) | undefined>(undefined);

  const { graph, mapElements } = useMemo(() => {
    const graphMap = new Map<string, GraphNode>();
    const elementsArray: React.ReactNode[] = [];
    let kCount = 0;

    const buildFloorElements = (floorName: string, floorY: number, path: string[]) => {
      let x = 0;
      let z = 0;
      let angle = 0;
      let lastNodeId: string | null = null;
      const stack: {x: number, z: number, angle: number, lastNodeId: string | null}[] = [];

      const addCorridor = (length: number) => {
        const dx = Math.cos(angle) * length;
        const dz = Math.sin(angle) * length;
        
        x += dx;
        z += dz;
        
        const nodeId = `${floorName}_corr_${kCount++}`;
        const node: GraphNode = { id: nodeId, floorY, floorName, x, y: floorY, z, type: 'corridor', neighbors: new Set() };
        if (lastNodeId) {
          node.neighbors.add(lastNodeId);
          graphMap.get(lastNodeId)?.neighbors.add(nodeId);
        }
        graphMap.set(nodeId, node);
        lastNodeId = nodeId;

        const cx = x - dx/2;
        const cz = z - dz/2;

        elementsArray.push(
          <group key={nodeId} position={[cx, floorY, cz]} rotation={[0, -angle, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow castShadow material={customParchmentMaterial}><planeGeometry args={[length, 1.5, 16, 4]} /></mesh>
          </group>
        );
      };

      const addRoom = (side: string, name?: string) => {
        let cx = 0, cz = 0;
        if (side === 'left') {
          cx = Math.cos(angle - Math.PI / 2) * 2.5;
          cz = Math.sin(angle - Math.PI / 2) * 2.5;
        } else if (side === 'right') {
          cx = Math.cos(angle + Math.PI / 2) * 2.5;
          cz = Math.sin(angle + Math.PI / 2) * 2.5;
        } else if (side === 'end') {
          cx = Math.cos(angle) * 2.5;
          cz = Math.sin(angle) * 2.5;
        }
        
        const rx = x + cx;
        const rz = z + cz;
        
        const isStair = name?.toLowerCase().includes('stair');
        const nodeId = isStair ? `stair_${name}_${floorName}` : `${floorName}_room_${name || kCount++}`;
        
        let node = graphMap.get(nodeId);
        if (!node) {
          node = { id: nodeId, floorY, floorName, x: rx, y: floorY, z: rz, type: isStair ? 'staircase' : 'room', name, neighbors: new Set() };
          graphMap.set(nodeId, node);
        }
        
        if (lastNodeId) {
          node.neighbors.add(lastNodeId);
          graphMap.get(lastNodeId)?.neighbors.add(nodeId);
        }
        
        elementsArray.push(
          <InteractiveRoom 
            key={nodeId}
            x={rx} floorY={floorY} z={rz} name={name} nodeId={nodeId} clickHandlerRef={clickHandlerRef}
          />
        );
        
        if (side === 'end') {
          x += cx * 2;
          z += cz * 2;
          lastNodeId = nodeId; 
        }
      };

      for (const step of path) {
        const parts = step.split(':');
        const cmd = parts[0];

        if (cmd === 'start' || cmd === 'exit') {
          const name = parts[1];
          const isStair = name?.toLowerCase().includes('stair');
          const nodeId = isStair ? `stair_${name}_${floorName}` : `${floorName}_${cmd}_${name || kCount++}`;
          
          let node = graphMap.get(nodeId);
          if (!node) {
             node = { id: nodeId, floorY, floorName, x, y: floorY, z, type: isStair ? 'staircase' : cmd as any, name, neighbors: new Set() };
             graphMap.set(nodeId, node);
          }

          if (lastNodeId) {
              node.neighbors.add(lastNodeId);
              graphMap.get(lastNodeId)?.neighbors.add(nodeId);
          }
          lastNodeId = nodeId;

          elementsArray.push(
            <InteractiveRoom 
              key={nodeId}
              x={x} floorY={floorY} z={z} name={name} nodeId={nodeId} clickHandlerRef={clickHandlerRef} isStartExit={true}
            />
          );
        } else if (cmd === 'forward') {
          addCorridor(parseFloat(parts[1]));
        } else if (cmd === 'left') {
          angle -= Math.PI / 2;
        } else if (cmd === 'right') {
          angle += Math.PI / 2;
        } else if (cmd === 'room') {
          addRoom(parts[1], parts[2]);
        } else if (cmd === 'save') {
          stack.push({ x, z, angle, lastNodeId });
        } else if (cmd === 'restore') {
          const state = stack.pop();
          if (state) {
            x = state.x;
            z = state.z;
            angle = state.angle;
            lastNodeId = state.lastNodeId;
          }
        }
      }
    };

    floors.forEach(f => buildFloorElements(f.name, f.y, f.path));

    const stairNodes = Array.from(graphMap.values()).filter(n => n.type === 'staircase');
    for(let i=0; i<stairNodes.length; i++){
      for(let j=i+1; j<stairNodes.length; j++){
        if(stairNodes[i].name === stairNodes[j].name) {
           const yDiff = Math.abs(stairNodes[i].floorY - stairNodes[j].floorY);
           if (yDiff === 10) { 
               stairNodes[i].neighbors.add(stairNodes[j].id);
               stairNodes[j].neighbors.add(stairNodes[i].id);
           }
        }
      }
    }

    return { graph: graphMap, mapElements: elementsArray };
  }, []);

  useEffect(() => {
    clickHandlerRef.current = (nodeId: string) => {
      const node = graph.get(nodeId);
      if (!node) return;

      if (!startNodeId) {
        setStartNodeId(nodeId);
        setFocusPos(new THREE.Vector3(node.x, node.y, node.z));
        setViewMode('focus');
      } else if (!endNodeId) {
        setEndNodeId(nodeId);
        const path = findPath(startNodeId, nodeId, graph);
        setActivePath(path);
        setViewMode('navigation');
      } else {
        setStartNodeId(endNodeId);
        setEndNodeId(nodeId);
        const path = findPath(endNodeId, nodeId, graph);
        setActivePath(path);
        setViewMode('navigation');
      }
    };
  }, [startNodeId, endNodeId, graph]);

  return (
    <div className="w-full h-full absolute inset-0 z-0 bg-[#2a1b10] overflow-hidden select-none touch-none" style={{ WebkitTapHighlightColor: 'transparent' }}>
      <div className="absolute bottom-6 inset-x-4 z-10 flex flex-col gap-3 pointer-events-auto max-w-md mx-auto" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex justify-between items-center gap-2">
          <button onClick={() => setViewMode('global')} className={`flex-1 py-3 px-4 rounded-xl text-sm font-bold shadow-lg transition-all backdrop-blur-md border ${viewMode === 'global' ? 'bg-[#c9a24c] text-[#2a1b10] border-[#c9a24c]' : 'bg-black/40 text-[#f5e6c8] border-white/10 active:bg-black/60'}`}>
            Global
          </button>
          <button onClick={() => setViewMode('navigation')} className={`flex-1 py-3 px-4 rounded-xl text-sm font-bold shadow-lg transition-all backdrop-blur-md border ${viewMode === 'navigation' ? 'bg-[#c9a24c] text-[#2a1b10] border-[#c9a24c]' : 'bg-black/40 text-[#f5e6c8] border-white/10 active:bg-black/60'}`}>
            Navigate
          </button>
        </div>
        
        <div className="flex overflow-x-auto gap-2 py-1 snap-x hide-scrollbar">
          {floors.map((f) => (
            <button 
              key={f.name} 
              onClick={() => { setViewMode('floor'); setSelectedFloorY(f.y); }} 
              className={`snap-center shrink-0 px-4 py-2 text-sm font-semibold rounded-full shadow-md transition-all backdrop-blur-md border ${viewMode === 'floor' && selectedFloorY === f.y ? 'bg-[#c9a24c] text-[#2a1b10] border-[#c9a24c]' : 'bg-black/40 text-[#f5e6c8] border-white/10 active:bg-black/60'}`}
            >
              {f.name}
            </button>
          ))}
        </div>

        {(startNodeId || endNodeId) && (
          <button onClick={() => { setStartNodeId(null); setEndNodeId(null); setActivePath([]); setViewMode('global'); }} className="w-full py-3 rounded-xl text-sm font-bold shadow-lg transition-all backdrop-blur-md border bg-red-500/90 text-white border-red-500/50 active:bg-red-600">
            Clear Route
          </button>
        )}
      </div>
      <Canvas
        shadows
        camera={{ position: [40, 60, 80], fov: 50 }}
        style={{ background: 'radial-gradient(circle at center, #ebd5ab 0%, #a88a56 100%)' }}
      >
        <fog attach="fog" args={['#a88a56', 60, 160]} />
        <CameraController viewMode={viewMode} selectedFloorY={selectedFloorY} sphereRef={sphereRef} controlsRef={controlsRef} focusPos={focusPos} />
        <ambientLight color="#ffebd6" intensity={0.5} />
        <directionalLight 
          color="#ffdfb0"
          position={[-30, 60, -30]} 
          intensity={1.8} 
          castShadow 
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-50}
          shadow-camera-right={50}
          shadow-camera-top={50}
          shadow-camera-bottom={-50}
          shadow-bias={-0.0005}
        />
        <pointLight color="#d9b3ff" position={[40, 30, 40]} intensity={0.8} distance={100} />

        <OrbitControls 
          ref={controlsRef}
          enableZoom={true} 
          enableRotate={true} 
          maxPolarAngle={Math.PI / 2.1} 
        />
        
        {floors.map((floor) => (
          <group key={floor.name} position={[0, 0, 0]}>
            <Text
              position={[-3, floor.y, 0]}
              fontSize={1.5}
              color="#4a3b2c"
              anchorX="right"
              anchorY="bottom"
            >
              {floor.name}
            </Text>
          </group>
        ))}
        {mapElements}

        {startNodeId && graph.get(startNodeId) && (
          <Html position={[graph.get(startNodeId)!.x, graph.get(startNodeId)!.y + 1.5, graph.get(startNodeId)!.z]} center>
            <div className="bg-[#2a1b10] border border-[#c9a24c] text-[#f5e6c8] px-3 py-1 rounded-full text-xs font-serif whitespace-nowrap shadow-lg">
              Start: {graph.get(startNodeId)!.name || 'Here'}
            </div>
          </Html>
        )}
        {endNodeId && graph.get(endNodeId) && (
          <Html position={[graph.get(endNodeId)!.x, graph.get(endNodeId)!.y + 1.5, graph.get(endNodeId)!.z]} center>
            <div className="bg-[#c9a24c] text-[#2a1b10] font-bold px-3 py-1 rounded-full text-xs font-serif whitespace-nowrap shadow-lg">
              Destination: {graph.get(endNodeId)!.name || 'Here'}
            </div>
          </Html>
        )}

        <AnimatedPath points={activePath} sphereRef={sphereRef} />
      </Canvas>
      <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_150px_rgba(60,30,10,0.8)] mix-blend-multiply" />
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(255,230,180,0.15)_0%,transparent_60%)] mix-blend-overlay" />
    </div>
  );
}

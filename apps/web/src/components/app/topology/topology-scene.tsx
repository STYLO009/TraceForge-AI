"use client";

import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { healthColor, type Graph } from "@/components/app/topology/topology-graph";

/**
 * Interactive 3D topology — one InstancedMesh for every node (single draw
 * call), one LineSegments for every edge, per-frame colour/scale updates with
 * ZERO allocations in the loop (dummy object + colour are module/component
 * scoped). The failure wave is a shared time accumulator, so replaying it
 * costs no re-render.
 *
 * Optimization notes (same playbook as neural-orb-scene):
 * - dpr clamp [1, 1.75], frameloop "never" while the tab is hidden
 * - geometries/materials disposed on unmount
 * - auto-rotation via OrbitControls (damping), clamped polar angle
 */

/* ------------------------------------------------------------ wave timing */

const DEPTH_STEP = 0.45; // seconds between BFS hops
const CYCLE = 9.5; // seconds before the wave loops again

type WaveState = { t: number; active: boolean };

/* ------------------------------------------------------------ wave runner */

/** Advances the shared wave clock; mounted FIRST so its frame runs first. */
function WaveRunner({ wave, waveKey }: { wave: React.RefObject<WaveState>; waveKey: number }) {
  const startRef = useRef<number | null>(null);
  const keyRef = useRef(waveKey);

  useEffect(() => {
    keyRef.current = waveKey;
  }, [waveKey]);

  useFrame((state) => {
    const now = state.clock.elapsedTime;
    if (startRef.current === null) startRef.current = now;
    let t = now - startRef.current;
    if (t > CYCLE) {
      startRef.current = now;
      t = 0;
    }
    wave.current.t = t;
    wave.current.active = true;
  });

  return null;
}

/* ------------------------------------------------------------------ nodes */

function Nodes({
  graph,
  depths,
  wave,
  epicentre,
  selected,
  hovered,
  onSelect,
  onHover,
}: {
  graph: Graph;
  depths: Float32Array;
  wave: React.RefObject<WaveState>;
  epicentre: number;
  selected: number;
  hovered: number;
  onSelect: (i: number) => void;
  onHover: (i: number) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = graph.nodes.length;

  const geometry = useMemo(() => new THREE.SphereGeometry(1, 22, 16), []);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.32,
        metalness: 0.2,
        emissive: new THREE.Color("#8b5cf6"),
        emissiveIntensity: 0.08,
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  // pre-baked base colours (no allocation per frame)
  const baseColors = useMemo(() => {
    const arr = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      c.set(healthColor(graph.nodes[i]!.status));
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    return arr;
  }, [graph, count]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const white = useMemo(() => new THREE.Color("#ffffff"), []);
  const violet = useMemo(() => new THREE.Color("#8b5cf6"), []);
  const cyan = useMemo(() => new THREE.Color("#22d3ee"), []);

  // seed instance colours once so instanceColor exists before the first frame
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      color.setRGB(baseColors[i * 3]!, baseColors[i * 3 + 1]!, baseColors[i * 3 + 2]!);
      mesh.setColorAt(i, color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [baseColors, count, color]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const t = wave.current.active ? wave.current.t : -1;
    let peak = 0;

    for (let i = 0; i < count; i++) {
      // --- failure wave flash (BFS-staggered) --------------------------
      let flash = 0;
      const d = depths[i]!;
      if (t >= 0 && d !== Infinity) {
        const p = (t - d * DEPTH_STEP) / 1.1;
        if (p > 0 && p < 1) flash = Math.sin(Math.PI * p);
      }
      if (flash > peak) peak = flash;

      // --- scale: base × wave × hover × selection ----------------------
      let s = graph.baseScale[i]!;
      s *= 1 + 0.4 * flash;
      if (i === hovered) s *= 1.2;
      if (i === selected) s *= 1.14;

      dummy.position.set(graph.pos[i * 3]!, graph.pos[i * 3 + 1]!, graph.pos[i * 3 + 2]!);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      // --- colour: base → white on flash, violet epicentre/selection -----
      color.setRGB(baseColors[i * 3]!, baseColors[i * 3 + 1]!, baseColors[i * 3 + 2]!);
      if (flash > 0) color.lerp(white, flash * 0.75);
      if (i === epicentre) color.lerp(violet, 0.82);
      if (i === selected) color.lerp(violet, 0.4);
      else if (i === hovered) color.lerp(cyan, 0.3);
      mesh.setColorAt(i, color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    // one shared emissive uniform breathes with the wave peak
    material.emissiveIntensity += (0.08 + peak * 0.5 - material.emissiveIntensity) * 0.12;
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.instanceId != null) {
      e.stopPropagation();
      onSelect(e.instanceId);
    }
  };

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, count]}
      frustumCulled={false}
      onClick={handleClick}
      onPointerMove={(e) => {
        if (e.instanceId != null) onHover(e.instanceId);
      }}
      onPointerOut={() => onHover(-1)}
    />
  );
}

/* ------------------------------------------------------------------ edges */

function Edges({
  graph,
  depths,
  wave,
}: {
  graph: Graph;
  depths: Float32Array;
  wave: React.RefObject<WaveState>;
}) {
  const edgeCount = graph.edges.length;

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const positions = new Float32Array(edgeCount * 6);
    const colors = new Float32Array(edgeCount * 6);
    graph.edges.forEach(([a, b], i) => {
      positions[i * 6] = graph.pos[a * 3]!;
      positions[i * 6 + 1] = graph.pos[a * 3 + 1]!;
      positions[i * 6 + 2] = graph.pos[a * 3 + 2]!;
      positions[i * 6 + 3] = graph.pos[b * 3]!;
      positions[i * 6 + 4] = graph.pos[b * 3 + 1]!;
      positions[i * 6 + 5] = graph.pos[b * 3 + 2]!;
    });
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, [graph, edgeCount]);

  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  const base = useMemo(() => new THREE.Color("#22d3ee").multiplyScalar(0.34), []);
  const bright = useMemo(() => new THREE.Color("#22d3ee"), []);
  const white = useMemo(() => new THREE.Color("#ffffff"), []);
  const tmp = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const attr = geometry.attributes.color as THREE.BufferAttribute | undefined;
    if (!attr) return;
    const arr = attr.array as Float32Array;
    const t = wave.current.active ? wave.current.t : -1;

    for (let i = 0; i < edgeCount; i++) {
      const [a, b] = graph.edges[i]!;
      const da = depths[a]!;
      const db = depths[b]!;
      const dmin = Math.min(da, db);

      // wave crossing this edge (staggered by the shallower endpoint)
      let intensity = 0;
      if (t >= 0 && dmin !== Infinity) {
        const p = (t - dmin * DEPTH_STEP) / 1.25;
        if (p > 0 && p < 1) intensity = Math.sin(Math.PI * p);
      }

      tmp.copy(base);
      if (intensity > 0) {
        tmp.lerp(bright, intensity);
        tmp.lerp(white, intensity * 0.45);
      }

      arr[i * 6] = tmp.r;
      arr[i * 6 + 1] = tmp.g;
      arr[i * 6 + 2] = tmp.b;
      arr[i * 6 + 3] = tmp.r;
      arr[i * 6 + 4] = tmp.g;
      arr[i * 6 + 5] = tmp.b;
    }
    attr.needsUpdate = true;
  });

  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <primitive object={material} attach="material" />
    </lineSegments>
  );
}

/* ------------------------------------------------------------------ scene */

export default function TopologyScene({
  graph,
  depths,
  waveKey,
  epicentre,
  selected,
  hovered,
  onSelect,
  onHover,
}: {
  graph: Graph;
  depths: Float32Array;
  waveKey: number;
  epicentre: number;
  selected: number;
  hovered: number;
  onSelect: (i: number) => void;
  onHover: (i: number) => void;
}) {
  const wave = useRef<WaveState>({ t: -1, active: false });
  const [visible, setVisible] = useState(true);

  // pause the render loop entirely while the tab is hidden
  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  return (
    <Canvas
      camera={{ position: [0, 2.4, 11.5], fov: 42 }}
      dpr={[1, 1.75]}
      frameloop={visible ? "always" : "never"}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <ambientLight intensity={0.8} />
      <directionalLight position={[6, 10, 6]} intensity={1.3} />
      <directionalLight position={[-8, -4, -6]} intensity={0.45} color="#22d3ee" />

      <WaveRunner wave={wave} waveKey={waveKey} />
      <Edges graph={graph} depths={depths} wave={wave} />
      <Nodes
        graph={graph}
        depths={depths}
        wave={wave}
        epicentre={epicentre}
        selected={selected}
        hovered={hovered}
        onSelect={onSelect}
        onHover={onHover}
      />

      <OrbitControls
        enableDamping
        dampingFactor={0.08}
        enablePan={false}
        minDistance={5}
        maxDistance={20}
        minPolarAngle={0.35}
        maxPolarAngle={2.15}
        autoRotate
        autoRotateSpeed={0.45}
        makeDefault
      />
    </Canvas>
  );
}

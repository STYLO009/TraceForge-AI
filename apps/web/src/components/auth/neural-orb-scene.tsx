"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

/**
 * Procedural neural sphere for the auth screen.
 *
 * Optimization notes:
 * - single BufferGeometry + single PointsMaterial (one draw call for 1200 nodes)
 * - shared material for the wireframe core
 * - adaptive device pixel ratio (dpr clamp), renderer pauses when tab is hidden
 * - geometry/material disposed on unmount (R3F auto-dispose + explicit refs)
 * - reduced-motion renders a single static frame (frameloop="demand")
 */

const NODE_COUNT = 1200;
const VIOLET = new THREE.Color("#8B5CF6");
const CYAN = new THREE.Color("#22D3EE");

type Pointer = { x: number; y: number; active: boolean };

function fibSphere(n: number): Float32Array {
  const arr = new Float32Array(n * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    arr[i * 3] = Math.cos(theta) * radius;
    arr[i * 3 + 1] = y;
    arr[i * 3 + 2] = Math.sin(theta) * radius;
  }
  return arr;
}

function NeuralNodes({
  pointer,
  pulseRef,
  reduced,
}: {
  pointer: React.RefObject<Pointer>;
  pulseRef: React.RefObject<number>;
  reduced: boolean;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const materialRef = useRef<THREE.PointsMaterial>(null);

  const { positions, colors, base } = useMemo(() => {
    const base = fibSphere(NODE_COUNT);
    const positions = new Float32Array(base); // live positions (mutated each frame)
    const colors = new Float32Array(NODE_COUNT * 3);
    const c = new THREE.Color();
    for (let i = 0; i < NODE_COUNT; i++) {
      const t = (base[i * 3 + 1] + 1) / 2; // -1..1 → 0..1
      c.copy(VIOLET).lerp(CYAN, t);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    return { positions, colors, base };
  }, []);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, [positions, colors]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame((state, delta) => {
    const pts = pointsRef.current;
    if (!pts) return;

    if (!reduced) {
      pts.rotation.y += delta * 0.12;
      // cursor-reactive tilt
      const p = pointer.current;
      const targetX = p.active ? -p.y * 0.45 : 0;
      const targetY = p.active ? p.x * 0.35 : 0;
      pts.rotation.x += (targetX - pts.rotation.x) * 0.05;
      pts.rotation.z += (targetY - pts.rotation.z) * 0.05;
    }

    // click pulse — radial wavefront
    const pulse = pulseRef.current;
    if (pulse >= 0 && pulse <= 1) {
      pulseRef.current = pulse + delta * 1.6;
      const wave = Math.sin(Math.PI * Math.min(1, pulseRef.current));
      const arr = geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < NODE_COUNT; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        // stagger the wave by latitude for an organic feel
        const phase = (by + 1) * 0.5;
        const local = Math.max(0, Math.min(1, wave * 1.6 - phase * 0.6));
        const s = 1 + 0.14 * local;
        arr[i * 3] = bx * s;
        arr[i * 3 + 1] = by * s;
        arr[i * 3 + 2] = bz * s;
      }
      geometry.attributes.position.needsUpdate = true;
      if (materialRef.current) {
        materialRef.current.size = 0.045 + 0.02 * wave;
      }
    } else if (pulseRef.current > 1) {
      // reset to rest positions once
      pulseRef.current = -1;
      geometry.attributes.position.array.set(base);
      geometry.attributes.position.needsUpdate = true;
      if (materialRef.current) materialRef.current.size = 0.045;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        ref={materialRef}
        vertexColors
        size={0.045}
        sizeAttenuation
        transparent
        opacity={0.92}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function NeuralCore({ reduced }: { reduced: boolean }) {
  const wireRef = useRef<THREE.Mesh>(null);
  const solidRef = useRef<THREE.Mesh>(null);

  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.62, 1), []);
  const wireMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: VIOLET,
        wireframe: true,
        transparent: true,
        opacity: 0.32,
      }),
    [],
  );
  const solidMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#111827"),
        transparent: true,
        opacity: 0.85,
      }),
    [],
  );

  useEffect(
    () => () => {
      geo.dispose();
      wireMat.dispose();
      solidMat.dispose();
    },
    [geo, wireMat, solidMat],
  );

  useFrame((_, delta) => {
    if (reduced) return;
    if (wireRef.current) wireRef.current.rotation.y -= delta * 0.2;
    if (wireRef.current) wireRef.current.rotation.x += delta * 0.07;
    if (solidRef.current) solidRef.current.rotation.y -= delta * 0.2;
  });

  return (
    <group>
      <mesh ref={solidRef} geometry={geo} material={solidMat} />
      <mesh ref={wireRef} geometry={geo} material={wireMat} scale={1.06} />
    </group>
  );
}

function PointerRig({ pointer }: { pointer: React.RefObject<Pointer> }) {
  const { viewport } = useThree();
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
      pointer.current.active = true;
    };
    const onLeave = () => {
      pointer.current.active = false;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, [pointer, viewport]);
  return null;
}

export default function NeuralOrbScene({ reduced = false }: { reduced?: boolean }) {
  const pointer = useRef<Pointer>({ x: 0, y: 0, active: false });
  const pulseRef = useRef(-1);
  const [visible, setVisible] = useState(true);

  // pause rendering entirely when the tab is hidden
  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  return (
    <Canvas
      camera={{ position: [0, 0, 3.4], fov: 45 }}
      dpr={[1, 1.75]}
      frameloop={reduced ? "demand" : visible ? "always" : "never"}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      onPointerDown={() => {
        pulseRef.current = 0; // fire click pulse
      }}
      aria-label="Interactive neural sphere"
      role="img"
    >
      <PointerRig pointer={pointer} />
      <NeuralNodes pointer={pointer} pulseRef={pulseRef} reduced={reduced} />
      <NeuralCore reduced={reduced} />
    </Canvas>
  );
}

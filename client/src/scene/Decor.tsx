// La salle d'interrogatoire (8 × 8 m) en formes simples, en attendant les modèles Blender.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { tex } from "./textures.ts";
import { useQuality } from "./quality.ts";

const H = 3; // hauteur sous plafond
const S = 4; // demi-largeur de la pièce

function Box(props: { p: [number, number, number]; s: [number, number, number]; c: string; r?: [number, number, number]; e?: string; ei?: number }) {
  return (
    <mesh position={props.p} rotation={props.r ?? [0, 0, 0]} castShadow receiveShadow>
      <boxGeometry args={props.s} />
      <meshStandardMaterial color={props.c} roughness={0.8} emissive={props.e ?? "#000"} emissiveIntensity={props.ei ?? 0} />
    </mesh>
  );
}

function Wanted({ p, r, seed }: { p: [number, number, number]; r: number; seed: number }) {
  return (
    <mesh position={p} rotation={[0, r, (seed % 3 - 1) * 0.05]}>
      <planeGeometry args={[0.45, 0.6]} />
      <meshStandardMaterial map={tex.wanted(seed)} roughness={0.9} />
    </mesh>
  );
}

/** Néon qui grésille au plafond. */
function Neon() {
  const light = useRef<THREE.PointLight>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const quality = useQuality();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const flick = Math.sin(t * 50) > 0.97 || (Math.sin(t * 1.3) > 0.985 && Math.random() < 0.5) ? 0.25 : 1;
    if (light.current) light.current.intensity = 9 * flick;
    if (mat.current) mat.current.emissiveIntensity = 2.2 * flick;
  });
  return (
    <group position={[0, H - 0.08, 0]}>
      <mesh>
        <boxGeometry args={[1.4, 0.06, 0.12]} />
        <meshStandardMaterial ref={mat} color="#fff" emissive="#e8ffe0" emissiveIntensity={2.2} />
      </mesh>
      <pointLight
        ref={light}
        position={[0, -0.3, 0]}
        intensity={9}
        distance={9}
        decay={1.6}
        color="#e6f5d0"
        castShadow={quality === "haute"}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.002}
      />
    </group>
  );
}

/** Lumières rouges et bleues de gyrophare à travers la fenêtre. */
function PoliceLights() {
  const red = useRef<THREE.PointLight>(null);
  const blue = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 3;
    if (red.current) red.current.intensity = Math.max(0, Math.sin(t)) * 6;
    if (blue.current) blue.current.intensity = Math.max(0, -Math.sin(t)) * 6;
  });
  return (
    <group position={[S - 0.4, 1.7, -1.6]}>
      <pointLight ref={red} color="#ff2020" distance={6} decay={1.5} position={[0.2, 0, -0.4]} />
      <pointLight ref={blue} color="#2050ff" distance={6} decay={1.5} position={[0.2, 0, 0.4]} />
    </group>
  );
}

function Chair({ seat, angle }: { seat: number; angle: number }) {
  const r = 1.95;
  return (
    <group position={[Math.sin(angle) * r, 0, Math.cos(angle) * r]} rotation={[0, angle + Math.PI, 0]} key={seat}>
      <Box p={[0, 0.45, 0]} s={[0.5, 0.06, 0.5]} c="#4a3a2a" />
      <Box p={[0, 0.85, -0.23]} s={[0.5, 0.75, 0.05]} c="#4a3a2a" />
      {[
        [-0.21, -0.21],
        [0.21, -0.21],
        [-0.21, 0.21],
        [0.21, 0.21],
      ].map(([x, z], i) => (
        <Box key={i} p={[x, 0.22, z]} s={[0.04, 0.45, 0.04]} c="#2a2018" />
      ))}
    </group>
  );
}

export function Decor() {
  return (
    <group>
      {/* Sol, plafond, murs */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[S * 2, S * 2]} />
        <meshStandardMaterial map={tex.floor()} roughness={0.95} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, H, 0]}>
        <planeGeometry args={[S * 2, S * 2]} />
        <meshStandardMaterial map={tex.ceiling()} roughness={1} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          position={[Math.sin((i * Math.PI) / 2) * S, H / 2, Math.cos((i * Math.PI) / 2) * S]}
          rotation={[0, (i * Math.PI) / 2 + Math.PI, 0]}
          receiveShadow
        >
          <planeGeometry args={[S * 2, H]} />
          <meshStandardMaterial map={tex.wall()} roughness={0.95} side={THREE.FrontSide} />
        </mesh>
      ))}

      <Neon />
      <PoliceLights />
      <ambientLight intensity={0.35} color="#9aa08a" />
      <hemisphereLight args={["#a0a890", "#2a2018", 0.35]} />

      {/* Table ronde */}
      <group>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.35, 1.35, 0.08, 48]} />
          <meshStandardMaterial map={tex.wood()} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.4, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.2, 0.75, 16]} />
          <meshStandardMaterial color="#3a2414" />
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.55, 0.6, 0.06, 24]} />
          <meshStandardMaterial color="#2a1a0e" />
        </mesh>
      </group>
      {Array.from({ length: 6 }, (_, i) => (
        <Chair key={i} seat={i} angle={(-i * Math.PI) / 3} />
      ))}

      {/* Miroir sans tain (mur nord) */}
      <group position={[0, 1.55, -S + 0.02]}>
        <Box p={[0, 0, 0]} s={[2.6, 1.3, 0.04]} c="#1c1c1c" />
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[2.4, 1.1]} />
          <meshStandardMaterial color="#1a2228" metalness={0.9} roughness={0.12} />
        </mesh>
      </group>

      {/* Fenêtre à stores (mur est) */}
      <group position={[S - 0.02, 1.7, -1.6]} rotation={[0, -Math.PI / 2, 0]}>
        <Box p={[0, 0, 0]} s={[1.3, 1.1, 0.06]} c="#2a2a30" />
        <mesh position={[0, 0, 0.035]}>
          <planeGeometry args={[1.15, 0.95]} />
          <meshStandardMaterial color="#10141e" emissive="#0a0c18" />
        </mesh>
        {Array.from({ length: 9 }, (_, i) => (
          <Box key={i} p={[0, 0.42 - i * 0.105, 0.07]} s={[1.2, 0.03, 0.02]} c="#c8c0a8" r={[0.5, 0, 0]} />
        ))}
      </group>

      {/* Avis de recherche */}
      <Wanted p={[-1.6, 1.7, -S + 0.03]} r={0} seed={1} />
      <Wanted p={[1.6, 1.75, -S + 0.03]} r={0} seed={2} />
      <Wanted p={[-S + 0.03, 1.6, 0.6]} r={Math.PI / 2} seed={3} />
      <Wanted p={[S - 0.03, 1.65, 1.3]} r={-Math.PI / 2} seed={4} />

      {/* Mur d'enquête (mur ouest) */}
      <mesh position={[-S + 0.03, 1.6, -1.6]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.7, 1.05]} />
        <meshStandardMaterial map={tex.corkboard()} roughness={1} />
      </mesh>

      {/* Portrait officiel + drapeau (mur sud) */}
      <group position={[-1.6, 1.85, S - 0.03]} rotation={[0, Math.PI, 0]}>
        <Box p={[0, 0, -0.01]} s={[0.56, 0.68, 0.03]} c="#8a6a2a" />
        <mesh position={[0, 0, 0.01]}>
          <planeGeometry args={[0.46, 0.58]} />
          <meshStandardMaterial map={tex.portrait()} />
        </mesh>
        {["#1f3fa0", "#f0f0f0", "#d02020"].map((c, i) => (
          <mesh key={c} position={[0.55 + i * 0.16, 0.05, 0.01]} rotation={[0, 0, 0.04]}>
            <planeGeometry args={[0.16, 0.5]} />
            <meshStandardMaterial color={c} side={THREE.DoubleSide} />
          </mesh>
        ))}
        <Box p={[0.47, -0.05, 0.02]} s={[0.02, 0.9, 0.02]} c="#c0a040" />
      </group>

      {/* Porte entrouverte + cellule (mur sud) */}
      <group position={[1.6, 0, S - 0.02]} rotation={[0, Math.PI, 0]}>
        <Box p={[0, 1.05, -0.01]} s={[1.0, 2.1, 0.02]} c="#0a0a0a" />
        <Box p={[0.35, 1.05, 0.25]} s={[0.06, 2.0, 0.9]} c="#5a5a50" r={[0, 0.5, 0]} />
        {Array.from({ length: 7 }, (_, i) => (
          <Box key={i} p={[-0.38 + i * 0.12, 1.05, -0.6]} s={[0.025, 2.0, 0.025]} c="#777" />
        ))}
        <pointLight position={[0, 2.2, -0.9]} color="#ffb060" intensity={1.2} distance={2.5} />
      </group>

      {/* Coin bureau : bureau, dossiers, Minitel */}
      <group position={[-2.9, 0, 2.6]} rotation={[0, Math.PI / 2, 0]}>
        <Box p={[0, 0.74, 0]} s={[1.4, 0.05, 0.7]} c="#5a4530" />
        <Box p={[-0.62, 0.36, 0]} s={[0.08, 0.72, 0.65]} c="#4a3828" />
        <Box p={[0.62, 0.36, 0]} s={[0.08, 0.72, 0.65]} c="#4a3828" />
        {[0, 1, 2, 3].map((i) => (
          <Box key={i} p={[-0.4, 0.79 + i * 0.045, 0.05 + (i % 2) * 0.02]} s={[0.32, 0.04, 0.24]} c={["#d8c890", "#c8b880", "#e0d0a0", "#b8a070"][i]} r={[0, i * 0.1, 0]} />
        ))}
        <group position={[0.3, 0.77, 0]}>
          <Box p={[0, 0.14, 0]} s={[0.36, 0.28, 0.3]} c="#c8bca0" />
          <mesh position={[0, 0.16, 0.152]}>
            <planeGeometry args={[0.28, 0.2]} />
            <meshStandardMaterial map={tex.minitel()} emissive="#1a5a1a" emissiveIntensity={0.6} />
          </mesh>
          <Box p={[0, 0.02, 0.24]} s={[0.34, 0.03, 0.14]} c="#b0a488" r={[0.15, 0, 0]} />
        </group>
      </group>

      {/* Coin détente miteux : machine à café, distributeur, canapé, plante morte */}
      <group position={[2.9, 0, 2.9]}>
        <Box p={[0, 0.9, 0]} s={[0.55, 1.8, 0.5]} c="#7a1e1e" r={[0, -Math.PI / 4, 0]} />
        <mesh position={[-0.18, 1.1, 0.2]} rotation={[0, -Math.PI / 4, 0]}>
          <planeGeometry args={[0.3, 0.9]} />
          <meshStandardMaterial color="#e8d070" emissive="#504010" />
        </mesh>
      </group>
      <group position={[3.5, 0, 1.6]} rotation={[0, -Math.PI / 2, 0]}>
        <Box p={[0, 0.65, 0]} s={[0.45, 0.5, 0.4]} c="#2a2a2a" />
        <Box p={[0, 0.2, 0]} s={[0.5, 0.4, 0.45]} c="#5a5a5a" />
        <Box p={[0, 0.98, 0.05]} s={[0.12, 0.15, 0.12]} c="#eeeeee" />
        <mesh position={[0.1, 0.72, 0.21]}>
          <circleGeometry args={[0.03, 12]} />
          <meshStandardMaterial color="#f00" emissive="#f00" emissiveIntensity={2} />
        </mesh>
      </group>
      <group position={[0.5, 0, 3.45]}>
        <Box p={[0, 0.25, 0]} s={[1.6, 0.4, 0.7]} c="#5a4a3a" />
        <Box p={[0, 0.6, 0.28]} s={[1.6, 0.5, 0.15]} c="#544434" />
        <Box p={[0.3, 0.48, -0.05]} s={[0.35, 0.08, 0.3]} c="#7a6a2a" r={[0, 0.3, 0]} />
      </group>
      <group position={[-3.4, 0, -3.4]}>
        <mesh position={[0, 0.18, 0]}>
          <cylinderGeometry args={[0.15, 0.12, 0.36, 12]} />
          <meshStandardMaterial color="#8a4a2a" />
        </mesh>
        {[0, 1, 2].map((i) => (
          <Box key={i} p={[0, 0.5, 0]} s={[0.02, 0.4, 0.02]} c="#5a4a20" r={[0.4 * Math.cos(i * 2), 0, 0.5 * Math.sin(i * 2)]} />
        ))}
      </group>
    </group>
  );
}

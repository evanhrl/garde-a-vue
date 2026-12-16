// Personnage provisoire (formes simples) assis à sa place, avec ses accessoires.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { CHARACTERS, type CharacterId, type SeatView } from "@gav/shared";
import { seatFacing, seatPos } from "../game.ts";
import { activeFx, useInteractive } from "./interactive.ts";
import { tex } from "./textures.ts";
import { useStore } from "../net/store.ts";

function M({ c, e, ei }: { c: string; e?: string; ei?: number }) {
  return <meshStandardMaterial color={c} roughness={0.75} emissive={e ?? "#000"} emissiveIntensity={ei ?? 0} />;
}

function Accessories({ id }: { id: CharacterId }) {
  const d = CHARACTERS[id];
  switch (id) {
    case "adjudant":
      return (
        <>
          {/* moustache énorme */}
          <mesh position={[0, 1.5, 0.2]}>
            <boxGeometry args={[0.3, 0.05, 0.06]} />
            <M c="#3a2410" />
          </mesh>
          {/* médailles */}
          {[-0.12, -0.04, 0.04, 0.12].map((x) => (
            <mesh key={x} position={[x, 1.12, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 0.01, 10]} />
              <M c={d.accent} e={d.accent} ei={0.3} />
            </mesh>
          ))}
        </>
      );
    case "stagiaire":
      return (
        <mesh position={[0, 1.05, 0.02]}>
          <boxGeometry args={[0.44, 0.38, 0.4]} />
          <M c={d.accent} e={d.accent} ei={0.35} />
        </mesh>
      );
    case "motard":
      return (
        <>
          <mesh position={[0, 1.55, 0.13]}>
            <boxGeometry args={[0.24, 0.06, 0.04]} />
            <M c="#050505" />
          </mesh>
          <mesh position={[0, 1.62, 0]}>
            <sphereGeometry args={[0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 1.8]} />
            <M c={d.accent} />
          </mesh>
        </>
      );
    case "brigadiere":
      return (
        <>
          <mesh position={[0, 1.66, -0.13]}>
            <sphereGeometry args={[0.08, 12, 10]} />
            <M c="#2a1a0a" />
          </mesh>
          <mesh position={[0.18, 0.92, 0.34]} rotation={[-0.4, 0, 0]}>
            <boxGeometry args={[0.12, 0.02, 0.16]} />
            <M c="#3a7a3a" />
          </mesh>
        </>
      );
    case "maitreChien":
      return (
        <>
          <mesh position={[0, 1.18, 0.23]}>
            <cylinderGeometry args={[0.02, 0.02, 0.07, 8]} />
            <M c="#c0c0c0" />
          </mesh>
          {/* chien endormi sous la chaise */}
          <group position={[0.15, 0.1, 0.05]}>
            <mesh>
              <capsuleGeometry args={[0.1, 0.3, 4, 8]} />
              <M c={d.accent} />
            </mesh>
            <mesh position={[0, 0.02, 0.24]}>
              <sphereGeometry args={[0.09, 10, 8]} />
              <M c={d.accent} />
            </mesh>
          </group>
        </>
      );
    case "radar":
      return (
        <>
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, 1.12, 0.25]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.035, 0.035, 0.1, 10]} />
              <M c="#1a1a1a" />
            </mesh>
          ))}
          <mesh position={[-0.28, 0.92, 0.3]}>
            <cylinderGeometry args={[0.05, 0.05, 0.25, 10]} />
            <M c={d.accent} />
          </mesh>
        </>
      );
  }
}

export function Character({ seat, isCurrent }: { seat: SeatView; isCurrent: boolean }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const hitbox = useRef<THREE.Mesh>(null);
  const kepi = useRef<THREE.Group>(null);
  const allBubbles = useStore((s) => s.bubbles);
  const bubbles = allBubbles.filter((b) => b.playerId === seat.id && b.until > performance.now());
  const charId = seat.character ?? "stagiaire";
  const d = CHARACTERS[charId];
  const [x, , z] = seatPos(seat.seat, 2.0);

  useInteractive(hitbox, seat.alive ? { kind: "player", id: seat.id } : null);

  useFrame(({ clock }) => {
    if (!body.current || !kepi.current) return;
    const t = clock.elapsedTime + seat.seat;
    // Respiration / balancement
    let lean = 0;
    let shake = 0;
    let kepiUp = 0;
    const hit = activeFx("shot", 2200, (e) => e.finalTargetId === seat.id && e.live);
    if (hit && hit.elapsed > 700) {
      const k = Math.min(1, (hit.elapsed - 700) / 250) * Math.max(0, 1 - (hit.elapsed - 950) / 1200);
      lean = -0.5 * k;
      kepiUp = Math.sin(Math.min(1, (hit.elapsed - 700) / 1000) * Math.PI) * 0.6;
    }
    if (isCurrent && seat.alive) shake = Math.sin(t * 20) * 0.004;
    if (!seat.alive) lean = 0.55; // effondré sur la table, menotté
    body.current.rotation.x = THREE.MathUtils.lerp(body.current.rotation.x, lean, 0.25);
    body.current.position.y = Math.sin(t * 1.6) * 0.01 + shake;
    kepi.current.position.y = 1.68 + kepiUp;
    kepi.current.rotation.z = kepiUp * 2;
  });

  const [sx, sy, sz] = d.scale;
  return (
    <group ref={root} position={[x, 0, z]} rotation={[0, seatFacing(seat.seat) + Math.PI, 0]}>
      <group rotation={[0, Math.PI, 0]}>
        <group ref={body}>
          {/* corps */}
          <mesh position={[0, 0.95, 0]} scale={[sx, sy, sz]} castShadow>
            <capsuleGeometry args={[0.22, 0.4, 6, 12]} />
            <M c={d.body} />
          </mesh>
          {/* tête */}
          <mesh position={[0, 1.48, 0]} castShadow>
            <sphereGeometry args={[0.18, 16, 14]} />
            <M c={d.skin} />
          </mesh>
          {/* nez caricatural */}
          <mesh position={[0, 1.48, 0.18]}>
            <sphereGeometry args={[0.05, 10, 8]} />
            <M c={d.skin} />
          </mesh>
          {/* yeux */}
          {[-0.07, 0.07].map((ex) => (
            <mesh key={ex} position={[ex, 1.54, 0.16]}>
              <sphereGeometry args={[0.025, 8, 6]} />
              <M c="#111" />
            </mesh>
          ))}
          {/* bras posés sur la table */}
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.27 * sx, 0.95, 0.22]} rotation={[-1.2, 0, side * 0.25]}>
                <capsuleGeometry args={[0.07, 0.35, 4, 8]} />
                <M c={d.body} />
              </mesh>
              <mesh position={[side * 0.2, 0.86, 0.42]}>
                <sphereGeometry args={[0.07, 10, 8]} />
                <M c={d.skin} />
              </mesh>
            </group>
          ))}
          {/* képi */}
          <group ref={kepi} position={[0, 1.68, 0]}>
            {charId !== "motard" && (
              <>
                <mesh>
                  <cylinderGeometry args={[charId === "adjudant" ? 0.1 : 0.15, 0.15, 0.12, 16]} />
                  <M c="#1a2440" />
                </mesh>
                <mesh position={[0, -0.05, 0.12]} rotation={[0.3, 0, 0]}>
                  <boxGeometry args={[0.18, 0.015, 0.1]} />
                  <M c="#0a0a0a" />
                </mesh>
                <mesh position={[0, 0.0, 0.145]}>
                  <boxGeometry args={[0.04, 0.04, 0.01]} />
                  <M c="#d4af37" e="#d4af37" ei={0.3} />
                </mesh>
              </>
            )}
          </group>
          <Accessories id={charId} />
          {/* menottes si éliminé */}
          {!seat.alive && (
            <mesh position={[0, 0.9, 0.42]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.08, 0.015, 8, 16]} />
              <meshStandardMaterial color="#cfcfcf" metalness={0.9} roughness={0.3} />
            </mesh>
          )}
        </group>
      </group>

      {/* zone visable (invisible) */}
      <mesh ref={hitbox} position={[0, 1.15, 0]} visible={false}>
        <boxGeometry args={[0.7, 1.1, 0.6]} />
        <meshBasicMaterial />
      </mesh>

      {/* Gendarme en carton derrière le joueur */}
      {seat.effects.carton && (
        <mesh position={[0.45, 1.0, -0.45]}>
          <planeGeometry args={[0.6, 1.2]} />
          <meshStandardMaterial map={tex.cardboardCop()} transparent alphaTest={0.5} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* Panneau d'élimination */}
      {!seat.alive && (
        <sprite position={[0, 2.05, 0]} scale={[0.6, 0.23, 1]}>
          <spriteMaterial map={tex.sign()} />
        </sprite>
      )}
      {/* Effets en attente visibles par tous */}
      {seat.effects.gardeAVue && (
        <sprite position={[-0.22, 2.0, 0]} scale={[0.22, 0.22, 1]}>
          <spriteMaterial map={tex.icon("🔗", "#9a9aa8")} />
        </sprite>
      )}
      {seat.effects.carnet && (
        <sprite position={[0.22, 2.0, 0]} scale={[0.22, 0.22, 1]}>
          <spriteMaterial map={tex.icon("📒", "#3a7a3a")} />
        </sprite>
      )}

      <Html position={[0, 2.3, 0]} center distanceFactor={6} zIndexRange={[5, 0]}>
        <div className={`nametag ${isCurrent ? "current" : ""} ${!seat.alive ? "dead" : ""}`}>
          {seat.name}
          {!seat.connected && !seat.isBot && <span className="disc"> ⚡ déconnecté</span>}
          {seat.isBot && <span className="bot"> 🤖</span>}
        </div>
        {bubbles.map((b) => (
          <div key={b.id} className="bubble">
            {b.text}
          </div>
        ))}
      </Html>
    </group>
  );
}

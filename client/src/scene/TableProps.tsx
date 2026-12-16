// Ce qui est posé sur la table : pistolet, balles, PV, objets, mains du joueur.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ITEMS, MAX_HP, type ClientView, type ItemId, type SeatView } from "@gav/shared";
import { isMyTurn, itemBlockReason, seatAngle, seatPos } from "../game.ts";
import { getState, useStore } from "../net/store.ts";
import { activeFx, getHovered, useInteractive } from "./interactive.ts";
import { tex } from "./textures.ts";

const TABLE_Y = 0.82;
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpM = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

/** Position d'une tête (pour viser). */
function headPos(seat: number, out: THREE.Vector3) {
  const [x, , z] = seatPos(seat, 2.0);
  return out.set(x, 1.45, z);
}

/** Pistolet automatique (formes simples). Le canon pointe vers -Z local. */
export function Gun({ view }: { view: ClientView }) {
  const g = useRef<THREE.Group>(null);
  const flash = useRef<THREE.PointLight>(null);
  const flashMesh = useRef<THREE.Mesh>(null);

  useFrame(({ camera }) => {
    const grp = g.current;
    if (!grp) return;
    const v = getState().view ?? view;
    const seatOf = (id: string) => v.seats.find((s) => s?.id === id);
    const targetPos = tmpV;
    const lookAt = tmpV2;
    let flashOn = false;

    const shot = activeFx("shot", 2200);
    const myShot = shot && shot.ev.shooterId === v.youId;
    if (shot && myShot) {
      // Mon tir : le pistolet reste dans ma main, tourné vers la cible.
      camera.updateMatrixWorld();
      const self = shot.ev.targetId === v.youId;
      targetPos.set(self ? 0.34 : 0.22, self ? -0.02 : -0.22, self ? -0.42 : -0.6).applyMatrix4(camera.matrixWorld);
      const t = seatOf(shot.elapsed > 750 ? shot.ev.finalTargetId : shot.ev.targetId);
      if (self) lookAt.set(-0.1, 0.02, 0.05).applyMatrix4(camera.matrixWorld);
      else if (t) headPos(t.seat, lookAt);
      if (shot.elapsed > 700 && shot.elapsed < 900) targetPos.y += 0.06;
      flashOn = shot.ev.live && shot.elapsed > 700 && shot.elapsed < 820;
    } else if (shot) {
      const shooter = seatOf(shot.ev.shooterId);
      const target = seatOf(shot.ev.targetId);
      const finalT = seatOf(shot.ev.finalTargetId);
      if (shooter && target) {
        const self = shooter.id === target.id;
        const [sx, , sz] = seatPos(shooter.seat, 1.55);
        targetPos.set(sx, 1.35, sz);
        if (self) {
          // canon tourné vers sa propre tempe
          const [hx, , hz] = seatPos(shooter.seat, 2.0);
          const a = seatAngle(shooter.seat) + Math.PI / 2;
          targetPos.set(hx + Math.sin(a) * 0.35, 1.5, hz + Math.cos(a) * 0.35);
          headPos(shooter.seat, lookAt);
        } else {
          headPos((shot.elapsed > 750 && finalT ? finalT : target).seat, lookAt);
        }
        const recoil = shot.elapsed > 700 && shot.elapsed < 900 ? 0.25 : 0;
        targetPos.y += recoil * 0.3;
        flashOn = shot.ev.live && shot.elapsed > 700 && shot.elapsed < 820;
      }
    } else if (isMyTurn(v)) {
      // En main, devant la caméra : on vise avec le viseur.
      camera.updateMatrixWorld();
      targetPos.set(0.22, -0.22, -0.6).applyMatrix4(camera.matrixWorld);
      lookAt.set(0, 0, -10).applyMatrix4(camera.matrixWorld);
      if (getHovered()?.kind === "self") {
        // On retourne le pistolet vers sa tempe
        targetPos.set(0.34, -0.02, -0.42).applyMatrix4(camera.matrixWorld);
        lookAt.set(-0.1, 0.02, 0.05).applyMatrix4(camera.matrixWorld);
      }
    } else {
      // Posé sur la table, devant le joueur actif (ou au centre)
      const cur = v.game?.currentPlayerId ? seatOf(v.game.currentPlayerId) : undefined;
      if (cur) {
        const [x, , z] = seatPos(cur.seat, 0.85);
        targetPos.set(x, TABLE_Y + 0.04, z);
      } else targetPos.set(0, TABLE_Y + 0.04, 0);
      lookAt.set(0, TABLE_Y + 0.04, 0);
      if (lookAt.distanceTo(targetPos) < 0.01) lookAt.set(0, TABLE_Y + 0.04, -1);
      // le canon vers le centre, couché sur le côté
    }

    grp.position.lerp(targetPos, 0.18);
    tmpM.lookAt(grp.position, lookAt, UP);
    tmpQ.setFromRotationMatrix(tmpM);
    grp.quaternion.slerp(tmpQ, 0.2);

    if (flash.current) flash.current.intensity = flashOn ? 25 : 0;
    if (flashMesh.current) flashMesh.current.visible = flashOn;
  });

  return (
    <group ref={g} position={[0, TABLE_Y + 0.04, 0]}>
      <group scale={0.9}>
        {/* glissière */}
        <mesh position={[0, 0.03, -0.06]} castShadow>
          <boxGeometry args={[0.045, 0.05, 0.22]} />
          <meshStandardMaterial color="#26282c" metalness={0.7} roughness={0.35} />
        </mesh>
        {/* carcasse */}
        <mesh position={[0, -0.005, -0.04]}>
          <boxGeometry args={[0.04, 0.03, 0.17]} />
          <meshStandardMaterial color="#1a1a1c" metalness={0.5} roughness={0.5} />
        </mesh>
        {/* poignée */}
        <mesh position={[0, -0.07, 0.03]} rotation={[0.25, 0, 0]}>
          <boxGeometry args={[0.038, 0.12, 0.05]} />
          <meshStandardMaterial color="#3a2a1a" roughness={0.8} />
        </mesh>
        {/* pontet */}
        <mesh position={[0, -0.04, -0.03]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.022, 0.005, 6, 12, Math.PI]} />
          <meshStandardMaterial color="#1a1a1c" />
        </mesh>
        <mesh ref={flashMesh} position={[0, 0.03, -0.2]} visible={false}>
          <sphereGeometry args={[0.06, 8, 6]} />
          <meshBasicMaterial color="#ffd060" />
        </mesh>
      </group>
      <pointLight ref={flash} position={[0, 0.05, -0.25]} color="#ffb040" intensity={0} distance={5} />
    </group>
  );
}

/** Balles posées sur la table en début de manche, puis ramassées. */
export function RoundBullets() {
  const group = useRef<THREE.Group>(null);
  const meshes = useRef<THREE.Mesh[]>([]);
  useFrame(() => {
    const r = activeFx("round", 4500);
    const grp = group.current;
    if (!grp) return;
    if (!r) {
      grp.visible = false;
      return;
    }
    grp.visible = true;
    const total = r.ev.live + r.ev.blank;
    meshes.current.forEach((m, i) => {
      if (!m) return;
      m.visible = i < total;
      if (i >= total) return;
      const live = i < r.ev.live; // regroupées : réelles puis à blanc (l'ordre réel reste secret)
      (m.material as THREE.MeshStandardMaterial).color.set(live ? "#c41e1e" : "#9a9a9a");
      const appear = Math.min(1, Math.max(0, (r.elapsed - 400 - i * 120) / 200));
      const gather = Math.min(1, Math.max(0, (r.elapsed - 3500) / 700));
      const x = (i - (total - 1) / 2) * 0.09;
      m.position.set(x * (1 - gather), TABLE_Y + 0.05 + (1 - appear) * 0.5 + gather * 0.1, 0);
      m.scale.setScalar(appear * (1 - gather) + 0.001);
    });
  });
  return (
    <group ref={group} visible={false}>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            if (m) meshes.current[i] = m;
          }}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <capsuleGeometry args={[0.018, 0.05, 4, 8]} />
          <meshStandardMaterial color="#c41e1e" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/** 4 tasses de café par joueur : une tasse renversée = 1 PV perdu. */
export function HpCups({ seat }: { seat: SeatView }) {
  const a = seatAngle(seat.seat);
  return (
    <group>
      {Array.from({ length: MAX_HP }, (_, i) => {
        const off = (i - (MAX_HP - 1) / 2) * 0.11;
        const r = 1.12;
        const x = Math.sin(a) * r + Math.cos(a) * off;
        const z = Math.cos(a) * r - Math.sin(a) * off;
        const full = i < seat.hp;
        return (
          <group key={i} position={[x, TABLE_Y + (full ? 0.035 : 0.02), z]} rotation={full ? [0, 0, 0] : [Math.PI / 2, a, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.03, 0.025, 0.07, 12]} />
              <meshStandardMaterial color={full ? "#f0ece0" : "#6a6660"} roughness={0.6} />
            </mesh>
            {full && (
              <mesh position={[0, 0.033, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.026, 12]} />
                <meshStandardMaterial color="#3a1e0e" />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** Pile de dossiers devant un adversaire : on ne voit que le nombre d'objets. */
export function ItemStack({ seat }: { seat: SeatView }) {
  const a = seatAngle(seat.seat) + 0.38;
  const r = 0.98;
  const n = Math.min(seat.itemCount, 10);
  return (
    <group position={[Math.sin(a) * r, TABLE_Y, Math.cos(a) * r]} rotation={[0, a, 0]}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} position={[0, 0.012 + i * 0.022, 0]} rotation={[0, (i % 3) * 0.15, 0]} castShadow>
          <boxGeometry args={[0.16, 0.02, 0.12]} />
          <meshStandardMaterial color={i % 2 ? "#d8c890" : "#c8a868"} />
        </mesh>
      ))}
      {seat.itemCount > 0 && (
        <sprite position={[0, 0.06 + n * 0.022, 0]} scale={[0.16, 0.08, 1]}>
          <spriteMaterial map={tex.label(`× ${seat.itemCount}`, "#2a2218", "#f2e6c8", 128, 64)} />
        </sprite>
      )}
      {seat.effects.gyrophare && <MiniGyro />}
    </group>
  );
}

function MiniGyro() {
  const l = useRef<THREE.PointLight>(null);
  const m = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (l.current) l.current.intensity = 2 + Math.sin(clock.elapsedTime * 12) * 2;
    if (m.current) m.current.rotation.y = clock.elapsedTime * 8;
  });
  return (
    <group position={[0.22, 0.05, 0]}>
      <mesh ref={m}>
        <cylinderGeometry args={[0.04, 0.05, 0.08, 10]} />
        <meshStandardMaterial color="#2a6cf0" emissive="#2a6cf0" emissiveIntensity={1.5} transparent opacity={0.85} />
      </mesh>
      <pointLight ref={l} color="#3070ff" distance={1.5} />
    </group>
  );
}

/** Un objet 3D de mon inventaire, posé devant moi. */
function MyItem({ item, index, pos, view, selected }: { item: ItemId; index: number; pos: [number, number, number]; view: ClientView; selected: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const hit = useRef<THREE.Mesh>(null);
  const def = ITEMS[item];
  useInteractive(hit, { kind: "item", index });
  const blocked = itemBlockReason(view, item);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const h = getHovered();
    const hovered = h?.kind === "item" && h.index === index;
    const lift = hovered || getState().ui.targetItem === index ? 0.05 + Math.sin(clock.elapsedTime * 6) * 0.01 : 0;
    ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, pos[1] + lift, 0.3);
  });
  return (
    <group ref={ref} position={pos}>
      <mesh castShadow>
        {item === "cafe" || item === "lampe" || item === "gyrophare" || item === "ethylotest" ? (
          <cylinderGeometry args={[0.04, 0.045, 0.1, 12]} />
        ) : (
          <boxGeometry args={[0.13, 0.05, 0.1]} />
        )}
        <meshStandardMaterial
          color={def.color}
          roughness={0.6}
          emissive={selected ? "#ffd040" : "#000"}
          emissiveIntensity={selected ? 0.6 : 0}
          transparent
          opacity={blocked && isMyTurn(view) ? 0.45 : 1}
        />
      </mesh>
      <sprite position={[0, 0.11, 0]} scale={[0.09, 0.09, 1]}>
        <spriteMaterial map={tex.icon(def.icon, "#f2e6c8")} transparent opacity={blocked && isMyTurn(view) ? 0.5 : 1} />
      </sprite>
      <mesh ref={hit} position={[0, 0.05, 0]} visible={false}>
        <boxGeometry args={[0.15, 0.2, 0.14]} />
        <meshBasicMaterial />
      </mesh>
    </group>
  );
}

export const ITEMS_ON_TABLE = 6;

/** Mes mains + mes 6 premiers objets + zone « me viser ». */
export function MyPlace({ view, mySeat }: { view: ClientView; mySeat: SeatView }) {
  const selfBox = useRef<THREE.Mesh>(null);
  const targetItem = useStore((s) => s.ui.targetItem);
  useInteractive(selfBox, mySeat.alive ? { kind: "self" } : null);
  const a = seatAngle(mySeat.seat);
  const items = view.myItems.slice(0, ITEMS_ON_TABLE);
  // Objets en arc devant moi
  const itemPos = (i: number): [number, number, number] => {
    const spread = (i - (items.length - 1) / 2) * 0.17;
    const r = 0.95 - Math.abs(spread) * 0.15;
    const ang = a + spread / r;
    return [Math.sin(ang) * r, TABLE_Y + 0.03, Math.cos(ang) * r];
  };
  const [hx, , hz] = seatPos(mySeat.seat, 1.36);
  return (
    <group>
      {items.map((it, i) => (
        <MyItem key={`${i}-${it}`} item={it} index={i} pos={itemPos(i)} view={view} selected={targetItem === i} />
      ))}
      {/* mes mains */}
      {[-1, 1].map((side) => {
        const off = side * 0.22;
        return (
          <mesh key={side} position={[hx + Math.cos(a) * off, TABLE_Y + 0.04, hz - Math.sin(a) * off]} scale={[1, 0.6, 1.3]}>
            <sphereGeometry args={[0.05, 12, 10]} />
            <meshStandardMaterial color="#e7b08a" roughness={0.7} />
          </mesh>
        );
      })}
      {/* zone invisible : regarder ses mains = se viser */}
      <mesh ref={selfBox} position={[hx, TABLE_Y + 0.08, hz]} rotation={[0, a, 0]} visible={false}>
        <boxGeometry args={[0.7, 0.3, 0.35]} />
        <meshBasicMaterial />
      </mesh>
      {!mySeat.alive && (
        <mesh position={[hx, TABLE_Y + 0.05, hz]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.035, 0.008, 8, 16]} />
          <meshStandardMaterial color="#cfcfcf" metalness={0.9} roughness={0.3} />
        </mesh>
      )}
      {mySeat.effects.carton && (
        <mesh position={[seatPos(mySeat.seat, 2.4)[0], 1.0, seatPos(mySeat.seat, 2.4)[2]]} rotation={[0, a, 0]}>
          <planeGeometry args={[0.6, 1.2]} />
          <meshStandardMaterial map={tex.cardboardCop()} transparent alphaTest={0.5} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

/** Animation d'un objet utilisé : il s'élève au-dessus de la table et disparaît. */
export function ItemFx({ view }: { view: ClientView }) {
  const sprite = useRef<THREE.Sprite>(null);
  const mat = useRef<THREE.SpriteMaterial>(null);
  const lastId = useRef<string>("");
  useFrame(() => {
    const s = sprite.current;
    if (!s || !mat.current) return;
    const f = activeFx("item", 1300);
    if (!f) {
      s.visible = false;
      return;
    }
    const seat = view.seats.find((x) => x?.id === f.ev.playerId);
    if (!seat) return;
    const key = `${f.ev.item}`;
    if (lastId.current !== key) {
      mat.current.map = tex.icon(ITEMS[f.ev.item].icon, "#f2e6c8");
      mat.current.needsUpdate = true;
      lastId.current = key;
    }
    const p = f.elapsed / 1300;
    const [x, , z] = seatPos(seat.seat, 0.9);
    s.visible = true;
    s.position.set(x, TABLE_Y + 0.15 + p * 0.5, z);
    s.scale.setScalar(0.18 + p * 0.1);
    mat.current.opacity = 1 - Math.max(0, p - 0.7) / 0.3;
  });
  return (
    <sprite ref={sprite} visible={false}>
      <spriteMaterial ref={mat} transparent />
    </sprite>
  );
}

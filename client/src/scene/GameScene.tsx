// Scène 3D : décor, personnages, table, caméra à la 1re personne et viseur.

import { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { act } from "../actions.ts";
import { EYE_HEIGHT, me, seatAngle, seatPos } from "../game.ts";
import { getState, setUi, useStore } from "../net/store.ts";
import { settings } from "../settings.ts";
import { Character } from "./Character.tsx";
import { Decor } from "./Decor.tsx";
import { getHovered, interactive, setHovered } from "./interactive.ts";
import { useQuality } from "./quality.ts";
import { Gun, HpCups, ItemFx, ItemStack, MyPlace, RoundBullets } from "./TableProps.tsx";
import { sfx } from "../audio/sfx.ts";

const raycaster = new THREE.Raycaster();
const center = new THREE.Vector2(0, 0);

/** Caméra : orbite lente dans les menus, vue à la 1re personne en partie. */
function CameraRig({ firstPerson, seat }: { firstPerson: boolean; seat: number | null }) {
  const { camera, gl } = useThree();
  const yaw = useRef(0);
  const pitch = useRef(-0.18);

  useEffect(() => {
    yaw.current = 0;
    pitch.current = -0.18;
  }, [seat, firstPerson]);

  useEffect(() => {
    if (!firstPerson) return;
    const el = gl.domElement;
    const onMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== el) return;
      const s = 0.0022 * settings.get().sensitivity;
      yaw.current = THREE.MathUtils.clamp(yaw.current - e.movementX * s, -1.9, 1.9);
      pitch.current = THREE.MathUtils.clamp(pitch.current - e.movementY * s, -1.05, 0.6);
    };
    const onDown = (e: MouseEvent) => {
      if (document.pointerLockElement !== el) {
        const { ui } = getState();
        if (!ui.dossierOpen && !ui.chatOpen && !ui.rulesOpen && !ui.settingsOpen) {
          sfx.unlock();
          void el.requestPointerLock();
        }
        return;
      }
      if (e.button === 0) act(getHovered());
      if (e.button === 2) setUi({ targetItem: null });
    };
    const onLock = () => {
      const locked = document.pointerLockElement === el;
      setUi({ locked, ...(locked ? {} : { targetItem: null }) });
    };
    el.addEventListener("mousedown", onDown);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("pointerlockchange", onLock);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    return () => {
      el.removeEventListener("mousedown", onDown);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("pointerlockchange", onLock);
    };
  }, [firstPerson, gl]);

  useFrame(({ clock }) => {
    if (firstPerson && seat !== null) {
      const [x, , z] = seatPos(seat, 1.98);
      camera.position.set(x, EYE_HEIGHT, z);
      const base = seatAngle(seat); // regard vers le centre de la table
      const e = new THREE.Euler(pitch.current, base + yaw.current, 0, "YXZ");
      camera.quaternion.setFromEuler(e);
      // Le viseur
      raycaster.setFromCamera(center, camera);
      const objs = [...interactive.keys()];
      const hits = raycaster.intersectObjects(objs, false);
      setHovered(hits.length ? interactive.get(hits[0].object) ?? null : null);
    } else {
      const t = clock.elapsedTime * 0.06;
      camera.position.set(Math.sin(t) * 3.0, 2.1, Math.cos(t) * 3.0);
      camera.lookAt(0, 0.9, 0);
      setHovered(null);
    }
  });
  return null;
}

export function GameScene() {
  const view = useStore((s) => s.view);
  const quality = useQuality();
  const mySeat = me(view);
  const firstPerson = !!view && view.phase === "playing" && !!mySeat;
  const current = view?.game?.currentPlayerId ?? null;

  return (
    <Canvas
      className="scene"
      shadows={quality === "haute"}
      dpr={quality === "haute" ? [1, 1.5] : [0.75, 1]}
      gl={{ antialias: quality === "haute", powerPreference: "high-performance" }}
      camera={{ fov: 70, near: 0.05, far: 30, position: [0, 2, 3] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <color attach="background" args={["#0b0c0a"]} />
      <fog attach="fog" args={["#141510", 6, 14]} />
      <Decor />
      {view?.seats.map((s) =>
        s && s.id !== view.youId && (s.character || view.phase !== "lobby") ? (
          <Character key={s.id} seat={s} isCurrent={current === s.id} />
        ) : null,
      )}
      {view && view.phase !== "lobby" && (
        <>
          {view.seats.map((s) => (s ? <HpCups key={`hp-${s.id}`} seat={s} /> : null))}
          {view.seats.map((s) => (s && s.id !== view.youId ? <ItemStack key={`it-${s.id}`} seat={s} /> : null))}
          {mySeat && <MyPlace view={view} mySeat={mySeat} />}
          <Gun view={view} />
          <RoundBullets />
          <ItemFx view={view} />
        </>
      )}
      {view?.phase === "lobby" && mySeat?.character && <Character seat={mySeat} isCurrent={false} />}
      <CameraRig firstPerson={firstPerson} seat={mySeat?.seat ?? null} />
    </Canvas>
  );
}

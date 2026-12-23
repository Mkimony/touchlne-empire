import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PlayerAction } from '../engine/types.ts';

type ModelKind = 'striker' | 'keeper';

const SOURCES: Record<ModelKind, string> = {
  striker: '/models/striker.glb',
  keeper: '/models/keeper.glb',
};

const SKINS = [0xf2c9a6, 0xe4b28a, 0xc88d5d, 0xa86c3e, 0x8a5630, 0x5c391e];
const HAIRS = [0x140e0a, 0x2c1c12, 0x4b321f, 0x7c5a32, 0xb88b4a, 0x3b3b39];

const loader = new GLTFLoader();
const cachedGltf: Partial<Record<ModelKind, GLTF>> = {};
const inflight: Partial<Record<ModelKind, Promise<GLTF | null>>> = {};

function loadCharacterGltf(kind: ModelKind): Promise<GLTF | null> {
  if (cachedGltf[kind]) return Promise.resolve(cachedGltf[kind]!);
  if (inflight[kind]) return inflight[kind]!;
  inflight[kind] = loader
    .loadAsync(SOURCES[kind])
    .then((gltf) => {
      cachedGltf[kind] = gltf;
      return gltf;
    })
    .catch((err) => {
      console.warn(`[characters3d] failed to load ${SOURCES[kind]}`, err);
      return null;
    });
  return inflight[kind]!;
}

export function preloadCharacters3D(): void {
  void loadCharacterGltf('striker');
  void loadCharacterGltf('keeper');
}

function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function contrastText(hex: number): string {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return r * 0.299 + g * 0.587 + b * 0.114 > 145 ? '#0B111B' : '#F8FAFC';
}

function makeKitNumberTexture(num: number, jerseyHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = contrastText(jerseyHex);
    g.font = '800 84px "Barlow Condensed", "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(num), 64, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface PlayerKitColors {
  primaryHex: number;
  secondaryHex: number;
  gkHex: number;
}

export interface PlayerRig3D {
  root: THREE.Group;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  shadow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  yellowPip: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  isGK: boolean;
  updateAnimation: (dt: number, speedMps: number, action: PlayerAction, diveRight?: boolean) => void;
  dispose: () => void;
}

export function createPlayerRig3D(opts: {
  id: string;
  teamIndex: 0 | 1;
  slotIndex: number;
  num: number;
  isGK: boolean;
  kit: PlayerKitColors;
  shadowGeo: THREE.CircleGeometry;
  ringGeo: THREE.RingGeometry;
  isSoftwareGl: boolean;
}): PlayerRig3D {
  const { teamIndex, slotIndex, num, isGK, kit, shadowGeo, ringGeo, isSoftwareGl } = opts;

  const root = new THREE.Group();
  const ownedMats: THREE.Material[] = [];
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedTex: THREE.Texture[] = [];

  const jerseyColor = isGK ? kit.gkHex : kit.primaryHex;
  const shortsColor = isGK ? 0x14181c : kit.secondaryHex;
  const socksColor = isGK ? kit.gkHex : kit.primaryHex;
  const trimColor = isGK ? 0xffffff : kit.secondaryHex;

  const seed = slotIndex * 7 + teamIndex * 13 + num;
  const skinColor = SKINS[(slotIndex * 5 + teamIndex * 3 + num) % SKINS.length];
  const hairColor = HAIRS[(slotIndex * 3 + teamIndex * 5 + num) % HAIRS.length];
  const hairVariant = (slotIndex * 5 + teamIndex * 3) % 8;
  const bodyScale = 0.96 + hash01(seed * 2.3 + 11.7) * 0.08;

  // Ground contact shadow
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  ownedMats.push(shadowMat);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Possession ring under feet
  const ringMat = new THREE.MeshBasicMaterial({
    color: teamIndex === 0 ? 0x10b981 : 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ownedMats.push(ringMat);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.visible = false;
  root.add(ring);

  // Subtle floating yellow card indicator above head if booked
  const pipGeo = new THREE.PlaneGeometry(0.28, 0.36);
  const pipMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  ownedGeos.push(pipGeo);
  ownedMats.push(pipMat);
  const yellowPip = new THREE.Mesh(pipGeo, pipMat);
  yellowPip.position.set(0, 2.35, 0);
  yellowPip.visible = false;
  root.add(yellowPip);

  // Lightweight procedural fallback group visible until GLB finishes streaming
  const fallback = new THREE.Group();
  const fTorsoMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.82 });
  const fShortMat = new THREE.MeshStandardMaterial({ color: shortsColor, roughness: 0.88 });
  const fSkinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const fBootMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.45 });
  ownedMats.push(fTorsoMat, fShortMat, fSkinMat, fBootMat);

  const fLegGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.82, 8);
  const fTorsoGeo = new THREE.CylinderGeometry(0.2, 0.17, 0.62, 10);
  const fHeadGeo = new THREE.SphereGeometry(0.14, 10, 8);
  ownedGeos.push(fLegGeo, fTorsoGeo, fHeadGeo);

  const legL = new THREE.Mesh(fLegGeo, fShortMat);
  legL.position.set(0, 0.41, 0.11);
  const legR = new THREE.Mesh(fLegGeo, fShortMat);
  legR.position.set(0, 0.41, -0.11);
  const torso = new THREE.Mesh(fTorsoGeo, fTorsoMat);
  torso.position.set(0, 1.13, 0);
  const head = new THREE.Mesh(fHeadGeo, fSkinMat);
  head.position.set(0, 1.62, 0);
  fallback.add(legL, legR, torso, head);
  root.add(fallback);

  // Rigged GLB state
  let disposed = false;
  let glbReady = false;
  let glbRoot: THREE.Object3D | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  const actions: Record<string, THREE.AnimationAction> = {};
  let currentAction: THREE.AnimationAction | null = null;
  let oneShotAction: THREE.AnimationAction | null = null;
  let prevSimAction: PlayerAction = 'idle';
  let kickCooldown = 0;
  let diveCooldown = 0;

  const playLocomotion = (name: string, fade = 0.18) => {
    const next = actions[name];
    if (!next || currentAction === next) return;
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = false;
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    if (currentAction && currentAction !== next) currentAction.crossFadeTo(next, fade, false);
    currentAction = next;
  };

  const playOneShot = (name: string, fade = 0.1) => {
    const next = actions[name];
    if (!next) return null;
    next.reset();
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    if (currentAction && currentAction !== next) currentAction.crossFadeTo(next, fade, false);
    currentAction = next;
    oneShotAction = next;
    return next;
  };

  const kind: ModelKind = isGK ? 'keeper' : 'striker';
  void loadCharacterGltf(kind).then((gltf) => {
    if (disposed || !gltf) return;

    const model = cloneSkeleton(gltf.scene);
    const numTex = makeKitNumberTexture(num, jerseyColor);
    ownedTex.push(numTex);

    const matMap = new Map<THREE.Material, THREE.Material>();
    const tint = (mat: THREE.Material): THREE.Material => {
      if (matMap.has(mat)) return matMap.get(mat)!;
      const cloned = mat.clone();
      const name = cloned.name || '';
      if (cloned instanceof THREE.MeshStandardMaterial || cloned instanceof THREE.MeshBasicMaterial) {
        if (name === 'kit_jersey') cloned.color.setHex(jerseyColor);
        else if (name === 'kit_shorts') cloned.color.setHex(shortsColor);
        else if (name === 'kit_socks') cloned.color.setHex(socksColor);
        else if (name === 'kit_trim') cloned.color.setHex(trimColor);
        else if (name === 'skin') cloned.color.setHex(skinColor);
        else if (name === 'hair') cloned.color.setHex(hairColor);
        else if (name.startsWith('kit_number')) {
          cloned.map = numTex;
          cloned.color.setHex(0xffffff);
          cloned.transparent = true;
          cloned.alphaTest = 0.02;
          cloned.depthWrite = false;
          cloned.side = THREE.DoubleSide;
        }
        cloned.needsUpdate = true;
      }
      ownedMats.push(cloned);
      matMap.set(mat, cloned);
      return cloned;
    };

    const hairNodes: Array<{ obj: THREE.Object3D; idx: number }> = [];
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = !isSoftwareGl;
        o.receiveShadow = false;
        // Bind pose lives in offset rig space; prevent false frustum culling
        o.frustumCulled = false;
        if (Array.isArray(o.material)) o.material = o.material.map(tint);
        else if (o.material) o.material = tint(o.material);
      }
      const match = (o.name || '').match(/^hair_(\d+)$/);
      if (match) hairNodes.push({ obj: o, idx: Number(match[1]) });
    });

    if (hairNodes.length > 0) {
      const valid = hairNodes.some((h) => h.idx === hairVariant) ? hairVariant : hairNodes[0].idx;
      for (const h of hairNodes) h.obj.visible = h.idx === valid;
    }

    // GLB faces +Z; game engine facing=0 points +X
    const pivot = new THREE.Group();
    pivot.rotation.y = Math.PI / 2;
    pivot.scale.setScalar(bodyScale);
    pivot.add(model);
    root.add(pivot);
    root.remove(fallback);
    glbRoot = model;

    mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    mixer.addEventListener('finished', (ev) => {
      if (ev.action === oneShotAction) {
        oneShotAction = null;
        playLocomotion('Idle', 0.18);
      }
    });

    const idle = actions.Idle;
    if (idle) {
      idle.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      currentAction = idle;
    }
    mixer.update(0);
    model.updateMatrixWorld(true);
    glbReady = true;
  });

  const updateAnimation = (dt: number, speedMps: number, action: PlayerAction, diveRight = true) => {
    if (kickCooldown > 0) kickCooldown -= dt;
    if (diveCooldown > 0) diveCooldown -= dt;

    if (!glbReady || !mixer) {
      // Animate simple procedural fallback while GLB loads
      const swing = speedMps > 0.35 ? Math.sin(performance.now() * 0.012 + num) * Math.min(0.45, speedMps * 0.08) : 0;
      legL.rotation.z = swing;
      legR.rotation.z = -swing;
      return;
    }

    const isKickAction =
      action === 'pass' ||
      action === 'cross' ||
      action === 'shoot' ||
      action === 'clear' ||
      action === 'tackle' ||
      action === 'intercept';
    if (isKickAction && action !== prevSimAction && kickCooldown <= 0 && actions.Kick) {
      playOneShot('Kick', 0.08);
      kickCooldown = 0.55;
    } else if (action === 'gk_dive' && action !== prevSimAction && diveCooldown <= 0) {
      const clipName = diveRight ? 'Dive' : 'DiveLeft';
      if (actions[clipName]) {
        playOneShot(clipName, 0.08);
        diveCooldown = 1.0;
      }
    }
    prevSimAction = action;

    if (!oneShotAction) {
      playLocomotion(speedMps > 0.35 ? 'Run' : 'Idle', 0.18);
    }
    const run = actions.Run;
    if (run) run.setEffectiveTimeScale(THREE.MathUtils.clamp(speedMps / 5.2, 0.72, 1.48));
    const idle = actions.Idle;
    if (idle && currentAction === idle) idle.setEffectiveTimeScale(isGK ? 0.9 : 1.0);

    mixer.update(dt);
  };

  const dispose = () => {
    disposed = true;
    if (mixer) {
      mixer.stopAllAction();
      if (glbRoot) mixer.uncacheRoot(glbRoot);
      mixer = null;
    }
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
    for (const t of ownedTex) t.dispose();
  };

  return { root, ring, shadow, yellowPip, isGK, updateAnimation, dispose };
}

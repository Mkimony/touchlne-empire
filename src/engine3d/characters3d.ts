import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PlayerAction } from '../engine/types.ts';

type ModelKind = 'striker' | 'keeper';

const GLB_SOURCES: Record<ModelKind, string> = {
  striker: '/models/striker.glb',
  keeper: '/models/keeper.glb',
};

const FBX_PLAYER_URL = '/models/fbx/player.fbx';

const FBX_ANIM_URLS = {
  Idle: '/models/fbx/off_idle.fbx',
  JogFwd: '/models/fbx/run_fwd.fbx',
  JogBack: '/models/fbx/jog_back.fbx',
  DribbleDiag: '/models/fbx/dribble_diag.fbx',
  StallBall: '/models/fbx/stall_ball.fbx',
  StrafeLeft: '/models/fbx/strafe_left.fbx',
  StrafeRight: '/models/fbx/strafe_right.fbx',
  Kick: '/models/fbx/kick.fbx',
  KickAlt: '/models/fbx/kick_alt.fbx',
  StrikeJog: '/models/fbx/strike_jog.fbx',
  Header: '/models/fbx/header.fbx',
  Tackle: '/models/fbx/tackle.fbx',
  SlideTackle: '/models/fbx/slide_tackle.fbx',
  Trip: '/models/fbx/trip.fbx',
  Penalty: '/models/fbx/penalty.fbx',
  ThrowIn: '/models/fbx/throw_in.fbx',
  GKIdle: '/models/fbx/gk_idle.fbx',
  GKSidestepL: '/models/fbx/gk_sidestep_l.fbx',
  GKSidestepR: '/models/fbx/gk_sidestep_r.fbx',
  GKDiveL: '/models/fbx/gk_dive_l.fbx',
  GKDiveR: '/models/fbx/gk_dive_r.fbx',
  GKCatch: '/models/fbx/gk_catch.fbx',
  GKBlock: '/models/fbx/gk_block.fbx',
  GKScoop: '/models/fbx/gk_scoop.fbx',
  GKPass: '/models/fbx/gk_pass.fbx',
  GKDropKick: '/models/fbx/gk_drop_kick.fbx',
  GKThrow: '/models/fbx/gk_throw.fbx',
} as const;

type FbxClipName = keyof typeof FBX_ANIM_URLS;

// Subtle tint multipliers over baked skin/hair textures so teammates look varied
const SKIN_TINTS = [0xffffff, 0xf6e6d8, 0xe8cfb8, 0xd4b294, 0xb88f6e, 0x946d50];
const HAIR_TINTS = [0xffffff, 0xcabca8, 0x9e8c78, 0x706050, 0x4b3c30, 0xd8b882];
const BOOT_TINTS = [0xffffff, 0xffe6e6, 0xe6f2ff, 0xfaf0d0, 0xd8d8dc, 0xffeedd];

const FALLBACK_SKINS = [0xf2c9a6, 0xe4b28a, 0xc88d5d, 0xa86c3e, 0x8a5630, 0x5c391e];
const FALLBACK_HAIRS = [0x140e0a, 0x2c1c12, 0x4b321f, 0x7c5a32, 0xb88b4a, 0x3b3b39];

interface FbxBundle {
  model: THREE.Group;
  clips: Partial<Record<FbxClipName, THREE.AnimationClip>>;
  normScale: number;
  groundOffsetY: number;
}

const fbxLoader = new FBXLoader();
const gltfLoader = new GLTFLoader();

let cachedFbxBundle: FbxBundle | null = null;
let inflightFbx: Promise<FbxBundle | null> | null = null;

const cachedGltf: Partial<Record<ModelKind, GLTF>> = {};
const inflightGltf: Partial<Record<ModelKind, Promise<GLTF | null>>> = {};

/**
 * Strips Mixamo/FBX horizontal root motion (X/Z) on root position tracks so
 * players stay locked to the match engine's exact world coordinates while
 * preserving vertical bounce (Y).
 */
function stripHorizontalRootMotion(clip: THREE.AnimationClip, name: string): THREE.AnimationClip {
  const cloned = clip.clone();
  cloned.name = name;

  const cleanedTracks: THREE.KeyframeTrack[] = [];
  for (const track of cloned.tracks) {
    // Strip "mixamo:" prefixes if present so tracks bind to ValveBiped_Bip01_* bones
    if (track.name.includes('mixamo:')) {
      track.name = track.name.replace(/mixamo:/g, '');
    }

    const isRootPos =
      track.name.endsWith('.position') &&
      /skeleton|pelvis|hips/i.test(track.name) &&
      track instanceof THREE.VectorKeyframeTrack;

    if (isRootPos) {
      const vals = track.values;
      if (vals.length >= 3) {
        const baseX = vals[0];
        const baseZ = vals[2];
        for (let i = 0; i < vals.length; i += 3) {
          vals[i] = baseX;
          vals[i + 2] = baseZ;
        }
      }
    }

    // Keep track unless it targets a missing scale distortion on skeleton root
    if (track.name.endsWith('.scale') && /skeleton/i.test(track.name)) continue;
    cleanedTracks.push(track);
  }
  cloned.tracks = cleanedTracks;
  cloned.optimize();
  return cloned;
}

async function loadFbxClip(name: FbxClipName, url: string): Promise<[FbxClipName, THREE.AnimationClip | null]> {
  try {
    const obj = await fbxLoader.loadAsync(url);
    const raw = obj.animations[0];
    if (!raw) return [name, null];
    return [name, stripHorizontalRootMotion(raw, name)];
  } catch (err) {
    console.warn(`[characters3d] failed to load FBX clip ${name} (${url})`, err);
    return [name, null];
  }
}

function loadFbxBundle(): Promise<FbxBundle | null> {
  if (cachedFbxBundle) return Promise.resolve(cachedFbxBundle);
  if (inflightFbx) return inflightFbx;

  inflightFbx = (async () => {
    try {
      const [model, clipEntries] = await Promise.all([
        fbxLoader.loadAsync(FBX_PLAYER_URL),
        Promise.all(
          (Object.entries(FBX_ANIM_URLS) as Array<[FbxClipName, string]>).map(([k, url]) => loadFbxClip(k, url)),
        ),
      ]);

      // Normalize character height to 1.82m and ground feet exactly at y = 0
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      const rawH = Math.max(0.01, size.y);
      const normScale = 1.82 / rawH;
      const groundOffsetY = -box.min.y * normScale;

      const clips: Partial<Record<FbxClipName, THREE.AnimationClip>> = {};
      for (const [k, clip] of clipEntries) {
        if (clip) clips[k] = clip;
      }

      cachedFbxBundle = { model, clips, normScale, groundOffsetY };
      return cachedFbxBundle;
    } catch (err) {
      console.warn('[characters3d] failed to load FBX bundle, falling back to GLB', err);
      return null;
    }
  })();

  return inflightFbx;
}

function loadCharacterGltf(kind: ModelKind): Promise<GLTF | null> {
  if (cachedGltf[kind]) return Promise.resolve(cachedGltf[kind]!);
  if (inflightGltf[kind]) return inflightGltf[kind]!;
  inflightGltf[kind] = gltfLoader
    .loadAsync(GLB_SOURCES[kind])
    .then((gltf) => {
      cachedGltf[kind] = gltf;
      return gltf;
    })
    .catch((err) => {
      console.warn(`[characters3d] failed to load ${GLB_SOURCES[kind]}`, err);
      return null;
    });
  return inflightGltf[kind]!;
}

export function preloadCharacters3D(): void {
  void loadFbxBundle();
}

function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function hexCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function shiftHex(hex: number, mult: number): string {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * mult)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * mult)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * mult)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function contrastText(hex: number): string {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return r * 0.299 + g * 0.587 + b * 0.114 > 148 ? '#0E1A16' : '#F8FAFC';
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

/**
 * Generates a dynamic FIFA-Kit-Creator-layout jersey CanvasTexture matching the
 * exact UV layout of texture_6 / texture_10.png inside player.fbx:
 * - Upper half (y: 0..512): Back torso centered (rotated 180 deg in UV) + sleeves left/right
 * - Lower half (y: 512..1024): Front torso centered (upright) + collar at (512, 512)
 */
function makeFbxJerseyTexture(opts: {
  num: number;
  primaryHex: number;
  secondaryHex: number;
  trimHex: number;
  isGK: boolean;
  styleVariant: number;
}): THREE.CanvasTexture {
  const { num, primaryHex, secondaryHex, trimHex, isGK, styleVariant } = opts;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');

  if (g) {
    const primary = hexCss(primaryHex);
    const primaryDark = shiftHex(primaryHex, 0.86);
    const primaryLight = shiftHex(primaryHex, 1.09);
    const secondary = hexCss(secondaryHex);
    const trim = hexCss(trimHex);
    const numColor = contrastText(primaryHex);
    const outlineColor = numColor === '#F8FAFC' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.4)';

    // Base jersey fill
    g.fillStyle = primary;
    g.fillRect(0, 0, S, S);

    // Subtle fabric texture / kit design accent on torso
    if (!isGK && styleVariant === 1) {
      // Subtle tonal vertical pinstripes
      g.fillStyle = primaryDark;
      for (let x = 350; x < 680; x += 34) {
        g.fillRect(x, 0, 12, S);
      }
    } else if (!isGK && styleVariant === 2) {
      // Subtle diagonal sash sheen
      g.save();
      g.fillStyle = primaryLight;
      g.globalAlpha = 0.25;
      g.fillRect(360, 0, 304, S);
      g.restore();
    }

    // Raglan / contrast sleeves matching the exact FIFA Kit Creator UV outer bands
    // Left sleeve (x: 0..340, y: 0..668) & Right sleeve (x: 684..1024, y: 0..668)
    g.fillStyle = secondary;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(352, 0);
    g.quadraticCurveTo(378, 220, 342, 348);
    g.quadraticCurveTo(382, 425, 458, 480);
    g.lineTo(458, 540);
    g.quadraticCurveTo(375, 595, 344, 668);
    g.lineTo(0, 668);
    g.closePath();
    g.fill();

    g.beginPath();
    g.moveTo(S, 0);
    g.lineTo(672, 0);
    g.quadraticCurveTo(646, 220, 682, 348);
    g.quadraticCurveTo(642, 425, 566, 480);
    g.lineTo(566, 540);
    g.quadraticCurveTo(649, 595, 680, 668);
    g.lineTo(S, 668);
    g.closePath();
    g.fill();

    // Sleeve trim stripes (matching the thin vertical stripes on the UV layout)
    g.fillStyle = trim;
    g.globalAlpha = 0.85;
    g.fillRect(256, 0, 6, 668);
    g.fillRect(762, 0, 6, 668);
    // Sleeve cuff bands near upper edge (y=0..18)
    g.fillRect(0, 0, 178, 16);
    g.fillRect(846, 0, 178, 16);
    g.globalAlpha = 1;

    // GK shoulder padding / chevron highlight
    if (isGK) {
      g.fillStyle = shiftHex(primaryHex, 1.18);
      g.globalAlpha = 0.45;
      g.fillRect(0, 120, 330, 18);
      g.fillRect(694, 120, 330, 18);
      g.globalAlpha = 1;
    }

    // Center collar ring at (512, 512) matching player.fbx UV
    g.save();
    g.fillStyle = secondary;
    g.strokeStyle = trim;
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(512, 514, 48, 38, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();

    // Subtle chest crest on player's left chest (viewer right in upright front UV)
    g.save();
    const cx = 564;
    const cy = 634;
    g.fillStyle = secondary;
    g.strokeStyle = trim;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, 18, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = primary;
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // Subtle minimalist front chest stripe / kit band
    g.save();
    g.fillStyle = secondary;
    g.globalAlpha = 0.22;
    g.fillRect(425, 672, 174, 40);
    g.globalAlpha = 1;
    g.restore();

    // Small front jersey number
    g.save();
    g.font = '800 32px "Barlow Condensed", "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = numColor;
    g.fillText(String(num), 462, 636);
    g.restore();

    // Bold back jersey number (rotated 180° because back UV panel is inverted!)
    g.save();
    g.translate(512, 290);
    g.rotate(Math.PI);
    g.font = '900 132px "Barlow Condensed", "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = outlineColor;
    g.strokeText(String(num), 0, 0);
    g.fillStyle = numColor;
    g.fillText(String(num), 0, 0);
    g.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeFbxShortsTexture(shortsHex: number, trimHex: number): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = hexCss(shortsHex);
    g.fillRect(0, 0, W, H);
    // Subtle waistband + hem trim
    g.fillStyle = shiftHex(shortsHex, 0.8);
    g.fillRect(0, 0, W, 10);
    g.fillStyle = hexCss(trimHex);
    g.globalAlpha = 0.7;
    g.fillRect(0, H - 8, W, 4);
    g.fillRect(124, 14, 4, H - 22);
    g.fillRect(128, 14, 4, H - 22);
    g.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

function makeFbxSocksTexture(socksHex: number, trimHex: number): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = hexCss(socksHex);
    g.fillRect(0, 0, W, H);
    // Vertical stripes matching texture_12.png UV layout + top turnover hoop
    g.fillStyle = hexCss(trimHex);
    g.fillRect(7, 0, 6, H);
    g.fillRect(114, 0, 6, H);
    g.fillRect(136, 0, 6, H);
    g.fillRect(243, 0, 6, H);
    g.globalAlpha = 0.8;
    g.fillRect(0, 8, W, 10);
    g.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

function getSourceMap(mat: THREE.Material): THREE.Texture | null {
  if ('map' in mat && mat.map instanceof THREE.Texture) return mat.map;
  return null;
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
  updateAnimation: (
    dt: number,
    speedMps: number,
    action: PlayerAction,
    diveRight?: boolean,
    localFwd?: number,
    localLeft?: number,
    hasBall?: boolean,
  ) => void;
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
  const skinTint = SKIN_TINTS[(slotIndex * 5 + teamIndex * 3 + num) % SKIN_TINTS.length];
  const hairTint = HAIR_TINTS[(slotIndex * 3 + teamIndex * 5 + num) % HAIR_TINTS.length];
  const bootTint = BOOT_TINTS[(slotIndex * 2 + teamIndex * 7 + num) % BOOT_TINTS.length];
  const fallbackSkin = FALLBACK_SKINS[(slotIndex * 5 + teamIndex * 3 + num) % FALLBACK_SKINS.length];
  const fallbackHair = FALLBACK_HAIRS[(slotIndex * 3 + teamIndex * 5 + num) % FALLBACK_HAIRS.length];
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

  // Floating yellow card indicator above head if booked
  const pipGeo = new THREE.PlaneGeometry(0.28, 0.36);
  const pipMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  ownedGeos.push(pipGeo);
  ownedMats.push(pipMat);
  const yellowPip = new THREE.Mesh(pipGeo, pipMat);
  yellowPip.position.set(0, 2.35, 0);
  yellowPip.visible = false;
  root.add(yellowPip);

  // Lightweight procedural fallback visible until character finishes streaming
  const fallback = new THREE.Group();
  const fTorsoMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.82 });
  const fShortMat = new THREE.MeshStandardMaterial({ color: shortsColor, roughness: 0.88 });
  const fSkinMat = new THREE.MeshStandardMaterial({ color: fallbackSkin, roughness: 0.65 });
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

  // Rigged model state
  let disposed = false;
  let modelReady = false;
  let usingFbx = false;
  let modelRoot: THREE.Object3D | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  const actions: Record<string, THREE.AnimationAction> = {};
  let currentAction: THREE.AnimationAction | null = null;
  let currentClipName = '';
  let oneShotAction: THREE.AnimationAction | null = null;
  let prevSimAction: PlayerAction = 'idle';
  let kickCooldown = 0;
  let diveCooldown = 0;
  let tackleCooldown = 0;
  let kickToggle = 0;

  const playLocomotion = (name: string, fade = 0.16) => {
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
    currentClipName = name;
  };

  const playOneShot = (name: string, fade = 0.08, timeScale = 1) => {
    const next = actions[name];
    if (!next) return null;
    next.reset();
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.enabled = true;
    next.setEffectiveTimeScale(timeScale);
    next.setEffectiveWeight(1);
    next.play();
    if (currentAction && currentAction !== next) currentAction.crossFadeTo(next, fade, false);
    currentAction = next;
    currentClipName = name;
    oneShotAction = next;
    return next;
  };

  const setupGlbFallback = (gltf: GLTF) => {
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
        else if (name === 'skin') cloned.color.setHex(fallbackSkin);
        else if (name === 'hair') cloned.color.setHex(fallbackHair);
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

    const pivot = new THREE.Group();
    pivot.rotation.y = Math.PI / 2;
    pivot.scale.setScalar(bodyScale);
    pivot.add(model);
    root.add(pivot);
    root.remove(fallback);
    modelRoot = model;
    usingFbx = false;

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
      currentClipName = 'Idle';
    }
    mixer.update(0);
    model.updateMatrixWorld(true);
    modelReady = true;
  };

  void loadFbxBundle().then((bundle) => {
    if (disposed) return;
    if (!bundle) {
      const kind: ModelKind = isGK ? 'keeper' : 'striker';
      void loadCharacterGltf(kind).then((gltf) => {
        if (disposed || !gltf) return;
        setupGlbFallback(gltf);
      });
      return;
    }

    const model = cloneSkeleton(bundle.model);
    const jerseyTex = makeFbxJerseyTexture({
      num,
      primaryHex: jerseyColor,
      secondaryHex: isGK ? 0x161b22 : kit.secondaryHex,
      trimHex: isGK ? 0xffffff : teamIndex === 0 ? 0xf8fafc : kit.primaryHex,
      isGK,
      styleVariant: teamIndex % 3,
    });
    const shortsTex = makeFbxShortsTexture(shortsColor, trimColor);
    const socksTex = makeFbxSocksTexture(socksColor, trimColor);
    ownedTex.push(jerseyTex, shortsTex, socksTex);

    const matMap = new Map<THREE.Material, THREE.Material>();
    const mapMaterial = (mat: THREE.Material): THREE.Material => {
      if (matMap.has(mat)) return matMap.get(mat)!;
      const name = mat.name || '';
      const srcMap = getSourceMap(mat);
      let next: THREE.Material;

      if (name === 'texture_6') {
        // Jersey
        next = new THREE.MeshStandardMaterial({
          name,
          map: jerseyTex,
          roughness: 0.84,
          metalness: 0.04,
          side: THREE.FrontSide,
        });
      } else if (name === 'texture_7') {
        // Shorts
        next = new THREE.MeshStandardMaterial({
          name,
          map: shortsTex,
          roughness: 0.86,
          metalness: 0.03,
        });
      } else if (name === 'texture_8') {
        // Socks
        next = new THREE.MeshStandardMaterial({
          name,
          map: socksTex,
          roughness: 0.9,
          metalness: 0.02,
        });
      } else if (name === 'texture_2') {
        // Hair cards with alpha cutout
        if (srcMap) srcMap.colorSpace = THREE.SRGBColorSpace;
        next = new THREE.MeshStandardMaterial({
          name,
          map: srcMap,
          color: hairTint,
          roughness: 0.72,
          metalness: 0.05,
          alphaTest: 0.38,
          side: THREE.DoubleSide,
        });
      } else if (name === 'texture_1' || name === 'texture_3' || name === 'texture_4') {
        // Face, torso/arms skin, legs skin
        if (srcMap) srcMap.colorSpace = THREE.SRGBColorSpace;
        next = new THREE.MeshStandardMaterial({
          name,
          map: srcMap,
          color: skinTint,
          roughness: 0.62,
          metalness: 0.02,
        });
      } else if (name === 'texture_5') {
        // Eyes
        if (srcMap) srcMap.colorSpace = THREE.SRGBColorSpace;
        next = new THREE.MeshStandardMaterial({
          name,
          map: srcMap,
          roughness: 0.12,
          metalness: 0.05,
        });
      } else if (name === 'texture_9') {
        // Boots
        if (srcMap) srcMap.colorSpace = THREE.SRGBColorSpace;
        next = new THREE.MeshStandardMaterial({
          name,
          map: srcMap,
          color: bootTint,
          roughness: 0.38,
          metalness: 0.15,
        });
      } else {
        const cloned = mat.clone();
        next = cloned;
      }

      ownedMats.push(next);
      matMap.set(mat, next);
      return next;
    };

    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = !isSoftwareGl;
        o.receiveShadow = false;
        o.frustumCulled = false;
        if (Array.isArray(o.material)) o.material = o.material.map(mapMaterial);
        else if (o.material) o.material = mapMaterial(o.material);
      }
    });

    // Mixamo FBX faces +Z; engine facing=0 points +X
    const pivot = new THREE.Group();
    pivot.rotation.y = Math.PI / 2;
    pivot.scale.setScalar(bundle.normScale * bodyScale);
    pivot.position.y = bundle.groundOffsetY * bodyScale;
    pivot.add(model);
    root.add(pivot);
    root.remove(fallback);
    modelRoot = model;
    usingFbx = true;

    mixer = new THREE.AnimationMixer(model);
    for (const [k, clip] of Object.entries(bundle.clips)) {
      if (clip) actions[k] = mixer.clipAction(clip);
    }

    const defaultIdle = isGK && actions.GKIdle ? 'GKIdle' : 'Idle';
    mixer.addEventListener('finished', (ev) => {
      if (ev.action === oneShotAction) {
        oneShotAction = null;
        playLocomotion(defaultIdle, 0.18);
      }
    });

    const idle = actions[defaultIdle] || actions.Idle;
    if (idle) {
      idle.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      currentAction = idle;
      currentClipName = defaultIdle;
    }
    mixer.update(0);
    model.updateMatrixWorld(true);
    modelReady = true;
  });

  const updateAnimation = (
    dt: number,
    speedMps: number,
    action: PlayerAction,
    diveRight = true,
    localFwd = speedMps,
    localLeft = 0,
    hasBall = false,
  ) => {
    if (kickCooldown > 0) kickCooldown -= dt;
    if (diveCooldown > 0) diveCooldown -= dt;
    if (tackleCooldown > 0) tackleCooldown -= dt;

    if (!modelReady || !mixer) {
      const swing = speedMps > 0.35 ? Math.sin(performance.now() * 0.012 + num) * Math.min(0.45, speedMps * 0.08) : 0;
      legL.rotation.z = swing;
      legR.rotation.z = -swing;
      return;
    }

    if (!usingFbx) {
      // Legacy GLB fallback animation state machine
      const isKickAction =
        action === 'pass' ||
        action === 'cross' ||
        action === 'shoot' ||
        action === 'clear' ||
        action === 'tackle' ||
        action === 'slide_tackle' ||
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
      return;
    }

    // Full FBX Mixamo animation state machine
    if (isGK) {
      if (action === 'gk_dive' && action !== prevSimAction && diveCooldown <= 0) {
        const clip = diveRight ? 'GKDiveR' : 'GKDiveL';
        if (actions[clip]) {
          playOneShot(clip, 0.06, 1.18);
          diveCooldown = 1.3;
        }
      } else if (action === 'gk_claim' && action !== prevSimAction && diveCooldown <= 0) {
        const clip = actions.GKCatch ? 'GKCatch' : 'GKScoop';
        if (actions[clip]) {
          playOneShot(clip, 0.08, 1.05);
          diveCooldown = 0.9;
        }
      } else if ((action === 'pass' || action === 'clear') && action !== prevSimAction && kickCooldown <= 0) {
        const clip = action === 'clear' && actions.GKDropKick ? 'GKDropKick' : actions.GKPass ? 'GKPass' : 'Kick';
        if (actions[clip]) {
          playOneShot(clip, 0.08, clip === 'GKDropKick' ? 1.25 : 1.15);
          kickCooldown = 0.85;
        }
      }

      if (!oneShotAction) {
        if (speedMps > 0.45) {
          if (Math.abs(localLeft) > Math.abs(localFwd) * 1.15) {
            const sideClip = localLeft >= 0 ? 'GKSidestepL' : 'GKSidestepR';
            playLocomotion(actions[sideClip] ? sideClip : 'JogFwd', 0.14);
          } else {
            playLocomotion(localFwd < -0.5 && actions.JogBack ? 'JogBack' : 'JogFwd', 0.16);
          }
        } else {
          playLocomotion(actions.GKIdle ? 'GKIdle' : 'Idle', 0.18);
        }
      }
    } else {
      const isSlideTackleAction = action === 'slide_tackle' && action !== prevSimAction && tackleCooldown <= 0;
      const isTackleAction = action === 'tackle' && action !== prevSimAction && tackleCooldown <= 0;
      const isTripAction = action === 'trip' && action !== prevSimAction && tackleCooldown <= 0;
      const isKickAction =
        (action === 'pass' || action === 'cross' || action === 'shoot' || action === 'clear' || action === 'intercept') &&
        action !== prevSimAction &&
        kickCooldown <= 0;
      const isSetPiece = action === 'set_piece' && action !== prevSimAction && kickCooldown <= 0;

      if (isSlideTackleAction) {
        const clip = actions.SlideTackle ? 'SlideTackle' : 'Tackle';
        if (actions[clip]) {
          playOneShot(clip, 0.06, 1.15);
          tackleCooldown = 0.85;
        }
      } else if (isTackleAction) {
        const clip = actions.Tackle ? 'Tackle' : 'SlideTackle';
        if (actions[clip]) {
          playOneShot(clip, 0.06, 1.2);
          tackleCooldown = 0.8;
        }
      } else if (isTripAction && actions.Trip) {
        playOneShot('Trip', 0.07, 1.15);
        tackleCooldown = 0.7;
      } else if (isKickAction) {
        let clip: string;
        let ts = 1.15;
        if (action === 'shoot' && speedMps > 2.2 && actions.StrikeJog) {
          clip = 'StrikeJog';
          ts = 1.25;
        } else if (action === 'cross' && actions.KickAlt) {
          clip = 'KickAlt';
          ts = 1.1;
        } else {
          clip = kickToggle % 2 === 0 || !actions.KickAlt ? 'Kick' : 'KickAlt';
          kickToggle++;
          ts = action === 'shoot' ? 1.25 : 1.08;
        }
        if (actions[clip]) {
          playOneShot(clip, 0.07, ts);
          kickCooldown = 0.55;
        }
      } else if (isSetPiece && actions.Kick) {
        playOneShot('Kick', 0.08, 1.0);
        kickCooldown = 0.7;
      }

      if (!oneShotAction) {
        const isCarrying = hasBall || action === 'carry';
        if (speedMps > 0.25) {
          const absF = Math.abs(localFwd);
          const absL = Math.abs(localLeft);
          if (isCarrying && actions.DribbleDiag) {
            playLocomotion('DribbleDiag', 0.11);
          } else if (absL > absF * 1.45 && speedMps < 4.5) {
            const strafe = localLeft >= 0 ? 'StrafeLeft' : 'StrafeRight';
            playLocomotion(actions[strafe] ? strafe : 'JogFwd', 0.12);
          } else if (localFwd < -0.9 && speedMps < 4.5 && actions.JogBack) {
            playLocomotion('JogBack', 0.12);
          } else {
            playLocomotion('JogFwd', 0.12);
          }
        } else {
          playLocomotion('Idle', 0.16);
        }
      }
    }

    prevSimAction = action;

    // Athletic forward lean when running/sprinting or carrying the ball at pace
    if (modelRoot) {
      const targetLean =
        !isGK && speedMps > 4.8
          ? 0.14
          : !isGK && (hasBall || action === 'carry') && speedMps > 1.8
            ? 0.11
            : !isGK && speedMps > 2.0
              ? 0.06
              : 0.0;
      modelRoot.rotation.x += (targetLean - modelRoot.rotation.x) * Math.min(1, dt * 10);
    }

    // Scale locomotion playback speed briskly so players run athletically instead of walking
    if (!oneShotAction) {
      if (currentClipName === 'DribbleDiag') {
        currentAction?.setEffectiveTimeScale(THREE.MathUtils.clamp(speedMps / 3.4, 1.08, 2.0));
      } else if (currentClipName === 'JogFwd') {
        currentAction?.setEffectiveTimeScale(THREE.MathUtils.clamp(speedMps / 3.6, 1.05, 1.95));
      } else if (currentClipName === 'JogBack') {
        currentAction?.setEffectiveTimeScale(THREE.MathUtils.clamp(speedMps / 4.0, 0.95, 1.65));
      } else if (
        currentClipName === 'StrafeLeft' ||
        currentClipName === 'StrafeRight' ||
        currentClipName === 'GKSidestepL' ||
        currentClipName === 'GKSidestepR'
      ) {
        currentAction?.setEffectiveTimeScale(THREE.MathUtils.clamp(speedMps / 3.4, 0.85, 1.55));
      } else if (currentClipName === 'Idle' || currentClipName === 'GKIdle') {
        currentAction?.setEffectiveTimeScale(isGK ? 0.92 : 1.0);
      }
    }

    mixer.update(dt);
  };

  const dispose = () => {
    disposed = true;
    if (mixer) {
      mixer.stopAllAction();
      if (modelRoot) mixer.uncacheRoot(modelRoot);
      mixer = null;
    }
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
    for (const t of ownedTex) t.dispose();
  };

  return { root, ring, shadow, yellowPip, isGK, updateAnimation, dispose };
}

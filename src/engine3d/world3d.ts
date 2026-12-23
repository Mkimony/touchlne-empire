import * as THREE from 'three';
import {
  CENTER_CIRCLE_RADIUS,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  PENALTY_BOX_LENGTH,
  PENALTY_BOX_WIDTH,
  PENALTY_SPOT_DIST,
  PITCH_LENGTH,
  PITCH_WIDTH,
  SIX_YARD_LENGTH,
  SIX_YARD_WIDTH,
} from '../engine/types.ts';

export type WeatherCondition3D = 'day' | 'night' | 'rain';

const GOAL_DEPTH = 2.2;

export interface WorldLights {
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  ambient: THREE.AmbientLight;
}

export interface StadiumWorld3D {
  root: THREE.Group;
  pitch: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  sky: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  setCondition: (mode: WeatherCondition3D) => void;
  updateRain: (dt: number, camera: THREE.Camera) => void;
  dispose: () => void;
}

interface EnvPreset {
  sky: WeatherCondition3D;
  bg: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  pitchColor: number;
  pitchRough: number;
  pitchMetal: number;
  crowd: number;
  lamp: number;
  exposure: number;
  hemi: number;
  hemiSky: number;
  hemiGround: number;
  sun: number;
  sunColor: number;
  fill: number;
  ambient: number;
  ambientColor: number;
  spots: boolean;
}

const ENV: Record<WeatherCondition3D, EnvPreset> = {
  day: {
    sky: 'day',
    bg: 0x8fd0ff,
    fog: 0xbfe3ff,
    fogNear: 175,
    fogFar: 390,
    pitchColor: 0xffffff,
    pitchRough: 0.94,
    pitchMetal: 0,
    crowd: 0xffffff,
    lamp: 0.2,
    exposure: 1.06,
    hemi: 1.15,
    hemiSky: 0xd8ecff,
    hemiGround: 0x2b6b39,
    sun: 2.35,
    sunColor: 0xfff2d8,
    fill: 0.45,
    ambient: 0.35,
    ambientColor: 0x3a5444,
    spots: false,
  },
  night: {
    sky: 'night',
    bg: 0x0b1626,
    fog: 0x15243a,
    fogNear: 135,
    fogFar: 365,
    pitchColor: 0x9ab0a2,
    pitchRough: 0.88,
    pitchMetal: 0,
    crowd: 0xb0c2d6,
    lamp: 3.4,
    exposure: 1.12,
    hemi: 1.0,
    hemiSky: 0x5a7fb0,
    hemiGround: 0x1a2a1e,
    sun: 1.15,
    sunColor: 0xd8e4ff,
    fill: 0.35,
    ambient: 0.82,
    ambientColor: 0x2a3d55,
    spots: true,
  },
  rain: {
    sky: 'rain',
    bg: 0x7c8892,
    fog: 0x8b979f,
    fogNear: 75,
    fogFar: 240,
    pitchColor: 0xc4cec4,
    pitchRough: 0.55,
    pitchMetal: 0.05,
    crowd: 0xc8d0d6,
    lamp: 0.14,
    exposure: 1.08,
    hemi: 1.48,
    hemiSky: 0xb8c4cc,
    hemiGround: 0x2f422c,
    sun: 1.95,
    sunColor: 0xd8dee2,
    fill: 0.42,
    ambient: 0.62,
    ambientColor: 0x4a5450,
    spots: false,
  },
};

function createCanvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 8
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  return t;
}

function makePitchTexture(anisotropy: number): THREE.CanvasTexture {
  const W = 2048;
  const H = 1328;
  return createCanvasTex(
    W,
    H,
    (g) => {
      const sx = W / PITCH_LENGTH;
      const sz = H / PITCH_WIDTH;
      const X = (m: number) => (m + HALF_LENGTH) * sx;
      const Z = (m: number) => (m + HALF_WIDTH) * sz;

      // Base grass + alternating mown stripes
      g.fillStyle = '#2f8f43';
      g.fillRect(0, 0, W, H);
      const bands = 16;
      for (let i = 0; i < bands; i++) {
        g.fillStyle = i % 2 ? '#2a803c' : '#33984a';
        g.fillRect((i / bands) * W, 0, W / bands + 1, H);
      }

      // Soft center brightness falloff
      const rg = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
      rg.addColorStop(0, 'rgba(255,255,255,0.055)');
      rg.addColorStop(1, 'rgba(0,0,0,0.10)');
      g.fillStyle = rg;
      g.fillRect(0, 0, W, H);

      // Deterministic blade speckle (seeded LCG so turf is consistent)
      let seed = 48271;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < 4800; i++) {
        const x = rnd() * W;
        const y = rnd() * H;
        g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
        g.fillRect(x, y, rnd() * 2 + 1, rnd() * 3 + 1);
      }

      // FIFA chalk markings
      g.strokeStyle = 'rgba(246,252,247,0.92)';
      g.fillStyle = 'rgba(246,252,247,0.92)';
      g.lineWidth = 4;
      g.lineCap = 'butt';

      const inset = 0.6;
      const left = X(-HALF_LENGTH + inset);
      const right = X(HALF_LENGTH - inset);
      const top = Z(-HALF_WIDTH + inset);
      const bottom = Z(HALF_WIDTH - inset);
      g.strokeRect(left, top, right - left, bottom - top);

      // Halfway line + center circle + spot
      g.beginPath();
      g.moveTo(X(0), top);
      g.lineTo(X(0), bottom);
      g.stroke();

      g.beginPath();
      g.arc(X(0), Z(0), CENTER_CIRCLE_RADIUS * sx, 0, Math.PI * 2);
      g.stroke();

      g.beginPath();
      g.arc(X(0), Z(0), 5, 0, Math.PI * 2);
      g.fill();

      for (const side of [-1, 1]) {
        const goalX = X(side * HALF_LENGTH);
        const boxNear = X(side * (HALF_LENGTH - PENALTY_BOX_LENGTH));
        const boxTop = Z(-PENALTY_BOX_WIDTH / 2);
        const boxH = PENALTY_BOX_WIDTH * sz;
        g.strokeRect(Math.min(goalX, boxNear), boxTop, Math.abs(goalX - boxNear), boxH);

        const sixNear = X(side * (HALF_LENGTH - SIX_YARD_LENGTH));
        const sixTop = Z(-SIX_YARD_WIDTH / 2);
        const sixH = SIX_YARD_WIDTH * sz;
        g.strokeRect(Math.min(goalX, sixNear), sixTop, Math.abs(goalX - sixNear), sixH);

        const spotX = X(side * (HALF_LENGTH - PENALTY_SPOT_DIST));
        g.beginPath();
        g.arc(spotX, Z(0), 5, 0, Math.PI * 2);
        g.fill();

        // Penalty arc (clipped outside penalty box)
        g.save();
        g.beginPath();
        if (side === -1) g.rect(boxNear, 0, W - boxNear, H);
        else g.rect(0, 0, boxNear, H);
        g.clip();
        g.beginPath();
        g.arc(spotX, Z(0), CENTER_CIRCLE_RADIUS * sx, 0, Math.PI * 2);
        g.stroke();
        g.restore();

        // Thicker goal line
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(goalX, Z(-GOAL_WIDTH / 2 - 1));
        g.lineTo(goalX, Z(GOAL_WIDTH / 2 + 1));
        g.stroke();
        g.lineWidth = 4;
      }

      // Corner arcs
      for (const sxSign of [-1, 1]) {
        for (const szSign of [-1, 1]) {
          const cx = X(sxSign * (HALF_LENGTH - inset));
          const cz = Z(szSign * (HALF_WIDTH - inset));
          g.beginPath();
          g.arc(cx, cz, 1.1 * sx, 0, Math.PI * 2);
          g.stroke();
        }
      }
    },
    1,
    1,
    anisotropy
  );
}

function makeCrowdRowTexture(seed: number): THREE.CanvasTexture {
  const tex = createCanvasTex(
    1024,
    160,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      let s = seed * 7919 + 13;
      const rnd = () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
      const shirts = [
        '#243447', '#1c2530', '#33282a', '#3b3327', '#233a33', '#3f4a58',
        '#6e2b2b', '#2b4470', '#b8bcc2', '#c9a740', '#d5d5d5', '#5b4076',
        '#2f6f6a', '#8a5330', '#141414', '#5a5a5a', '#8f2f3f', '#344f7a',
      ];
      const skins = ['#f0c9a4', '#e7b78f', '#c68a5c', '#a86b3f', '#8d5a34', '#5e3a20'];
      const hairs = ['#120c08', '#2a1a10', '#4a3220', '#7a5a34', '#b98b4e', '#6a6a66'];

      g.fillStyle = '#16212e';
      g.fillRect(0, h - 9, w, 9);
      const seatShade = g.createLinearGradient(0, h - 34, 0, h - 8);
      seatShade.addColorStop(0, 'rgba(10,16,24,0)');
      seatShade.addColorStop(1, 'rgba(10,16,24,0.45)');
      g.fillStyle = seatShade;
      g.fillRect(0, h - 34, w, 26);

      const n = 16;
      for (let i = 0; i < n; i++) {
        if (rnd() < 0.06) continue;
        const cx = (i + 0.5) * (w / n) + (rnd() - 0.5) * 9;
        const sc = 0.86 + rnd() * 0.28;
        const seatY = h - 5;
        const headY = seatY - 116 * sc;
        const shoulderY = seatY - 64 * sc;
        const skin = skins[(rnd() * skins.length) | 0];
        const shirt = shirts[(rnd() * shirts.length) | 0];

        g.fillStyle = 'rgba(8,12,18,0.35)';
        g.beginPath();
        g.ellipse(cx, seatY - 24 * sc, 30 * sc, 42 * sc, 0, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = shirt;
        g.beginPath();
        g.moveTo(cx - 25 * sc, seatY);
        g.quadraticCurveTo(cx - 27 * sc, shoulderY - 8 * sc, cx, shoulderY);
        g.quadraticCurveTo(cx + 27 * sc, shoulderY - 8 * sc, cx + 25 * sc, seatY);
        g.closePath();
        g.fill();

        if (rnd() < 0.1) {
          g.strokeStyle = shirt;
          g.lineWidth = 9 * sc;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(cx - 21 * sc, shoulderY + 6 * sc);
          g.lineTo(cx - 26 * sc, shoulderY - 30 * sc);
          g.moveTo(cx + 21 * sc, shoulderY + 6 * sc);
          g.lineTo(cx + 26 * sc, shoulderY - 30 * sc);
          g.stroke();
        }

        g.fillStyle = skin;
        g.fillRect(cx - 5 * sc, headY + 11 * sc, 10 * sc, 13 * sc);
        g.beginPath();
        g.arc(cx, headY, 14 * sc, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = hairs[(rnd() * hairs.length) | 0];
        g.beginPath();
        g.arc(cx, headY - 3 * sc, 14 * sc, Math.PI * 1.02, Math.PI * 1.98);
        g.fill();
      }
    },
    1,
    1,
    4
  );
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function makeBrandBoardTexture(
  bgHex: string,
  accentHex: string,
  text: string,
  subtext: string,
  anisotropy: number
): THREE.CanvasTexture {
  return createCanvasTex(
    1024,
    140,
    (g, w, h) => {
      g.fillStyle = bgHex;
      g.fillRect(0, 0, w, h);

      // Angled LED sheen
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = -h; i < w; i += 34) {
        g.beginPath();
        g.moveTo(i, h);
        g.lineTo(i + h, 0);
        g.lineTo(i + h + 10, 0);
        g.lineTo(i + 10, h);
        g.fill();
      }

      // Accent top/bottom trim
      g.fillStyle = accentHex;
      g.fillRect(0, 0, w, 6);
      g.fillRect(0, h - 6, w, 6);

      g.fillStyle = '#FFFFFF';
      g.font = '800 52px "Barlow Condensed", "Segoe UI", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w * 0.5, h * 0.44);

      g.fillStyle = accentHex;
      g.font = '600 20px "JetBrains Mono", monospace';
      g.fillText(subtext, w * 0.5, h * 0.78);
    },
    1,
    1,
    anisotropy
  );
}

function makeSkyTexture(mode: WeatherCondition3D): THREE.CanvasTexture {
  return createCanvasTex(512, 512, (g, w, h) => {
    if (mode === 'night') {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#0a1424');
      grd.addColorStop(0.45, '#16263e');
      grd.addColorStop(0.78, '#223a52');
      grd.addColorStop(1, '#2c4a63');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);

      let s = 9187;
      const rnd = () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
      for (let i = 0; i < 320; i++) {
        const y = rnd() * h * 0.72;
        const a = 0.18 + rnd() * 0.72;
        const size = rnd() < 0.07 ? 2 : 1;
        g.fillStyle = `rgba(255,255,255,${a})`;
        g.fillRect(rnd() * w, y, size, size);
      }

      const mx = 392;
      const my = 96;
      const glow = g.createRadialGradient(mx, my, 6, mx, my, 58);
      glow.addColorStop(0, 'rgba(225,238,255,0.5)');
      glow.addColorStop(1, 'rgba(225,238,255,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(mx, my, 58, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#e6efff';
      g.beginPath();
      g.arc(mx, my, 17, 0, Math.PI * 2);
      g.fill();
    } else if (mode === 'rain') {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#3d4a55');
      grd.addColorStop(0.42, '#66747f');
      grd.addColorStop(0.76, '#8a969e');
      grd.addColorStop(1, '#aab3b8');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);

      let s = 31337;
      const rnd = () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
      for (let i = 0; i < 30; i++) {
        const cx = rnd() * w;
        const cy = rnd() * h * 0.55;
        const rx = 40 + rnd() * 110;
        const ry = 10 + rnd() * 26;
        g.fillStyle = `rgba(42,52,62,${0.05 + rnd() * 0.11})`;
        g.beginPath();
        g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#184b86');
      grd.addColorStop(0.42, '#5aa7e0');
      grd.addColorStop(0.72, '#a9d8f4');
      grd.addColorStop(1, '#e8f6ff');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    }
  });
}

function netSweep(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  z1: number,
  z2: number,
  nx: number,
  nz: number
): number[] {
  const pts: number[] = [];
  for (let i = 0; i <= nx; i++) {
    const t = i / nx;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    pts.push(x, y, z1, x, y, z2);
  }
  for (let j = 0; j <= nz; j++) {
    const z = z1 + (z2 - z1) * (j / nz);
    pts.push(x1, y1, z, x2, y2, z);
  }
  return pts;
}

function buildGoal(side: -1 | 1): THREE.Group {
  const g = new THREE.Group();
  const hx = side * HALF_LENGTH;
  const bx = side * (HALF_LENGTH + GOAL_DEPTH);
  const hw = GOAL_WIDTH / 2;
  const h = GOAL_HEIGHT;
  const R = 0.075;
  const groundY = 0.05;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8f4,
    roughness: 0.42,
    metalness: 0.15,
    emissive: 0xffffff,
    emissiveIntensity: 0.08,
  });

  // Uprights
  const uprightGeo = new THREE.CylinderGeometry(R, R, h, 12);
  for (const z of [-hw, hw]) {
    const post = new THREE.Mesh(uprightGeo, postMat);
    post.position.set(hx, h / 2, z);
    g.add(post);
  }

  // Crossbar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(R, R, GOAL_WIDTH + R * 2, 12), postMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(hx, h, 0);
  g.add(bar);

  // Back ground bar
  const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, GOAL_WIDTH + 0.1, 8), postMat);
  backBar.rotation.x = Math.PI / 2;
  backBar.position.set(bx, groundY, 0);
  g.add(backBar);

  // Side diagonal supports
  const diagLen = Math.hypot(GOAL_DEPTH, h - groundY);
  const supGeo = new THREE.CylinderGeometry(0.05, 0.05, diagLen, 8);
  for (const z of [-hw, hw]) {
    const sup = new THREE.Mesh(supGeo, postMat);
    sup.position.set((hx + bx) / 2, (h + groundY) / 2, z);
    sup.rotation.z = side * Math.atan2(GOAL_DEPTH, h - groundY);
    g.add(sup);
  }

  // Net lines
  const pts: number[] = [];
  pts.push(...netSweep(hx, h, bx, groundY, -hw, hw, 4, 14));
  for (const z of [-hw, hw]) {
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      const x = hx + (bx - hx) * t;
      const yTop = h + (groundY - h) * t;
      pts.push(x, groundY, z, x, yTop, z);
    }
    for (let j = 1; j < 5; j++) {
      const y = h * (j / 5);
      const t = (h - y) / (h - groundY);
      const xEnd = hx + (bx - hx) * t;
      pts.push(hx, y, z, xEnd, y, z);
    }
  }
  const netGeo = new THREE.BufferGeometry();
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const net = new THREE.LineSegments(
    netGeo,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.36, depthWrite: false })
  );
  g.add(net);
  return g;
}

export function buildStadiumWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): StadiumWorld3D {
  const root = new THREE.Group();
  scene.add(root);

  const ownedMaterials: THREE.Material[] = [];
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTextures.push(t);
    return t;
  };

  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // Sky dome
  const skyTextures: Record<WeatherCondition3D, THREE.CanvasTexture> = {
    day: trackTex(makeSkyTexture('day')),
    night: trackTex(makeSkyTexture('night')),
    rain: trackTex(makeSkyTexture('rain')),
  };
  const sky = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(420, 24, 16)),
    trackMat(new THREE.MeshBasicMaterial({ map: skyTextures.day, side: THREE.BackSide, fog: false }))
  );
  scene.add(sky);

  // Lights rig (warm key + cool sky/ground hemi + fill + subtle ambient)
  const hemi = new THREE.HemisphereLight(0xd8ecff, 0x2b6b39, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.35);
  sun.position.set(-55, 85, 38);
  if (!isSoftwareGl) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -64;
    sun.shadow.camera.right = 64;
    sun.shadow.camera.top = 48;
    sun.shadow.camera.bottom = -48;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 220;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
  }
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9ccfff, 0.45);
  fill.position.set(50, 40, -30);
  scene.add(fill);
  const ambient = new THREE.AmbientLight(0x3a5444, 0.35);
  scene.add(ambient);

  const lights: WorldLights = { hemi, sun, fill, ambient };

  // Extended surrounding ground apron
  const apron = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(340, 260)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1b5228, roughness: 1, metalness: 0 }))
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.04;
  apron.receiveShadow = !isSoftwareGl;
  root.add(apron);

  // Pitch surface
  const pitchTex = trackTex(makePitchTexture(anisotropy));
  const pitch = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(PITCH_LENGTH, PITCH_WIDTH)),
    trackMat(new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.94, metalness: 0 }))
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0;
  pitch.receiveShadow = !isSoftwareGl;
  root.add(pitch);

  // Goals & nets
  root.add(buildGoal(-1));
  root.add(buildGoal(1));

  // Stands & seated crowd strips
  const crowdMats = [1, 2, 3, 4, 5, 6].map((v) =>
    trackMat(
      new THREE.MeshBasicMaterial({
        map: trackTex(makeCrowdRowTexture(v)),
        transparent: true,
        alphaTest: 0.4,
        side: THREE.FrontSide,
      })
    )
  );
  const standWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22344a, roughness: 0.92, metalness: 0, emissive: 0x0b131c, emissiveIntensity: 0.6 })
  );
  const standStepMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x35495e, roughness: 0.9, metalness: 0, emissive: 0x0d1620, emissiveIntensity: 0.6 })
  );
  const standRailMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdbe8f5, roughness: 0.55, metalness: 0.2 }));

  const standOpts = [
    { x: 0, z: -45, width: 132, depth: 14, height: 9.5, rotY: 0 },
    { x: 0, z: 45, width: 132, depth: 14, height: 9.5, rotY: Math.PI },
    { x: 63, z: 0, width: 96, depth: 13, height: 9, rotY: -Math.PI / 2 },
    { x: -63, z: 0, width: 96, depth: 13, height: 9, rotY: Math.PI / 2 },
  ];

  for (const o of standOpts) {
    const grp = new THREE.Group();
    grp.position.set(o.x, 0, o.z);
    grp.rotation.y = o.rotY;
    root.add(grp);

    const base = 1.2;
    const rows = 12;
    const rise = (o.height - base) / rows;
    const rowDepth = (o.depth - 1.2) / rows;

    const front = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(o.width, base, 0.6)), standWallMat);
    front.position.set(0, base / 2, o.depth / 2 - 0.3);
    grp.add(front);

    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(o.width, 0.12, 0.18)), standRailMat);
    rail.position.set(0, base + 0.02, o.depth / 2 - 0.46);
    grp.add(rail);

    const crowdGeo = trackGeo(new THREE.PlaneGeometry(o.width, 1.32));
    const uv = crowdGeo.attributes.uv;
    const repeat = Math.max(1, Math.round(o.width / 8));
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repeat);

    const riserGeo = trackGeo(new THREE.BoxGeometry(o.width, rise + 0.05, 0.34));
    for (let i = 0; i < rows; i++) {
      const deckY = base + i * rise;
      const zFront = o.depth / 2 - 0.6 - i * rowDepth;
      const riser = new THREE.Mesh(riserGeo, standStepMat);
      riser.position.set(0, deckY - rise / 2, zFront - 0.17);
      grp.add(riser);

      const crowd = new THREE.Mesh(crowdGeo, crowdMats[i % crowdMats.length]);
      crowd.position.set(0, deckY + 0.64, zFront - 0.55);
      grp.add(crowd);
    }

    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(o.width, o.height + 0.5, 0.8)), standWallMat);
    back.position.set(0, (o.height + 0.5) / 2, -o.depth / 2 + 0.4);
    grp.add(back);

    const sideGeo = trackGeo(new THREE.BoxGeometry(0.7, o.height, o.depth));
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(sideGeo, standWallMat);
      side.position.set(sx * (o.width / 2 - 0.35), o.height / 2, 0);
      grp.add(side);
    }
  }

  // Touchline Empire original LED perimeter boards (no third-party trademarks)
  const boardTexA = trackTex(makeBrandBoardTexture('#0B1626', '#10B981', 'TOUCHLINE EMPIRE', '10 HZ DETERMINISTIC ENGINE', anisotropy));
  const boardTexB = trackTex(makeBrandBoardTexture('#0D3B66', '#38BDF8', 'TACTICAL LAB LIVE', 'MIRRORED CALIBRATION SERIES', anisotropy));
  const boardMats = [
    trackMat(new THREE.MeshBasicMaterial({ map: boardTexA })),
    trackMat(new THREE.MeshBasicMaterial({ map: boardTexB })),
  ];
  const adGeo = trackGeo(new THREE.PlaneGeometry(7.6, 0.96));
  const addBoard = (m: THREE.Material, x: number, z: number, rotY: number) => {
    const mesh = new THREE.Mesh(adGeo, m);
    mesh.position.set(x, 0.56, z);
    mesh.rotation.y = rotY;
    root.add(mesh);
  };
  for (let i = 0; i < 4; i++) {
    const x = -27 + i * 18;
    addBoard(boardMats[i % 2], x, -HALF_HALF_BOUND(HALF_WIDTH, 1.18), 0);
    addBoard(boardMats[(i + 1) % 2], x, HALF_HALF_BOUND(HALF_WIDTH, 1.18), Math.PI);
  }
  for (let i = 0; i < 3; i++) {
    const z = -20 + i * 20;
    addBoard(boardMats[(i + 1) % 2], -HALF_HALF_BOUND(HALF_LENGTH, 2.72), z, Math.PI / 2);
    addBoard(boardMats[i % 2], HALF_HALF_BOUND(HALF_LENGTH, 2.72), z, -Math.PI / 2);
  }

  // Perimeter wall & trim
  const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0d4a9c, roughness: 0.8, metalness: 0.05 }));
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeaf2ff, roughness: 0.5, metalness: 0.2 }));
  const wallH = 1.25;
  const wallT = 0.22;
  const addWall = (w: number, x: number, z: number, rotY: number) => {
    const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, wallH, wallT)), wallMat);
    wall.position.set(x, wallH / 2, z);
    wall.rotation.y = rotY;
    root.add(wall);
    const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.08, 0.08, wallT + 0.06)), trimMat);
    trim.position.set(x, wallH + 0.02, z);
    trim.rotation.y = rotY;
    root.add(trim);
  };
  addWall(PITCH_LENGTH + 4.8, 0, -HALF_WIDTH - 1.38, 0);
  addWall(PITCH_LENGTH + 4.8, 0, HALF_WIDTH + 1.38, 0);
  addWall(PITCH_WIDTH + 4.6, -HALF_LENGTH - 2.95, 0, Math.PI / 2);
  addWall(PITCH_WIDTH + 4.6, HALF_LENGTH + 2.95, 0, Math.PI / 2);

  // Floodlight towers
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x33414d, roughness: 0.72, metalness: 0.35 }));
  const lampMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6d8, emissiveIntensity: 1.5, roughness: 0.38 })
  );
  const nightLights: THREE.SpotLight[] = [];
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 26, 8));
  const lampGeo = trackGeo(new THREE.BoxGeometry(5.2, 1.7, 0.5));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * 66;
      const pz = sz * 48;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(px, 13, pz);
      root.add(pole);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(px, 26.2, pz);
      lamp.rotation.y = Math.atan2(-px, -pz);
      root.add(lamp);

      const spot = new THREE.SpotLight(0xfff2d0, 480, 240, 0.78, 0.65, 1.3);
      spot.position.set(px, 26.2, pz);
      spot.target.position.set(px * 0.08, 0, pz * 0.08);
      spot.visible = false;
      scene.add(spot.target);
      scene.add(spot);
      nightLights.push(spot);
    }
  }

  // Corner flags
  const flagPoleGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6));
  const flagPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.55, metalness: 0.1 }));
  const flagGeo = trackGeo(new THREE.PlaneGeometry(0.55, 0.34));
  const flagMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide }));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(flagPoleGeo, flagPoleMat);
      pole.position.set(sx * (HALF_LENGTH - 0.6), 0.75, sz * (HALF_WIDTH - 0.6));
      root.add(pole);
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(sx * (HALF_LENGTH - 0.6) - sx * 0.28, 1.28, sz * (HALF_WIDTH - 0.6));
      flag.rotation.y = Math.PI / 4;
      root.add(flag);
    }
  }

  // Rain streaks
  const COUNT = 720;
  const positions = new Float32Array(COUNT * 6);
  const drops: Array<{ x: number; y: number; z: number; speed: number }> = [];
  for (let i = 0; i < COUNT; i++) {
    const d = {
      x: (Math.random() - 0.5) * 90,
      y: Math.random() * 36,
      z: (Math.random() - 0.5) * 90,
      speed: 24 + Math.random() * 11,
    };
    drops.push(d);
    const b = i * 6;
    positions[b] = d.x;
    positions[b + 1] = d.y;
    positions[b + 2] = d.z;
    positions[b + 3] = d.x + 0.08;
    positions[b + 4] = d.y - 0.85;
    positions[b + 5] = d.z + 0.04;
  }
  const rainGeo = trackGeo(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const rain = new THREE.LineSegments(
    rainGeo,
    trackMat(new THREE.LineBasicMaterial({ color: 0xc3d8e8, transparent: true, opacity: 0.34, depthWrite: false }))
  );
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  const updateRain = (dt: number, camera: THREE.Camera) => {
    if (!rain.visible) return;
    rain.position.set(camera.position.x, 0, camera.position.z);
    const attr = rainGeo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < COUNT; i++) {
      const d = drops[i];
      d.y -= d.speed * dt;
      d.x += 1.1 * dt;
      d.z += 0.6 * dt;
      if (d.y < -1) {
        d.y = 34 + Math.random() * 4;
        d.x = (Math.random() - 0.5) * 90;
        d.z = (Math.random() - 0.5) * 90;
      }
      const b = i * 6;
      arr[b] = d.x;
      arr[b + 1] = d.y;
      arr[b + 2] = d.z;
      arr[b + 3] = d.x + 0.08;
      arr[b + 4] = d.y - 0.85;
      arr[b + 5] = d.z + 0.04;
    }
    attr.needsUpdate = true;
  };

  scene.background = new THREE.Color(ENV.day.bg);
  scene.fog = new THREE.Fog(ENV.day.fog, ENV.day.fogNear, ENV.day.fogFar);

  const setCondition = (mode: WeatherCondition3D) => {
    const c = ENV[mode] ?? ENV.day;
    (scene.background as THREE.Color).setHex(c.bg);
    const fog = scene.fog as THREE.Fog;
    fog.color.setHex(c.fog);
    fog.near = c.fogNear;
    fog.far = c.fogFar;
    sky.material.map = skyTextures[c.sky];
    sky.material.needsUpdate = true;
    pitch.material.color.setHex(c.pitchColor);
    pitch.material.roughness = c.pitchRough;
    pitch.material.metalness = c.pitchMetal;
    pitch.material.needsUpdate = true;
    for (const m of crowdMats) m.color.setHex(c.crowd);
    lampMat.emissiveIntensity = c.lamp;
    lights.hemi.intensity = c.hemi;
    lights.hemi.color.setHex(c.hemiSky);
    lights.hemi.groundColor.setHex(c.hemiGround);
    lights.sun.intensity = c.sun;
    lights.sun.color.setHex(c.sunColor);
    lights.fill.intensity = c.fill;
    lights.ambient.intensity = c.ambient;
    lights.ambient.color.setHex(c.ambientColor);
    renderer.toneMappingExposure = c.exposure;
    for (const l of nightLights) l.visible = c.spots;
    rain.visible = mode === 'rain';
  };

  setCondition('day');

  const dispose = () => {
    scene.remove(root);
    scene.remove(sky);
    scene.remove(rain);
    scene.remove(hemi, sun, fill, ambient);
    for (const l of nightLights) {
      scene.remove(l.target);
      scene.remove(l);
    }
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    for (const t of ownedTextures) t.dispose();
  };

  return { root, pitch, sky, setCondition, updateRain, dispose };
}

function HALF_HALF_BOUND(half: number, pad: number): number {
  return half + pad;
}

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Sun, Moon, CloudRain, ZoomIn, ZoomOut } from 'lucide-react';
import {
  HALF_LENGTH,
  HALF_WIDTH,
  MatchFrame,
  PITCH_WIDTH,
  PitchCondition,
  Squad,
} from '../engine/types.ts';
import {
  buildStadiumWorld,
  type StadiumWorld3D,
  type WeatherCondition3D,
} from '../engine3d/world3d.ts';
import {
  createPlayerRig3D,
  preloadCharacters3D,
  type PlayerRig3D,
} from '../engine3d/characters3d.ts';

type CameraMode = 'broadcast' | 'tactical' | 'follow' | 'orbit';

interface Pitch3DCanvasProps {
  frameRef: React.MutableRefObject<MatchFrame | null>;
  prevFrameRef: React.MutableRefObject<MatchFrame | null>;
  lastFrameTimeRef: React.MutableRefObject<number>;
  homeSquad: Squad;
  awaySquad: Squad;
  showAnchors: boolean;
  showOffsideLines: boolean;
  pitchCondition: PitchCondition;
}

const BALL_RADIUS = 0.13;
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

function hexStrToNum(hex: string): number {
  const cleaned = hex.replace('#', '');
  const parsed = parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : 0x10b981;
}

function makeFootballTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#F8FAFC';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#111827';
    for (let x = 24; x < 256; x += 48) {
      for (const y of [32, 96]) {
        g.beginPath();
        g.arc(x + (y === 96 ? 24 : 0), y, 12, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) return true;
  const ext = probe.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
  const gpu = String(probe.getParameter(param));
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/**
 * 3D Stadium & Rigged-Player Match Viewer powered by the Three.js stadium
 * and CC0 GLB characters pulled from ShraddhanandKhot/Football, driven live
 * by Touchline Empire's deterministic 10 Hz Web Worker simulation frames.
 */
export function Pitch3DCanvas({
  frameRef,
  prevFrameRef,
  lastFrameTimeRef,
  homeSquad,
  awaySquad,
  showAnchors,
  showOffsideLines,
  pitchCondition,
}: Pitch3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>('broadcast');
  const [camZoom, setCamZoom] = useState<number>(1.0);
  const [weather, setWeather] = useState<WeatherCondition3D>(
    pitchCondition === 'wet' ? 'rain' : 'day'
  );
  const [dockOpen, setDockOpen] = useState<boolean>(true);

  const worldRef = useRef<StadiumWorld3D | null>(null);
  const orbitZoomFnRef = useRef<((nextZoom: number) => void) | null>(null);
  const stateRef = useRef({
    homeSquad,
    awaySquad,
    showAnchors,
    showOffsideLines,
    cameraMode,
    camZoom,
    weather,
  });
  stateRef.current = {
    homeSquad,
    awaySquad,
    showAnchors,
    showOffsideLines,
    cameraMode,
    camZoom,
    weather,
  };

  const applyZoom = (val: number) => {
    const clamped = Math.round(THREE.MathUtils.clamp(val, 0.55, 2.4) * 20) / 20;
    setCamZoom(clamped);
    stateRef.current.camZoom = clamped;
    if (stateRef.current.cameraMode === 'orbit') {
      orbitZoomFnRef.current?.(clamped);
    }
  };

  // Sync weather automatically when user changes pitch condition to Wet
  useEffect(() => {
    if (pitchCondition === 'wet') setWeather('rain');
    else if (weather === 'rain') setWeather('day');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pitchCondition]);

  useEffect(() => {
    worldRef.current?.setCondition(weather);
  }, [weather]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    preloadCharacters3D();

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio environment map for crisp rim/specular response on metallic goalposts & kits
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const width = Math.max(320, mount.clientWidth || 960);
    const height = Math.max(240, mount.clientHeight || 540);
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 900);
    camera.position.set(0, 34, 62);
    camera.lookAt(0, 0, 0);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 14;
    controls.maxDistance = 155;
    controls.target.set(0, 0, 0);
    controls.enabled = stateRef.current.cameraMode === 'orbit';

    // Direct zoom scaling when user adjusts zoom slider/buttons inside orbit mode
    const baseOrbitDist = 66;
    orbitZoomFnRef.current = (nextZoom: number) => {
      const dir = camera.position.clone().sub(controls.target);
      if (dir.lengthSq() < 0.01) dir.set(0, 34, 62);
      dir.normalize();
      const targetDist = THREE.MathUtils.clamp(baseOrbitDist / nextZoom, controls.minDistance, controls.maxDistance);
      camera.position.copy(controls.target).addScaledVector(dir, targetDist);
    };

    // Mouse-wheel zoom works anytime in broadcast / tactical / follow modes (orbit uses OrbitControls natively)
    const onWheel = (e: WheelEvent) => {
      if (stateRef.current.cameraMode === 'orbit') return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      const next = Math.round(THREE.MathUtils.clamp(stateRef.current.camZoom + delta, 0.55, 2.4) * 20) / 20;
      stateRef.current.camZoom = next;
      setCamZoom(next);
    };
    mount.addEventListener('wheel', onWheel, { passive: false });

    const world = buildStadiumWorld(scene, renderer, isSoftwareGl);
    world.setCondition(stateRef.current.weather);
    worldRef.current = world;

    // Shared geometries for player contact shadows & possession rings
    const playerShadowGeo = new THREE.CircleGeometry(0.68, 16);
    const playerRingGeo = new THREE.RingGeometry(0.76, 0.96, 24);

    // Ball & contact shadow
    const ballTex = makeFootballTexture();
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 16, 12);
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: 0.42,
      metalness: 0.05,
    });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = !isSoftwareGl;
    ballMesh.position.set(0, BALL_RADIUS, 0);
    scene.add(ballMesh);

    const ballShadowGeo = new THREE.CircleGeometry(0.32, 16);
    const ballShadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const ballShadow = new THREE.Mesh(ballShadowGeo, ballShadowMat);
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.03;
    scene.add(ballShadow);

    // Offside turf strips
    const offsideGeo = new THREE.PlaneGeometry(0.24, PITCH_WIDTH);
    const offsideHomeMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const offsideAwayMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const offsideHome = new THREE.Mesh(offsideGeo, offsideHomeMat);
    offsideHome.rotation.x = -Math.PI / 2;
    offsideHome.position.y = 0.045;
    scene.add(offsideHome);

    const offsideAway = new THREE.Mesh(offsideGeo, offsideAwayMat);
    offsideAway.rotation.x = -Math.PI / 2;
    offsideAway.position.y = 0.045;
    scene.add(offsideAway);

    // Anchor tether lines buffer (22 players * 2 vertices)
    const anchorPositions = new Float32Array(22 * 2 * 3);
    const anchorGeo = new THREE.BufferGeometry();
    anchorGeo.setAttribute('position', new THREE.BufferAttribute(anchorPositions, 3));
    const anchorMat = new THREE.LineBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const anchorLines = new THREE.LineSegments(anchorGeo, anchorMat);
    anchorLines.frustumCulled = false;
    anchorLines.visible = false;
    scene.add(anchorLines);

    // Rigged player registry (rebuilt only when squads change)
    const rigs = new Map<string, PlayerRig3D>();
    const prevPlayerPos = new Map<string, { x: number; z: number }>();
    let squadSig = '';

    const rebuildRigs = (hSq: Squad, aSq: Squad) => {
      for (const rig of rigs.values()) {
        scene.remove(rig.root);
        rig.dispose();
      }
      rigs.clear();
      prevPlayerPos.clear();

      const spawnSquad = (sq: Squad, teamIdx: 0 | 1) => {
        const kit = {
          primaryHex: hexStrToNum(sq.primaryColor),
          secondaryHex: hexStrToNum(sq.secondaryColor),
          gkHex: hexStrToNum(sq.gkColor),
        };
        sq.players.forEach((p, idx) => {
          const rig = createPlayerRig3D({
            id: p.id,
            teamIndex: teamIdx,
            slotIndex: idx,
            num: p.number,
            isGK: p.positionGroup === 'GK',
            kit,
            shadowGeo: playerShadowGeo,
            ringGeo: playerRingGeo,
            isSoftwareGl,
          });
          scene.add(rig.root);
          rigs.set(p.id, rig);
        });
      };

      spawnSquad(hSq, 0);
      spawnSquad(aSq, 1);
      squadSig = `${hSq.id}:${hSq.primaryColor}|${aSq.id}:${aSq.primaryColor}`;
    };

    rebuildRigs(stateRef.current.homeSquad, stateRef.current.awaySquad);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resize = () => {
      if (!mount) return;
      const w = Math.max(320, mount.clientWidth);
      const h = Math.max(240, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    let frameId = 0;
    let disposed = false;
    let lastNow = performance.now();
    let prevBallX = 0;
    let prevBallZ = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = (nowInput?: number) => {
      if (disposed) return;
      const now = nowInput ?? performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const { homeSquad: hSq, awaySquad: aSq, showAnchors: anchors, showOffsideLines: offside, cameraMode: camMode } =
        stateRef.current;

      const nextSig = `${hSq.id}:${hSq.primaryColor}|${aSq.id}:${aSq.primaryColor}`;
      if (nextSig !== squadSig) {
        rebuildRigs(hSq, aSq);
      }

      controls.enabled = camMode === 'orbit';

      const frame = frameRef.current;
      let ballWX = 0;
      let ballWY = BALL_RADIUS;
      let ballWZ = 0;

      if (frame) {
        const prev = prevFrameRef.current;
        const alpha =
          prev && prev.tick !== frame.tick
            ? Math.min(1, Math.max(0, (now - lastFrameTimeRef.current) / 98))
            : 1;

        // Offside turf lines
        offsideHome.visible = offside;
        offsideAway.visible = offside;
        if (offside) {
          offsideHome.position.x = frame.offsideLineHomeX - HALF_LENGTH;
          offsideAway.position.x = frame.offsideLineAwayX - HALF_LENGTH;
        }

        // Update 22 rigged players
        anchorLines.visible = anchors;
        const anchorArr = anchorGeo.attributes.position.array as Float32Array;
        let lineIdx = 0;

        for (let i = 0; i < frame.players.length; i++) {
          const p = frame.players[i];
          const rig = rigs.get(p.id);
          if (!rig) continue;

          if (p.redCard) {
            rig.root.visible = false;
            continue;
          }
          rig.root.visible = true;

          const pp = prev?.players[i];
          const px = pp && pp.id === p.id ? pp.x + (p.x - pp.x) * alpha : p.x;
          const py = pp && pp.id === p.id ? pp.y + (p.y - pp.y) * alpha : p.y;
          const wx = px - HALF_LENGTH;
          const wz = py - HALF_WIDTH;

          rig.root.position.set(wx, 0, wz);

          // Speed & local velocity components for directional Mixamo locomotion
          const lastP = prevPlayerPos.get(p.id);
          const vx = lastP && dt > 0.0001 ? (wx - lastP.x) / dt : 0;
          const vz = lastP && dt > 0.0001 ? (wz - lastP.z) / dt : 0;
          const speedMps = Math.hypot(vx, vz);
          prevPlayerPos.set(p.id, { x: wx, z: wz });

          // Three.js Y-up rotation: engine facing=0 is +X, +facing goes toward +Z => rotY = -facing
          const targetRotY = -p.facing;
          let dRot = ((targetRotY - rig.root.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (dRot < -Math.PI) dRot += Math.PI * 2;
          rig.root.rotation.y += dRot * Math.min(1, dt * 12);

          const hasBall = frame.ball.ownerId === p.id;
          rig.ring.visible = hasBall;
          rig.yellowPip.visible = p.yellowCard;
          if (p.yellowCard) rig.yellowPip.lookAt(camera.position);

          const fx = Math.cos(p.facing);
          const fz = Math.sin(p.facing);
          const lx = Math.sin(p.facing);
          const lz = -Math.cos(p.facing);
          const localFwd = vx * fx + vz * fz;
          const localLeft = vx * lx + vz * lz;
          const ballDotLeft = frame.ball.vx * lx + frame.ball.vy * lz;
          rig.updateAnimation(dt, speedMps, p.action, ballDotLeft < 0, localFwd, localLeft, hasBall);

          if (anchors && lineIdx < 22) {
            const b = lineIdx * 6;
            anchorArr[b] = wx;
            anchorArr[b + 1] = 0.08;
            anchorArr[b + 2] = wz;
            anchorArr[b + 3] = p.anchorX - HALF_LENGTH;
            anchorArr[b + 4] = 0.08;
            anchorArr[b + 5] = p.anchorY - HALF_WIDTH;
            lineIdx++;
          }
        }
        if (anchors) {
          for (let k = lineIdx; k < 22; k++) {
            const b = k * 6;
            anchorArr[b] = 0;
            anchorArr[b + 1] = -5;
            anchorArr[b + 2] = 0;
            anchorArr[b + 3] = 0;
            anchorArr[b + 4] = -5;
            anchorArr[b + 5] = 0;
          }
          anchorGeo.attributes.position.needsUpdate = true;
        }

        // Update ball
        const pb = prev?.ball;
        const bx = pb ? pb.x + (frame.ball.x - pb.x) * alpha : frame.ball.x;
        const by = pb ? pb.y + (frame.ball.y - pb.y) * alpha : frame.ball.y;
        const bz = pb ? pb.z + (frame.ball.z - pb.z) * alpha : frame.ball.z;
        ballWX = bx - HALF_LENGTH;
        ballWY = Math.max(BALL_RADIUS, bz + BALL_RADIUS);
        ballWZ = by - HALF_WIDTH;
        ballMesh.position.set(ballWX, ballWY, ballWZ);

        const dbx = ballWX - prevBallX;
        const dbz = ballWZ - prevBallZ;
        ballMesh.rotation.z -= dbx / BALL_RADIUS;
        ballMesh.rotation.x += dbz / BALL_RADIUS;
        prevBallX = ballWX;
        prevBallZ = ballWZ;

        ballShadow.position.set(ballWX, 0.03, ballWZ);
        const heightScale = THREE.MathUtils.clamp(1 + bz * 0.08, 1, 2.2);
        ballShadow.scale.setScalar(heightScale);
        ballShadowMat.opacity = THREE.MathUtils.clamp(0.36 - bz * 0.03, 0.1, 0.36);
      }

      // Smooth damped camera tracking by selected broadcast mode
      if (camMode === 'orbit') {
        controls.update();
      } else {
        if (camMode === 'broadcast') {
          _camDesired.set(
            THREE.MathUtils.clamp(ballWX * 0.72, -32, 32),
            26,
            49 + THREE.MathUtils.clamp(ballWZ * 0.18, -6, 10)
          );
          _lookTarget.set(
            THREE.MathUtils.clamp(ballWX * 0.85, -40, 40),
            0.8,
            THREE.MathUtils.clamp(ballWZ * 0.55, -18, 18)
          );
        } else if (camMode === 'tactical') {
          _camDesired.set(ballWX * 0.25, 64, 34);
          _lookTarget.set(ballWX * 0.2, 0, 0);
        } else {
          // Low dynamic follow angle
          _camDesired.set(
            THREE.MathUtils.clamp(ballWX * 0.92 - 14, -46, 42),
            10.5,
            THREE.MathUtils.clamp(ballWZ + 22, -26, 38)
          );
          _lookTarget.set(ballWX, 1.2, ballWZ);
        }

        const zoom = THREE.MathUtils.clamp(stateRef.current.camZoom, 0.55, 2.4);
        const invZoom = 1 / zoom;
        _camDesired.sub(_lookTarget).multiplyScalar(invZoom).add(_lookTarget);
        if (_camDesired.y < 3.2) _camDesired.y = 3.2;

        const lambda = camMode === 'tactical' ? 2.8 : 4.2;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camDesired.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camDesired.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camDesired.z, lambda, dt);

        _camTarget.x = THREE.MathUtils.damp(_camTarget.x, _lookTarget.x, lambda * 1.15, dt);
        _camTarget.y = THREE.MathUtils.damp(_camTarget.y, _lookTarget.y, lambda * 1.15, dt);
        _camTarget.z = THREE.MathUtils.damp(_camTarget.z, _lookTarget.z, lambda * 1.15, dt);
        camera.lookAt(_camTarget);
        controls.target.copy(_camTarget);
      }

      world.updateRain(dt, camera);
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      mount.removeEventListener('wheel', onWheel);
      orbitZoomFnRef.current = null;
      controls.dispose();
      for (const rig of rigs.values()) {
        scene.remove(rig.root);
        rig.dispose();
      }
      rigs.clear();
      world.dispose();
      worldRef.current = null;
      playerShadowGeo.dispose();
      playerRingGeo.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      ballTex.dispose();
      ballShadowGeo.dispose();
      ballShadowMat.dispose();
      offsideGeo.dispose();
      offsideHomeMat.dispose();
      offsideAwayMat.dispose();
      anchorGeo.dispose();
      anchorMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [frameRef, prevFrameRef, lastFrameTimeRef]);

  return (
    <div className="relative w-full h-full min-h-[240px] bg-[#0E1A16] rounded-lg overflow-hidden border border-[#2A4A3D]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal top-left static engine label */}
      <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded bg-[#0E1A16]/88 border border-[#2A4A3D] text-[11px] font-mono text-[#D8E6DF]">
        3D Stadium · {cameraMode.toUpperCase()}
      </div>

      {/* Always-accessible top-right live camera zoom bar */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#0E1A16]/90 border border-[#2A4A3D] text-[11px] font-mono text-[#D8E6DF]">
        <button
          onClick={() => applyZoom(camZoom - 0.2)}
          title="Zoom out"
          aria-label="Zoom out"
          className="p-0.5 rounded hover:bg-[#1F382E] text-[#D8E6DF] hover:text-white transition-colors"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <input
          type="range"
          min={0.55}
          max={2.4}
          step={0.05}
          value={camZoom}
          onChange={(e) => applyZoom(parseFloat(e.target.value))}
          aria-label="Camera zoom"
          className="w-20 h-1.5 accent-[#22C55E] cursor-pointer"
        />
        <button
          onClick={() => applyZoom(camZoom + 0.2)}
          title="Zoom in"
          aria-label="Zoom in"
          className="p-0.5 rounded hover:bg-[#1F382E] text-[#D8E6DF] hover:text-white transition-colors"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => applyZoom(1.0)}
          title="Reset zoom to 1.0x"
          className="px-1.5 py-0.5 rounded hover:bg-[#1F382E] text-[#22C55E] min-w-[38px] text-center"
        >
          {camZoom.toFixed(1)}x
        </button>
      </div>

      {/* Collapsible bottom-center camera & weather dock (no backdrop-filter over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center">
        <button
          onClick={() => setDockOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-mono uppercase bg-[#0E1A16]/90 border border-b-0 border-[#2A4A3D] rounded-t-md text-[#A3B8AE] hover:text-white transition-colors"
        >
          {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          {dockOpen ? 'Hide 3D Controls' : '3D Controls'}
        </button>

        {dockOpen && (
          <div className="flex flex-wrap items-center justify-center gap-3 px-3 py-1.5 bg-[#0E1A16]/92 border border-[#2A4A3D] rounded-lg text-[11px] whitespace-nowrap">
            <div className="flex items-center gap-1">
              {(['broadcast', 'tactical', 'follow', 'orbit'] as CameraMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setCameraMode(m)}
                  className={`px-2 py-1 rounded font-medium capitalize transition-colors ${
                    cameraMode === m
                      ? 'bg-[#22C55E] text-[#052010]'
                      : 'text-[#D8E6DF] hover:text-white hover:bg-[#1F382E]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <span className="h-4 w-px bg-[#2A4A3D]" />

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'day', icon: Sun, label: 'Day' },
                  { id: 'night', icon: Moon, label: 'Night' },
                  { id: 'rain', icon: CloudRain, label: 'Rain' },
                ] as const
              ).map((w) => {
                const Icon = w.icon;
                return (
                  <button
                    key={w.id}
                    onClick={() => setWeather(w.id)}
                    title={w.label}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded transition-colors ${
                      weather === w.id
                        ? 'bg-[#1F382E] text-[#22C55E] border border-[#22C55E]/40'
                        : 'text-[#A3B8AE] hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

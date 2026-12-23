import { useEffect, useRef } from 'react';
import {
  CENTER_CIRCLE_RADIUS,
  GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  MatchFrame,
  PENALTY_BOX_LENGTH,
  PENALTY_BOX_WIDTH,
  PENALTY_SPOT_DIST,
  PITCH_LENGTH,
  PITCH_WIDTH,
  SIX_YARD_LENGTH,
  SIX_YARD_WIDTH,
  Squad,
} from '../engine/types.ts';

interface PitchCanvasProps {
  frameRef: React.MutableRefObject<MatchFrame | null>;
  prevFrameRef: React.MutableRefObject<MatchFrame | null>;
  lastFrameTimeRef: React.MutableRefObject<number>;
  homeSquad: Squad;
  awaySquad: Squad;
  showAnchors: boolean;
  showOffsideLines: boolean;
  speed: number;
}

/**
 * Bare-bones 2D Canvas dot viewer running smooth 60 FPS lerp interpolation
 * between 10 Hz Web Worker simulation frames. Strictly decoupled from React state.
 */
export function PitchCanvas({
  frameRef,
  prevFrameRef,
  lastFrameTimeRef,
  homeSquad,
  awaySquad,
  showAnchors,
  showOffsideLines,
  speed,
}: PitchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ homeSquad, awaySquad, showAnchors, showOffsideLines, speed });
  propsRef.current = { homeSquad, awaySquad, showAnchors, showOffsideLines, speed };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = parent.getBoundingClientRect();
      const targetW = Math.max(320, Math.floor(rect.width));
      const targetH = Math.max(200, Math.floor(rect.height));
      if (canvas.width !== targetW * dpr || canvas.height !== targetH * dpr) {
        canvas.width = targetW * dpr;
        canvas.height = targetH * dpr;
        canvas.style.width = `${targetW}px`;
        canvas.style.height = `${targetH}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const draw = (now: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width <= 0 || height <= 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const pad = 26;
      const availW = width - pad * 2;
      const availH = height - pad * 2;
      const scale = Math.min(availW / PITCH_LENGTH, availH / PITCH_WIDTH);
      const drawW = PITCH_LENGTH * scale;
      const drawH = PITCH_WIDTH * scale;
      const offX = (width - drawW) / 2;
      const offY = (height - drawH) / 2;

      const mx = (x: number) => offX + x * scale;
      const my = (y: number) => offY + y * scale;

      // Deep apron surround
      ctx.fillStyle = '#0D221A';
      ctx.fillRect(0, 0, width, height);

      // Alternating muted turf stripes (12 stripes)
      const stripeCount = 12;
      const stripeW = drawW / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#165B3A' : '#134E32';
        ctx.fillRect(offX + i * stripeW, offY, stripeW + 0.5, drawH);
      }

      // Crisp chalk markings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(offX, offY, drawW, drawH);

      // Halfway line
      ctx.beginPath();
      ctx.moveTo(mx(HALF_LENGTH), offY);
      ctx.lineTo(mx(HALF_LENGTH), offY + drawH);
      ctx.stroke();

      // Center circle & spot
      ctx.beginPath();
      ctx.arc(mx(HALF_LENGTH), my(HALF_WIDTH), CENTER_CIRCLE_RADIUS * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(mx(HALF_LENGTH), my(HALF_WIDTH), 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes & 6-yard boxes
      const pbTop = my(HALF_WIDTH - PENALTY_BOX_WIDTH / 2);
      const syTop = my(HALF_WIDTH - SIX_YARD_WIDTH / 2);
      // Left box
      ctx.strokeRect(offX, pbTop, PENALTY_BOX_LENGTH * scale, PENALTY_BOX_WIDTH * scale);
      ctx.strokeRect(offX, syTop, SIX_YARD_LENGTH * scale, SIX_YARD_WIDTH * scale);
      // Right box
      ctx.strokeRect(
        mx(PITCH_LENGTH - PENALTY_BOX_LENGTH),
        pbTop,
        PENALTY_BOX_LENGTH * scale,
        PENALTY_BOX_WIDTH * scale
      );
      ctx.strokeRect(
        mx(PITCH_LENGTH - SIX_YARD_LENGTH),
        syTop,
        SIX_YARD_LENGTH * scale,
        SIX_YARD_WIDTH * scale
      );

      // Penalty spots
      ctx.beginPath();
      ctx.arc(mx(PENALTY_SPOT_DIST), my(HALF_WIDTH), 2.2, 0, Math.PI * 2);
      ctx.arc(mx(PITCH_LENGTH - PENALTY_SPOT_DIST), my(HALF_WIDTH), 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Penalty arcs
      const arcAngle = Math.acos((PENALTY_BOX_LENGTH - PENALTY_SPOT_DIST) / CENTER_CIRCLE_RADIUS);
      ctx.beginPath();
      ctx.arc(mx(PENALTY_SPOT_DIST), my(HALF_WIDTH), CENTER_CIRCLE_RADIUS * scale, -arcAngle, arcAngle);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(
        mx(PITCH_LENGTH - PENALTY_SPOT_DIST),
        my(HALF_WIDTH),
        CENTER_CIRCLE_RADIUS * scale,
        Math.PI - arcAngle,
        Math.PI + arcAngle
      );
      ctx.stroke();

      // Goal frames (outside endlines)
      const goalTop = my(HALF_WIDTH - GOAL_WIDTH / 2);
      const goalH = GOAL_WIDTH * scale;
      const goalDepth = Math.max(5, 2.2 * scale);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(offX - goalDepth, goalTop, goalDepth, goalH);
      ctx.strokeRect(offX + drawW, goalTop, goalDepth, goalH);

      const frame = frameRef.current;
      if (frame) {
        const prev = prevFrameRef.current;
        const { homeSquad: hSq, awaySquad: aSq, showAnchors: anchors, showOffsideLines: offside } = propsRef.current;
        // Interpolation factor clamped smoothly between worker frames (~50ms cadence)
        const dt = now - lastFrameTimeRef.current;
        const alpha = prev && prev.tick !== frame.tick ? Math.min(1, Math.max(0, dt / 55)) : 1;

        // Optional offside lines
        if (offside) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
          ctx.beginPath();
          ctx.moveTo(mx(frame.offsideLineHomeX), offY);
          ctx.lineTo(mx(frame.offsideLineHomeX), offY + drawH);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.beginPath();
          ctx.moveTo(mx(frame.offsideLineAwayX), offY);
          ctx.lineTo(mx(frame.offsideLineAwayX), offY + drawH);
          ctx.stroke();
          ctx.restore();
        }

        // Direction indicator labels subtly in corners
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(frame.homeAttacksRight ? `${hSq.shortName} →` : `${aSq.shortName} →`, offX + 6, offY - 8);
        ctx.textAlign = 'right';
        ctx.fillText(frame.homeAttacksRight ? `← ${aSq.shortName}` : `← ${hSq.shortName}`, offX + drawW - 6, offY - 8);

        // Players
        const dotR = Math.max(6.5, Math.min(11.5, scale * 1.42));
        for (let i = 0; i < frame.players.length; i++) {
          const p = frame.players[i];
          if (p.redCard) continue;
          const pp = prev?.players[i];
          const px = pp && pp.id === p.id ? pp.x + (p.x - pp.x) * alpha : p.x;
          const py = pp && pp.id === p.id ? pp.y + (p.y - pp.y) * alpha : p.y;
          const cx = mx(px);
          const cy = my(py);

          const squad = p.team === 'home' ? hSq : aSq;
          const isGK = p.role === 'GK' || p.role === 'SK';
          const fill = isGK ? squad.gkColor : squad.primaryColor;
          const hasBall = frame.ball.ownerId === p.id;

          // Optional role anchor line
          if (anchors && !isGK) {
            ctx.save();
            ctx.strokeStyle = p.team === 'home' ? 'rgba(16, 185, 129, 0.25)' : 'rgba(56, 189, 248, 0.25)';
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 3]);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(mx(p.anchorX), my(p.anchorY));
            ctx.stroke();
            ctx.restore();
          }

          // Contact shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.beginPath();
          ctx.arc(cx, cy + 1.5, dotR + 0.5, 0, Math.PI * 2);
          ctx.fill();

          // Owner highlight ring
          if (hasBall) {
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(cx, cy, dotR + 3, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Player disc
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          ctx.fill();

          // Thin stamina arc ring
          const stamFrac = Math.max(0, Math.min(1, p.stamina / 100));
          ctx.strokeStyle = stamFrac < 0.55 ? '#F59E0B' : 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * stamFrac);
          ctx.stroke();

          // Jersey number
          ctx.fillStyle = isGK ? '#0B111B' : '#061210';
          ctx.font = `700 ${Math.max(8, Math.round(dotR * 0.95))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(p.num), cx, cy + 0.5);

          // Tiny yellow card pip if booked
          if (p.yellowCard) {
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(cx + dotR * 0.55, cy - dotR * 0.95, 4, 5.5);
          }
        }

        // Ball (with height-scaled drop shadow!)
        const pb = prev?.ball;
        const bx = pb ? pb.x + (frame.ball.x - pb.x) * alpha : frame.ball.x;
        const by = pb ? pb.y + (frame.ball.y - pb.y) * alpha : frame.ball.y;
        const bz = pb ? pb.z + (frame.ball.z - pb.z) * alpha : frame.ball.z;
        const bcx = mx(bx);
        const bcy = my(by);

        const heightLift = Math.min(bz, 8);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.arc(bcx + heightLift * 0.9, bcy + 1.5 + heightLift * 1.1, Math.max(3, 3.6 + heightLift * 0.15), 0, Math.PI * 2);
        ctx.fill();

        const ballR = Math.max(3.6, Math.min(6.2, scale * 0.55 + heightLift * 0.35));
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(bcx, bcy - heightLift * 0.9, ballR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [frameRef, prevFrameRef, lastFrameTimeRef]);

  return (
    <div className="relative w-full h-full min-h-[340px] max-h-[620px] aspect-[105/68] bg-[#0D221A] rounded-lg overflow-hidden border border-[#243247]">
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}

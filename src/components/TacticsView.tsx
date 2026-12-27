import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  ExternalLink,
  Grid,
  GripVertical,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  AttackFocus,
  BuildUpStyle,
  CornerRoutine,
  Duty,
  FormationId,
  FormationSlot,
  InPossessionShape,
  LineBehavior,
  Mentality,
  PressingTrap,
  RoleId,
  Squad,
  TeamSide,
  TeamTactic,
} from '../engine/types.ts';
import {
  cloneTactic,
  computeRoleFitScore,
  createDefaultTactic,
  DUTY_MODIFIERS,
  FORMATION_LABELS,
  FORMATIONS,
  getAllowedRolesForSlot,
  getEffectiveSlots,
  getShapeSummary,
  MENTALITY_MODIFIERS,
  PITCH_ZONE_GRID,
  PitchZoneDef,
  resolvePitchZone,
  ROLES,
} from '../engine/roles.ts';
import type { ManagedPlayer } from '../game/types.ts';
import {
  deleteSavedTactic,
  listSavedTactics,
  SavedTactic,
  saveTacticToLibrary,
} from '../game/storage.ts';

interface TacticsViewProps {
  homeSquad: Squad;
  awaySquad?: Squad;
  homeTactic: TeamTactic;
  awayTactic?: TeamTactic;
  onUpdateTactic: (side: TeamSide, next: TeamTactic) => void;
  hideOpponent?: boolean;
  benchPlayers?: ManagedPlayer[];
  playerRatings?: Record<string, number>;
  onSwapSub?: (starterId: string, benchId: string) => void;
  onOpenPlayer?: (playerId: string) => void;
}

type PitchPhase = 'base' | 'in_poss' | 'out_poss';
type BenchFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';

type DragPayload =
  | { source: 'pitch'; slotIdx: number; playerId: string; label: string; number: number; pos: string; startX: number; startY: number; moved: boolean }
  | { source: 'bench'; playerId: string; label: string; number: number; pos: string; ovr: number; startX: number; startY: number; moved: boolean };

const FORMATION_IDS: FormationId[] = [
  '4-3-3',
  '4-2-3-1',
  '4-4-2',
  '4-4-2-diamond',
  '4-1-4-1',
  '3-5-2',
  '3-4-2-1',
  '3-4-3',
  '5-3-2',
  '4-2-4',
];
const MENTALITIES: Array<{ id: Mentality; label: string }> = [
  { id: 'very_cautious', label: 'V. Cautious' },
  { id: 'cautious', label: 'Cautious' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'positive', label: 'Positive' },
  { id: 'attacking', label: 'Attacking' },
];
const DUTIES: Array<{ id: Duty; label: string }> = [
  { id: 'defend', label: 'Defend' },
  { id: 'support', label: 'Support' },
  { id: 'attack', label: 'Attack' },
];
const CORNER_ROUTINES: Array<{ id: CornerRoutine; label: string }> = [
  { id: 'in_swing', label: 'In-swing' },
  { id: 'out_swing', label: 'Out-swing' },
  { id: 'short', label: 'Short' },
];
const SHAPES: Array<{ id: InPossessionShape; label: string }> = [
  { id: 'default', label: 'Default' },
  { id: 'rest_defense_3', label: 'Rest-Def 3' },
  { id: 'inverted_fb', label: 'Invert FB' },
  { id: 'high_wingers', label: 'High Wing' },
];
const PRESS_TRAPS: Array<{ id: PressingTrap; label: string }> = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'wide', label: 'Wide' },
  { id: 'central', label: 'Central' },
];
const ATTACK_FOCUSES: Array<{ id: AttackFocus; label: string }> = [
  { id: 'balanced', label: 'Mixed' },
  { id: 'left', label: 'Left' },
  { id: 'middle', label: 'Middle' },
  { id: 'right', label: 'Right' },
];
const BUILD_UPS: Array<{ id: BuildUpStyle; label: string }> = [
  { id: 'short_gk', label: 'Short GK' },
  { id: 'mixed', label: 'Mixed' },
  { id: 'long_direct', label: 'Long' },
];
const LINE_BEHAVIORS: Array<{ id: LineBehavior; label: string }> = [
  { id: 'drop_deep', label: 'Drop Deep' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'offside_trap', label: 'Offside Trap' },
];
const POS_ORDER: Record<ManagedPlayer['positionGroup'], number> = {
  GK: 0,
  DEF: 1,
  MID: 2,
  FWD: 3,
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function computePhaseAnchor(
  slot: FormationSlot,
  slotIndex: number,
  roleId: RoleId,
  duty: Duty,
  tactic: TeamTactic,
  phase: 'in_poss' | 'out_poss'
): { xFrac: number; yFrac: number } {
  if (slotIndex === 0) {
    const skPush = roleId === 'SK' ? (phase === 'in_poss' ? 0.045 : 0.015) : 0;
    return { xFrac: clamp(slot.xFrac + skPush, 0.035, 0.11), yFrac: 0.5 };
  }

  const role = ROLES[roleId];
  const dutyMod = DUTY_MODIFIERS[duty];
  const mentMod = MENTALITY_MODIFIERS[tactic.mentality];
  const lineNorm = (tactic.defensiveLine - 50) / 50;
  const widthScale = 0.72 + (tactic.width / 100) * 0.56;
  const sideSign = slot.yFrac < 0.45 ? -1 : slot.yFrac > 0.55 ? 1 : 0;

  if (phase === 'in_poss') {
    let dx = (role.verticalOffset + dutyMod.vertical * 0.9 + mentMod.lineShift * 0.55 + lineNorm * 5) / 105;
    const dy = (role.widthOffset * (sideSign === 0 ? 0 : sideSign)) / 68;

    const relY = slot.yFrac - 0.5;
    let yFrac = 0.5 + relY * (0.9 + (tactic.width - 50) / 220) + dy;

    const isWideDef = slot.group === 'DEF' && Math.abs(relY) > 0.25;
    const isWideAtt = (slot.group === 'FWD' || slot.group === 'MID') && Math.abs(relY) > 0.25;

    if (tactic.inPossessionShape === 'inverted_fb' && isWideDef) {
      dx += 0.055;
      yFrac = sideSign < 0 ? Math.max(yFrac, 0.34) : Math.min(yFrac, 0.66);
    } else if (tactic.inPossessionShape === 'rest_defense_3' && isWideDef) {
      if (sideSign < 0) {
        dx -= 0.035;
        yFrac = 0.30;
      } else {
        dx += 0.095;
        yFrac = 0.89;
      }
    } else if (tactic.inPossessionShape === 'high_wingers' && isWideAtt) {
      dx += 0.06;
      yFrac = sideSign < 0 ? Math.min(yFrac, 0.09) : Math.max(yFrac, 0.91);
    }

    return {
      xFrac: clamp(slot.xFrac + dx, 0.12, 0.91),
      yFrac: clamp(yFrac, 0.06, 0.94),
    };
  }

  const lineBehaviorShift =
    tactic.lineBehavior === 'offside_trap' ? 0.045 : tactic.lineBehavior === 'drop_deep' ? -0.055 : 0;
  const pressNorm = (tactic.pressing - 50) / 50;
  const bandWeight = slot.group === 'DEF' ? 1.0 : slot.group === 'MID' ? 0.72 : 0.45;
  const dxOut =
    (lineNorm * 0.095 + mentMod.lineShift * 0.004 + pressNorm * 0.04) * bandWeight +
    (slot.group === 'DEF' ? lineBehaviorShift : -0.035);
  const compactFactor = 0.74 + Math.min(0.24, (widthScale - 0.72) * 0.35);
  const yOut = 0.5 + (slot.yFrac - 0.5) * compactFactor;

  return {
    xFrac: clamp(slot.xFrac + dxOut - 0.03, 0.12, 0.84),
    yFrac: clamp(yOut, 0.08, 0.92),
  };
}

function fitTone(score: number): { ring: string; text: string } {
  if (score >= 74) return { ring: '#22C55E', text: 'text-[#22C55E]' };
  if (score >= 65) return { ring: '#F59E0B', text: 'text-[#F59E0B]' };
  return { ring: '#EF4444', text: 'text-[#EF4444]' };
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

function ratingBadgeColors(ovr: number): string {
  if (ovr >= 80) return 'bg-[#22C55E] text-[#052010] border-[#052010]/40';
  if (ovr >= 72) return 'bg-[#38BDF8] text-[#052010] border-[#052010]/40';
  if (ovr >= 64) return 'bg-[#F59E0B] text-[#052010] border-[#052010]/40';
  return 'bg-[#6E8A7E] text-white border-[#0E1A16]/50';
}

function MiniJersey({
  primaryColor,
  secondaryColor,
  number,
  isSelected,
  isSubTarget,
}: {
  primaryColor: string;
  secondaryColor: string;
  number: number;
  isSelected: boolean;
  isSubTarget: boolean;
}) {
  const textFill = isLightHex(primaryColor) ? '#0E1A16' : '#FFFFFF';
  const strokeColor = isSubTarget ? '#22C55E' : isSelected ? '#FFFFFF' : 'rgba(11,17,27,0.85)';
  const strokeW = isSubTarget ? 2.4 : isSelected ? 2 : 1.1;
  return (
    <svg viewBox="0 0 38 34" className="w-9 h-8 drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)]" aria-hidden="true">
      {/* Sleeves + torso shirt silhouette */}
      <path
        d="M11 3 L4 7 L1 14 L7 17 L9 12 L9 31 L29 31 L29 12 L31 17 L37 14 L34 7 L27 3 L23 6 Q19 9 15 6 Z"
        fill={primaryColor}
        stroke={strokeColor}
        strokeWidth={strokeW}
        strokeLinejoin="round"
      />
      {/* Collar / sleeve trim */}
      <path
        d="M15 6 Q19 9.5 23 6"
        fill="none"
        stroke={secondaryColor}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <line x1="2.2" y1="13.5" x2="7.2" y2="15.8" stroke={secondaryColor} strokeWidth="1.4" />
      <line x1="35.8" y1="13.5" x2="30.8" y2="15.8" stroke={secondaryColor} strokeWidth="1.4" />
      {/* Shirt number */}
      <text
        x="19"
        y="22.5"
        textAnchor="middle"
        fill={textFill}
        fontSize="12.5"
        fontWeight="800"
        fontFamily="JetBrains Mono, monospace"
      >
        {number}
      </text>
    </svg>
  );
}

export function TacticsView({
  homeSquad,
  awaySquad,
  homeTactic,
  awayTactic,
  onUpdateTactic,
  hideOpponent = false,
  benchPlayers = [],
  playerRatings,
  onSwapSub,
  onOpenPlayer,
}: TacticsViewProps) {
  const [sideState, setSideState] = useState<TeamSide>('home');
  const [selectedSlot, setSelectedSlot] = useState<number>(10);
  const [swapMode, setSwapMode] = useState(false);
  const [pitchPhase, setPitchPhase] = useState<PitchPhase>('base');
  const [showZones, setShowZones] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showSavedTactics, setShowSavedTactics] = useState(false);
  const [savedTactics, setSavedTactics] = useState<SavedTactic[]>(() => listSavedTactics());
  const [tacticSaveName, setTacticSaveName] = useState('');
  const [benchFilter, setBenchFilter] = useState<BenchFilter>('ALL');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [draggingSlot, setDraggingSlot] = useState<number | null>(null);
  const [dragPos, setDragPos] = useState<{ xFrac: number; yFrac: number } | null>(null);
  const [hoverZoneId, setHoverZoneId] = useState<string | null>(null);
  const [hoverPitchSubSlot, setHoverPitchSubSlot] = useState<number | null>(null);
  const [hoverBenchId, setHoverBenchId] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; number: number; name: string; pos: string } | null>(null);
  const [draggingBenchId, setDraggingBenchId] = useState<string | null>(null);

  const pitchRef = useRef<HTMLDivElement | null>(null);
  const benchListRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragPayload | null>(null);

  // Refs to avoid stale closures inside window pointer listeners
  const moveSlotToZoneRef = useRef<(slotIdx: number, targetX: number, targetY: number) => void>(() => {});
  const swapSlotsRef = useRef<(aIdx: number, bIdx: number) => void>(() => {});
  const swapSubRef = useRef<(starterId: string, benchId: string, benchName: string, starterName: string, slotLabel: string) => void>(() => {});
  const effectiveSlotsRef = useRef<FormationSlot[]>([]);
  const tacticRef = useRef<TeamTactic>(homeTactic);
  const squadRef = useRef<Squad>(homeSquad);

  const canSwitchSide = !hideOpponent && Boolean(awaySquad && awayTactic);
  const side: TeamSide = canSwitchSide ? sideState : 'home';

  const squad = side === 'home' ? homeSquad : awaySquad!;
  const tactic = side === 'home' ? homeTactic : awayTactic!;

  const effectiveSlots = useMemo(() => getEffectiveSlots(tactic), [tactic]);
  const dynamicShape = useMemo(() => getShapeSummary(effectiveSlots), [effectiveSlots]);
  const hasCustomPositions = useMemo(
    () => tactic.assignments.some((a, i) => i > 0 && (a.xFrac !== undefined || a.yFrac !== undefined)),
    [tactic.assignments]
  );

  const activeAssignment = tactic.assignments[selectedSlot] ?? tactic.assignments[0];
  const activeSlotDef = effectiveSlots[selectedSlot] ?? effectiveSlots[0];
  const activePlayer = squad.players.find((p) => p.id === activeAssignment.playerId) ?? squad.players[0];
  const activeRole = ROLES[activeAssignment.role];
  const activeFit = useMemo(
    () => computeRoleFitScore(activePlayer.attrs, activeAssignment.role),
    [activePlayer.attrs, activeAssignment.role]
  );
  const allowedRoles = useMemo(() => getAllowedRolesForSlot(activeSlotDef), [activeSlotDef]);

  const sortedBench = useMemo(() => {
    return benchPlayers
      .filter((p) => benchFilter === 'ALL' || p.positionGroup === benchFilter)
      .sort((a, b) => POS_ORDER[a.positionGroup] - POS_ORDER[b.positionGroup] || b.overall - a.overall);
  }, [benchPlayers, benchFilter]);

  const mutate = (fn: (draft: TeamTactic) => void) => {
    const draft = cloneTactic(tactic);
    fn(draft);
    onUpdateTactic(side, draft);
  };

  const handleFormationChange = (nextFormation: FormationId) => {
    const base = createDefaultTactic(nextFormation, squad, {
      mentality: tactic.mentality,
      defensiveLine: tactic.defensiveLine,
      pressing: tactic.pressing,
      width: tactic.width,
      passingDirectness: tactic.passingDirectness,
      tempo: tactic.tempo,
      cornerRoutine: tactic.cornerRoutine,
      inPossessionShape: tactic.inPossessionShape,
      pressingTrap: tactic.pressingTrap,
      attackFocus: tactic.attackFocus,
      buildUpStyle: tactic.buildUpStyle,
      lineBehavior: tactic.lineBehavior,
      manMarking: tactic.manMarking,
    });
    base.assignments.forEach((a, i) => {
      if (tactic.assignments[i]) a.playerId = tactic.assignments[i].playerId;
    });
    onUpdateTactic(side, base);
  };

  const handleResetPositions = () => {
    const baseSlots = FORMATIONS[tactic.formation];
    mutate((draft) => {
      draft.assignments.forEach((a, i) => {
        delete a.xFrac;
        delete a.yFrac;
        delete a.positionLabel;
        const b = baseSlots[i];
        if (b && !getAllowedRolesForSlot(b).includes(a.role)) {
          a.role = b.defaultRole;
        }
      });
    });
  };

  const handleSlotClick = (idx: number) => {
    if (swapMode && idx !== selectedSlot && idx !== 0 && selectedSlot !== 0) {
      mutate((draft) => {
        const tmp = draft.assignments[selectedSlot].playerId;
        draft.assignments[selectedSlot].playerId = draft.assignments[idx].playerId;
        draft.assignments[idx].playerId = tmp;
      });
      setSwapMode(false);
    }
    setSelectedSlot(idx);
  };

  const pointerToPitch = (clientX: number, clientY: number): { xFrac: number; yFrac: number; inside: boolean } | null => {
    const el = pitchRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const inside =
      clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    const yFrac = clamp((clientX - rect.left) / rect.width, 0.06, 0.94);
    const xFrac = clamp(1 - (clientY - rect.top) / rect.height, 0.11, 0.90);
    return { xFrac, yFrac, inside };
  };

  const findBenchIdAtPoint = (clientX: number, clientY: number): string | null => {
    const container = benchListRef.current;
    if (!container) return null;
    const rows = container.querySelectorAll<HTMLElement>('[data-bench-id]');
    for (const row of rows) {
      const r = row.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return row.dataset.benchId ?? null;
      }
    }
    return null;
  };

  const findNearestPitchSlot = (xFrac: number, yFrac: number, maxDist: number, excludeSlot = -1): number => {
    const slotsNow = effectiveSlotsRef.current;
    let bestIdx = -1;
    let bestDist = maxDist;
    for (let i = 0; i < slotsNow.length; i++) {
      if (i === excludeSlot) continue;
      const s = slotsNow[i];
      const d = Math.hypot(s.xFrac - xFrac, s.yFrac - yFrac);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const moveSlotToZone = (slotIdx: number, targetX: number, targetY: number) => {
    if (slotIdx === 0) return;
    const zone = resolvePitchZone(targetX, targetY, false);
    mutate((draft) => {
      const a = draft.assignments[slotIdx];
      if (!a) return;
      a.xFrac = Number(clamp(zone.cx, 0.11, 0.90).toFixed(3));
      a.yFrac = Number(clamp(zone.cy, 0.06, 0.94).toFixed(3));
      a.positionLabel = zone.label;
      if (!zone.roles.includes(a.role)) {
        a.role = zone.roles[0];
      }
    });
  };

  const executeSub = (
    starterId: string,
    benchId: string,
    benchName: string,
    starterName: string,
    slotLabel: string
  ) => {
    if (!onSwapSub) return;
    onSwapSub(starterId, benchId);
    setFeedback(`${benchName} replaced ${starterName} (${slotLabel}).`);
  };

  effectiveSlotsRef.current = effectiveSlots;
  tacticRef.current = tactic;
  squadRef.current = squad;
  moveSlotToZoneRef.current = moveSlotToZone;
  swapSlotsRef.current = (dragIdx: number, swapTarget: number) => {
    mutate((draft) => {
      const tmp = draft.assignments[dragIdx].playerId;
      draft.assignments[dragIdx].playerId = draft.assignments[swapTarget].playerId;
      draft.assignments[swapTarget].playerId = tmp;
    });
    setSelectedSlot(swapTarget);
  };
  swapSubRef.current = executeSub;

  // Close Advanced Tactics on Escape
  useEffect(() => {
    if (!showAdvanced) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAdvanced(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAdvanced]);

  // Unified window pointer drag handler for Pitch↔Pitch, Pitch↔Bench, and Bench↔Pitch
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const dr = dragRef.current;
      if (!dr) return;
      const distPx = Math.hypot(e.clientX - dr.startX, e.clientY - dr.startY);
      if (distPx > 5) dr.moved = true;
      if (!dr.moved) return;

      const pInfo = pointerToPitch(e.clientX, e.clientY);
      const benchHit = findBenchIdAtPoint(e.clientX, e.clientY);

      if (dr.source === 'bench') {
        setGhost({ x: e.clientX, y: e.clientY, number: dr.number, name: dr.label, pos: dr.pos });
        setHoverBenchId(null);
        if (pInfo?.inside) {
          // Highlight nearest pitch player pin to substitute
          const targetSlot = findNearestPitchSlot(pInfo.xFrac, pInfo.yFrac, 0.22);
          setHoverPitchSubSlot(targetSlot >= 0 ? targetSlot : null);
          setHoverZoneId(null);
        } else {
          setHoverPitchSubSlot(null);
        }
        return;
      }

      // Source === 'pitch'
      if (benchHit) {
        setHoverBenchId(benchHit);
        setHoverZoneId(null);
        setHoverPitchSubSlot(null);
        setDragPos(null);
        setGhost({ x: e.clientX, y: e.clientY, number: dr.number, name: dr.label, pos: dr.pos });
        return;
      }

      setHoverBenchId(null);
      if (pInfo?.inside && dr.slotIdx !== 0) {
        setGhost(null);
        setDragPos({ xFrac: pInfo.xFrac, yFrac: pInfo.yFrac });
        setHoverZoneId(resolvePitchZone(pInfo.xFrac, pInfo.yFrac, false).id);
        const swapHit = findNearestPitchSlot(pInfo.xFrac, pInfo.yFrac, 0.048, dr.slotIdx);
        setHoverPitchSubSlot(swapHit > 0 ? swapHit : null);
      } else {
        setDragPos(null);
        setHoverZoneId(null);
        setHoverPitchSubSlot(null);
        setGhost({ x: e.clientX, y: e.clientY, number: dr.number, name: dr.label, pos: dr.pos });
      }
    };

    const onUp = (e: PointerEvent) => {
      const dr = dragRef.current;
      if (!dr) return;
      dragRef.current = null;

      setDraggingSlot(null);
      setDraggingBenchId(null);
      setDragPos(null);
      setHoverPitchSubSlot(null);
      setHoverBenchId(null);
      setGhost(null);

      if (!dr.moved) return;

      const pInfo = pointerToPitch(e.clientX, e.clientY);
      const benchHit = findBenchIdAtPoint(e.clientX, e.clientY);

      if (dr.source === 'bench') {
        if (pInfo?.inside) {
          const targetSlot = findNearestPitchSlot(pInfo.xFrac, pInfo.yFrac, 0.22);
          if (targetSlot >= 0) {
            const targetAssignment = tacticRef.current.assignments[targetSlot];
            const starter = squadRef.current.players.find((p) => p.id === targetAssignment.playerId);
            const slotLabel = effectiveSlotsRef.current[targetSlot]?.label ?? '';
            if (starter) {
              swapSubRef.current(starter.id, dr.playerId, dr.label, starter.name, slotLabel);
              setSelectedSlot(targetSlot);
            }
          }
        }
        return;
      }

      // Pitch → Bench substitution
      if (benchHit) {
        const slotLabel = effectiveSlotsRef.current[dr.slotIdx]?.label ?? '';
        const benchEl = benchListRef.current?.querySelector<HTMLElement>(`[data-bench-id="${benchHit}"]`);
        const benchName = benchEl?.dataset.benchName ?? 'Substitute';
        swapSubRef.current(dr.playerId, benchHit, benchName, dr.label, slotLabel);
        return;
      }

      // Pitch → Pitch swap or move into zone (outfield only)
      if (dr.slotIdx === 0 || !pInfo?.inside) return;

      const swapTarget = findNearestPitchSlot(pInfo.xFrac, pInfo.yFrac, 0.048, dr.slotIdx);
      if (swapTarget > 0) {
        swapSlotsRef.current(dr.slotIdx, swapTarget);
        return;
      }

      moveSlotToZoneRef.current(dr.slotIdx, pInfo.xFrac, pInfo.yFrac);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const handlePinPointerDown = (e: React.PointerEvent<HTMLElement>, idx: number) => {
    e.stopPropagation();
    e.preventDefault();
    const assignment = tactic.assignments[idx];
    const pl = squad.players.find((x) => x.id === assignment.playerId) ?? squad.players[idx];
    const slot = effectiveSlots[idx];

    if (idx === 0 && !onSwapSub) {
      handleSlotClick(0);
      return;
    }
    if (swapMode && idx !== selectedSlot && idx !== 0 && selectedSlot !== 0) {
      handleSlotClick(idx);
      return;
    }

    dragRef.current = {
      source: 'pitch',
      slotIdx: idx,
      playerId: pl.id,
      label: pl.name,
      number: pl.number,
      pos: slot.label,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    setSelectedSlot(idx);
    if (idx > 0) {
      setDraggingSlot(idx);
      setDragPos({ xFrac: slot.xFrac, yFrac: slot.yFrac });
      setHoverZoneId(resolvePitchZone(slot.xFrac, slot.yFrac, false).id);
    }
  };

  const handleBenchPointerDown = (e: React.PointerEvent<HTMLDivElement>, player: ManagedPlayer) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (!onSwapSub) return;
    e.preventDefault();
    dragRef.current = {
      source: 'bench',
      playerId: player.id,
      label: player.name,
      number: player.number,
      pos: player.positionGroup,
      ovr: player.overall,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    setDraggingBenchId(player.id);
  };

  const handlePitchPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) return;
    if (showZones && selectedSlot !== 0 && !swapMode) {
      const pos = pointerToPitch(e.clientX, e.clientY);
      if (pos) setHoverZoneId(resolvePitchZone(pos.xFrac, pos.yFrac, false).id);
    }
  };

  const handleZoneClick = (zone: PitchZoneDef) => {
    if (selectedSlot === 0 || zone.band === 'GK' || swapMode || draggingSlot !== null || draggingBenchId !== null) {
      return;
    }
    moveSlotToZone(selectedSlot, zone.cx, zone.cy);
  };

  const activePhaseAnchors = useMemo(
    () =>
      effectiveSlots.map((slot, i) => {
        const a = tactic.assignments[i];
        return {
          base: { xFrac: slot.xFrac, yFrac: slot.yFrac },
          inPoss: computePhaseAnchor(slot, i, a.role, a.duty, tactic, 'in_poss'),
          outPoss: computePhaseAnchor(slot, i, a.role, a.duty, tactic, 'out_poss'),
        };
      }),
    [effectiveSlots, tactic]
  );

  const activeFitTone = fitTone(activeFit.score);

  return (
    <div className="h-full min-h-0 flex flex-col gap-2 overflow-hidden relative">
      {/* Compact toolbar — NO presets, clean Advanced Tactics button */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#2A4A3D]">
        <div className="flex items-center gap-2.5 min-w-0">
          {canSwitchSide ? (
            <div className="flex items-center gap-1 p-0.5 bg-[#162922] border border-[#2A4A3D] rounded-md">
              <button
                onClick={() => setSideState('home')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  side === 'home' ? 'bg-[#22C55E] text-[#052010]' : 'text-[#A3B8AE] hover:text-white'
                }`}
              >
                {homeSquad.name}
              </button>
              <button
                onClick={() => setSideState('away')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  side === 'away' ? 'bg-[#38BDF8] text-[#052010]' : 'text-[#A3B8AE] hover:text-white'
                }`}
              >
                {awaySquad!.name}
              </button>
            </div>
          ) : (
            <h2 className="font-display text-xl font-semibold tracking-tight text-white whitespace-nowrap flex items-center gap-2">
              <span>{squad.name}</span>
              <span className="font-mono text-sm font-semibold text-[#22C55E] px-2 py-0.5 rounded bg-[#22C55E]/10 border border-[#22C55E]/30">
                {dynamicShape}
              </span>
              {hasCustomPositions && (
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
                  Custom · base {FORMATION_LABELS[tactic.formation]}
                </span>
              )}
            </h2>
          )}
          {feedback ? (
            <button
              onClick={() => setFeedback(null)}
              className="text-[11px] text-[#4ADE80] hover:text-white transition-colors truncate max-w-[260px]"
              title="Dismiss"
            >
              {feedback}
            </button>
          ) : (
            <span className="hidden xl:inline text-[11px] text-[#A3B8AE] truncate">
              Drag between pitch &amp; bench to substitute, or drop onto any zone
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setSwapMode((v) => !v)}
            disabled={selectedSlot === 0}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              swapMode
                ? 'bg-[#22C55E] border-[#22C55E] text-[#052010]'
                : 'bg-[#162922] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#22C55E] disabled:opacity-40'
            }`}
          >
            <ArrowLeftRight className="w-3 h-3" />
            {swapMode ? 'Pick Target' : 'Swap'}
          </button>
          <button
            onClick={handleResetPositions}
            disabled={!hasCustomPositions}
            title="Reset custom positions to base formation"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border bg-[#162922] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#F59E0B] hover:text-white disabled:opacity-35 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <button
            onClick={() => {
              setSavedTactics(listSavedTactics());
              setTacticSaveName(`${dynamicShape} Custom`);
              setShowSavedTactics(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border bg-[#162922] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#22C55E] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Bookmark className="w-3 h-3 text-[#22C55E]" />
            Save Tactic
          </button>
          <button
            onClick={() => setShowAdvanced(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded border bg-[#22C55E] border-[#22C55E] text-[#052010] hover:bg-[#4ADE80] transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Advanced Tactics
          </button>
        </div>
      </div>

      {/* Main 2-column workspace: Vertical FM/PES Pitch (left) + Bench & Substitutions (right) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
        {/* Left: Pitch + Selected Player Role Inspector */}
        <div className="lg:col-span-7 min-h-0 flex flex-col items-center gap-2 overflow-hidden">
          <div className="shrink-0 w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-0.5 p-0.5 bg-[#162922] border border-[#2A4A3D] rounded-md">
              {(
                [
                  { id: 'base', label: 'Base' },
                  { id: 'in_poss', label: 'In Poss.' },
                  { id: 'out_poss', label: 'Out of Poss.' },
                ] as const
              ).map((ph) => (
                <button
                  key={ph.id}
                  onClick={() => setPitchPhase(ph.id)}
                  className={`px-2.5 py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap ${
                    pitchPhase === ph.id
                      ? 'bg-[#22C55E] text-[#052010]'
                      : 'text-[#A3B8AE] hover:text-white'
                  }`}
                >
                  {ph.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline font-mono text-[10px] text-[#A3B8AE] uppercase">
                {tactic.mentality.replace('_', ' ')} · {tactic.manMarking ? 'Man Mark' : 'Zonal'}
              </span>
              <button
                onClick={() => setShowZones((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded border transition-colors whitespace-nowrap ${
                  showZones
                    ? 'bg-[#22C55E]/15 border-[#22C55E]/50 text-[#22C55E]'
                    : 'bg-[#162922] border-[#2A4A3D] text-[#A3B8AE] hover:text-white'
                }`}
              >
                <Grid className="w-3 h-3" />
                Zones
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
            {/* Portrait VERTICAL pitch: GK at bottom, attacking UP */}
            <div
              ref={pitchRef}
              onPointerMove={handlePitchPointerMove}
              onPointerLeave={() => {
                if (!dragRef.current) setHoverZoneId(null);
              }}
              className={`relative h-full max-h-full aspect-[68/105] bg-[#134E32] rounded-lg border overflow-hidden select-none shadow-inner touch-none transition-colors ${
                draggingBenchId ? 'border-[#22C55E] ring-1 ring-[#22C55E]/40' : 'border-[#2A4A3D]'
              }`}
            >
              <svg viewBox="0 0 68 105" className="w-full h-full block">
                <defs>
                  <marker
                    id="tac-arrow-active"
                    viewBox="0 0 6 6"
                    refX="5"
                    refY="3"
                    markerWidth="4"
                    markerHeight="4"
                    orient="auto-start-reverse"
                  >
                    <path d="M0,0 L6,3 L0,6 Z" fill="#22C55E" />
                  </marker>
                  <marker
                    id="tac-arrow-soft"
                    viewBox="0 0 6 6"
                    refX="5"
                    refY="3"
                    markerWidth="3.2"
                    markerHeight="3.2"
                    orient="auto-start-reverse"
                  >
                    <path d="M0,0 L6,3 L0,6 Z" fill="rgba(255,255,255,0.55)" />
                  </marker>
                </defs>

                {Array.from({ length: 10 }).map((_, i) => (
                  <rect
                    key={i}
                    x={0}
                    y={i * 10.5}
                    width={68}
                    height={10.5}
                    fill={i % 2 === 0 ? '#165B3A' : '#134E32'}
                  />
                ))}

                <g stroke="rgba(255,255,255,0.62)" strokeWidth="0.36" fill="none" pointerEvents="none">
                  <rect x="0.5" y="0.5" width="67" height="104" />
                  <line x1="0.5" y1="52.5" x2="67.5" y2="52.5" />
                  <circle cx="34" cy="52.5" r="9.15" />
                  <circle cx="34" cy="52.5" r="0.6" fill="rgba(255,255,255,0.75)" />
                  <rect x="13.84" y="0.5" width="40.32" height="16.5" />
                  <rect x="24.84" y="0.5" width="18.32" height="5.5" />
                  <circle cx="34" cy="11.5" r="0.55" fill="rgba(255,255,255,0.75)" />
                  <rect x="13.84" y="88" width="40.32" height="16.5" />
                  <rect x="24.84" y="99" width="18.32" height="5.5" />
                  <circle cx="34" cy="93.5" r="0.55" fill="rgba(255,255,255,0.75)" />
                </g>

                {showZones && (
                  <g>
                    {PITCH_ZONE_GRID.map((z) => {
                      const rx = z.yMin * 68;
                      const ry = (1 - z.xMax) * 105;
                      const rw = (z.yMax - z.yMin) * 68;
                      const rh = (z.xMax - z.xMin) * 105;
                      const isHovered = hoverZoneId === z.id;
                      const isGKZone = z.band === 'GK';
                      const isOccupied = effectiveSlots.some(
                        (s, si) => si > 0 && resolvePitchZone(s.xFrac, s.yFrac, false).id === z.id
                      );
                      return (
                        <g
                          key={z.id}
                          onClick={() => handleZoneClick(z)}
                          className={!isGKZone && selectedSlot !== 0 && !swapMode ? 'cursor-pointer' : ''}
                        >
                          <rect
                            x={rx + 0.25}
                            y={ry + 0.25}
                            width={Math.max(0.1, rw - 0.5)}
                            height={Math.max(0.1, rh - 0.5)}
                            rx={0.7}
                            fill={
                              isHovered && !isGKZone
                                ? draggingSlot !== null
                                  ? 'rgba(16, 185, 129, 0.34)'
                                  : 'rgba(16, 185, 129, 0.16)'
                                : isOccupied
                                  ? 'rgba(255,255,255,0.03)'
                                  : 'transparent'
                            }
                            stroke={
                              isHovered && !isGKZone
                                ? 'rgba(16, 185, 129, 0.9)'
                                : 'rgba(255,255,255,0.16)'
                            }
                            strokeWidth={isHovered && !isGKZone ? 0.55 : 0.22}
                            strokeDasharray={isHovered && !isGKZone ? undefined : '1.1 1.1'}
                          />
                          {!isGKZone && (
                            <text
                              x={rx + rw / 2}
                              y={ry + rh / 2 + 0.9}
                              textAnchor="middle"
                              pointerEvents="none"
                              fill={
                                isHovered
                                  ? 'rgba(255,255,255,0.98)'
                                  : isOccupied
                                    ? 'rgba(255,255,255,0.16)'
                                    : 'rgba(255,255,255,0.34)'
                              }
                              fontSize="2.55"
                              fontWeight={isHovered ? '700' : '600'}
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {z.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                )}

                {draggingSlot === null && !draggingBenchId && (
                  <g pointerEvents="none">
                    {activePhaseAnchors.map((anc, i) => {
                      if (i === 0) return null;
                      const isSel = i === selectedSlot;
                      if (pitchPhase === 'base' && !isSel) return null;

                      const from = anc.base;
                      const to = pitchPhase === 'out_poss' ? anc.outPoss : anc.inPoss;
                      const x1 = from.yFrac * 68;
                      const y1 = (1 - from.xFrac) * 105;
                      const x2 = to.yFrac * 68;
                      const y2 = (1 - to.xFrac) * 105;
                      if (Math.hypot(x2 - x1, y2 - y1) < 2.2) return null;

                      return (
                        <g key={`arrow-${i}`}>
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={isSel ? '#22C55E' : 'rgba(255,255,255,0.42)'}
                            strokeWidth={isSel ? 0.8 : 0.45}
                            strokeDasharray="1.6 1.1"
                            markerEnd={isSel ? 'url(#tac-arrow-active)' : 'url(#tac-arrow-soft)'}
                          />
                          {pitchPhase !== 'base' && (
                            <circle cx={x1} cy={y1} r={isSel ? 1.1 : 0.8} fill="rgba(255,255,255,0.28)" />
                          )}
                        </g>
                      );
                    })}
                  </g>
                )}

                <text
                  x="34"
                  y="3.8"
                  textAnchor="middle"
                  pointerEvents="none"
                  fill="rgba(255,255,255,0.58)"
                  fontSize="2.5"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="0.35"
                >
                  ▲ ATTACK
                </text>
              </svg>

              {/* Draggable Pitch Player Pills with Kit, Number, Rating & Inline Duty Toggle */}
              {effectiveSlots.map((slot, i) => {
                const a = tactic.assignments[i];
                const pl = squad.players.find((x) => x.id === a.playerId) ?? squad.players[i];
                const isSelected = i === selectedSlot;
                const isDragging = i === draggingSlot && dragRef.current?.source === 'pitch' && dragRef.current.moved && dragPos !== null;
                const isSubTarget = hoverPitchSubSlot === i;
                const isGK = i === 0;
                const fit = computeRoleFitScore(pl.attrs, a.role);
                const tone = fitTone(fit.score);
                const ovr = playerRatings?.[pl.id] ?? fit.score;

                const anc = activePhaseAnchors[i];
                const displayPos =
                  isDragging && dragPos
                    ? dragPos
                    : pitchPhase === 'in_poss'
                      ? anc.inPoss
                      : pitchPhase === 'out_poss'
                        ? anc.outPoss
                        : anc.base;

                const nodeLeftPct = clamp(displayPos.yFrac * 100, 8.5, 91.5);
                const nodeTopPct = clamp((1 - displayPos.xFrac) * 100, 8.5, 92);
                const activeLabel =
                  isDragging && dragPos
                    ? resolvePitchZone(dragPos.xFrac, dragPos.yFrac, false).label
                    : slot.label;

                const kitPrimary = isGK ? squad.gkColor : squad.primaryColor;
                const kitSecondary = isGK ? '#0E1A16' : squad.secondaryColor;

                return (
                  <div
                    key={`pin-${i}`}
                    role="button"
                    tabIndex={0}
                    onPointerDown={(e) => handlePinPointerDown(e, i)}
                    style={{
                      left: `${nodeLeftPct}%`,
                      top: `${nodeTopPct}%`,
                      transition: isDragging ? 'none' : 'left 220ms ease, top 220ms ease',
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group focus:outline-none select-none ${
                      isDragging ? 'z-30 cursor-grabbing scale-110' : isSubTarget ? 'z-30 scale-110' : isSelected ? 'z-20 cursor-grab' : 'z-10 cursor-grab'
                    }`}
                  >
                    {/* Mini Kit + Rating corner badge */}
                    <span className="relative transition-transform duration-150 group-hover:scale-105">
                      <MiniJersey
                        primaryColor={kitPrimary}
                        secondaryColor={kitSecondary}
                        number={pl.number}
                        isSelected={isSelected}
                        isSubTarget={isSubTarget}
                      />
                      <span
                        className={`absolute -top-1 -right-2 px-1 py-px rounded text-[8.5px] font-mono font-bold tabular-nums leading-none border shadow ${ratingBadgeColors(ovr)}`}
                        title={`Overall Rating: ${ovr} · Role Fit: ${fit.score}/100`}
                      >
                        {ovr}
                      </span>
                    </span>

                    {/* Player Pill: Position · Role + inline DEF / SUP / ATT */}
                    <div
                      className={`-mt-0.5 rounded overflow-hidden border shadow-md flex flex-col items-stretch ${
                        isSubTarget
                          ? 'bg-[#22C55E] border-white'
                          : isSelected
                            ? 'bg-[#0E1A16]/95 border-[#22C55E]'
                            : 'bg-[#0E1A16]/92 border-white/15'
                      }`}
                    >
                      <div
                        className={`px-1.5 py-px flex items-center justify-center gap-1 text-[8.5px] font-mono font-semibold whitespace-nowrap leading-tight ${
                          isSubTarget ? 'text-[#052010]' : 'text-white'
                        }`}
                      >
                        {!isSubTarget && (
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: tone.ring }}
                            title={`Role fit: ${fit.score}/100`}
                          />
                        )}
                        <span>{isSubTarget ? '⇄ SUB' : `${activeLabel}·${ROLES[a.role].shortLabel}`}</span>
                      </div>

                      {!isSubTarget && (
                        <div className="grid grid-cols-3 border-t border-white/10 bg-[#091410]/90">
                          {(
                            [
                              { id: 'defend', short: 'DEF', activeCls: 'bg-[#38BDF8] text-[#052010]' },
                              { id: 'support', short: 'SUP', activeCls: 'bg-[#22C55E] text-[#052010]' },
                              { id: 'attack', short: 'ATT', activeCls: 'bg-[#F59E0B] text-[#052010]' },
                            ] as const
                          ).map((dt) => {
                            const active = a.duty === dt.id;
                            return (
                              <button
                                key={dt.id}
                                type="button"
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedSlot(i);
                                  mutate((d) => {
                                    d.assignments[i].duty = dt.id;
                                  });
                                }}
                                title={`Set ${pl.name} to ${dt.short}`}
                                className={`px-1 py-px text-[7px] font-mono font-bold tracking-tight leading-tight transition-colors ${
                                  active
                                    ? dt.activeCls
                                    : 'text-[#6E8A7E] hover:text-white hover:bg-white/10'
                                }`}
                              >
                                {dt.short}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Player Role Inspector */}
          <div className="shrink-0 w-full bg-[#162922] border border-[#2A4A3D] rounded-lg px-3 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  {onOpenPlayer ? (
                    <button
                      onClick={() => onOpenPlayer(activePlayer.id)}
                      className="font-display text-base font-semibold text-white hover:text-[#4ADE80] truncate leading-tight transition-colors"
                    >
                      #{activePlayer.number} {activePlayer.name}
                    </button>
                  ) : (
                    <span className="font-display text-base font-semibold text-white truncate leading-tight">
                      #{activePlayer.number} {activePlayer.name}
                    </span>
                  )}
                  <span className="px-1.5 py-px rounded bg-[#22C55E]/15 border border-[#22C55E]/35 font-mono text-[10px] text-[#22C55E] font-semibold shrink-0">
                    {activeSlotDef.label}
                  </span>
                  <span className={`inline-flex items-center gap-0.5 font-mono text-[10.5px] font-semibold shrink-0 ${activeFitTone.text}`}>
                    {activeFit.score}
                    <Star className="w-2.5 h-2.5 fill-current" />
                    <span className="text-[#A3B8AE] font-normal">({activeFit.stars}★)</span>
                  </span>
                </div>
                <div className="text-[10px] font-mono text-[#A3B8AE] tabular-nums truncate">
                  {activeRole.label} · PAS {activePlayer.attrs.passing} · FIN {activePlayer.attrs.finishing} · PAC {activePlayer.attrs.pace} · TAC {activePlayer.attrs.tackling}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {DUTIES.map((dt) => (
                  <button
                    key={dt.id}
                    onClick={() =>
                      mutate((d) => {
                        d.assignments[selectedSlot].duty = dt.id;
                      })
                    }
                    className={`px-2 py-0.5 text-[10.5px] font-medium rounded border transition-colors whitespace-nowrap ${
                      activeAssignment.duty === dt.id
                        ? 'bg-[#22C55E] border-[#22C55E] text-[#052010]'
                        : 'bg-[#0E1A16] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#3F6A58]'
                    }`}
                  >
                    {dt.label[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {allowedRoles.map((rid: RoleId) => {
                const rFit = computeRoleFitScore(activePlayer.attrs, rid);
                const rTone = fitTone(rFit.score);
                const active = activeAssignment.role === rid;
                return (
                  <button
                    key={rid}
                    onClick={() =>
                      mutate((d) => {
                        d.assignments[selectedSlot].role = rid;
                      })
                    }
                    title={`${ROLES[rid].label} — Suitability ${rFit.score}/100 (${rFit.stars}★)`}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-medium rounded border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#22C55E] border-[#22C55E] text-[#052010]'
                        : 'bg-[#0E1A16] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#3F6A58]'
                    }`}
                  >
                    <span>{ROLES[rid].shortLabel}</span>
                    <span className={`font-mono text-[9.5px] tabular-nums ${active ? 'text-[#052010]/75 font-bold' : rTone.text}`}>
                      {rFit.score}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Bench & Drag-to-Swap Substitutes */}
        <div className="lg:col-span-5 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg flex flex-col overflow-hidden">
          <div className="shrink-0 px-3 py-2 border-b border-[#2A4A3D] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-xs font-semibold text-white">Bench &amp; Reserves</h3>
                <span className="font-mono text-[10.5px] text-[#A3B8AE]">{benchPlayers.length}</span>
              </div>
              <span className="text-[10px] text-[#A3B8AE] truncate">
                {draggingSlot !== null ? 'Drop on a player to sub off' : `Selected: ${activeSlotDef.label} #${activePlayer.number}`}
              </span>
            </div>

            <div className="flex items-center gap-1">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as BenchFilter[]).map((pos) => (
                <button
                  key={pos}
                  onClick={() => setBenchFilter(pos)}
                  className={`px-2 py-0.5 text-[10.5px] font-medium rounded transition-colors ${
                    benchFilter === pos
                      ? 'bg-[#22C55E] text-[#052010]'
                      : 'bg-[#0E1A16] text-[#A3B8AE] hover:text-white border border-[#2A4A3D]'
                  }`}
                >
                  {pos === 'ALL' ? `All (${benchPlayers.length})` : pos}
                </button>
              ))}
            </div>
          </div>

          <div ref={benchListRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#2A4A3D]/70">
            {sortedBench.length === 0 ? (
              <div className="h-full flex items-center justify-center p-6 text-center text-xs text-[#6E8A7E]">
                {onSwapSub ? 'No bench players in this position.' : 'Substitutes are managed in your Career squad.'}
              </div>
            ) : (
              sortedBench.map((bp) => {
                const isDropTarget = hoverBenchId === bp.id;
                const isDraggingThis = draggingBenchId === bp.id && dragRef.current?.moved;
                const fit = computeRoleFitScore(bp.attrs, activeAssignment.role);
                const fTone = fitTone(fit.score);
                return (
                  <div
                    key={bp.id}
                    data-bench-id={bp.id}
                    data-bench-name={bp.name}
                    onPointerDown={(e) => handleBenchPointerDown(e, bp)}
                    className={`px-2.5 py-2 flex items-center justify-between gap-2 select-none transition-colors touch-none ${
                      onSwapSub ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${
                      isDropTarget
                        ? 'bg-[#22C55E]/25 ring-1 ring-inset ring-[#22C55E]'
                        : isDraggingThis
                          ? 'opacity-40 bg-[#1F382E]'
                          : 'hover:bg-[#1F382E]/70'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-[#3F6A58] shrink-0" />
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center font-mono text-[10px] font-bold shrink-0"
                        style={{
                          backgroundColor: bp.positionGroup === 'GK' ? squad.gkColor : '#0E1A16',
                          color: '#FFFFFF',
                          border: '1px solid #2A4A3D',
                        }}
                      >
                        {bp.number}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-medium text-white truncate">{bp.name}</span>
                          {onOpenPlayer && (
                            <button
                              onClick={() => onOpenPlayer(bp.id)}
                              title="Open player profile"
                              className="text-[#6E8A7E] hover:text-[#4ADE80] transition-colors shrink-0"
                            >
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-mono text-[#A3B8AE] tabular-nums">
                          <span className="text-[#D8E6DF]">{bp.positionGroup}</span>
                          <span>{bp.defaultRole}</span>
                          <span className={fTone.text} title={`Fit for ${activeSlotDef.label} ${ROLES[activeAssignment.role].shortLabel}`}>
                            Fit {fit.score}
                          </span>
                          {bp.injuryWeeks > 0 && (
                            <span className="text-[#F87171]">Inj {bp.injuryWeeks}w</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] tabular-nums">
                      <div className="text-right leading-tight">
                        <div className="font-bold text-white">{bp.overall}</div>
                        <div className={`text-[9.5px] ${bp.fitness < 72 ? 'text-[#FBBF24]' : 'text-[#4ADE80]'}`}>
                          {bp.fitness}%
                        </div>
                      </div>
                      {onSwapSub && (
                        <button
                          onClick={() => executeSub(activePlayer.id, bp.id, bp.name, activePlayer.name, activeSlotDef.label)}
                          title={`Substitute ${bp.name} for ${activePlayer.name} (${activeSlotDef.label})`}
                          className={`px-2 py-1 text-[10px] font-sans font-semibold rounded border transition-colors whitespace-nowrap ${
                            isDropTarget
                              ? 'bg-[#22C55E] border-[#22C55E] text-[#052010]'
                              : 'bg-[#0E1A16] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#22C55E] hover:text-white'
                          }`}
                        >
                          {isDropTarget ? 'Swap' : 'Sub'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Floating drag ghost pill for Bench→Pitch and Pitch→Bench swaps */}
      {ghost && (
        <div
          style={{ left: ghost.x + 12, top: ghost.y + 12 }}
          className="fixed z-50 pointer-events-none flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#10201A]/95 border border-[#22C55E] shadow-xl text-xs"
        >
          <span className="font-mono text-[10.5px] font-bold text-[#22C55E]">#{ghost.number}</span>
          <span className="font-medium text-white whitespace-nowrap">{ghost.name}</span>
          <span className="font-mono text-[10px] text-[#A3B8AE]">{ghost.pos}</span>
        </div>
      )}

      {/* Advanced Tactics Slide-Over Drawer */}
      {showAdvanced && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-[1px]"
          onClick={() => setShowAdvanced(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] h-full bg-[#10201A] border-l border-[#2A4A3D] flex flex-col shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="shrink-0 px-4 py-3 border-b border-[#2A4A3D] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white leading-tight flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#22C55E]" />
                  Advanced Tactics
                </h2>
                <div className="text-[11px] font-mono text-[#A3B8AE]">
                  {squad.name} · Live shape <span className="text-[#22C55E]">{dynamicShape}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowAdvanced(false)}
                  className="px-3 py-1 text-xs font-semibold bg-[#22C55E] text-[#052010] rounded hover:bg-[#4ADE80] transition-colors"
                >
                  Done
                </button>
                <button
                  onClick={() => setShowAdvanced(false)}
                  className="p-1.5 rounded border border-[#2A4A3D] text-[#A3B8AE] hover:text-white hover:border-[#3F6A58] transition-colors"
                  aria-label="Close advanced tactics"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {/* Base Formation */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-[#D8E6DF]">Base Formation</label>
                  <span className="font-mono text-[10.5px] text-[#22C55E]">
                    Live: {dynamicShape}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {FORMATION_IDS.map((f) => (
                    <button
                      key={f}
                      onClick={() => handleFormationChange(f)}
                      className={`py-1.5 text-[11px] font-mono font-medium rounded border transition-colors whitespace-nowrap ${
                        tactic.formation === f && !hasCustomPositions
                          ? 'bg-[#22C55E] border-[#22C55E] text-[#052010]'
                          : tactic.formation === f
                            ? 'bg-[#22C55E]/20 border-[#22C55E]/60 text-[#22C55E]'
                            : 'bg-[#162922] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#3F6A58]'
                      }`}
                    >
                      {FORMATION_LABELS[f]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mentality */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-[#D8E6DF]">Mentality</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {MENTALITIES.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => mutate((d) => { d.mentality = m.id; })}
                      className={`px-1.5 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                        tactic.mentality === m.id
                          ? 'bg-[#22C55E] border-[#22C55E] text-[#052010]'
                          : 'bg-[#162922] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#3F6A58]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Team Instructions Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3 pt-3 border-t border-[#2A4A3D]">
                <TacticSlider
                  label="Defensive line"
                  low="Deep"
                  high="High"
                  value={tactic.defensiveLine}
                  onChange={(v) => mutate((d) => { d.defensiveLine = v; })}
                />
                <TacticSlider
                  label="Pressing"
                  low="Sit off"
                  high="Relentless"
                  value={tactic.pressing}
                  onChange={(v) => mutate((d) => { d.pressing = v; })}
                />
                <TacticSlider
                  label="Attacking width"
                  low="Narrow"
                  high="Wide"
                  value={tactic.width}
                  onChange={(v) => mutate((d) => { d.width = v; })}
                />
                <TacticSlider
                  label="Passing directness"
                  low="Short"
                  high="Direct"
                  value={tactic.passingDirectness}
                  onChange={(v) => mutate((d) => { d.passingDirectness = v; })}
                />
                <div className="sm:col-span-2">
                  <TacticSlider
                    label="Tempo"
                    low="Patient"
                    high="Urgent"
                    value={tactic.tempo}
                    onChange={(v) => mutate((d) => { d.tempo = v; })}
                  />
                </div>
              </div>

              {/* Tactical Option Matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3 pt-3 border-t border-[#2A4A3D]">
                <OptionRow
                  label="In-possession shape"
                  options={SHAPES}
                  value={tactic.inPossessionShape}
                  onChange={(v) => mutate((d) => { d.inPossessionShape = v; })}
                />
                <OptionRow
                  label="Build-up style"
                  options={BUILD_UPS}
                  value={tactic.buildUpStyle}
                  onChange={(v) => mutate((d) => { d.buildUpStyle = v; })}
                />
                <OptionRow
                  label="Attack focus"
                  options={ATTACK_FOCUSES}
                  value={tactic.attackFocus}
                  onChange={(v) => mutate((d) => { d.attackFocus = v; })}
                />
                <OptionRow
                  label="Pressing trap"
                  options={PRESS_TRAPS}
                  value={tactic.pressingTrap}
                  onChange={(v) => mutate((d) => { d.pressingTrap = v; })}
                />
                <OptionRow
                  label="Line behavior"
                  options={LINE_BEHAVIORS}
                  value={tactic.lineBehavior}
                  onChange={(v) => mutate((d) => { d.lineBehavior = v; })}
                />
                <OptionRow
                  label="Corner routine"
                  options={CORNER_ROUTINES}
                  value={tactic.cornerRoutine}
                  onChange={(v) => mutate((d) => { d.cornerRoutine = v; })}
                />
              </div>

              {/* Defensive Marking Scheme */}
              <div className="pt-3 border-t border-[#2A4A3D] flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-[#D8E6DF]">Defensive Marking</div>
                  <div className="text-[10.5px] text-[#A3B8AE]">
                    Man marking assigns defenders tightly to individual attackers
                  </div>
                </div>
                <div className="flex items-center gap-1 p-0.5 bg-[#162922] border border-[#2A4A3D] rounded">
                  <button
                    onClick={() => mutate((d) => { d.manMarking = true; })}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                      tactic.manMarking !== false ? 'bg-[#22C55E] text-[#052010]' : 'text-[#A3B8AE] hover:text-white'
                    }`}
                  >
                    Man Mark
                  </button>
                  <button
                    onClick={() => mutate((d) => { d.manMarking = false; })}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                      tactic.manMarking === false ? 'bg-[#22C55E] text-[#052010]' : 'text-[#A3B8AE] hover:text-white'
                    }`}
                  >
                    Zonal
                  </button>
                </div>
              </div>

              {/* Selected Player Live Role Modifiers */}
              <div className="pt-3 border-t border-[#2A4A3D] space-y-1.5">
                <div className="text-[11px] font-semibold text-[#D8E6DF]">
                  Role Modifiers · #{activePlayer.number} {activePlayer.name} ({activeRole.label})
                </div>
                <div className="grid grid-cols-4 gap-2 font-mono text-[10.5px] tabular-nums bg-[#162922] border border-[#2A4A3D] rounded-lg p-2.5">
                  <ModStat label="Vert." val={`${activeRole.verticalOffset >= 0 ? `+${activeRole.verticalOffset}` : activeRole.verticalOffset}m`} />
                  <ModStat label="Width" val={`${activeRole.widthOffset >= 0 ? `+${activeRole.widthOffset}` : activeRole.widthOffset}m`} />
                  <ModStat label="Press" val={`${activeRole.pressMultiplier.toFixed(2)}×`} />
                  <ModStat label="Pass risk" val={`${activeRole.passRisk.toFixed(2)}×`} />
                  <ModStat label="Shoot" val={`${activeRole.shootBias.toFixed(2)}×`} />
                  <ModStat label="Dribble" val={`${activeRole.dribbleBias.toFixed(2)}×`} />
                  <ModStat label="Box run" val={`${activeRole.boxRunBias.toFixed(2)}×`} />
                  <ModStat label="Cross" val={`${activeRole.crossBias.toFixed(2)}×`} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Save / Load Tactic Library Modal */}
      {showSavedTactics && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
          onClick={() => setShowSavedTactics(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] bg-[#10201A] border border-[#2A4A3D] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
          >
            <div className="shrink-0 px-4 py-3 border-b border-[#2A4A3D] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-[#22C55E]" />
                <h2 className="font-display text-xl font-bold text-white leading-none">Saved Tactics</h2>
              </div>
              <button
                onClick={() => setShowSavedTactics(false)}
                className="p-1.5 rounded border border-[#2A4A3D] text-[#A3B8AE] hover:text-white hover:border-[#3F6A58] transition-colors"
                aria-label="Close saved tactics"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="shrink-0 px-4 py-3 border-b border-[#2A4A3D] bg-[#162922]/60 flex items-center gap-2">
              <input
                type="text"
                value={tacticSaveName}
                onChange={(e) => setTacticSaveName(e.target.value)}
                maxLength={36}
                placeholder="Name this tactic..."
                className="flex-1 min-w-0 bg-[#0E1A16] border border-[#2A4A3D] rounded-md px-3 py-1.5 text-xs text-white placeholder:text-[#6E8A7E] focus:outline-none focus:border-[#22C55E]"
              />
              <button
                onClick={() => {
                  const trimmed = tacticSaveName.trim();
                  if (!trimmed) return;
                  const updated = saveTacticToLibrary(trimmed, tactic);
                  setSavedTactics(updated);
                  setFeedback(`Saved tactic "${trimmed}".`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#22C55E] text-[#052010] rounded-md hover:bg-[#4ADE80] transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
              {savedTactics.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#6E8A7E]">
                  No saved tactics yet. Name your current setup above and click Save.
                </div>
              ) : (
                savedTactics.map((st) => (
                  <div
                    key={st.id}
                    className="bg-[#162922] border border-[#2A4A3D] rounded-lg px-3 py-2 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{st.name}</div>
                      <div className="text-[10px] font-mono text-[#A3B8AE] truncate">
                        {st.shape} · {st.tactic.mentality.replace('_', ' ')} · {st.tactic.manMarking !== false ? 'Man Mark' : 'Zonal'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          const loaded = cloneTactic(st.tactic);
                          // Keep current Starting XI player IDs so squad swaps/transfers never break
                          loaded.assignments.forEach((a, i) => {
                            if (tactic.assignments[i]) a.playerId = tactic.assignments[i].playerId;
                          });
                          onUpdateTactic(side, loaded);
                          setFeedback(`Loaded tactic "${st.name}".`);
                          setShowSavedTactics(false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#0E1A16] border border-[#2A4A3D] text-white rounded hover:border-[#22C55E] transition-colors"
                      >
                        <Play className="w-2.5 h-2.5 text-[#22C55E]" />
                        Load
                      </button>
                      <button
                        onClick={() => setSavedTactics(deleteSavedTactic(st.id))}
                        title="Delete saved tactic"
                        className="p-1.5 bg-[#0E1A16] border border-[#2A4A3D] text-[#A3B8AE] rounded hover:border-[#EF4444] hover:text-[#FCA5A5] transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModStat({ label, val }: { label: string; val: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[9.5px] text-[#6E8A7E] font-sans">{label}</span>
      <span className="text-white font-semibold">{val}</span>
    </div>
  );
}

function OptionRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-medium text-[#D8E6DF]">{label}</label>
      <div className="flex flex-wrap gap-1">
        {options.map((opt) => (
          <button
            key={opt.id}
            onClick={() => onChange(opt.id)}
            className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
              value === opt.id
                ? 'bg-[#22C55E] border-[#22C55E] text-[#052010]'
                : 'bg-[#162922] border-[#2A4A3D] text-[#D8E6DF] hover:border-[#3F6A58]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function TacticSlider({
  label,
  low,
  high,
  value,
  onChange,
}: {
  label: string;
  low: string;
  high: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#ECF4F0]">{label}</span>
        <span className="font-mono text-[#22C55E] tabular-nums">{value}</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-[#162922] rounded-lg appearance-none cursor-pointer accent-[#22C55E]"
      />
      <div className="flex justify-between text-[10px] text-[#6E8A7E]">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

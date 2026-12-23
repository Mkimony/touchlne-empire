import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import {
  CornerRoutine,
  Duty,
  FormationId,
  Mentality,
  RoleId,
  Squad,
  TeamSide,
  TeamTactic,
} from '../engine/types.ts';
import {
  cloneTactic,
  createDefaultTactic,
  FORMATIONS,
  getAllowedRolesForSlot,
  ROLES,
  TACTICAL_PRESETS,
} from '../engine/roles.ts';

interface TacticsViewProps {
  homeSquad: Squad;
  awaySquad: Squad;
  homeTactic: TeamTactic;
  awayTactic: TeamTactic;
  onUpdateTactic: (side: TeamSide, next: TeamTactic) => void;
}

const FORMATION_IDS: FormationId[] = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '5-3-2'];
const MENTALITIES: Array<{ id: Mentality; label: string }> = [
  { id: 'very_cautious', label: 'Very Cautious' },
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

export function TacticsView({
  homeSquad,
  awaySquad,
  homeTactic,
  awayTactic,
  onUpdateTactic,
}: TacticsViewProps) {
  const [side, setSide] = useState<TeamSide>('home');
  const [selectedSlot, setSelectedSlot] = useState<number>(10);
  const [swapMode, setSwapMode] = useState(false);

  const squad = side === 'home' ? homeSquad : awaySquad;
  const tactic = side === 'home' ? homeTactic : awayTactic;
  const slots = FORMATIONS[tactic.formation];
  const activeAssignment = tactic.assignments[selectedSlot] ?? tactic.assignments[0];
  const activeSlotDef = slots[selectedSlot] ?? slots[0];
  const activePlayer = squad.players.find((p) => p.id === activeAssignment.playerId) ?? squad.players[0];
  const activeRole = ROLES[activeAssignment.role];
  const allowedRoles = getAllowedRolesForSlot(activeSlotDef);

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
    });
    // Preserve player IDs in their slot positions
    base.assignments.forEach((a, i) => {
      if (tactic.assignments[i]) a.playerId = tactic.assignments[i].playerId;
    });
    onUpdateTactic(side, base);
  };

  const handlePreset = (presetKey: string) => {
    const preset = TACTICAL_PRESETS[presetKey];
    if (!preset) return;
    const next = createDefaultTactic(preset.formation, squad, {
      mentality: preset.mentality,
      defensiveLine: preset.defensiveLine,
      pressing: preset.pressing,
      width: preset.width,
      passingDirectness: preset.passingDirectness,
      tempo: preset.tempo,
      cornerRoutine: tactic.cornerRoutine,
    });
    next.assignments.forEach((a, i) => {
      if (tactic.assignments[i]) a.playerId = tactic.assignments[i].playerId;
    });
    onUpdateTactic(side, next);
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

  return (
    <div className="space-y-6">
      {/* Side & preset toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#243247] pb-4">
        <div className="flex items-center gap-1 p-1 bg-[#131C2B] border border-[#243247] rounded-lg">
          <button
            onClick={() => setSide('home')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              side === 'home' ? 'bg-[#10B981] text-[#061210]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {homeSquad.name}
          </button>
          <button
            onClick={() => setSide('away')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              side === 'away' ? 'bg-[#38BDF8] text-[#061210]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {awaySquad.name}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#94A3B8] mr-1">Apply preset</span>
          {Object.entries(TACTICAL_PRESETS).map(([key, p]) => (
            <button
              key={key}
              onClick={() => handlePreset(key)}
              className="px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] bg-[#131C2B] border border-[#243247] rounded-md hover:border-[#10B981] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-column tactical editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive formation pitch */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-white">
                {squad.name} · {tactic.formation}
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Click any slot to inspect or edit role modifiers. Toggle swap to exchange two outfield players.
              </p>
            </div>
            <button
              onClick={() => setSwapMode((v) => !v)}
              disabled={selectedSlot === 0}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                swapMode
                  ? 'bg-[#10B981] border-[#10B981] text-[#061210]'
                  : 'bg-[#131C2B] border-[#243247] text-[#CBD5E1] hover:border-[#10B981] disabled:opacity-40'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {swapMode ? 'Select Target Slot' : 'Swap Player'}
            </button>
          </div>

          <div className="relative w-full aspect-[105/68] bg-[#134E32] rounded-lg border border-[#243247] overflow-hidden select-none">
            {/* Simple crisp SVG pitch markings (vertical left-to-right attack orientation) */}
            <svg viewBox="0 0 105 68" className="w-full h-full block" aria-hidden="true">
              {Array.from({ length: 10 }).map((_, i) => (
                <rect
                  key={i}
                  x={i * 10.5}
                  y={0}
                  width={10.5}
                  height={68}
                  fill={i % 2 === 0 ? '#165B3A' : '#134E32'}
                />
              ))}
              <g stroke="rgba(255,255,255,0.68)" strokeWidth="0.35" fill="none">
                <rect x="0.5" y="0.5" width="104" height="67" />
                <line x1="52.5" y1="0.5" x2="52.5" y2="67.5" />
                <circle cx="52.5" cy="34" r="9.15" />
                <rect x="0.5" y="13.84" width="16.5" height="40.32" />
                <rect x="88" y="13.84" width="16.5" height="40.32" />
                <rect x="0.5" y="24.84" width="5.5" height="18.32" />
                <rect x="99" y="24.84" width="5.5" height="18.32" />
              </g>
            </svg>

            {/* Position nodes */}
            {slots.map((slot, i) => {
              const a = tactic.assignments[i];
              const pl = squad.players.find((x) => x.id === a.playerId) ?? squad.players[i];
              const isSelected = i === selectedSlot;
              const isGK = i === 0;
              return (
                <button
                  key={`${tactic.formation}-${i}`}
                  type="button"
                  onClick={() => handleSlotClick(i)}
                  style={{
                    left: `${slot.xFrac * 100}%`,
                    top: `${slot.yFrac * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group focus:outline-none"
                >
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-semibold tabular-nums transition-transform duration-150 group-hover:scale-105 ${
                      isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-[#134E32] scale-105' : ''
                    }`}
                    style={{
                      backgroundColor: isGK ? squad.gkColor : squad.primaryColor,
                      color: '#061210',
                    }}
                  >
                    {pl.number}
                  </span>
                  <span className="mt-1 px-1.5 py-0.5 rounded bg-[#0B111B]/85 text-[11px] font-medium text-white whitespace-nowrap">
                    {ROLES[a.role].shortLabel} · {a.duty[0].toUpperCase()}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected slot Role & Numeric Vector Inspector */}
          <div className="bg-[#131C2B] border border-[#243247] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#243247] pb-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  #{activePlayer.number} {activePlayer.name}
                </h3>
                <div className="text-xs text-[#94A3B8] tabular-nums">
                  {activeSlotDef.label} · {activeRole.label} · {activeAssignment.duty} · PAS {activePlayer.attrs.passing} · FIN {activePlayer.attrs.finishing} · PAC {activePlayer.attrs.pace} · TAC {activePlayer.attrs.tackling}
                </div>
              </div>
              <span className="font-mono text-xs text-[#10B981] tabular-nums">
                Role vector (live)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#CBD5E1]">Role</label>
                <div className="flex flex-wrap gap-1.5">
                  {allowedRoles.map((rid: RoleId) => (
                    <button
                      key={rid}
                      onClick={() =>
                        mutate((d) => {
                          d.assignments[selectedSlot].role = rid;
                        })
                      }
                      className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                        activeAssignment.role === rid
                          ? 'bg-[#10B981] border-[#10B981] text-[#061210]'
                          : 'bg-[#0B111B] border-[#243247] text-[#CBD5E1] hover:border-[#475569]'
                      }`}
                    >
                      {ROLES[rid].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-[#CBD5E1]">Duty</label>
                <div className="flex gap-1.5">
                  {DUTIES.map((dt) => (
                    <button
                      key={dt.id}
                      onClick={() =>
                        mutate((d) => {
                          d.assignments[selectedSlot].duty = dt.id;
                        })
                      }
                      className={`px-3 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                        activeAssignment.duty === dt.id
                          ? 'bg-[#10B981] border-[#10B981] text-[#061210]'
                          : 'bg-[#0B111B] border-[#243247] text-[#CBD5E1] hover:border-[#475569]'
                      }`}
                    >
                      {dt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Explicit numeric modifiers proving roles aren't cosmetic */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2 pt-2 border-t border-[#243247] font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Vert. offset</span>
                <span className="text-white">{activeRole.verticalOffset >= 0 ? `+${activeRole.verticalOffset}` : activeRole.verticalOffset}m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Width offset</span>
                <span className="text-white">{activeRole.widthOffset >= 0 ? `+${activeRole.widthOffset}` : activeRole.widthOffset}m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Press mult.</span>
                <span className="text-white">{activeRole.pressMultiplier.toFixed(2)}×</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Pass risk</span>
                <span className="text-white">{activeRole.passRisk.toFixed(2)}×</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Through bias</span>
                <span className="text-white">{activeRole.throughBallBias.toFixed(2)}×</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Cross bias</span>
                <span className="text-white">{activeRole.crossBias.toFixed(2)}×</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Shoot bias</span>
                <span className="text-white">{activeRole.shootBias.toFixed(2)}×</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Box run bias</span>
                <span className="text-white">{activeRole.boxRunBias.toFixed(2)}×</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Team instructions */}
        <div className="lg:col-span-5 bg-[#131C2B] border border-[#243247] rounded-lg p-5 space-y-6">
          <div className="space-y-2.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Formation</label>
            <div className="grid grid-cols-5 gap-1.5">
              {FORMATION_IDS.map((f) => (
                <button
                  key={f}
                  onClick={() => handleFormationChange(f)}
                  className={`py-2 text-xs font-mono font-medium rounded border transition-colors whitespace-nowrap ${
                    tactic.formation === f
                      ? 'bg-[#10B981] border-[#10B981] text-[#061210]'
                      : 'bg-[#0B111B] border-[#243247] text-[#CBD5E1] hover:border-[#475569]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Mentality</label>
            <div className="flex flex-wrap gap-1.5">
              {MENTALITIES.map((m) => (
                <button
                  key={m.id}
                  onClick={() =>
                    mutate((d) => {
                      d.mentality = m.id;
                    })
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    tactic.mentality === m.id
                      ? 'bg-[#10B981] border-[#10B981] text-[#061210]'
                      : 'bg-[#0B111B] border-[#243247] text-[#CBD5E1] hover:border-[#475569]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-2 border-t border-[#243247]">
            <TacticSlider
              label="Defensive line"
              low="Deep block"
              high="High line"
              value={tactic.defensiveLine}
              onChange={(v) => mutate((d) => { d.defensiveLine = v; })}
            />
            <TacticSlider
              label="Pressing intensity"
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
            <TacticSlider
              label="Tempo"
              low="Patient"
              high="Urgent"
              value={tactic.tempo}
              onChange={(v) => mutate((d) => { d.tempo = v; })}
            />
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#243247]">
            <label className="text-xs font-medium text-[#CBD5E1]">Corner routine</label>
            <div className="grid grid-cols-3 gap-1.5">
              {CORNER_ROUTINES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => mutate((d) => { d.cornerRoutine = c.id; })}
                  className={`py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    tactic.cornerRoutine === c.id
                      ? 'bg-[#10B981] border-[#10B981] text-[#061210]'
                      : 'bg-[#0B111B] border-[#243247] text-[#CBD5E1] hover:border-[#475569]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-[#94A3B8] pt-1">
            Any edits push live to the active match worker immediately and also feed the Custom Matchup mode in the Simulation Lab.
          </p>
        </div>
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
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#E2E8F0]">{label}</span>
        <span className="font-mono text-[#10B981] tabular-nums">{value}</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-[#0B111B] rounded-lg appearance-none cursor-pointer"
      />
      <div className="flex justify-between text-[11px] text-[#64748B]">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

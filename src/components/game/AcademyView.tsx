import { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Binoculars,
  GraduationCap,
  Search,
  Sparkles,
  Star,
  Target,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import type { PositionGroup } from '../../engine/types.ts';
import type { CareerState, ManagedPlayer, TrainingFocus } from '../../game/types.ts';

interface AcademyViewProps {
  career: CareerState;
  onPromoteProspect: (playerId: string) => { error?: string };
  onReleaseProspect: (playerId: string) => void;
  onScoutNewIntake: (focusPos: 'ALL' | PositionGroup) => { error?: string };
  onSetFocus: (playerId: string, focus: TrainingFocus) => void;
  onSetMentor: (playerId: string, mentorId: string | undefined) => void;
  onDeepScout: (playerId: string) => { error?: string };
  onOpenPlayer: (playerId: string) => void;
  onOpenClubFacilities: () => void;
}

const FOCUS_OPTIONS: Array<{ value: TrainingFocus; label: string }> = [
  { value: 'balanced', label: 'Balanced' },
  { value: 'attacking', label: 'Attacking' },
  { value: 'defending', label: 'Defending' },
  { value: 'possession', label: 'Possession' },
  { value: 'physical', label: 'Physical' },
  { value: 'recovery', label: 'Recovery' },
];

const INTAKE_POSITIONS: Array<{ value: 'ALL' | PositionGroup; label: string }> = [
  { value: 'ALL', label: 'All Pos' },
  { value: 'GK', label: 'GK' },
  { value: 'DEF', label: 'DEF' },
  { value: 'MID', label: 'MID' },
  { value: 'FWD', label: 'FWD' },
];

const POS_BADGE_CLASS: Record<PositionGroup, string> = {
  GK: 'bg-[#F5B942]/18 text-[#F5B942] border-[#F5B942]/40',
  DEF: 'bg-[#38BDF8]/18 text-[#7DD3FC] border-[#38BDF8]/40',
  MID: 'bg-[#22C55E]/18 text-[#4ADE80] border-[#22C55E]/40',
  FWD: 'bg-[#FB7185]/18 text-[#FDA4AF] border-[#FB7185]/40',
};

function personalityStyle(personality?: ManagedPlayer['personality']): string {
  switch (personality) {
    case 'Wonderkid':
      return 'bg-[#F5B942]/20 text-[#FCD34D] border-[#F5B942]/45';
    case 'Determined':
      return 'bg-[#22C55E]/18 text-[#4ADE80] border-[#22C55E]/40';
    case 'Professional':
      return 'bg-[#2DD4BF]/18 text-[#5EEAD4] border-[#2DD4BF]/40';
    case 'Flashy':
      return 'bg-[#A78BFA]/18 text-[#C4B5FD] border-[#A78BFA]/40';
    case 'Hardworking':
      return 'bg-[#FB923C]/18 text-[#FDBA74] border-[#FB923C]/40';
    default:
      return 'bg-[#1F382E] text-[#A3B8AE] border-[#2A4A3D]';
  }
}

function getPotentialDisplay(p: ManagedPlayer): {
  label: string;
  low: number;
  high: number;
  exact: boolean;
  pct: number;
  stars: number;
} {
  const pct = Math.max(0, Math.min(100, p.scoutedPct ?? 45));
  const exact = pct >= 100;
  const spread = exact ? 0 : Math.round(((100 - pct) / 100) * 7);
  const low = Math.max(p.overall, p.potential - spread);
  const high = Math.min(99, p.potential + spread);
  const mid = exact ? p.potential : Math.round((low + high) / 2);
  const stars = Math.max(1, Math.min(5, Math.round((mid - 60) / 7)));
  return {
    label: exact ? `${p.potential}` : `${low}–${high}`,
    low,
    high,
    exact,
    pct,
    stars,
  };
}

export function AcademyView({
  career,
  onPromoteProspect,
  onReleaseProspect,
  onScoutNewIntake,
  onSetFocus,
  onSetMentor,
  onDeepScout,
  onOpenPlayer,
  onOpenClubFacilities,
}: AcademyViewProps) {
  const club = career.clubs[career.userClubId];
  const youthLv = club.facilities?.youth ?? 2;
  const academy = career.youthAcademy ?? [];

  const [intakePos, setIntakePos] = useState<'ALL' | PositionGroup>('ALL');
  const [filterPos, setFilterPos] = useState<'ALL' | PositionGroup>('ALL');
  const [feedback, setFeedback] = useState<{ text: string; tone: 'error' | 'ok' } | null>(null);

  const showToast = (text: string, tone: 'error' | 'ok') => {
    setFeedback({ text, tone });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  };

  const seniorU21 = useMemo(
    () =>
      club.players
        .filter((p) => p.age <= 21)
        .sort((a, b) => b.potential - a.potential || b.overall - a.overall),
    [club.players]
  );

  // Eligible mentors: senior squad players aged >= 24 (or highest OVR fallback)
  const seniorMentors = useMemo(() => {
    const veterans = club.players.filter((p) => p.age >= 24);
    const pool = veterans.length >= 3 ? veterans : club.players;
    return [...pool].sort((a, b) => b.overall - a.overall);
  }, [club.players]);

  const topProspect = useMemo(() => {
    if (academy.length === 0) return null;
    return [...academy].sort((a, b) => b.potential - a.potential || b.overall - a.overall)[0];
  }, [academy]);

  const filteredAcademy = useMemo(() => {
    const list =
      filterPos === 'ALL' ? academy : academy.filter((p) => p.positionGroup === filterPos);
    return [...list].sort((a, b) => b.potential - a.potential || b.overall - a.overall);
  }, [academy, filterPos]);

  const mentoredCount = useMemo(
    () => academy.filter((p) => Boolean(p.mentorId)).length,
    [academy]
  );

  const handleIntake = () => {
    const res = onScoutNewIntake(intakePos);
    if (res.error) showToast(res.error, 'error');
    else
      showToast(
        intakePos === 'ALL'
          ? 'New youth intake arrived at the training ground!'
          : `New ${intakePos}-focused youth intake arrived!`,
        'ok'
      );
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {/* Header */}
      <header className="shrink-0 bg-gradient-to-r from-[#162922] via-[#1B342A] to-[#162922] border border-[#2A4A3D] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F5B942]/25 to-[#22C55E]/20 border border-[#F5B942]/45 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5 text-[#F5B942]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[17px] font-bold tracking-tight text-[#ECF4F0] truncate">
                Youth Academy
              </h1>
              <span className="px-1.5 py-0.5 rounded-md bg-[#F5B942]/18 border border-[#F5B942]/40 text-[#FCD34D] text-[10px] font-mono font-bold uppercase">
                Lv {youthLv}
              </span>
            </div>
            <p className="text-[11.5px] text-[#A3B8AE] truncate">
              {club.name} U19s · Weekly matches, individual plans, senior mentoring & scouting
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center bg-[#0E1A16] border border-[#2A4A3D] rounded-lg px-2 py-1 gap-1.5">
            <Target className="w-3.5 h-3.5 text-[#F5B942]" />
            <select
              value={intakePos}
              onChange={(e) => setIntakePos(e.target.value as 'ALL' | PositionGroup)}
              aria-label="Target intake position"
              className="bg-transparent text-[11.5px] font-medium text-[#ECF4F0] focus:outline-none cursor-pointer"
            >
              {INTAKE_POSITIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#10201A]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleIntake}
            disabled={career.youthCooldownWeeks > 0}
            className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
              career.youthCooldownWeeks > 0
                ? 'bg-[#1F382E] border border-[#2A4A3D] text-[#6E8A7E] cursor-not-allowed'
                : 'bg-[#22C55E] hover:bg-[#4ADE80] text-[#052010] shadow-sm'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            {career.youthCooldownWeeks > 0
              ? `Intake in ${career.youthCooldownWeeks}w`
              : 'Scout New Intake'}
          </button>

          <button
            onClick={onOpenClubFacilities}
            className="px-3 py-1.5 rounded-lg bg-[#1F382E] hover:bg-[#2A4A3D] border border-[#3A6352] text-[11.5px] font-medium text-[#ECF4F0] transition-colors whitespace-nowrap"
          >
            Upgrade Facilities
          </button>
        </div>
      </header>

      {feedback && (
        <div
          className={`shrink-0 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium flex items-center justify-between ${
            feedback.tone === 'error'
              ? 'bg-[#7F1D1D]/25 border-[#EF4444]/40 text-[#FCA5A5]'
              : 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#4ADE80]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            onClick={() => setFeedback(null)}
            className="text-[10.5px] underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-[#162922] border border-[#2A4A3D] rounded-xl px-3.5 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#A3B8AE]">Academy Tier</div>
            <div className="mt-0.5 text-[16px] font-mono font-bold text-[#F5B942]">
              Lv {youthLv}
              <span className="text-[10.5px] text-[#6E8A7E] font-normal"> / 5</span>
            </div>
            <div className="text-[10.5px] text-[#4ADE80]">
              +{youthLv * 2} POT bonus · {Math.max(2, 6 - youthLv)}w cycle
            </div>
          </div>
          <Sparkles className="w-5 h-5 text-[#F5B942]/70" />
        </div>

        <div className="bg-[#162922] border border-[#2A4A3D] rounded-xl px-3.5 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#A3B8AE]">U19 Squad</div>
            <div className="mt-0.5 text-[16px] font-mono font-bold text-[#ECF4F0]">
              {academy.length}
              <span className="text-[10.5px] text-[#6E8A7E] font-normal"> / 10</span>
            </div>
            <div className="text-[10.5px] text-[#A3B8AE]">
              {mentoredCount} mentored · weekly U19 play
            </div>
          </div>
          <Users className="w-5 h-5 text-[#4ADE80]/70" />
        </div>

        <div className="bg-[#162922] border border-[#2A4A3D] rounded-xl px-3.5 py-2 flex items-center justify-between min-w-0">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-[#A3B8AE]">Top Prospect</div>
            {topProspect ? (
              <>
                <button
                  onClick={() => onOpenPlayer(topProspect.id)}
                  className="mt-0.5 text-[14px] font-bold text-[#ECF4F0] hover:text-[#4ADE80] truncate block text-left"
                >
                  {topProspect.name}
                </button>
                <div className="text-[10.5px] font-mono text-[#FCD34D] flex items-center gap-1">
                  <span>{topProspect.overall}</span>
                  <span className="text-[#6E8A7E]">→</span>
                  <span>{getPotentialDisplay(topProspect).label} POT</span>
                  {topProspect.personality === 'Wonderkid' && (
                    <Star className="w-3 h-3 fill-[#F5B942] text-[#F5B942] inline" />
                  )}
                </div>
              </>
            ) : (
              <div className="mt-0.5 text-[13px] text-[#6E8A7E]">No prospects</div>
            )}
          </div>
          <TrendingUp className="w-5 h-5 text-[#F5B942]/70 shrink-0" />
        </div>

        <div className="bg-[#162922] border border-[#2A4A3D] rounded-xl px-3.5 py-2 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#A3B8AE]">U21 Pathway</div>
            <div className="mt-0.5 text-[16px] font-mono font-bold text-[#4ADE80]">
              {seniorU21.length}
            </div>
            <div className="text-[10.5px] text-[#A3B8AE]">First-team youngsters</div>
          </div>
          <UserCheck className="w-5 h-5 text-[#4ADE80]/70" />
        </div>
      </section>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        {/* Left: Interactive Prospect Cards */}
        <section className="lg:col-span-8 min-h-0 flex flex-col bg-[#10201A] border border-[#2A4A3D] rounded-xl overflow-hidden">
          <div className="shrink-0 px-3.5 py-2 border-b border-[#2A4A3D] bg-[#162922] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-bold text-[#ECF4F0]">U19 Development Pool</span>
              <span className="text-[10.5px] font-mono text-[#A3B8AE]">
                ({filteredAcademy.length})
              </span>
            </div>
            <div className="flex items-center gap-1">
              {INTAKE_POSITIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setFilterPos(opt.value)}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium transition-colors ${
                    filterPos === opt.value
                      ? 'bg-[#22C55E] text-[#052010] font-bold'
                      : 'bg-[#0E1A16] text-[#A3B8AE] hover:text-[#ECF4F0] border border-[#2A4A3D]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
            {filteredAcademy.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 text-[#A3B8AE]">
                <GraduationCap className="w-9 h-9 text-[#3A6352] mb-2" />
                <div className="text-[13px] font-semibold text-[#ECF4F0]">
                  No prospects match this filter
                </div>
                <p className="text-[11.5px] mt-1 max-w-xs">
                  Scout a new intake above or switch the position filter to inspect your U19 squad.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                {filteredAcademy.map((p) => {
                  const pot = getPotentialDisplay(p);
                  const currentFocus = p.academyFocus ?? 'balanced';
                  const mentorChoices = [...seniorMentors].sort((a, b) => {
                    const aSame = a.positionGroup === p.positionGroup ? 0 : 1;
                    const bSame = b.positionGroup === p.positionGroup ? 0 : 1;
                    return aSame - bSame || b.overall - a.overall;
                  });
                  const assignedMentor = p.mentorId
                    ? club.players.find((pl) => pl.id === p.mentorId)
                    : undefined;

                  return (
                    <article
                      key={p.id}
                      className="bg-[#162922] hover:bg-[#1B332A] border border-[#2A4A3D] hover:border-[#3A6352] rounded-xl p-3 flex flex-col gap-2.5 transition-all"
                    >
                      {/* Top row: Badge, Name, OVR & Stars */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl border flex flex-col items-center justify-center shrink-0 font-mono font-bold leading-none ${
                              POS_BADGE_CLASS[p.positionGroup]
                            }`}
                          >
                            <span className="text-[9.5px] opacity-90">{p.positionGroup}</span>
                            <span className="text-[14px] mt-0.5">{p.overall}</span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => onOpenPlayer(p.id)}
                                className="text-[13px] font-bold text-[#ECF4F0] hover:text-[#4ADE80] truncate transition-colors"
                              >
                                {p.name}
                              </button>
                              {p.seasonGrowth > 0 && (
                                <span className="px-1 py-0.5 rounded bg-[#22C55E]/20 text-[#4ADE80] font-mono text-[9.5px] font-bold">
                                  +{p.seasonGrowth}
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-[#A3B8AE] flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span>{p.age}y</span>
                              <span>·</span>
                              <span className="truncate max-w-[90px]">{p.nationality}</span>
                              <span>·</span>
                              <span
                                className={`px-1.5 py-[1px] rounded border text-[9.5px] font-semibold ${personalityStyle(
                                  p.personality
                                )}`}
                              >
                                {p.personality ?? 'Balanced'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end shrink-0">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-3 h-3 ${
                                  n <= pot.stars
                                    ? 'fill-[#F5B942] text-[#F5B942]'
                                    : 'text-[#2A4A3D]'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="mt-1 text-[10.5px] font-mono">
                            <span className="text-[#A3B8AE]">POT </span>
                            <span
                              className={`font-bold ${
                                pot.exact ? 'text-[#FCD34D]' : 'text-[#ECF4F0]'
                              }`}
                            >
                              {pot.label}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Scouting bar + U19 stats */}
                      <div className="bg-[#0E1A16]/75 border border-[#2A4A3D]/80 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between text-[9.5px] mb-1">
                            <span className="text-[#A3B8AE] uppercase tracking-wider">
                              Scout Report
                            </span>
                            <span
                              className={`font-mono font-semibold ${
                                pot.exact ? 'text-[#FCD34D]' : 'text-[#4ADE80]'
                              }`}
                            >
                              {pot.exact ? 'Exact' : `${pot.pct}%`}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#1F382E] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                pot.exact
                                  ? 'bg-gradient-to-r from-[#F5B942] to-[#FCD34D]'
                                  : 'bg-gradient-to-r from-[#22C55E] to-[#4ADE80]'
                              }`}
                              style={{ width: `${pot.pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="text-right shrink-0 text-[10px] font-mono leading-tight">
                          <div className="text-[#ECF4F0]">
                            U19: <span className="font-bold">{p.youthApps ?? 0}</span> apps
                          </div>
                          <div className="text-[#4ADE80]">
                            {p.positionGroup === 'GK'
                              ? 'In training'
                              : `${p.youthGoals ?? 0} goals`}
                          </div>
                        </div>
                      </div>

                      {/* Development Controls: Focus + Mentor */}
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-0.5 text-[10px] text-[#A3B8AE]">
                          <span>Training Focus</span>
                          <select
                            value={currentFocus}
                            onChange={(e) => onSetFocus(p.id, e.target.value as TrainingFocus)}
                            className="bg-[#0E1A16] border border-[#2A4A3D] focus:border-[#4ADE80] rounded-lg px-2 py-1 text-[11px] text-[#ECF4F0] outline-none cursor-pointer"
                          >
                            {FOCUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-[#10201A]">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="flex flex-col gap-0.5 text-[10px] text-[#A3B8AE]">
                          <span>
                            Senior Mentor{' '}
                            {assignedMentor && (
                              <span className="text-[#4ADE80] font-semibold">+35%</span>
                            )}
                          </span>
                          <select
                            value={p.mentorId ?? ''}
                            onChange={(e) => onSetMentor(p.id, e.target.value || undefined)}
                            className="bg-[#0E1A16] border border-[#2A4A3D] focus:border-[#F5B942] rounded-lg px-2 py-1 text-[11px] text-[#ECF4F0] outline-none cursor-pointer"
                          >
                            <option value="" className="bg-[#10201A]">
                              None
                            </option>
                            {mentorChoices.map((m) => (
                              <option key={m.id} value={m.id} className="bg-[#10201A]">
                                {m.positionGroup === p.positionGroup ? '★ ' : ''}
                                {m.name} ({m.positionGroup} {m.overall})
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {/* Actions Row */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <button
                          onClick={() => {
                            const res = onDeepScout(p.id);
                            if (res.error) showToast(res.error, 'error');
                            else showToast(`Scout report updated for ${p.name}!`, 'ok');
                          }}
                          disabled={pot.exact}
                          className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 transition-all whitespace-nowrap ${
                            pot.exact
                              ? 'bg-[#0E1A16] border border-[#2A4A3D] text-[#6E8A7E] cursor-not-allowed'
                              : 'bg-[#F5B942]/15 hover:bg-[#F5B942]/25 border border-[#F5B942]/45 text-[#FCD34D]'
                          }`}
                        >
                          <Binoculars className="w-3.5 h-3.5" />
                          {pot.exact ? 'Fully Scouted' : 'Scout €50K'}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              const res = onPromoteProspect(p.id);
                              if (res.error) showToast(res.error, 'error');
                              else showToast(`${p.name} promoted to the first team!`, 'ok');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#4ADE80] text-[#052010] text-[10.5px] font-bold flex items-center gap-1 transition-all whitespace-nowrap"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                            Promote
                          </button>

                          <button
                            onClick={() => onReleaseProspect(p.id)}
                            title={`Release ${p.name}`}
                            className="p-1.5 rounded-lg bg-[#0E1A16] hover:bg-[#7F1D1D]/40 border border-[#2A4A3D] hover:border-[#EF4444]/50 text-[#A3B8AE] hover:text-[#FCA5A5] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right: U21 Pathway & Coach Tips */}
        <aside className="lg:col-span-4 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          <div className="flex-1 min-h-0 bg-[#10201A] border border-[#2A4A3D] rounded-xl flex flex-col overflow-hidden">
            <div className="shrink-0 px-3.5 py-2 border-b border-[#2A4A3D] bg-[#162922] flex items-center justify-between">
              <span className="text-[12.5px] font-bold text-[#ECF4F0]">U21 First-Team Pathway</span>
              <span className="text-[10.5px] font-mono text-[#4ADE80]">
                {seniorU21.length} players
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 flex flex-col gap-1.5">
              {seniorU21.length === 0 ? (
                <div className="py-8 text-center text-[11.5px] text-[#6E8A7E]">
                  No U21 players in the first-team squad yet. Promote a standout from the left!
                </div>
              ) : (
                seniorU21.map((p) => {
                  const room = Math.max(0, p.potential - p.overall);
                  return (
                    <button
                      key={p.id}
                      onClick={() => onOpenPlayer(p.id)}
                      className="w-full text-left bg-[#162922] hover:bg-[#1F382E] border border-[#2A4A3D] rounded-lg px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-bold shrink-0 ${
                            POS_BADGE_CLASS[p.positionGroup]
                          }`}
                        >
                          {p.positionGroup}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#ECF4F0] truncate">
                            {p.name}
                          </div>
                          <div className="text-[10px] text-[#A3B8AE]">
                            {p.age}y · {p.appearances} apps · {p.seasonGoals} gls
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <div className="text-[12px] font-bold text-[#ECF4F0]">
                          {p.overall}
                          <span className="text-[#6E8A7E] text-[10px]"> → {p.potential}</span>
                        </div>
                        <div className="text-[9.5px] text-[#4ADE80]">
                          +{p.seasonGrowth} season · +{room} room
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="shrink-0 bg-gradient-to-br from-[#162922] to-[#10201A] border border-[#F5B942]/35 rounded-xl p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FCD34D] uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Head of Youth Tip
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#D8E6DF] leading-relaxed">
              Pair <strong className="text-[#FCD34D]">Wonderkids</strong> with same-position senior
              mentors for a <strong className="text-[#4ADE80]">+35% growth boost</strong>, and run{' '}
              <strong className="text-[#FCD34D]">€50K</strong> scout reports to lock in their exact
              potential ceiling before promoting.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

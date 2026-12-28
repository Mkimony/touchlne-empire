import { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Binoculars,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { getEffectiveSlots } from '../../engine/roles.ts';
import type { PositionGroup } from '../../engine/types.ts';
import { getPlayerPositionLabel } from '../../game/careerEngine.ts';
import type { CareerState, ManagedPlayer, TrainingFocus } from '../../game/types.ts';
import { PlayerFace } from './PlayerFace.tsx';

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

const POS_OPTIONS: Array<{ value: 'ALL' | PositionGroup; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'GK', label: 'GK' },
  { value: 'DEF', label: 'DEF' },
  { value: 'MID', label: 'MID' },
  { value: 'FWD', label: 'FWD' },
];

function getPotentialDisplay(p: ManagedPlayer): {
  label: string;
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
    exact,
    pct,
    stars,
  };
}

function posTextColor(pos: PositionGroup): string {
  switch (pos) {
    case 'GK':
      return 'text-[#E3B341]';
    case 'DEF':
      return 'text-[#58A6FF]';
    case 'MID':
      return 'text-[#3FB950]';
    case 'FWD':
      return 'text-[#F87171]';
  }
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'detail' | 'u21'>('detail');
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

  const seniorMentors = useMemo(() => {
    const veterans = club.players.filter((p) => p.age >= 24);
    const pool = veterans.length >= 3 ? veterans : club.players;
    return [...pool].sort((a, b) => b.overall - a.overall);
  }, [club.players]);

  const filteredAcademy = useMemo(() => {
    const list =
      filterPos === 'ALL' ? academy : academy.filter((p) => p.positionGroup === filterPos);
    return [...list].sort((a, b) => b.potential - a.potential || b.overall - a.overall);
  }, [academy, filterPos]);

  const selectedProspect = useMemo(() => {
    if (filteredAcademy.length === 0) return null;
    if (selectedId) {
      const found = filteredAcademy.find((p) => p.id === selectedId);
      if (found) return found;
    }
    return filteredAcademy[0];
  }, [filteredAcademy, selectedId]);

  const handleIntake = () => {
    const res = onScoutNewIntake(intakePos);
    if (res.error) showToast(res.error, 'error');
    else
      showToast(
        intakePos === 'ALL'
          ? 'New youth intake joined the U19 squad.'
          : `New ${intakePos}-focused intake joined the U19 squad.`,
        'ok'
      );
  };

  const mentoredCount = academy.filter((p) => Boolean(p.mentorId)).length;
  const topProspect = useMemo(
    () => [...academy].sort((a, b) => b.potential - a.potential || b.overall - a.overall)[0] ?? null,
    [academy]
  );

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#181F25] border border-[#2A343D] rounded-[3px] overflow-hidden">
      {/* Flat PC Window Header / Command Bar */}
      <header className="shrink-0 px-4 py-2.5 bg-[#151B20] border-b border-[#2A343D] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3 min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#E6ECF1] leading-none">
            Youth Academy
          </h1>
          <span className="text-xs text-[#94A3B0] truncate">
            {club.name} U19s · Facility Lv {youthLv}/5 · {academy.length}/10 prospects · {mentoredCount} mentored
            {topProspect ? ` · Best: ${topProspect.name}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs">
          {feedback && (
            <button
              onClick={() => setFeedback(null)}
              className={`mr-1 text-[11px] font-medium hover:underline truncate max-w-[240px] ${
                feedback.tone === 'error' ? 'text-[#F87171]' : 'text-[#3FB950]'
              }`}
            >
              {feedback.text}
            </button>
          )}
          <select
            value={intakePos}
            onChange={(e) => setIntakePos(e.target.value as 'ALL' | PositionGroup)}
            aria-label="Target intake position"
            className="bg-[#11161A] border border-[#2A343D] rounded-[2px] px-2 py-1 text-xs text-[#E6ECF1] focus:outline-none focus:border-[#2EA043]"
          >
            {POS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#151B20]">
                Intake: {opt.label}
              </option>
            ))}
          </select>

          <button
            onClick={handleIntake}
            disabled={career.youthCooldownWeeks > 0}
            className={`px-3 py-1 rounded-[2px] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
              career.youthCooldownWeeks > 0
                ? 'bg-[#202830] border border-[#2A343D] text-[#6A7985] cursor-not-allowed'
                : 'bg-[#238636] hover:bg-[#2EA043] text-white'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            {career.youthCooldownWeeks > 0
              ? `Next Intake: ${career.youthCooldownWeeks}w`
              : 'Request Youth Intake'}
          </button>

          <button
            onClick={onOpenClubFacilities}
            className="px-3 py-1 rounded-[2px] bg-[#181F25] hover:bg-[#202830] border border-[#2A343D] text-xs text-[#C9D3DC] whitespace-nowrap"
          >
            Facilities
          </button>
        </div>
      </header>

      {/* Main FM PC Master-Detail Split */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT: Full U19 Squad Data Table */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col lg:border-r border-[#2A343D] overflow-hidden">
          {/* Position Filter Toolbar */}
          <div className="shrink-0 px-3 py-1.5 bg-[#181F25] border-b border-[#2A343D] flex items-center justify-between gap-2">
            <div className="flex items-center gap-0.5 bg-[#11161A] border border-[#2A343D] p-0.5 rounded-[2px]">
              {POS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setFilterPos(opt.value)}
                  className={`px-2.5 py-0.5 text-[11px] font-medium rounded-[2px] whitespace-nowrap ${
                    filterPos === opt.value
                      ? 'bg-[#202830] text-[#E6ECF1]'
                      : 'text-[#94A3B0] hover:text-[#E6ECF1]'
                  }`}
                >
                  {opt.label === 'All' ? `All (${academy.length})` : opt.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[#6A7985] font-mono tabular-nums hidden sm:inline">
              Select a row to inspect or mentor · +{youthLv * 2} POT facility bonus
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            {filteredAcademy.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 text-[#94A3B0]">
                <div className="text-sm font-semibold text-[#E6ECF1]">No prospects in this view</div>
                <p className="text-xs mt-1 max-w-xs">
                  Request a new youth intake from the top bar or switch the position filter.
                </p>
              </div>
            ) : (
              <table className="w-full text-[11.5px] whitespace-nowrap border-collapse">
                <thead className="sticky top-0 z-10 bg-[#151B20] border-b border-[#2A343D]">
                  <tr className="text-[#94A3B0] text-[10.5px] font-medium select-none">
                    <th className="py-1.5 pl-3 pr-2 text-left">Player</th>
                    <th className="py-1.5 px-2 text-left">Pos</th>
                    <th className="py-1.5 px-2 text-right font-mono">Age</th>
                    <th className="py-1.5 px-2 text-left">Personality</th>
                    <th className="py-1.5 px-2 text-right font-mono">OVR</th>
                    <th className="py-1.5 px-2 text-right font-mono">POT</th>
                    <th className="py-1.5 px-2 text-right font-mono">Scout</th>
                    <th className="py-1.5 px-2 text-right font-mono">U19</th>
                    <th className="py-1.5 px-2 text-left">Focus</th>
                    <th className="py-1.5 pl-2 pr-3 text-left">Mentor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232C34] tabular-nums">
                  {filteredAcademy.map((p, idx) => {
                    const pot = getPotentialDisplay(p);
                    const isSelected = selectedProspect?.id === p.id;
                    const mentor = p.mentorId
                      ? club.players.find((m) => m.id === p.mentorId)
                      : undefined;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => {
                          setSelectedId(p.id);
                          setRightTab('detail');
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#202F2A] text-white'
                            : idx % 2 === 1
                              ? 'bg-[#161C22] hover:bg-[#1E262E]'
                              : 'hover:bg-[#1E262E]'
                        }`}
                      >
                        <td className="py-1.5 pl-3 pr-2">
                          <div className="flex items-center gap-2">
                            <PlayerFace
                              id={p.id}
                              name={p.name}
                              nationality={p.nationality}
                              age={p.age}
                              positionGroup={p.positionGroup}
                              primaryColor={club.primaryColor}
                              secondaryColor={club.secondaryColor}
                              gkColor={club.gkColor}
                              size={26}
                            />
                            <div className="min-w-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenPlayer(p.id);
                                }}
                                className="font-medium text-[#E6ECF1] hover:text-[#3FB950] hover:underline text-left block leading-tight"
                              >
                                {p.name}
                              </button>
                              <span className="text-[10px] text-[#6A7985] block leading-tight">
                                {p.nationality}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className={`py-1.5 px-2 font-mono font-semibold ${posTextColor(p.positionGroup)}`}>
                          {getPlayerPositionLabel(p)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#C9D3DC]">{p.age}</td>
                        <td
                          className={`py-1.5 px-2 text-[11px] ${
                            p.personality === 'Wonderkid'
                              ? 'text-[#E3B341] font-semibold'
                              : p.personality === 'Determined' || p.personality === 'Professional'
                                ? 'text-[#3FB950]'
                                : 'text-[#94A3B0]'
                          }`}
                        >
                          {p.personality ?? 'Balanced'}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-semibold text-[#E6ECF1]">
                          {p.overall}
                          {p.seasonGrowth > 0 && (
                            <span className="ml-1 text-[10px] text-[#3FB950]">+{p.seasonGrowth}</span>
                          )}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono font-semibold ${
                            pot.exact ? 'text-[#E3B341]' : 'text-[#C9D3DC]'
                          }`}
                        >
                          {pot.label}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#94A3B0]">
                          {pot.pct}%
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#94A3B0]">
                          {p.youthApps ?? 0}
                          {p.positionGroup !== 'GK' && (
                            <span className="text-[#6A7985]"> / {p.youthGoals ?? 0}g</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-[#C9D3DC] capitalize">
                          {p.academyFocus ?? 'balanced'}
                        </td>
                        <td className="py-1.5 pl-2 pr-3 text-[#94A3B0]">
                          {mentor ? (
                            <span className="text-[#3FB950]">{mentor.name}</span>
                          ) : (
                            <span className="text-[#566470]">Unassigned</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* RIGHT: Fixed PC Inspector Pane (Selected Prospect | U21 Pathway) */}
        <aside className="lg:w-[340px] shrink-0 min-h-0 flex flex-col bg-[#151B20] overflow-hidden">
          <div className="shrink-0 grid grid-cols-2 border-b border-[#2A343D] text-xs font-medium">
            <button
              onClick={() => setRightTab('detail')}
              className={`py-2 text-center border-b-2 transition-colors ${
                rightTab === 'detail'
                  ? 'border-[#2EA043] text-[#E6ECF1] bg-[#181F25]'
                  : 'border-transparent text-[#94A3B0] hover:text-[#E6ECF1]'
              }`}
            >
              Prospect Report
            </button>
            <button
              onClick={() => setRightTab('u21')}
              className={`py-2 text-center border-b-2 transition-colors ${
                rightTab === 'u21'
                  ? 'border-[#2EA043] text-[#E6ECF1] bg-[#181F25]'
                  : 'border-transparent text-[#94A3B0] hover:text-[#E6ECF1]'
              }`}
            >
              U21 Pathway ({seniorU21.length})
            </button>
          </div>

          {rightTab === 'detail' ? (
            selectedProspect ? (
              <ProspectInspector
                prospect={selectedProspect}
                club={club}
                seniorMentors={seniorMentors}
                onSetFocus={onSetFocus}
                onSetMentor={onSetMentor}
                onDeepScout={(id) => {
                  const res = onDeepScout(id);
                  if (res.error) showToast(res.error, 'error');
                  else showToast(`Scout report updated for ${selectedProspect.name}.`, 'ok');
                }}
                onPromote={(id) => {
                  const res = onPromoteProspect(id);
                  if (res.error) showToast(res.error, 'error');
                  else showToast(`${selectedProspect.name} promoted to first team.`, 'ok');
                }}
                onRelease={(id) => onReleaseProspect(id)}
                onOpenPlayer={onOpenPlayer}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center p-6 text-xs text-[#6A7985] text-center">
                Select a prospect from the table to inspect scouting details, assign a mentor, or promote them.
              </div>
            )
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#232C34]">
              {seniorU21.length === 0 ? (
                <div className="p-6 text-xs text-[#6A7985] text-center">
                  No U21 players in the first-team squad yet.
                </div>
              ) : (
                seniorU21.map((p) => {
                  const room = Math.max(0, p.potential - p.overall);
                  return (
                    <button
                      key={p.id}
                      onClick={() => onOpenPlayer(p.id)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-[#1E262E] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PlayerFace
                          id={p.id}
                          name={p.name}
                          nationality={p.nationality}
                          age={p.age}
                          positionGroup={p.positionGroup}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          gkColor={club.gkColor}
                          size={32}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#E6ECF1] truncate">{p.name}</div>
                          <div className="text-[10.5px] text-[#94A3B0]">
                            <span className={posTextColor(p.positionGroup)}>
                              {getPlayerPositionLabel(p, getEffectiveSlots(club.tactic))}
                            </span>{' '}
                            · {p.age}y · {p.appearances} apps
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0 text-[11px]">
                        <div className="text-[#E6ECF1] font-semibold">
                          {p.overall} → {p.potential}
                        </div>
                        <div className="text-[10px] text-[#3FB950]">+{room} room</div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function ProspectInspector({
  prospect: p,
  club,
  seniorMentors,
  onSetFocus,
  onSetMentor,
  onDeepScout,
  onPromote,
  onRelease,
  onOpenPlayer,
}: {
  prospect: ManagedPlayer;
  club: CareerState['clubs'][string];
  seniorMentors: ManagedPlayer[];
  onSetFocus: (id: string, focus: TrainingFocus) => void;
  onSetMentor: (id: string, mentorId: string | undefined) => void;
  onDeepScout: (id: string) => void;
  onPromote: (id: string) => void;
  onRelease: (id: string) => void;
  onOpenPlayer: (id: string) => void;
}) {
  const pot = getPotentialDisplay(p);
  const mentorChoices = useMemo(() => {
    return [...seniorMentors].sort((a, b) => {
      const aSame = a.positionGroup === p.positionGroup ? 0 : 1;
      const bSame = b.positionGroup === p.positionGroup ? 0 : 1;
      return aSame - bSame || b.overall - a.overall;
    });
  }, [seniorMentors, p.positionGroup]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
      {/* Studio Portrait & Identity */}
      <div className="p-3.5 border-b border-[#2A343D] flex items-start gap-3 bg-[#181F25]">
        <PlayerFace
          id={p.id}
          name={p.name}
          nationality={p.nationality}
          age={p.age}
          positionGroup={p.positionGroup}
          primaryColor={club.primaryColor}
          secondaryColor={club.secondaryColor}
          gkColor={club.gkColor}
          size={86}
          className="border border-[#2A343D]"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <button
            onClick={() => onOpenPlayer(p.id)}
            className="font-display text-2xl font-bold text-[#E6ECF1] hover:text-[#3FB950] leading-none text-left block truncate"
          >
            {p.name}
          </button>
          <div className="text-[11px] text-[#94A3B0]">
            <span className={`font-semibold ${posTextColor(p.positionGroup)}`}>
              {getPlayerPositionLabel(p)}
            </span>{' '}
            · {p.defaultRole} · {p.age}y · {p.nationality}
          </div>
          <div className="flex items-center gap-0.5 pt-0.5" title={`Potential rating: ${pot.stars} / 5 stars`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-3.5 h-3.5 ${
                  n <= pot.stars ? 'fill-[#D29922] text-[#D29922]' : 'text-[#2A343D]'
                }`}
              />
            ))}
            <span className="ml-1.5 text-[10.5px] font-medium text-[#C9D3DC]">
              {p.personality ?? 'Balanced'}
            </span>
          </div>
        </div>
      </div>

      {/* Key Metrics Grid (Flat hairline ledger, no tiles) */}
      <div className="grid grid-cols-3 border-b border-[#2A343D] divide-x divide-[#2A343D] font-mono tabular-nums text-center">
        <div className="py-2 px-1">
          <div className="text-[9.5px] font-sans text-[#6A7985]">Current</div>
          <div className="text-base font-bold text-[#E6ECF1] leading-tight">{p.overall}</div>
        </div>
        <div className="py-2 px-1">
          <div className="text-[9.5px] font-sans text-[#6A7985]">Potential</div>
          <div className={`text-base font-bold leading-tight ${pot.exact ? 'text-[#E3B341]' : 'text-[#C9D3DC]'}`}>
            {pot.label}
          </div>
        </div>
        <div className="py-2 px-1">
          <div className="text-[9.5px] font-sans text-[#6A7985]">U19 Apps</div>
          <div className="text-base font-bold text-[#E6ECF1] leading-tight">
            {p.youthApps ?? 0}
            {p.positionGroup !== 'GK' && (
              <span className="text-[10.5px] text-[#3FB950] font-normal"> ({p.youthGoals ?? 0}g)</span>
            )}
          </div>
        </div>
      </div>

      {/* Scouting Progress */}
      <div className="p-3.5 border-b border-[#2A343D] space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#94A3B0]">Scout Report Knowledge</span>
          <span className={`font-mono font-semibold ${pot.exact ? 'text-[#E3B341]' : 'text-[#E6ECF1]'}`}>
            {pot.exact ? '100% Exact' : `${pot.pct}%`}
          </span>
        </div>
        <div className="h-1.5 w-full bg-[#11161A] overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${pot.exact ? 'bg-[#D29922]' : 'bg-[#2EA043]'}`}
            style={{ width: `${pot.pct}%` }}
          />
        </div>
        <button
          onClick={() => onDeepScout(p.id)}
          disabled={pot.exact}
          className={`w-full py-1.5 text-xs font-medium rounded-[2px] border inline-flex items-center justify-center gap-1.5 ${
            pot.exact
              ? 'bg-[#11161A] border-[#2A343D] text-[#6A7985] cursor-not-allowed'
              : 'bg-[#181F25] hover:bg-[#202830] border-[#D29922]/60 text-[#E3B341]'
          }`}
        >
          <Binoculars className="w-3.5 h-3.5" />
          {pot.exact ? 'Fully Scouted' : 'Commission Scout Report (€50K)'}
        </button>
      </div>

      {/* Development Plan */}
      <div className="p-3.5 border-b border-[#2A343D] space-y-2.5">
        <div className="text-[11px] font-semibold text-[#E6ECF1]">Development Plan</div>

        <label className="block space-y-1 text-[11px] text-[#94A3B0]">
          <span>Individual Training Focus</span>
          <select
            value={p.academyFocus ?? 'balanced'}
            onChange={(e) => onSetFocus(p.id, e.target.value as TrainingFocus)}
            className="w-full bg-[#11161A] border border-[#2A343D] focus:border-[#2EA043] rounded-[2px] px-2 py-1.5 text-xs text-[#E6ECF1] outline-none"
          >
            {FOCUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#151B20]">
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1 text-[11px] text-[#94A3B0]">
          <span>Senior Mentor {p.mentorId ? '(+35% growth boost active)' : ''}</span>
          <select
            value={p.mentorId ?? ''}
            onChange={(e) => onSetMentor(p.id, e.target.value || undefined)}
            className="w-full bg-[#11161A] border border-[#2A343D] focus:border-[#2EA043] rounded-[2px] px-2 py-1.5 text-xs text-[#E6ECF1] outline-none"
          >
            <option value="" className="bg-[#151B20]">
              Unassigned
            </option>
            {mentorChoices.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#151B20]">
                {m.positionGroup === p.positionGroup ? 'Same Pos · ' : ''}
                {m.name} ({getPlayerPositionLabel(m, getEffectiveSlots(club.tactic))} {m.overall})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Actions */}
      <div className="p-3.5 mt-auto space-y-2">
        <button
          onClick={() => onPromote(p.id)}
          className="w-full py-2 rounded-[2px] bg-[#238636] hover:bg-[#2EA043] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <ArrowUpCircle className="w-3.5 h-3.5" />
          Promote to Senior Squad
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onOpenPlayer(p.id)}
            className="py-1.5 rounded-[2px] bg-[#181F25] hover:bg-[#202830] border border-[#2A343D] text-xs text-[#C9D3DC]"
          >
            Full Profile
          </button>
          <button
            onClick={() => onRelease(p.id)}
            className="py-1.5 rounded-[2px] bg-[#181F25] hover:bg-[#3A1E22] border border-[#2A343D] hover:border-[#F85149]/50 text-xs text-[#C9D3DC] hover:text-[#FCA5A5] inline-flex items-center justify-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            Release
          </button>
        </div>
      </div>
    </div>
  );
}

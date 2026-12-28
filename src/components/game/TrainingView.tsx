import { useMemo, useState } from 'react';
import { Activity, Dumbbell, TrendingUp } from 'lucide-react';
import trainingImgSrc from '../../assets/images/training_ground_banner_1798309447718.jpg';
import { getEffectiveSlots } from '../../engine/roles.ts';
import { getPlayerPositionLabel } from '../../game/careerEngine.ts';
import type { CareerState, TrainingFocus, TrainingIntensity } from '../../game/types.ts';
import { PlayerFace } from './PlayerFace.tsx';

interface TrainingViewProps {
  career: CareerState;
  onUpdateTraining: (focus: TrainingFocus, intensity: TrainingIntensity) => void;
  onOpenPlayer: (playerId: string) => void;
}

const TRAINING_FOCUSES: Array<{ id: TrainingFocus; label: string; desc: string }> = [
  { id: 'balanced', label: 'Balanced', desc: 'All-round technical, mental, and stamina progression.' },
  { id: 'attacking', label: 'Attacking', desc: 'Finishing, off-the-ball runs, dribbling, and composure.' },
  { id: 'defending', label: 'Defending', desc: 'Tackling, positioning, heading, and anticipation.' },
  { id: 'possession', label: 'Possession', desc: 'Passing accuracy, vision, technique, and decisions.' },
  { id: 'physical', label: 'Physical', desc: 'Pace, acceleration, stamina, strength, and work rate.' },
  { id: 'recovery', label: 'Recovery', desc: 'Light sessions to restore matchday fitness rapidly.' },
];

const INTENSITIES: Array<{ id: TrainingIntensity; label: string; detail: string }> = [
  { id: 'light', label: 'Light', detail: '+7 fitness · lower injury risk' },
  { id: 'normal', label: 'Normal', detail: 'Balanced growth and recovery' },
  { id: 'intense', label: 'Intense', detail: '1.55× growth · higher fatigue' },
];

export function TrainingView({ career, onUpdateTraining, onOpenPlayer }: TrainingViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const club = career.clubs[career.userClubId];

  const stats = useMemo(() => {
    const count = Math.max(1, club.players.length);
    const avgFit = Math.round(club.players.reduce((s, p) => s + p.fitness, 0) / count);
    const improved = club.players.filter((p) => p.seasonGrowth > 0).length;
    const injured = club.players.filter((p) => p.injuryWeeks > 0).length;
    return { avgFit, improved, injured };
  }, [club.players]);

  const progressPlayers = useMemo(() => {
    return [...club.players]
      .sort((a, b) => b.seasonGrowth - a.seasonGrowth || a.fitness - b.fitness || b.overall - a.overall);
  }, [club.players]);

  const activeFocus = TRAINING_FOCUSES.find((f) => f.id === career.training.focus);

  return (
    <div className="h-full min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {/* Header */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2A343D]">
        <div className="flex items-center gap-2">
          <Dumbbell className="w-4 h-4 text-[#2EA043]" />
          <h1 className="font-display text-2xl font-bold tracking-tight text-white leading-none">
            Training Ground
          </h1>
          <span className="text-xs text-[#94A3B0] hidden sm:inline">
            · {club.name} · Facility Lv {club.facilities.training}/5
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <span className="inline-flex items-center gap-1 text-[#C9D3DC]">
            <Activity className="w-3.5 h-3.5 text-[#2EA043]" />
            Avg Fit <strong className="text-white">{stats.avgFit}%</strong>
          </span>
          <span className="inline-flex items-center gap-1 text-[#C9D3DC]">
            <TrendingUp className="w-3.5 h-3.5 text-[#3FB950]" />
            Improved <strong className="text-white">{stats.improved}</strong>
          </span>
          {stats.injured > 0 && (
            <span className="text-[#F87171]">
              Injured <strong>{stats.injured}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Main 2-column layout fitting cleanly in one screen */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
        {/* Left: Banner + Focus & Intensity controls */}
        <div className="lg:col-span-7 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          <div className="flex-1 min-h-[120px] relative rounded-[3px] overflow-hidden border border-[#2A343D] bg-[#181F25]">
            {!imgFailed ? (
              <img
                src={trainingImgSrc}
                alt="Football training pitch at early dawn"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#141B20] via-[#11161A] to-[#181F25]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#11161A]/90 via-[#11161A]/35 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[11px] text-[#C9D3DC]">Weekly schedule · Season {career.season}</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5 leading-tight">
                  {activeFocus?.label} focus · {career.training.intensity}
                </h2>
              </div>
              <div className="text-xs font-mono text-[#E6ECF1] tabular-nums">
                {stats.improved} players improved this season
              </div>
            </div>
          </div>

          <div className="shrink-0 space-y-1.5">
            <h3 className="text-[11px] font-medium text-[#94A3B0]">Weekly focus</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TRAINING_FOCUSES.map((f) => {
                const active = career.training.focus === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => onUpdateTraining(f.id, career.training.intensity)}
                    className={`text-left p-2.5 rounded-[3px] border transition-colors ${
                      active
                        ? 'bg-[#202830] border-[#2EA043]'
                        : 'bg-[#181F25] border-[#2A343D] hover:border-[#3B4854]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">{f.label}</div>
                    <p className="text-[11px] text-[#94A3B0] mt-0.5 leading-snug">{f.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="shrink-0 space-y-1.5">
            <h3 className="text-[11px] font-medium text-[#94A3B0]">Training intensity</h3>
            <div className="grid grid-cols-3 gap-2">
              {INTENSITIES.map((lvl) => {
                const active = career.training.intensity === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    onClick={() => onUpdateTraining(career.training.focus, lvl.id)}
                    className={`text-left p-2.5 rounded-[3px] border transition-colors ${
                      active
                        ? 'bg-[#202830] border-[#2EA043]'
                        : 'bg-[#181F25] border-[#2A343D] hover:border-[#3B4854]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">{lvl.label}</div>
                    <div className="text-[10.5px] text-[#94A3B0] mt-0.5">{lvl.detail}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Squad Fitness & Development Tracker */}
        <div className="lg:col-span-5 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
          <div className="shrink-0 px-3 py-2 border-b border-[#2A343D] flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white">Squad Readiness &amp; Growth</h3>
            <span className="text-[10.5px] font-mono text-[#94A3B0]">{club.players.length} players</span>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-[11px] whitespace-nowrap">
              <thead className="sticky top-0 bg-[#181F25] z-10 shadow-[0_1px_0_0_#2A343D] text-[#94A3B0] font-mono text-[10px]">
                <tr>
                  <th className="py-1.5 pl-3 pr-2 text-left font-sans font-medium">Player</th>
                  <th className="py-1.5 px-2 text-left font-medium">Pos</th>
                  <th className="py-1.5 px-2 text-right font-medium">OVR</th>
                  <th className="py-1.5 px-2 text-right font-medium">POT</th>
                  <th className="py-1.5 px-2 text-right font-medium">Fit</th>
                  <th className="py-1.5 pl-2 pr-3 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A343D]/70 tabular-nums">
                {progressPlayers.map((p) => (
                  <tr key={p.id} className="hover:bg-[#202830]/60">
                    <td className="py-1 pl-3 pr-2">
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
                          size={22}
                        />
                        <button
                          onClick={() => onOpenPlayer(p.id)}
                          className="font-medium text-white hover:text-[#3FB950] hover:underline transition-colors text-left"
                        >
                          {p.name}
                        </button>
                      </div>
                    </td>
                    <td className="py-1.5 px-2 font-mono text-[#94A3B0]">
                      {getPlayerPositionLabel(p, getEffectiveSlots(club.tactic))}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-semibold text-white">
                      {p.overall}
                      {p.seasonGrowth > 0 && (
                        <span className="ml-0.5 text-[10px] text-[#3FB950]">+{p.seasonGrowth}</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-[#94A3B0]">{p.potential}</td>
                    <td className={`py-1.5 px-2 text-right font-mono ${p.fitness < 72 ? 'text-[#FBBF24]' : 'text-[#3FB950]'}`}>
                      {p.fitness}%
                    </td>
                    <td className="py-1.5 pl-2 pr-3 text-right font-mono text-[10px]">
                      {p.loanOutClubName ? (
                        <span className="text-[#60A5FA]" title={`On loan at ${p.loanOutClubName}`}>Loan</span>
                      ) : (p.suspendedWeeks ?? 0) > 0 ? (
                        <span className="text-[#F59E0B]">Sus {p.suspendedWeeks}w</span>
                      ) : p.injuryWeeks > 0 ? (
                        <span className="text-[#F87171]">Inj {p.injuryWeeks}w</span>
                      ) : p.fitness < 72 ? (
                        <span className="text-[#FBBF24]">Tired</span>
                      ) : (
                        <span className="text-[#3FB950]">Peak</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

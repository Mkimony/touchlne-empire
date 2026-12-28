import { useMemo, useState } from 'react';
import { Calendar, FastForward, Play } from 'lucide-react';
import { getFixtureDateLabel } from '../../game/careerEngine.ts';
import type { CareerState } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';

type ScheduleScope = 'club' | 'league';

interface ScheduleViewProps {
  career: CareerState;
  onSimToWeek: (targetWeek: number, inclusive?: boolean) => void;
  onPlayMatchday: () => void;
  onOpenClub: (clubId: string) => void;
}

export function ScheduleView({
  career,
  onSimToWeek,
  onPlayMatchday,
  onOpenClub,
}: ScheduleViewProps) {
  const [scope, setScope] = useState<ScheduleScope>('club');
  const [selectedSimWeek, setSelectedSimWeek] = useState<number>(
    Math.min(career.totalWeeks, career.currentWeek + 3)
  );
  const [leagueWeek, setLeagueWeek] = useState<number>(
    Math.min(career.currentWeek, career.totalWeeks)
  );

  const clubFixtures = useMemo(() => {
    return career.fixtures
      .filter((f) => f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)
      .sort((a, b) => a.week - b.week);
  }, [career.fixtures, career.userClubId]);

  const allWeekFixtures = useMemo(() => {
    return career.fixtures.filter((f) => f.week === leagueWeek);
  }, [career.fixtures, leagueWeek]);

  const seasonComplete = career.currentWeek > career.totalWeeks;
  const futureWeeks = useMemo(() => {
    const arr: number[] = [];
    for (let w = career.currentWeek; w <= career.totalWeeks; w++) arr.push(w);
    return arr;
  }, [career.currentWeek, career.totalWeeks]);

  const handleQuickSimToDate = () => {
    if (seasonComplete) return;
    const clamped = Math.max(career.currentWeek, Math.min(career.totalWeeks, selectedSimWeek));
    // Sim up THROUGH the chosen date if it's the current week, else arrive ready to play it
    onSimToWeek(clamped, clamped === career.currentWeek);
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Toolbar: Scope + FM "Sim to Selected Date" control */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A343D]">
        <div className="flex items-center gap-1 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
          <button
            onClick={() => setScope('club')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap ${
              scope === 'club' ? 'bg-[#202830] text-white' : 'text-[#94A3B0] hover:text-white'
            }`}
          >
            My Schedule
          </button>
          <button
            onClick={() => setScope('league')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap ${
              scope === 'league' ? 'bg-[#202830] text-white' : 'text-[#94A3B0] hover:text-white'
            }`}
          >
            All League
          </button>
        </div>

        {/* Sim to Selected Date bar */}
        {!seasonComplete && futureWeeks.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#94A3B0]">
              <Calendar className="w-3.5 h-3.5 text-[#2EA043]" />
              Sim to date:
            </span>
            <select
              value={Math.max(career.currentWeek, Math.min(career.totalWeeks, selectedSimWeek))}
              onChange={(e) => setSelectedSimWeek(Number(e.target.value))}
              className="bg-[#181F25] border border-[#2A343D] text-xs text-white px-2.5 py-1.5 rounded-[2px] focus:outline-none focus:border-[#2EA043]"
            >
              {futureWeeks.map((w) => (
                <option key={w} value={w}>
                  {getFixtureDateLabel(career.season, w).full} (Wk {w})
                </option>
              ))}
            </select>
            <button
              onClick={handleQuickSimToDate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#238636] text-white rounded-[2px] hover:bg-[#3FB950] transition-colors whitespace-nowrap"
            >
              <FastForward className="w-3.5 h-3.5" />
              Sim
            </button>
          </div>
        ) : (
          <span className="text-xs font-mono text-[#3FB950]">
            Season {career.season} Complete
          </span>
        )}
      </div>

      {/* Scrollable FM-style Fixture Timeline */}
      {scope === 'club' ? (
        <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
          <div className="shrink-0 px-4 py-2 border-b border-[#2A343D] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">
              Season {career.season} Schedule · {career.clubs[career.userClubId].name}
            </h2>
            <span className="text-[11px] font-mono text-[#94A3B0] tabular-nums">
              {clubFixtures.filter((f) => f.played).length} played · {clubFixtures.filter((f) => !f.played).length} remaining
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-[#181F25] z-10">
                <tr className="text-[#94A3B0] border-b border-[#2A343D] font-mono text-[11px]">
                  <th className="py-2 pl-4 pr-2 text-left font-medium w-36">Date</th>
                  <th className="py-2 px-2 text-center font-medium w-10">Wk</th>
                  <th className="py-2 px-2 text-center font-medium w-12">Ven</th>
                  <th className="py-2 px-2 text-left font-sans font-medium">Opponent</th>
                  <th className="py-2 px-2 text-center font-medium w-24">Result</th>
                  <th className="py-2 px-2 text-right font-medium w-24">xG</th>
                  <th className="py-2 pl-2 pr-4 text-right font-sans font-medium w-36">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A343D]/70 tabular-nums">
                {clubFixtures.map((f) => {
                  const isHome = f.homeClubId === career.userClubId;
                  const opp = career.clubs[isHome ? f.awayClubId : f.homeClubId];
                  const isNext = !f.played && f.week === career.currentWeek;
                  const isFuture = !f.played && f.week > career.currentWeek;
                  const uGoals = isHome ? f.homeGoals : f.awayGoals;
                  const oGoals = isHome ? f.awayGoals : f.homeGoals;
                  const outcome = f.played ? (uGoals > oGoals ? 'W' : uGoals < oGoals ? 'L' : 'D') : null;
                  const dateInfo = getFixtureDateLabel(career.season, f.week);

                  return (
                    <tr
                      key={f.id}
                      className={
                        isNext
                          ? 'bg-[#2EA043]/12'
                          : f.played
                            ? 'bg-[#151B20]/40 hover:bg-[#202830]/50'
                            : 'hover:bg-[#202830]/60'
                      }
                    >
                      <td className="py-2.5 pl-4 pr-2 font-mono text-[#C9D3DC] whitespace-nowrap">
                        {dateInfo.full}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-[#6A7985]">
                        {f.week}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-[#94A3B0]">
                        {isHome ? 'H' : 'A'}
                      </td>
                      <td className="py-2.5 px-2 font-sans">
                        <div className="flex items-center gap-2.5">
                          <button
                            onClick={() => onOpenClub(opp.id)}
                            className="flex items-center gap-2.5 hover:text-[#3FB950] transition-colors text-left"
                          >
                            <ClubLogo
                              clubId={opp.id}
                              primaryColor={opp.primaryColor}
                              secondaryColor={opp.secondaryColor}
                              shortName={opp.shortName}
                              size={22}
                            />
                            <span className={isNext ? 'font-semibold text-white hover:text-[#3FB950]' : 'text-[#E6ECF1] hover:text-[#3FB950]'}>
                              {opp.name}
                            </span>
                          </button>
                          {isNext && (
                            <span className="text-[10px] font-mono text-[#3FB950]">NEXT</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono">
                        {f.played ? (
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`font-bold ${
                                outcome === 'W'
                                  ? 'text-[#3FB950]'
                                  : outcome === 'L'
                                    ? 'text-[#F87171]'
                                    : 'text-[#C9D3DC]'
                              }`}
                            >
                              {outcome}
                            </span>
                            <span className="font-semibold text-white">
                              {uGoals}–{oGoals}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[#6A7985]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-[#94A3B0]">
                        {f.played && f.stats
                          ? `${(isHome ? f.stats.homeXG : f.stats.awayXG).toFixed(2)}–${(isHome ? f.stats.awayXG : f.stats.homeXG).toFixed(2)}`
                          : '—'}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        {isNext && (
                          <button
                            onClick={onPlayMatchday}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#238636] text-white rounded hover:bg-[#3FB950] transition-colors"
                          >
                            <Play className="w-3 h-3" />
                            Play Match
                          </button>
                        )}
                        {isFuture && (
                          <button
                            onClick={() => onSimToWeek(f.week, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
                          >
                            <FastForward className="w-3 h-3" />
                            Sim Here
                          </button>
                        )}
                        {f.played && (
                          <span className="text-[10.5px] font-mono text-[#6A7985]">FT</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          <div className="shrink-0 flex items-center gap-2">
            <button
              onClick={() => setLeagueWeek((w) => Math.max(1, w - 1))}
              className="px-3 py-1.5 text-xs bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
            >
              Prev
            </button>
            <select
              value={leagueWeek}
              onChange={(e) => setLeagueWeek(Number(e.target.value))}
              className="bg-[#181F25] border border-[#2A343D] text-xs text-white px-3 py-1.5 rounded focus:outline-none focus:border-[#2EA043]"
            >
              {Array.from({ length: career.totalWeeks }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>
                  Matchweek {w} · {getFixtureDateLabel(career.season, w).full}
                </option>
              ))}
            </select>
            <button
              onClick={() => setLeagueWeek((w) => Math.min(career.totalWeeks, w + 1))}
              className="px-3 py-1.5 text-xs bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
            >
              Next
            </button>
          </div>

          <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] divide-y divide-[#2A343D] overflow-y-auto">
            {allWeekFixtures.map((f) => {
              const h = career.clubs[f.homeClubId];
              const a = career.clubs[f.awayClubId];
              const isUser = f.homeClubId === career.userClubId || f.awayClubId === career.userClubId;
              return (
                <div
                  key={f.id}
                  className={`px-5 py-3.5 grid grid-cols-12 items-center gap-3 text-sm ${
                    isUser ? 'bg-[#2EA043]/10' : ''
                  }`}
                >
                  <div className="col-span-5 flex items-center justify-end gap-2.5 text-right">
                    <button
                      onClick={() => onOpenClub(h.id)}
                      className="flex items-center justify-end gap-2.5 hover:text-[#3FB950] transition-colors"
                    >
                      <span className={isUser && f.homeClubId === career.userClubId ? 'font-semibold text-white hover:text-[#3FB950]' : 'text-[#E6ECF1] hover:text-[#3FB950]'}>
                        {h.name}
                      </span>
                      <ClubLogo
                        clubId={h.id}
                        primaryColor={h.primaryColor}
                        secondaryColor={h.secondaryColor}
                        shortName={h.shortName}
                        size={26}
                      />
                    </button>
                  </div>
                  <div className="col-span-2 text-center font-mono tabular-nums">
                    {f.played ? (
                      <div className="font-semibold text-white">{f.homeGoals} – {f.awayGoals}</div>
                    ) : (
                      <div className="text-xs text-[#94A3B0]">vs</div>
                    )}
                    {f.played && f.stats && (
                      <div className="text-[10px] text-[#94A3B0]">
                        xG {f.stats.homeXG.toFixed(1)}–{f.stats.awayXG.toFixed(1)}
                      </div>
                    )}
                  </div>
                  <div className="col-span-5 flex items-center gap-2.5">
                    <button
                      onClick={() => onOpenClub(a.id)}
                      className="flex items-center gap-2.5 hover:text-[#3FB950] transition-colors"
                    >
                      <ClubLogo
                        clubId={a.id}
                        primaryColor={a.primaryColor}
                        secondaryColor={a.secondaryColor}
                        shortName={a.shortName}
                        size={26}
                      />
                      <span className={isUser && f.awayClubId === career.userClubId ? 'font-semibold text-white hover:text-[#3FB950]' : 'text-[#E6ECF1] hover:text-[#3FB950]'}>
                        {a.name}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

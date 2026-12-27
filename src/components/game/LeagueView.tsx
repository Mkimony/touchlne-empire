import { useMemo, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { isEngineVersionCompatible } from '../../engine/storage.ts';
import type { MatchRecord } from '../../engine/types.ts';
import { computeLeagueTable, formatCurrency } from '../../game/careerEngine.ts';
import type { CareerState } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';

type LeagueSubTab = 'standings' | 'fixtures' | 'records';

interface LeagueViewProps {
  career: CareerState;
  records: MatchRecord[];
  onLoadRecord: (rec: MatchRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearRecords: () => void;
  onExportRecord: (rec: MatchRecord) => void;
  onOpenClub: (clubId: string) => void;
  onOpenPlayer: (playerId: string) => void;
}

export function LeagueView({
  career,
  records,
  onLoadRecord,
  onDeleteRecord,
  onClearRecords,
  onExportRecord,
  onOpenClub,
  onOpenPlayer,
}: LeagueViewProps) {
  const [subTab, setSubTab] = useState<LeagueSubTab>('standings');
  const [selectedWeek, setSelectedWeek] = useState<number>(
    Math.min(career.currentWeek, career.totalWeeks)
  );

  const table = useMemo(() => computeLeagueTable(career), [career]);

  const topScorers = useMemo(() => {
    const all = Object.values(career.clubs).flatMap((c) =>
      c.players.map((p) => ({
        id: p.id,
        name: p.name,
        clubId: c.id,
        clubName: c.name,
        shortName: c.shortName,
        primaryColor: c.primaryColor,
        secondaryColor: c.secondaryColor,
        goals: p.seasonGoals,
        apps: p.appearances,
        ovr: p.overall,
      }))
    );
    return all.filter((p) => p.goals > 0).sort((a, b) => b.goals - a.goals || b.ovr - a.ovr).slice(0, 10);
  }, [career]);

  const weekFixtures = useMemo(
    () => career.fixtures.filter((f) => f.week === selectedWeek),
    [career.fixtures, selectedWeek]
  );

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A4A3D]">
        <div className="flex items-center gap-1 p-0.5 bg-[#162922] border border-[#2A4A3D] rounded-lg">
          {(
            [
              { id: 'standings', label: 'Standings' },
              { id: 'fixtures', label: 'Fixtures' },
              { id: 'records', label: 'Saved Replays' },
            ] as Array<{ id: LeagueSubTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === t.id ? 'bg-[#1F382E] text-white' : 'text-[#A3B8AE] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-[#A3B8AE] font-mono tabular-nums">
          Season {career.season} · Week {Math.min(career.currentWeek, career.totalWeeks)}/{career.totalWeeks}
        </div>
      </div>

      {subTab === 'standings' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
          <div className="lg:col-span-8 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 border-b border-[#2A4A3D]">
              <h2 className="font-display text-lg font-semibold text-white">Premier Division Table</h2>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#162922] z-10">
                  <tr className="text-[#A3B8AE] border-b border-[#2A4A3D] font-mono">
                    <th className="py-2 pl-4 pr-2 text-left font-medium w-8">#</th>
                    <th className="py-2 px-2 text-left font-sans font-medium">Club</th>
                    <th className="py-2 px-2 text-right font-medium">P</th>
                    <th className="py-2 px-2 text-right font-medium">W</th>
                    <th className="py-2 px-2 text-right font-medium">D</th>
                    <th className="py-2 px-2 text-right font-medium">L</th>
                    <th className="py-2 px-2 text-right font-medium">GF</th>
                    <th className="py-2 px-2 text-right font-medium">GA</th>
                    <th className="py-2 px-2 text-right font-medium">GD</th>
                    <th className="py-2 px-2 text-right font-medium">Pts</th>
                    <th className="py-2 pl-2 pr-4 text-right font-sans font-medium">Form</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A4A3D]/70 font-mono tabular-nums">
                  {table.map((row) => {
                    const isUser = row.clubId === career.userClubId;
                    const clubMeta = career.clubs[row.clubId];
                    return (
                      <tr
                        key={row.clubId}
                        className={isUser ? 'bg-[#22C55E]/10' : 'hover:bg-[#1F382E]/60'}
                      >
                        <td className="py-2 pl-4 pr-2 text-[#A3B8AE]">{row.pos}</td>
                        <td className="py-2 px-2 font-sans">
                          <button
                            onClick={() => onOpenClub(row.clubId)}
                            className="flex items-center gap-2 hover:text-[#4ADE80] transition-colors text-left"
                          >
                            <ClubLogo
                              clubId={row.clubId}
                              primaryColor={row.primaryColor}
                              secondaryColor={clubMeta?.secondaryColor}
                              shortName={clubMeta?.shortName ?? row.clubName.slice(0, 3)}
                              size={22}
                            />
                            <span className={isUser ? 'font-semibold text-white hover:text-[#4ADE80]' : 'text-[#ECF4F0] hover:text-[#4ADE80]'}>{row.clubName}</span>
                          </button>
                        </td>
                        <td className="py-2 px-2 text-right text-[#D8E6DF]">{row.played}</td>
                        <td className="py-2 px-2 text-right text-[#D8E6DF]">{row.won}</td>
                        <td className="py-2 px-2 text-right text-[#D8E6DF]">{row.drawn}</td>
                        <td className="py-2 px-2 text-right text-[#D8E6DF]">{row.lost}</td>
                        <td className="py-2 px-2 text-right text-[#A3B8AE]">{row.gf}</td>
                        <td className="py-2 px-2 text-right text-[#A3B8AE]">{row.ga}</td>
                        <td className="py-2 px-2 text-right text-[#D8E6DF]">
                          {row.gd > 0 ? `+${row.gd}` : row.gd}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-white">{row.pts}</td>
                        <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                          {row.form.length === 0 ? (
                            <span className="text-[#6E8A7E]">–</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              {row.form.map((res, idx) => (
                                <span
                                  key={idx}
                                  className={
                                    res === 'W'
                                      ? 'text-[#4ADE80] font-semibold'
                                      : res === 'L'
                                        ? 'text-[#F87171]'
                                        : 'text-[#D8E6DF]'
                                  }
                                >
                                  {res}
                                </span>
                              ))}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 min-h-0 flex flex-col gap-3 overflow-hidden">
            <div className="flex-1 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg flex flex-col overflow-hidden">
              <div className="shrink-0 px-4 py-2.5 border-b border-[#2A4A3D]">
                <h2 className="font-display text-lg font-semibold text-white">Top Scorers</h2>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">
                {topScorers.length === 0 ? (
                  <p className="p-4 text-xs text-[#A3B8AE]">
                    Goals will populate here once Matchweek 1 completes.
                  </p>
                ) : (
                  <div className="divide-y divide-[#2A4A3D]/70 text-xs">
                    {topScorers.map((p, idx) => (
                      <div key={p.id} className="px-4 py-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-[#6E8A7E] w-4">{idx + 1}</span>
                          <ClubLogo
                            clubId={p.clubId}
                            primaryColor={p.primaryColor}
                            secondaryColor={p.secondaryColor}
                            shortName={p.shortName}
                            size={20}
                          />
                          <div className="min-w-0">
                            <button
                              onClick={() => onOpenPlayer(p.id)}
                              className="font-medium text-white hover:text-[#4ADE80] hover:underline transition-colors truncate block text-left"
                            >
                              {p.name}
                            </button>
                            <button
                              onClick={() => onOpenClub(p.clubId)}
                              className="text-[10.5px] text-[#A3B8AE] hover:text-[#4ADE80] hover:underline transition-colors truncate block text-left"
                            >
                              {p.clubName}
                            </button>
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-white tabular-nums">{p.goals}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {career.seasonHistory.length > 0 && (
              <div className="shrink-0 bg-[#162922] border border-[#2A4A3D] rounded-lg overflow-hidden">
                <div className="px-4 py-2 border-b border-[#2A4A3D]">
                  <h2 className="font-display text-base font-semibold text-white">Past Seasons</h2>
                </div>
                <div className="divide-y divide-[#2A4A3D]/70 text-xs max-h-36 overflow-y-auto">
                  {career.seasonHistory.map((h) => (
                    <div key={h.season} className="px-4 py-2 space-y-0.5">
                      <div className="flex items-baseline justify-between">
                        <span className="font-semibold text-white">Season {h.season} · #{h.userClubPos}</span>
                        <span className="font-mono text-[#4ADE80] tabular-nums">{formatCurrency(h.prizeMoney)}</span>
                      </div>
                      <div className="text-[10.5px] text-[#A3B8AE]">
                        Champion:{' '}
                        <button
                          onClick={() => onOpenClub(h.championClubId)}
                          className="text-[#ECF4F0] hover:text-[#4ADE80] hover:underline transition-colors"
                        >
                          {h.championName}
                        </button>{' '}
                        · Pts: {h.userClubPoints}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'fixtures' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          <div className="shrink-0 flex items-center gap-2">
            <button
              onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
              className="px-3 py-1.5 text-xs bg-[#162922] border border-[#2A4A3D] text-[#D8E6DF] rounded hover:border-[#22C55E] hover:text-white transition-colors"
            >
              Prev
            </button>
            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(Number(e.target.value))}
              className="bg-[#162922] border border-[#2A4A3D] text-xs text-white px-3 py-1.5 rounded focus:outline-none focus:border-[#22C55E]"
            >
              {Array.from({ length: career.totalWeeks }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>
                  Matchweek {w}{w === career.currentWeek ? ' (Current)' : ''}
                </option>
              ))}
            </select>
            <button
              onClick={() => setSelectedWeek((w) => Math.min(career.totalWeeks, w + 1))}
              className="px-3 py-1.5 text-xs bg-[#162922] border border-[#2A4A3D] text-[#D8E6DF] rounded hover:border-[#22C55E] hover:text-white transition-colors"
            >
              Next
            </button>
          </div>

          <div className="flex-1 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg divide-y divide-[#2A4A3D] overflow-y-auto">
            {weekFixtures.map((f) => {
              const h = career.clubs[f.homeClubId];
              const a = career.clubs[f.awayClubId];
              const isUser = f.homeClubId === career.userClubId || f.awayClubId === career.userClubId;
              return (
                <div
                  key={f.id}
                  className={`px-5 py-3.5 grid grid-cols-12 items-center gap-3 text-sm ${
                    isUser ? 'bg-[#22C55E]/10' : ''
                  }`}
                >
                  <div className="col-span-5 flex items-center justify-end gap-2.5 text-right">
                    <button
                      onClick={() => onOpenClub(h.id)}
                      className="flex items-center justify-end gap-2.5 hover:text-[#4ADE80] transition-colors"
                    >
                      <span className={isUser && f.homeClubId === career.userClubId ? 'font-semibold text-white hover:text-[#4ADE80]' : 'text-[#ECF4F0] hover:text-[#4ADE80]'}>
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
                      <div className="text-xs text-[#A3B8AE]">vs</div>
                    )}
                    {f.played && f.stats && (
                      <div className="text-[10px] text-[#A3B8AE]">
                        xG {f.stats.homeXG.toFixed(1)}–{f.stats.awayXG.toFixed(1)}
                      </div>
                    )}
                  </div>
                  <div className="col-span-5 flex items-center gap-2.5">
                    <button
                      onClick={() => onOpenClub(a.id)}
                      className="flex items-center gap-2.5 hover:text-[#4ADE80] transition-colors"
                    >
                      <ClubLogo
                        clubId={a.id}
                        primaryColor={a.primaryColor}
                        secondaryColor={a.secondaryColor}
                        shortName={a.shortName}
                        size={26}
                      />
                      <span className={isUser && f.awayClubId === career.userClubId ? 'font-semibold text-white hover:text-[#4ADE80]' : 'text-[#ECF4F0] hover:text-[#4ADE80]'}>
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

      {subTab === 'records' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          <div className="shrink-0 flex items-center justify-between">
            <span className="text-xs text-[#A3B8AE]">Watch saved match replays from completed matchdays</span>
            {records.length > 0 && (
              <button onClick={onClearRecords} className="text-xs text-[#A3B8AE] hover:text-[#FCA5A5] transition-colors">
                Clear all
              </button>
            )}
          </div>
          {records.length === 0 ? (
            <p className="text-xs text-[#6E8A7E] py-4">
              Save a match at full time to replay it here later.
            </p>
          ) : (
            <div className="flex-1 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg divide-y divide-[#2A4A3D] overflow-y-auto">
              {records.map((rec) => {
                const compatible = isEngineVersionCompatible(rec.engineVersion);
                return (
                  <div key={rec.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="font-sans font-medium text-white">{rec.label}</span>
                      <span className="text-[#4ADE80] font-semibold">
                        {rec.summary.scoreHome}–{rec.summary.scoreAway}
                      </span>
                      <span className="text-[#A3B8AE]">
                        xG {rec.summary.stats.home.xG.toFixed(2)}–{rec.summary.stats.away.xG.toFixed(2)}
                      </span>
                      <span className="text-[#6E8A7E]">seed {rec.recipe.matchSeed}</span>
                      <span className={compatible ? 'text-[#A3B8AE]' : 'text-[#FBBF24]'}>
                        v{rec.engineVersion}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onLoadRecord(rec)}
                        className="px-2.5 py-1 bg-[#0E1A16] border border-[#2A4A3D] text-[#D8E6DF] rounded hover:border-[#22C55E] hover:text-white transition-colors"
                      >
                        Watch Replay
                      </button>
                      <button
                        onClick={() => onExportRecord(rec)}
                        title="Export JSON"
                        className="p-1 text-[#A3B8AE] hover:text-white transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteRecord(rec.id)}
                        title="Delete"
                        className="p-1 text-[#A3B8AE] hover:text-[#FCA5A5] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

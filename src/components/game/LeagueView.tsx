import { useMemo, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { isEngineVersionCompatible } from '../../engine/storage.ts';
import type { MatchRecord } from '../../engine/types.ts';
import { computeLeagueTable, formatCurrency, getTier2Table } from '../../game/careerEngine.ts';
import type { CareerState, CupRound } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';

type LeagueSubTab = 'standings' | 'cup' | 'tier2' | 'fixtures' | 'records';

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
  const tier2Table = useMemo(() => getTier2Table(career), [career]);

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
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A343D]">
        <div className="flex items-center gap-1 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
          {(
            [
              { id: 'standings', label: 'Standings' },
              { id: 'cup', label: 'Domestic Cup' },
              { id: 'tier2', label: 'Championship' },
              { id: 'fixtures', label: 'Fixtures' },
              { id: 'records', label: 'Saved Replays' },
            ] as Array<{ id: LeagueSubTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap ${
                subTab === t.id ? 'bg-[#202830] text-white' : 'text-[#94A3B0] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-[#94A3B0] font-mono tabular-nums">
          Season {career.season} · Week {Math.min(career.currentWeek, career.totalWeeks)}/{career.totalWeeks}
        </div>
      </div>

      {subTab === 'standings' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
          <div className="lg:col-span-8 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 border-b border-[#2A343D] flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white">Premier Division Table</h2>
              <div className="flex items-center gap-3 text-[10.5px] font-mono text-[#94A3B0]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-[#2EA043] inline-block" />
                  Top 4 / Cup Bye
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 bg-[#EF4444] inline-block" />
                  Bottom 2 Relegated
                </span>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#181F25] z-10">
                  <tr className="text-[#94A3B0] border-b border-[#2A343D] font-mono">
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
                <tbody className="divide-y divide-[#2A343D]/70 font-mono tabular-nums">
                  {table.map((row) => {
                    const isUser = row.clubId === career.userClubId;
                    const isRelegation = row.pos >= table.length - 1;
                    const isTopFour = row.pos <= 4;
                    const clubMeta = career.clubs[row.clubId];
                    return (
                      <tr
                        key={row.clubId}
                        className={`${isUser ? 'bg-[#2EA043]/10' : 'hover:bg-[#202830]/60'} ${
                          isRelegation
                            ? 'border-l-2 border-l-[#EF4444]'
                            : isTopFour
                              ? 'border-l-2 border-l-[#2EA043]/80'
                              : 'border-l-2 border-l-transparent'
                        }`}
                      >
                        <td className={`py-2 pl-4 pr-2 ${isRelegation ? 'text-[#F87171]' : 'text-[#94A3B0]'}`}>{row.pos}</td>
                        <td className="py-2 px-2 font-sans">
                          <button
                            onClick={() => onOpenClub(row.clubId)}
                            className="flex items-center gap-2 hover:text-[#3FB950] transition-colors text-left"
                          >
                            <ClubLogo
                              clubId={row.clubId}
                              primaryColor={row.primaryColor}
                              secondaryColor={clubMeta?.secondaryColor}
                              shortName={clubMeta?.shortName ?? row.clubName.slice(0, 3)}
                              size={22}
                            />
                            <span className={isUser ? 'font-semibold text-white hover:text-[#3FB950]' : 'text-[#E6ECF1] hover:text-[#3FB950]'}>{row.clubName}</span>
                          </button>
                        </td>
                        <td className="py-2 px-2 text-right text-[#C9D3DC]">{row.played}</td>
                        <td className="py-2 px-2 text-right text-[#C9D3DC]">{row.won}</td>
                        <td className="py-2 px-2 text-right text-[#C9D3DC]">{row.drawn}</td>
                        <td className="py-2 px-2 text-right text-[#C9D3DC]">{row.lost}</td>
                        <td className="py-2 px-2 text-right text-[#94A3B0]">{row.gf}</td>
                        <td className="py-2 px-2 text-right text-[#94A3B0]">{row.ga}</td>
                        <td className="py-2 px-2 text-right text-[#C9D3DC]">
                          {row.gd > 0 ? `+${row.gd}` : row.gd}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-white">{row.pts}</td>
                        <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                          {row.form.length === 0 ? (
                            <span className="text-[#6A7985]">–</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              {row.form.map((res, idx) => (
                                <span
                                  key={idx}
                                  className={
                                    res === 'W'
                                      ? 'text-[#3FB950] font-semibold'
                                      : res === 'L'
                                        ? 'text-[#F87171]'
                                        : 'text-[#C9D3DC]'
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
            <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
              <div className="shrink-0 px-4 py-2.5 border-b border-[#2A343D]">
                <h2 className="font-display text-lg font-semibold text-white">Top Scorers</h2>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">
                {topScorers.length === 0 ? (
                  <p className="p-4 text-xs text-[#94A3B0]">
                    Goals will populate here once Matchweek 1 completes.
                  </p>
                ) : (
                  <div className="divide-y divide-[#2A343D]/70 text-xs">
                    {topScorers.map((p, idx) => (
                      <div key={p.id} className="px-4 py-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-[#6A7985] w-4">{idx + 1}</span>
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
                              className="font-medium text-white hover:text-[#3FB950] hover:underline transition-colors truncate block text-left"
                            >
                              {p.name}
                            </button>
                            <button
                              onClick={() => onOpenClub(p.clubId)}
                              className="text-[10.5px] text-[#94A3B0] hover:text-[#3FB950] hover:underline transition-colors truncate block text-left"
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
              <div className="shrink-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] overflow-hidden">
                <div className="px-4 py-2 border-b border-[#2A343D]">
                  <h2 className="font-display text-base font-semibold text-white">Past Seasons</h2>
                </div>
                <div className="divide-y divide-[#2A343D]/70 text-xs max-h-36 overflow-y-auto">
                  {career.seasonHistory.map((h) => (
                    <div key={h.season} className="px-4 py-2 space-y-0.5">
                      <div className="flex items-baseline justify-between">
                        <span className="font-semibold text-white">Season {h.season} · #{h.userClubPos}</span>
                        <span className="font-mono text-[#3FB950] tabular-nums">{formatCurrency(h.prizeMoney)}</span>
                      </div>
                      <div className="text-[10.5px] text-[#94A3B0]">
                        Champion:{' '}
                        <button
                          onClick={() => onOpenClub(h.championClubId)}
                          className="text-[#E6ECF1] hover:text-[#3FB950] hover:underline transition-colors"
                        >
                          {h.championName}
                        </button>{' '}
                        · Pts: {h.userClubPoints}
                      </div>
                      {h.cupWinnerName && (
                        <div className="text-[10px] text-[#FBBF24]">Cup: {h.cupWinnerName}</div>
                      )}
                      {h.promotedNames && h.promotedNames.length > 0 && (
                        <div className="text-[10px] text-[#3FB950]">
                          Up: {h.promotedNames.join(', ')}
                        </div>
                      )}
                      {h.relegatedNames && h.relegatedNames.length > 0 && (
                        <div className="text-[10px] text-[#F87171]">
                          Down: {h.relegatedNames.join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'cup' && (
        <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
          <div className="shrink-0 px-4 py-2.5 border-b border-[#2A343D] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Domestic Cup · Season {career.season}
              </h2>
              <div className="text-[11px] text-[#94A3B0]">
                12-club knockout · Top 4 receive bye to Quarter-Finals · Winner earns €6.5M
              </div>
            </div>
            {career.cup?.winnerName && (
              <div className="px-3 py-1 bg-[#2EA043]/15 border border-[#2EA043]/60 rounded-[2px] text-xs font-semibold text-[#3FB950]">
                Winner: {career.cup.winnerName}
              </div>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-auto p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {(
              [
                { round: 'R1' as CupRound, title: 'Round 1 (Week 5)' },
                { round: 'QF' as CupRound, title: 'Quarter-Finals (Week 10)' },
                { round: 'SF' as CupRound, title: 'Semi-Finals (Week 15)' },
                { round: 'FINAL' as CupRound, title: 'Final (Week 20)' },
              ]
            ).map(({ round, title }) => {
              const matches = (career.cup?.fixtures ?? []).filter((f) => f.round === round);
              return (
                <div key={round} className="bg-[#151B20] border border-[#2A343D] rounded-[2px] flex flex-col">
                  <div className="px-3 py-2 border-b border-[#2A343D] text-xs font-semibold text-[#E6ECF1] font-mono">
                    {title}
                  </div>
                  <div className="p-2.5 space-y-2">
                    {matches.length === 0 ? (
                      <div className="text-[11px] text-[#6A7985] py-4 text-center">
                        Awaiting previous round results
                      </div>
                    ) : (
                      matches.map((fx) => {
                        const involvesUser =
                          fx.homeClubId === career.userClubId || fx.awayClubId === career.userClubId;
                        const homeWon = fx.played && fx.winnerClubId === fx.homeClubId;
                        const awayWon = fx.played && fx.winnerClubId === fx.awayClubId;
                        return (
                          <div
                            key={fx.id}
                            className={`p-2.5 rounded-[2px] border text-xs space-y-1.5 ${
                              involvesUser
                                ? 'bg-[#2EA043]/10 border-[#2EA043]/60'
                                : 'bg-[#181F25] border-[#2A343D]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                onClick={() => career.clubs[fx.homeClubId] && onOpenClub(fx.homeClubId)}
                                className={`truncate text-left hover:text-[#3FB950] transition-colors ${
                                  homeWon ? 'font-semibold text-white' : 'text-[#C9D3DC]'
                                }`}
                              >
                                {fx.homeName}
                              </button>
                              <span className={`font-mono tabular-nums ${homeWon ? 'text-white font-bold' : 'text-[#94A3B0]'}`}>
                                {fx.played ? fx.homeGoals : '—'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <button
                                onClick={() => career.clubs[fx.awayClubId] && onOpenClub(fx.awayClubId)}
                                className={`truncate text-left hover:text-[#3FB950] transition-colors ${
                                  awayWon ? 'font-semibold text-white' : 'text-[#C9D3DC]'
                                }`}
                              >
                                {fx.awayName}
                              </button>
                              <span className={`font-mono tabular-nums ${awayWon ? 'text-white font-bold' : 'text-[#94A3B0]'}`}>
                                {fx.played ? fx.awayGoals : '—'}
                              </span>
                            </div>
                            {fx.played && (fx.decidedByPens || fx.extraTime) && (
                              <div className="text-[10px] font-mono text-[#FBBF24] text-right">
                                {fx.decidedByPens
                                  ? `AET · Pens ${fx.penHomeGoals}–${fx.penAwayGoals}`
                                  : 'After Extra Time (AET)'}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'tier2' && (
        <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
          <div className="shrink-0 px-4 py-2.5 border-b border-[#2A343D] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Championship (Tier 2) Table</h2>
              <div className="text-[11px] text-[#94A3B0]">
                Top 2 clubs are promoted to the Premier Division at the end of the season
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono text-[#3FB950]">
              <span className="w-2 h-2 bg-[#2EA043] inline-block" />
              Promotion Zone (Top 2)
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-[#181F25] z-10">
                <tr className="text-[#94A3B0] border-b border-[#2A343D] font-mono">
                  <th className="py-2 pl-4 pr-2 text-left font-medium w-8">#</th>
                  <th className="py-2 px-2 text-left font-sans font-medium">Club</th>
                  <th className="py-2 px-2 text-left font-sans font-medium">City</th>
                  <th className="py-2 px-2 text-right font-medium">Rep</th>
                  <th className="py-2 px-2 text-right font-medium">P</th>
                  <th className="py-2 px-2 text-right font-medium">W</th>
                  <th className="py-2 px-2 text-right font-medium">D</th>
                  <th className="py-2 px-2 text-right font-medium">L</th>
                  <th className="py-2 px-2 text-right font-medium">GF</th>
                  <th className="py-2 px-2 text-right font-medium">GA</th>
                  <th className="py-2 px-2 text-right font-medium">GD</th>
                  <th className="py-2 pl-2 pr-4 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A343D]/70 font-mono tabular-nums">
                {tier2Table.map((c, idx) => {
                  const isPromo = idx < 2;
                  const gd = c.gf - c.ga;
                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-[#202830]/60 ${
                        isPromo ? 'border-l-2 border-l-[#2EA043] bg-[#2EA043]/5' : 'border-l-2 border-l-transparent'
                      }`}
                    >
                      <td className={`py-2 pl-4 pr-2 ${isPromo ? 'text-[#3FB950] font-semibold' : 'text-[#94A3B0]'}`}>
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2 font-sans">
                        <div className="flex items-center gap-2">
                          <ClubLogo
                            clubId={c.id}
                            primaryColor={c.primaryColor}
                            secondaryColor={c.secondaryColor}
                            shortName={c.shortName}
                            size={22}
                          />
                          <span className="font-medium text-[#E6ECF1]">{c.name}</span>
                        </div>
                      </td>
                      <td className="py-2 px-2 font-sans text-[#94A3B0]">{c.city}</td>
                      <td className="py-2 px-2 text-right text-[#94A3B0]">{c.reputation}</td>
                      <td className="py-2 px-2 text-right text-[#C9D3DC]">{c.played}</td>
                      <td className="py-2 px-2 text-right text-[#C9D3DC]">{c.won}</td>
                      <td className="py-2 px-2 text-right text-[#C9D3DC]">{c.drawn}</td>
                      <td className="py-2 px-2 text-right text-[#C9D3DC]">{c.lost}</td>
                      <td className="py-2 px-2 text-right text-[#94A3B0]">{c.gf}</td>
                      <td className="py-2 px-2 text-right text-[#94A3B0]">{c.ga}</td>
                      <td className="py-2 px-2 text-right text-[#C9D3DC]">{gd > 0 ? `+${gd}` : gd}</td>
                      <td className="py-2 pl-2 pr-4 text-right font-semibold text-white">{c.pts}</td>
                    </tr>
                  );
                })}
                {tier2Table.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-8 text-center text-[#94A3B0] font-sans">
                      Championship standings will populate next week.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'fixtures' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          <div className="shrink-0 flex items-center gap-2">
            <button
              onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
              className="px-3 py-1.5 text-xs bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
            >
              Prev
            </button>
            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(Number(e.target.value))}
              className="bg-[#181F25] border border-[#2A343D] text-xs text-white px-3 py-1.5 rounded focus:outline-none focus:border-[#2EA043]"
            >
              {Array.from({ length: career.totalWeeks }, (_, i) => i + 1).map((w) => (
                <option key={w} value={w}>
                  Matchweek {w}{w === career.currentWeek ? ' (Current)' : ''}
                </option>
              ))}
            </select>
            <button
              onClick={() => setSelectedWeek((w) => Math.min(career.totalWeeks, w + 1))}
              className="px-3 py-1.5 text-xs bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
            >
              Next
            </button>
          </div>

          <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] divide-y divide-[#2A343D] overflow-y-auto">
            {weekFixtures.map((f) => {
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

      {subTab === 'records' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          <div className="shrink-0 flex items-center justify-between">
            <span className="text-xs text-[#94A3B0]">Watch saved match replays from completed matchdays</span>
            {records.length > 0 && (
              <button onClick={onClearRecords} className="text-xs text-[#94A3B0] hover:text-[#FCA5A5] transition-colors">
                Clear all
              </button>
            )}
          </div>
          {records.length === 0 ? (
            <p className="text-xs text-[#6A7985] py-4">
              Save a match at full time to replay it here later.
            </p>
          ) : (
            <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] divide-y divide-[#2A343D] overflow-y-auto">
              {records.map((rec) => {
                const compatible = isEngineVersionCompatible(rec.engineVersion);
                return (
                  <div key={rec.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="font-sans font-medium text-white">{rec.label}</span>
                      <span className="text-[#3FB950] font-semibold">
                        {rec.summary.scoreHome}–{rec.summary.scoreAway}
                      </span>
                      <span className="text-[#94A3B0]">
                        xG {rec.summary.stats.home.xG.toFixed(2)}–{rec.summary.stats.away.xG.toFixed(2)}
                      </span>
                      <span className="text-[#6A7985]">seed {rec.recipe.matchSeed}</span>
                      <span className={compatible ? 'text-[#94A3B0]' : 'text-[#FBBF24]'}>
                        v{rec.engineVersion}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onLoadRecord(rec)}
                        className="px-2.5 py-1 bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
                      >
                        Watch Replay
                      </button>
                      <button
                        onClick={() => onExportRecord(rec)}
                        title="Export JSON"
                        className="p-1 text-[#94A3B0] hover:text-white transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteRecord(rec.id)}
                        title="Delete"
                        className="p-1 text-[#94A3B0] hover:text-[#FCA5A5] transition-colors"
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

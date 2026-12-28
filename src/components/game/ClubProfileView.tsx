import { useMemo, useState } from 'react';
import { ArrowLeft, Trophy } from 'lucide-react';
import { getEffectiveSlots } from '../../engine/roles.ts';
import {
  computeLeagueTable,
  formatCurrency,
  getClubHonours,
  getFixtureDateLabel,
  getPlayerPositionLabel,
} from '../../game/careerEngine.ts';
import type { CareerState } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';
import { PlayerFace } from './PlayerFace.tsx';

interface ClubProfileViewProps {
  career: CareerState;
  clubId: string;
  onBack: () => void;
  onOpenClub: (clubId: string) => void;
  onOpenPlayer: (playerId: string) => void;
}

type ClubProfileTab = 'squad' | 'fixtures' | 'overview';

export function ClubProfileView({
  career,
  clubId,
  onBack,
  onOpenClub,
  onOpenPlayer,
}: ClubProfileViewProps) {
  const [subTab, setSubTab] = useState<ClubProfileTab>('squad');
  const club = career.clubs[clubId];
  const table = useMemo(() => computeLeagueTable(career), [career]);
  const standing = table.find((r) => r.clubId === clubId);

  const honours = useMemo(() => (club ? getClubHonours(club) : []), [club]);
  const sortedSquad = useMemo(() => {
    if (!club) return [];
    return [...club.players].sort((a, b) => b.overall - a.overall);
  }, [club]);

  const clubFixtures = useMemo(() => {
    return career.fixtures
      .filter((f) => f.homeClubId === clubId || f.awayClubId === clubId)
      .sort((a, b) => a.week - b.week);
  }, [career.fixtures, clubId]);

  if (!club) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3">
        <p className="text-sm text-[#94A3B0]">Club not found.</p>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#181F25] border border-[#2A343D] text-white rounded-[2px]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
      </div>
    );
  }

  const avgOvr = Math.round(
    club.players.reduce((s, p) => s + p.overall, 0) / Math.max(1, club.players.length)
  );
  const avgAge = (
    club.players.reduce((s, p) => s + p.age, 0) / Math.max(1, club.players.length)
  ).toFixed(1);

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Top Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A343D]">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#2EA043] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          <div className="flex items-center gap-1 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
            {(
              [
                { id: 'squad', label: 'Squad' },
                { id: 'fixtures', label: 'Fixtures & Results' },
                { id: 'overview', label: 'Club History' },
              ] as Array<{ id: ClubProfileTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap ${
                  subTab === t.id ? 'bg-[#202830] text-white' : 'text-[#94A3B0] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <span className="font-mono text-xs text-[#94A3B0]">
          {club.stadium} · {club.capacity.toLocaleString()} seats
        </span>
      </div>

      {/* Club Identity Header (Opponent tactics intentionally hidden) */}
      <section className="shrink-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <ClubLogo
            clubId={club.id}
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            shortName={club.shortName}
            size={48}
          />
          <div>
            <h1 className="font-display text-3xl font-bold text-white leading-none">{club.name}</h1>
            <div className="text-xs text-[#94A3B0] mt-1">
              {club.city} · Reputation {club.reputation} · {club.players.length} players (Avg {avgOvr} OVR, {avgAge} yrs)
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6 font-mono text-xs tabular-nums">
          <div className="text-right">
            <div className="text-[10.5px] font-sans text-[#94A3B0]">League</div>
            <div className="text-lg font-bold text-white leading-tight">
              #{standing?.pos ?? '—'} ({standing?.pts ?? 0} pts)
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10.5px] font-sans text-[#94A3B0]">Record</div>
            <div className="text-lg font-bold text-[#C9D3DC] leading-tight">
              {standing ? `${standing.won}-${standing.drawn}-${standing.lost}` : '0-0-0'}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10.5px] font-sans text-[#94A3B0]">Trophies</div>
            <div className="text-lg font-bold text-[#FBBF24] leading-tight">
              {honours.reduce((s, h) => s + h.count, 0)}
            </div>
          </div>
        </div>
      </section>

      {/* Squad List (no XI/tactics leak) */}
      {subTab === 'squad' && (
        <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
          <div className="shrink-0 px-4 py-2 border-b border-[#2A343D] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">First-Team Squad</h2>
            <span className="text-[11px] text-[#94A3B0]">Click any player to view full scouting profile</span>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-xs whitespace-nowrap">
              <thead className="sticky top-0 bg-[#181F25] z-10 shadow-[0_1px_0_0_#2A343D]">
                <tr className="text-[#94A3B0] font-mono text-[10.5px]">
                  <th className="py-2 pl-4 pr-2 text-left font-medium w-10">#</th>
                  <th className="py-2 px-2 text-left font-sans font-medium">Player</th>
                  <th className="py-2 px-2 text-left font-medium">Pos</th>
                  <th className="py-2 px-2 text-right font-medium">Age</th>
                  <th className="py-2 px-2 text-right font-medium">OVR</th>
                  <th className="py-2 px-2 text-right font-medium">POT</th>
                  <th className="py-2 px-2 text-right font-medium">Apps</th>
                  <th className="py-2 px-2 text-right font-medium">Goals</th>
                  <th className="py-2 pl-2 pr-4 text-right font-medium">Est. Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A343D]/70 tabular-nums">
                {sortedSquad.map((p) => (
                  <tr key={p.id} className="hover:bg-[#202830]/60">
                    <td className="py-2 pl-4 pr-2 font-mono text-[#94A3B0]">{p.number}</td>
                    <td className="py-1.5 px-2 font-sans">
                      <div className="flex items-center gap-2.5">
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
                            onClick={() => onOpenPlayer(p.id)}
                            className="font-medium text-white hover:text-[#3FB950] hover:underline transition-colors text-left block leading-tight"
                          >
                            {p.name}
                          </button>
                          <div className="text-[10px] text-[#6A7985] leading-tight">
                            {p.nationality} · {p.defaultRole}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2 px-2 font-mono text-[#C9D3DC]">{getPlayerPositionLabel(p, getEffectiveSlots(club.tactic))}</td>
                    <td className="py-2 px-2 text-right font-mono text-[#C9D3DC]">{p.age}</td>
                    <td className="py-2 px-2 text-right font-mono font-semibold text-white">{p.overall}</td>
                    <td className="py-2 px-2 text-right font-mono text-[#3FB950]">{p.potential}</td>
                    <td className="py-2 px-2 text-right font-mono text-[#94A3B0]">{p.appearances}</td>
                    <td className="py-2 px-2 text-right font-mono text-[#C9D3DC]">{p.seasonGoals}</td>
                    <td className="py-2 pl-2 pr-4 text-right font-mono text-[#C9D3DC]">{formatCurrency(p.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Fixtures & Results */}
      {subTab === 'fixtures' && (
        <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
          <div className="shrink-0 px-4 py-2 border-b border-[#2A343D]">
            <h2 className="font-display text-lg font-semibold text-white">Season {career.season} Fixtures</h2>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#2A343D]/70 text-xs">
            {clubFixtures.map((f) => {
              const isHome = f.homeClubId === clubId;
              const opp = career.clubs[isHome ? f.awayClubId : f.homeClubId];
              const cg = isHome ? f.homeGoals : f.awayGoals;
              const og = isHome ? f.awayGoals : f.homeGoals;
              const outcome = f.played ? (cg > og ? 'W' : cg < og ? 'L' : 'D') : null;
              return (
                <div key={f.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-[#94A3B0] w-28 shrink-0">
                      {getFixtureDateLabel(career.season, f.week).full}
                    </span>
                    <span className="font-mono text-[#6A7985] w-6">{isHome ? 'H' : 'A'}</span>
                    <button
                      onClick={() => onOpenClub(opp.id)}
                      className="inline-flex items-center gap-2 text-white hover:text-[#3FB950] hover:underline transition-colors truncate"
                    >
                      <ClubLogo
                        clubId={opp.id}
                        primaryColor={opp.primaryColor}
                        secondaryColor={opp.secondaryColor}
                        shortName={opp.shortName}
                        size={20}
                      />
                      {opp.name}
                    </button>
                  </div>
                  <div className="font-mono tabular-nums shrink-0">
                    {f.played ? (
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={
                            outcome === 'W'
                              ? 'text-[#3FB950] font-bold'
                              : outcome === 'L'
                                ? 'text-[#F87171] font-bold'
                                : 'text-[#C9D3DC] font-bold'
                          }
                        >
                          {outcome}
                        </span>
                        <span className="text-white font-semibold">{cg}–{og}</span>
                      </span>
                    ) : (
                      <span className="text-[#6A7985]">Wk {f.week}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Club History & Facilities */}
      {subTab === 'overview' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3.5 overflow-hidden">
          <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-5 space-y-3 overflow-y-auto">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#FBBF24]" />
              <h2 className="font-display text-xl font-semibold text-white">Club Honours</h2>
            </div>
            <div className="divide-y divide-[#2A343D]/70 text-xs">
              {honours.length === 0 ? (
                <p className="text-[#94A3B0] py-2">No major silverware recorded yet.</p>
              ) : (
                honours.map((h) => (
                  <div key={h.label} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">{h.label}</div>
                      <div className="text-[10.5px] font-mono text-[#94A3B0]">Last won {h.lastYear}</div>
                    </div>
                    <span className="font-display text-2xl font-bold text-[#FBBF24] tabular-nums">
                      {h.count}×
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-5 space-y-3 overflow-y-auto">
            <h2 className="font-display text-xl font-semibold text-white">Infrastructure &amp; Status</h2>
            <div className="space-y-3 text-xs">
              {(
                [
                  { label: 'Training Ground', lv: club.facilities.training },
                  { label: 'Youth Academy', lv: club.facilities.youth },
                  { label: 'Stadium', lv: club.facilities.stadium },
                  { label: 'Medical Centre', lv: club.facilities.medical },
                ] as const
              ).map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[#C9D3DC]">{item.label}</span>
                    <span className="font-mono text-white font-semibold">Lv {item.lv} / 5</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className={`h-1.5 rounded-sm ${n <= item.lv ? 'bg-[#2EA043]' : 'bg-[#11161A] border border-[#2A343D]'}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
              <div className="pt-2 border-t border-[#2A343D] flex justify-between text-[#94A3B0]">
                <span>Stadium Capacity</span>
                <span className="font-mono text-white">{club.capacity.toLocaleString()} seats</span>
              </div>
              <div className="flex justify-between text-[#94A3B0]">
                <span>Recent Form</span>
                <span className="font-mono text-white">
                  {standing?.form.length ? standing.form.join(' · ') : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

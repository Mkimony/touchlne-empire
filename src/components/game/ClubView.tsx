import { useMemo, useState } from 'react';
import {
  Award,
  Building2,
  Dumbbell,
  HeartPulse,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import {
  ConfidencePillar,
  FACILITY_META,
  formatCurrency,
  getBoardConfidence,
  getClubHonours,
  getClubStaff,
  getFacilityUpgradeCost,
  getSupportersConfidence,
} from '../../game/careerEngine.ts';
import {
  generateStaffCandidates,
  getStaffBonusSummary,
  STAFF_ROLE_META,
} from '../../game/staffAndContracts.ts';
import type { CareerState, ClubFacilities, StaffMember, StaffRole } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';

type ClubTab = 'board' | 'history' | 'facilities' | 'staff';

interface ClubViewProps {
  career: CareerState;
  initialTab?: ClubTab;
  onOpenClub?: (clubId: string) => void;
  onUpgradeFacility: (key: keyof ClubFacilities) => { error?: string };
  onRequestBoardFunds: () => { error?: string; granted?: number };
  onHireStaff: (candidate: StaffMember) => { error?: string };
}

const FACILITY_ICONS: Record<keyof ClubFacilities, typeof Dumbbell> = {
  training: Dumbbell,
  youth: Users,
  stadium: Building2,
  medical: HeartPulse,
};

function gradeStyle(score: number): string {
  if (score >= 74) return 'text-[#3FB950] border-[#2EA043]/50 bg-[#1B2B22]';
  if (score >= 52) return 'text-[#E3B341] border-[#D29922]/50 bg-[#272318]';
  return 'text-[#F87171] border-[#F85149]/50 bg-[#2C1A1C]';
}

export function ClubView({
  career,
  initialTab = 'board',
  onOpenClub,
  onUpgradeFacility,
  onRequestBoardFunds,
  onHireStaff,
}: ClubViewProps) {
  const [subTab, setSubTab] = useState<ClubTab>(initialTab);
  const [staffFilter, setStaffFilter] = useState<StaffRole>('coach');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const club = career.clubs[career.userClubId];
  const currentStaff = useMemo(() => getClubStaff(club, career.seed), [club, career.seed]);
  const staffBonus = useMemo(() => getStaffBonusSummary({ ...club, staff: currentStaff }), [club, currentStaff]);
  const staffCandidates = useMemo(
    () => generateStaffCandidates(career.seed, staffFilter, club.reputation, career.season, career.currentWeek),
    [career.seed, staffFilter, club.reputation, career.season, career.currentWeek]
  );
  const board = useMemo(() => getBoardConfidence(career), [career]);
  const fans = useMemo(() => getSupportersConfidence(career), [career]);
  const honours = useMemo(() => getClubHonours(club), [club]);
  const achievements = career.achievements ?? [];

  const allTimeStats = useMemo(() => {
    const played = career.fixtures.filter(
      (f) => f.played && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)
    );
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let gf = 0;
    let ga = 0;
    for (const f of played) {
      const isHome = f.homeClubId === career.userClubId;
      const u = isHome ? f.homeGoals : f.awayGoals;
      const o = isHome ? f.awayGoals : f.homeGoals;
      gf += u;
      ga += o;
      if (u > o) wins += 1;
      else if (u < o) losses += 1;
      else draws += 1;
    }
    const totalPrize = career.seasonHistory.reduce((s, h) => s + h.prizeMoney, 0);
    const bestFinish = career.seasonHistory.length
      ? Math.min(...career.seasonHistory.map((h) => h.userClubPos))
      : null;
    return {
      played: played.length,
      wins,
      draws,
      losses,
      gf,
      ga,
      winPct: played.length > 0 ? Math.round((wins / played.length) * 100) : 0,
      totalPrize,
      bestFinish,
    };
  }, [career.fixtures, career.seasonHistory, career.userClubId]);

  const handleUpgrade = (key: keyof ClubFacilities) => {
    const res = onUpgradeFacility(key);
    if (res.error) setFeedback({ text: res.error, isError: true });
    else setFeedback({ text: `Upgraded ${FACILITY_META[key].label} to Level ${club.facilities[key] + 1}.`, isError: false });
  };

  const handleRequestFunds = () => {
    const res = onRequestBoardFunds();
    if (res.error) setFeedback({ text: res.error, isError: true });
    else setFeedback({ text: `Board approved ${formatCurrency(res.granted ?? 0)} extra transfer budget.`, isError: false });
  };

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#181F25] border border-[#2A343D] rounded-[3px] overflow-hidden">
      {/* Unified Flat Club Header Bar */}
      <header className="shrink-0 px-4 py-2.5 bg-[#151B20] border-b border-[#2A343D] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <ClubLogo
            clubId={club.id}
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            shortName={club.shortName}
            size={36}
          />
          <div className="min-w-0">
            <div className="font-display text-2xl font-bold text-[#E6ECF1] leading-none truncate">
              {club.name}
            </div>
            <div className="text-[11px] text-[#94A3B0] mt-0.5 truncate">
              {club.stadium} ({club.capacity.toLocaleString()}) · {club.city} · Rep {club.reputation} · {club.styleLabel}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-5 font-mono text-xs tabular-nums shrink-0">
          <div>
            <div className="text-[#6A7985] font-sans text-[10px]">Board</div>
            <div className="text-[#E6ECF1] font-semibold">
              {board.confidence}% <span className="text-[#3FB950]">{board.grade}</span>
            </div>
          </div>
          <div>
            <div className="text-[#6A7985] font-sans text-[10px]">Supporters</div>
            <div className="text-[#E6ECF1] font-semibold">
              {fans.confidence}% <span className="text-[#E3B341]">{fans.grade}</span>
            </div>
          </div>
          <div>
            <div className="text-[#6A7985] font-sans text-[10px]">Trophies</div>
            <div className="text-[#E6ECF1] font-semibold">{honours.reduce((s, h) => s + h.count, 0)}</div>
          </div>
          <div>
            <div className="text-[#6A7985] font-sans text-[10px]">Win Rate</div>
            <div className="text-[#E6ECF1] font-semibold">{allTimeStats.winPct}%</div>
          </div>
          <div>
            <div className="text-[#6A7985] font-sans text-[10px]">Cash</div>
            <div className="text-[#3FB950] font-semibold">{formatCurrency(club.cash)}</div>
          </div>
        </div>
      </header>

      {/* Sub-tab Ribbon */}
      <div className="shrink-0 px-4 bg-[#181F25] border-b border-[#2A343D] flex items-center justify-between gap-3">
        <nav className="flex items-center gap-1">
          {(
            [
              { id: 'board', label: 'Board & Supporters' },
              { id: 'staff', label: 'Backroom Staff' },
              { id: 'history', label: 'History & Achievements' },
              { id: 'facilities', label: 'Facilities' },
            ] as Array<{ id: ClubTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'border-[#2EA043] text-[#E6ECF1]'
                  : 'border-transparent text-[#94A3B0] hover:text-[#E6ECF1]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {feedback && (
          <button
            onClick={() => setFeedback(null)}
            className={`text-[11px] hover:underline truncate max-w-[320px] ${
              feedback.isError ? 'text-[#F87171]' : 'text-[#3FB950]'
            }`}
          >
            {feedback.text}
          </button>
        )}
      </div>

      {/* TAB 1: Flat FM PC Board & Supporters Confidence Ledger */}
      {subTab === 'board' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#2A343D] overflow-hidden">
          {/* LEFT: Board Confidence */}
          <section className="min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-3 bg-[#151B20]/60 border-b border-[#2A343D] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#E6ECF1]">Board Confidence</h2>
                <p className="text-[11px] text-[#94A3B0]">
                  Season {career.season} objectives, finances & job security
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-mono text-xl font-bold text-[#E6ECF1] leading-none tabular-nums">
                    {board.confidence}%
                  </div>
                  <div className="text-[11px] text-[#94A3B0] mt-0.5">{board.label}</div>
                </div>
                <div
                  className={`w-10 h-10 rounded-[2px] border font-display text-xl font-bold flex items-center justify-center ${gradeStyle(
                    board.confidence
                  )}`}
                >
                  {board.grade}
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-[#151B20] border-b border-[#2A343D] text-[10.5px] text-[#94A3B0]">
                  <tr>
                    <th className="py-1.5 pl-4 pr-2 text-left font-medium">Factor</th>
                    <th className="py-1.5 px-2 text-right font-mono font-medium">Weight</th>
                    <th className="py-1.5 px-2 text-left font-medium">Rating</th>
                    <th className="py-1.5 pl-2 pr-4 text-right font-mono font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232C34] tabular-nums">
                  {board.breakdown.map((p) => (
                    <PillarTableRow key={p.id} pillar={p} />
                  ))}
                </tbody>
              </table>

              <div className="px-4 py-3 border-t border-[#2A343D]">
                <div className="text-[11px] font-semibold text-[#E6ECF1] mb-2">
                  Season {career.season} Directives
                </div>
                <div className="divide-y divide-[#232C34] text-xs">
                  {board.objectives.map((obj) => (
                    <div key={obj.label} className="py-2 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[#E6ECF1] font-medium">{obj.label}</span>
                        <span className="text-[#6A7985] ml-2 font-mono text-[11px]">{obj.target}</span>
                      </div>
                      <span
                        className={`text-[11px] font-medium shrink-0 ${
                          obj.status === 'met'
                            ? 'text-[#3FB950]'
                            : obj.status === 'on_track'
                              ? 'text-[#E3B341]'
                              : 'text-[#F87171]'
                        }`}
                      >
                        {obj.status === 'met' ? 'On Target' : obj.status === 'on_track' ? 'Watch' : 'At Risk'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="shrink-0 px-4 py-2.5 bg-[#151B20] border-t border-[#2A343D] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#94A3B0]">
                Extra funds require 68%+ board confidence · once per season
              </span>
              <button
                onClick={handleRequestFunds}
                disabled={!board.canRequestFunds}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[2px] whitespace-nowrap ${
                  board.canRequestFunds
                    ? 'bg-[#238636] text-white hover:bg-[#2EA043]'
                    : 'bg-[#181F25] border border-[#2A343D] text-[#6A7985] cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {career.boardFundsRequestedSeason >= career.season
                  ? 'Requested This Season'
                  : 'Request Extra Funds'}
              </button>
            </div>
          </section>

          {/* RIGHT: Supporters Confidence & View */}
          <section className="min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-3 bg-[#151B20]/60 border-b border-[#2A343D] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#E6ECF1]">Supporters Confidence</h2>
                <p className="text-[11px] text-[#94A3B0] flex items-center gap-2">
                  <span>Avg attendance: <strong className="font-mono text-[#E6ECF1]">{fans.attendancePct}%</strong></span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    Season tickets:
                    <strong
                      className={`inline-flex items-center gap-0.5 ${
                        fans.seasonTicketTrend === 'Rising'
                          ? 'text-[#3FB950]'
                          : fans.seasonTicketTrend === 'Falling'
                            ? 'text-[#F87171]'
                            : 'text-[#E3B341]'
                      }`}
                    >
                      {fans.seasonTicketTrend === 'Rising' && <TrendingUp className="w-3 h-3" />}
                      {fans.seasonTicketTrend === 'Falling' && <TrendingDown className="w-3 h-3" />}
                      {fans.seasonTicketTrend}
                    </strong>
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-mono text-xl font-bold text-[#E6ECF1] leading-none tabular-nums">
                    {fans.confidence}%
                  </div>
                  <div className="text-[11px] text-[#94A3B0] mt-0.5">{fans.label}</div>
                </div>
                <div
                  className={`w-10 h-10 rounded-[2px] border font-display text-xl font-bold flex items-center justify-center ${gradeStyle(
                    fans.confidence
                  )}`}
                >
                  {fans.grade}
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-[#151B20] border-b border-[#2A343D] text-[10.5px] text-[#94A3B0]">
                  <tr>
                    <th className="py-1.5 pl-4 pr-2 text-left font-medium">Factor</th>
                    <th className="py-1.5 px-2 text-right font-mono font-medium">Weight</th>
                    <th className="py-1.5 px-2 text-left font-medium">Rating</th>
                    <th className="py-1.5 pl-2 pr-4 text-right font-mono font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232C34] tabular-nums">
                  {fans.breakdown.map((p) => (
                    <PillarTableRow key={p.id} pillar={p} />
                  ))}
                </tbody>
              </table>

              <div className="px-4 py-3 border-t border-[#2A343D]">
                <div className="text-[11px] font-semibold text-[#E6ECF1] mb-1.5">
                  Supporters&apos; View
                </div>
                <div className="divide-y divide-[#232C34]">
                  {fans.views.map((v) => (
                    <div key={v.group} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#E6ECF1]">{v.group}</span>
                        <span
                          className={`text-[10.5px] font-medium capitalize ${
                            v.mood === 'positive'
                              ? 'text-[#3FB950]'
                              : v.mood === 'negative'
                                ? 'text-[#F87171]'
                                : 'text-[#E3B341]'
                          }`}
                        >
                          {v.mood}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#94A3B0] leading-snug">
                        &ldquo;{v.quote}&rdquo;
                      </p>
                    </div>
                  ))}
                  {fans.latestSocialQuote && (
                    <div className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#E3B341]">
                          Latest Fan Post · {fans.latestSocialQuote.author}
                        </span>
                        <span className="font-mono text-[#6A7985]">
                          {fans.latestSocialQuote.handle}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#C9D3DC] leading-snug">
                        &ldquo;{fans.latestSocialQuote.body}&rdquo;
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Club History, Honours & Achievements */}
      {subTab === 'history' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#2A343D] overflow-hidden">
          <div className="lg:col-span-5 min-h-0 flex flex-col divide-y divide-[#2A343D] overflow-hidden">
            <div className="shrink-0 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#E6ECF1]">
                <Trophy className="w-4 h-4 text-[#D29922]" />
                Club Honours
              </div>
              <div className="divide-y divide-[#232C34] text-xs">
                {honours.length === 0 ? (
                  <p className="text-[#94A3B0] py-2">No major silverware yet — make history with {club.name}.</p>
                ) : (
                  honours.map((h) => (
                    <div key={h.label} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-[#E6ECF1]">{h.label}</div>
                        <div className="text-[10.5px] text-[#6A7985] font-mono">Last won {h.lastYear}</div>
                      </div>
                      <span className="font-display text-2xl font-bold text-[#E3B341] tabular-nums">
                        {h.count}×
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="shrink-0 px-4 py-2.5 bg-[#151B20] border-b border-[#2A343D] flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-[#E6ECF1]">
                  <Award className="w-4 h-4 text-[#2EA043]" />
                  Achievements
                </span>
                <span className="font-mono text-[11px] text-[#94A3B0]">{achievements.length} unlocked</span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#232C34]">
                {achievements.length === 0 ? (
                  <p className="p-4 text-xs text-[#94A3B0]">
                    Win matches, go unbeaten, build facilities, and chase titles to unlock club achievements.
                  </p>
                ) : (
                  achievements.map((a) => (
                    <div key={a.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#E6ECF1]">{a.title}</div>
                        <div className="text-[11px] text-[#94A3B0] mt-0.5">{a.detail}</div>
                      </div>
                      <span className="font-mono text-[10px] text-[#6A7985] shrink-0">
                        S{a.season} W{a.week}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 border-b border-[#2A343D] divide-x divide-[#2A343D] bg-[#151B20]/60">
              <div className="px-4 py-2.5">
                <div className="text-[10px] text-[#94A3B0]">Record (W–D–L)</div>
                <div className="font-display text-2xl font-bold text-[#E6ECF1] tabular-nums">
                  {allTimeStats.wins}–{allTimeStats.draws}–{allTimeStats.losses}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10px] text-[#94A3B0]">Goals (F:A)</div>
                <div className="font-display text-2xl font-bold text-[#E6ECF1] tabular-nums">
                  {allTimeStats.gf}:{allTimeStats.ga}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10px] text-[#94A3B0]">Best Finish</div>
                <div className="font-display text-2xl font-bold text-[#3FB950] tabular-nums">
                  {allTimeStats.bestFinish ? `#${allTimeStats.bestFinish}` : '—'}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10px] text-[#94A3B0]">Prize Money</div>
                <div className="font-display text-2xl font-bold text-[#E6ECF1] tabular-nums">
                  {formatCurrency(allTimeStats.totalPrize)}
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto">
              {career.seasonHistory.length === 0 ? (
                <p className="p-4 text-xs text-[#94A3B0]">
                  Complete Season {career.season} to log your first entry in the club record book.
                </p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#151B20] border-b border-[#2A343D]">
                    <tr className="text-[#94A3B0] font-mono text-[10.5px]">
                      <th className="py-2 pl-4 pr-2 text-left font-medium">Season</th>
                      <th className="py-2 px-2 text-right font-medium">Pos</th>
                      <th className="py-2 px-2 text-right font-medium">Pts</th>
                      <th className="py-2 px-2 text-right font-medium">GF:GA</th>
                      <th className="py-2 px-2 text-left font-sans font-medium">Champion</th>
                      <th className="py-2 pl-2 pr-4 text-right font-medium">Prize</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232C34] font-mono tabular-nums">
                    {career.seasonHistory.map((h) => (
                      <tr key={h.season} className="hover:bg-[#1E262E]">
                        <td className="py-2 pl-4 pr-2 text-[#E6ECF1] font-semibold">S{h.season}</td>
                        <td className={`py-2 px-2 text-right font-semibold ${h.userClubPos === 1 ? 'text-[#E3B341]' : 'text-[#E6ECF1]'}`}>
                          #{h.userClubPos}
                        </td>
                        <td className="py-2 px-2 text-right text-[#C9D3DC]">{h.userClubPoints}</td>
                        <td className="py-2 px-2 text-right text-[#94A3B0]">{h.userClubGF}:{h.userClubGA}</td>
                        <td className="py-2 px-2 font-sans text-[#E6ECF1]">
                          {onOpenClub ? (
                            <button
                              onClick={() => onOpenClub(h.championClubId)}
                              className="hover:text-[#3FB950] hover:underline text-left"
                            >
                              {h.championName}
                            </button>
                          ) : (
                            h.championName
                          )}
                        </td>
                        <td className="py-2 pl-2 pr-4 text-right text-[#3FB950]">{formatCurrency(h.prizeMoney)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Flat Facilities Ledger */}
      {subTab === 'facilities' && (
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#2A343D]">
          {(['training', 'youth', 'stadium', 'medical'] as Array<keyof ClubFacilities>).map((key) => {
            const Icon = FACILITY_ICONS[key];
            const meta = FACILITY_META[key];
            const lvl = club.facilities[key];
            const maxed = lvl >= 5;
            const cost = getFacilityUpgradeCost(key, lvl);
            const canAfford = club.cash >= cost && !maxed;
            return (
              <div
                key={key}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#1E262E]/60 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-[2px] bg-[#151B20] border border-[#2A343D] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[#2EA043]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#E6ECF1]">{meta.label}</div>
                    <div className="text-xs text-[#94A3B0] mt-0.5">{meta.shortEffect}</div>
                  </div>
                </div>

                <div className="flex items-center gap-6 shrink-0">
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className={`w-6 h-2 ${
                          n <= lvl ? 'bg-[#2EA043]' : 'bg-[#11161A] border border-[#2A343D]'
                        }`}
                      />
                    ))}
                    <span className="ml-2 font-mono text-xs text-[#E6ECF1] w-10">Lv {lvl}/5</span>
                  </div>

                  <div className="text-right font-mono text-xs tabular-nums w-24">
                    {maxed ? (
                      <span className="text-[#3FB950]">Maxed</span>
                    ) : (
                      <span className="text-[#E6ECF1] font-semibold">{formatCurrency(cost)}</span>
                    )}
                  </div>

                  <button
                    onClick={() => handleUpgrade(key)}
                    disabled={!canAfford}
                    className={`w-32 py-1.5 text-xs font-semibold rounded-[2px] whitespace-nowrap ${
                      canAfford
                        ? 'bg-[#238636] text-white hover:bg-[#2EA043]'
                        : 'bg-[#11161A] border border-[#2A343D] text-[#6A7985] cursor-not-allowed'
                    }`}
                  >
                    {maxed ? 'Max Level' : `Upgrade Lv ${lvl + 1}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {/* TAB 4: Backroom Staff */}
      {subTab === 'staff' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#2A343D] overflow-hidden">
          {/* LEFT: Current Backroom Team & Active Effects */}
          <div className="lg:col-span-5 min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 bg-[#151B20]/60 border-b border-[#2A343D] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#E6ECF1]">Current Backroom Staff</h2>
                <p className="text-[11px] text-[#94A3B0]">Payroll: {formatCurrency(staffBonus.weeklyStaffWages)}/wk</p>
              </div>
              <div className="text-right font-mono text-[10.5px] text-[#3FB950] space-y-0.5">
                <div>Growth ×{staffBonus.growthMult.toFixed(2)}</div>
                <div>Inj Risk ×{staffBonus.injuryRiskMult.toFixed(2)}</div>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#232C34]">
              {(['assistant', 'coach', 'scout', 'physio'] as StaffRole[]).map((role) => {
                const member = currentStaff.find((s) => s.role === role);
                const meta = STAFF_ROLE_META[role];
                const selected = staffFilter === role;
                return (
                  <button
                    key={role}
                    onClick={() => setStaffFilter(role)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                      selected ? 'bg-[#202F2A]' : 'hover:bg-[#1E262E]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-mono text-[#94A3B0]">{meta.label}</div>
                      <div className="text-sm font-semibold text-white truncate">
                        {member?.name ?? 'Vacant'}
                      </div>
                      <div className="text-[11px] text-[#6A7985] truncate">
                        {member ? `${member.specialty} · ${formatCurrency(member.wagePerWeek)}/wk` : meta.effectLabel}
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <div
                        className={`text-lg font-bold leading-none ${
                          (member?.rating ?? 0) >= 15
                            ? 'text-[#3FB950]'
                            : (member?.rating ?? 0) >= 11
                              ? 'text-[#E3B341]'
                              : 'text-[#C9D3DC]'
                        }`}
                      >
                        {member?.rating ?? '—'}
                      </div>
                      <div className="text-[9.5px] text-[#6A7985]">/ 20</div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="shrink-0 px-4 py-2.5 border-t border-[#2A343D] bg-[#151B20]/40 text-[11px] text-[#94A3B0]">
              {STAFF_ROLE_META[staffFilter].effectLabel}
              {staffFilter === 'scout' && ` (+${staffBonus.scoutRevealBonus}% extra scouting reveal)`}
              {staffFilter === 'physio' && ` (+${Math.round(staffBonus.extraRecoveryChance * 100)}% fast rehab chance)`}
            </div>
          </div>

          {/* RIGHT: Available Candidates for Selected Role */}
          <div className="lg:col-span-7 min-h-0 flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-2.5 bg-[#151B20]/60 border-b border-[#2A343D] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#E6ECF1]">
                Hire {STAFF_ROLE_META[staffFilter].label}
              </h2>
              <span className="text-[11px] font-mono text-[#94A3B0]">
                Club Cash: {formatCurrency(club.cash)}
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#151B20] border-b border-[#2A343D] text-[10.5px] text-[#94A3B0] font-mono">
                  <tr>
                    <th className="py-2 pl-4 pr-2 text-left font-sans font-medium">Candidate</th>
                    <th className="py-2 px-2 text-left font-sans font-medium">Specialty</th>
                    <th className="py-2 px-2 text-right font-medium">Rating</th>
                    <th className="py-2 px-2 text-right font-medium">Wage/wk</th>
                    <th className="py-2 px-2 text-right font-medium">Hire Fee</th>
                    <th className="py-2 pl-2 pr-4 text-right font-sans font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232C34] tabular-nums">
                  {staffCandidates.map((cand) => {
                    const canAfford = club.cash >= cand.hireFee;
                    return (
                      <tr key={cand.id} className="hover:bg-[#1E262E]/60">
                        <td className="py-2.5 pl-4 pr-2 font-sans">
                          <div className="font-semibold text-white">{cand.name}</div>
                          <div className="text-[10.5px] text-[#6A7985]">
                            {cand.nationality} · Age {cand.age}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-sans text-[#C9D3DC]">{cand.specialty}</td>
                        <td
                          className={`py-2.5 px-2 text-right font-mono font-bold ${
                            cand.rating >= 15
                              ? 'text-[#3FB950]'
                              : cand.rating >= 11
                                ? 'text-[#E3B341]'
                                : 'text-[#C9D3DC]'
                          }`}
                        >
                          {cand.rating}/20
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-[#94A3B0]">
                          {formatCurrency(cand.wagePerWeek)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-white font-semibold">
                          {formatCurrency(cand.hireFee)}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right">
                          <button
                            disabled={!canAfford}
                            onClick={() => {
                              const res = onHireStaff(cand);
                              if (res.error) setFeedback({ text: res.error, isError: true });
                              else setFeedback({ text: `Appointed ${cand.name} as ${STAFF_ROLE_META[cand.role].label}.`, isError: false });
                            }}
                            className={`px-3 py-1 text-[11px] font-semibold rounded-[2px] whitespace-nowrap ${
                              canAfford
                                ? 'bg-[#238636] text-white hover:bg-[#3FB950]'
                                : 'bg-[#11161A] border border-[#2A343D] text-[#6A7985] cursor-not-allowed'
                            }`}
                          >
                            Appoint
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PillarTableRow({ pillar }: { pillar: ConfidencePillar }) {
  const barColor =
    pillar.status === 'met'
      ? 'bg-[#2EA043]'
      : pillar.status === 'on_track'
        ? 'bg-[#D29922]'
        : 'bg-[#F85149]';
  const textColor =
    pillar.status === 'met'
      ? 'text-[#3FB950]'
      : pillar.status === 'on_track'
        ? 'text-[#E3B341]'
        : 'text-[#F87171]';

  return (
    <tr className="hover:bg-[#1E262E]/50">
      <td className="py-2.5 pl-4 pr-2">
        <div className="text-[#E6ECF1] font-medium">{pillar.label}</div>
        <div className="text-[10.5px] text-[#6A7985]">{pillar.detail}</div>
      </td>
      <td className="py-2.5 px-2 text-right font-mono text-[#6A7985]">{pillar.weight}%</td>
      <td className="py-2.5 px-2 w-28">
        <div className="h-1.5 w-full bg-[#11161A] overflow-hidden">
          <div className={`h-full ${barColor}`} style={{ width: `${pillar.score}%` }} />
        </div>
      </td>
      <td className={`py-2.5 pl-2 pr-4 text-right font-mono font-semibold ${textColor}`}>
        {pillar.score}%
      </td>
    </tr>
  );
}

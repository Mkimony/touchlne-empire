import { useMemo, useState } from 'react';
import {
  Award,
  Building2,
  Dumbbell,
  HeartPulse,
  Megaphone,
  MessageSquareQuote,
  ShieldCheck,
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
  getFacilityUpgradeCost,
  getSupportersConfidence,
} from '../../game/careerEngine.ts';
import type { CareerState, ClubFacilities } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';

type ClubTab = 'board' | 'history' | 'facilities';

interface ClubViewProps {
  career: CareerState;
  initialTab?: ClubTab;
  onOpenClub?: (clubId: string) => void;
  onUpgradeFacility: (key: keyof ClubFacilities) => { error?: string };
  onRequestBoardFunds: () => { error?: string; granted?: number };
}

const FACILITY_ICONS: Record<keyof ClubFacilities, typeof Dumbbell> = {
  training: Dumbbell,
  youth: Users,
  stadium: Building2,
  medical: HeartPulse,
};

export function ClubView({
  career,
  initialTab = 'board',
  onOpenClub,
  onUpgradeFacility,
  onRequestBoardFunds,
}: ClubViewProps) {
  const [subTab, setSubTab] = useState<ClubTab>(initialTab);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const club = career.clubs[career.userClubId];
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
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Sub-tabs & Club Header */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A4A3D]">
        <div className="flex items-center gap-1 p-0.5 bg-[#162922] border border-[#2A4A3D] rounded-lg">
          {(
            [
              { id: 'board', label: 'Board & Fans' },
              { id: 'history', label: 'History & Achievements' },
              { id: 'facilities', label: 'Facilities' },
            ] as Array<{ id: ClubTab; label: string }>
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

        <div className="flex items-center gap-3 text-xs">
          {feedback && (
            <button
              onClick={() => setFeedback(null)}
              className={`text-[11px] hover:text-white transition-colors truncate max-w-[280px] ${
                feedback.isError ? 'text-[#FCA5A5]' : 'text-[#4ADE80]'
              }`}
            >
              {feedback.text}
            </button>
          )}
          <span className="font-mono text-[#A3B8AE] hidden sm:inline">
            {club.stadium} · {club.capacity.toLocaleString()} seats · Rep {club.reputation}
          </span>
        </div>
      </div>

      {/* Club Identity Strip */}
      <div className="shrink-0 bg-[#162922] border border-[#2A4A3D] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <ClubLogo
            clubId={club.id}
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            shortName={club.shortName}
            size={44}
          />
          <div>
            <div className="font-display text-2xl font-bold text-white leading-none">{club.name}</div>
            <div className="text-xs text-[#A3B8AE] mt-1">
              {club.city} · Manager: {career.managerName} · {club.styleLabel}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
          <div>
            <div className="text-[#A3B8AE] font-sans text-[10.5px]">Board Trust</div>
            <div className="text-white font-semibold flex items-center gap-1.5">
              <span>{board.confidence}%</span>
              <span className="text-[10px] px-1.5 py-[1px] rounded bg-[#22C55E]/18 text-[#4ADE80]">
                {board.grade}
              </span>
            </div>
          </div>
          <div>
            <div className="text-[#A3B8AE] font-sans text-[10.5px]">Fan Trust</div>
            <div className="text-white font-semibold flex items-center gap-1.5">
              <span>{fans.confidence}%</span>
              <span className="text-[10px] px-1.5 py-[1px] rounded bg-[#F5B942]/18 text-[#FCD34D]">
                {fans.grade}
              </span>
            </div>
          </div>
          <div>
            <div className="text-[#A3B8AE] font-sans text-[10.5px]">Trophies</div>
            <div className="text-white font-semibold">{honours.reduce((s, h) => s + h.count, 0)}</div>
          </div>
          <div>
            <div className="text-[#A3B8AE] font-sans text-[10.5px]">Win Rate</div>
            <div className="text-white font-semibold">{allTimeStats.winPct}%</div>
          </div>
          <div>
            <div className="text-[#A3B8AE] font-sans text-[10.5px]">Cash</div>
            <div className="text-[#4ADE80] font-semibold">{formatCurrency(club.cash)}</div>
          </div>
        </div>
      </div>

      {/* TAB 1: Board & Supporters Confidence + Breakdowns */}
      {subTab === 'board' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
          {/* LEFT: Board Confidence & Pillar Breakdown */}
          <section className="lg:col-span-6 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-xl p-4 flex flex-col gap-3 overflow-hidden">
            <div className="shrink-0 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/40 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white leading-tight">Board Confidence</div>
                  <div className="text-[11px] text-[#A3B8AE]">Season {career.season} objectives & financial oversight</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold text-white leading-none tabular-nums">
                    {board.confidence}%
                  </div>
                  <div
                    className={`text-[11px] font-semibold mt-0.5 ${
                      board.confidence >= 68
                        ? 'text-[#4ADE80]'
                        : board.confidence >= 45
                          ? 'text-[#FCD34D]'
                          : 'text-[#F87171]'
                    }`}
                  >
                    {board.label}
                  </div>
                </div>
                <div
                  className={`w-11 h-11 rounded-xl border font-display text-xl font-bold flex items-center justify-center shrink-0 ${
                    board.confidence >= 74
                      ? 'bg-[#22C55E]/18 border-[#22C55E]/45 text-[#4ADE80]'
                      : board.confidence >= 52
                        ? 'bg-[#F5B942]/18 border-[#F5B942]/45 text-[#FCD34D]'
                        : 'bg-[#EF4444]/18 border-[#EF4444]/45 text-[#FCA5A5]'
                  }`}
                >
                  {board.grade}
                </div>
              </div>
            </div>

            <div className="shrink-0 w-full h-2 bg-[#0E1A16] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  board.confidence >= 68
                    ? 'bg-gradient-to-r from-[#22C55E] to-[#4ADE80]'
                    : board.confidence >= 45
                      ? 'bg-[#F5B942]'
                      : 'bg-[#EF4444]'
                }`}
                style={{ width: `${board.confidence}%` }}
              />
            </div>

            {/* Board Breakdown Pillars */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2">
              <div className="text-[10.5px] uppercase tracking-wider text-[#A3B8AE] font-semibold">
                Confidence Breakdown
              </div>
              {board.breakdown.map((p) => (
                <ConfidencePillarRow key={p.id} pillar={p} accent="emerald" />
              ))}
            </div>

            <div className="shrink-0 pt-2.5 border-t border-[#2A4A3D] flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-[11px] text-[#A3B8AE]">
                Extra funds require <span className="text-[#4ADE80] font-semibold">68%+</span> board trust (1×/season)
              </div>
              <button
                onClick={handleRequestFunds}
                disabled={!board.canRequestFunds}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  board.canRequestFunds
                    ? 'bg-[#22C55E] text-[#052010] hover:bg-[#4ADE80]'
                    : 'bg-[#0E1A16] border border-[#2A4A3D] text-[#6E8A7E] cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {career.boardFundsRequestedSeason >= career.season
                  ? 'Requested This Season'
                  : 'Request Extra Funds'}
              </button>
            </div>
          </section>

          {/* RIGHT: Supporters Confidence, Breakdown & Fan Views */}
          <section className="lg:col-span-6 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-xl p-4 flex flex-col gap-3 overflow-hidden">
            <div className="shrink-0 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#F5B942]/15 border border-[#F5B942]/40 flex items-center justify-center">
                  <Megaphone className="w-4 h-4 text-[#FCD34D]" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white leading-tight">Supporters Confidence</div>
                  <div className="text-[11px] text-[#A3B8AE] flex items-center gap-2">
                    <span>Avg Crowd: <strong className="text-[#ECF4F0] font-mono">{fans.attendancePct}%</strong></span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      Season Tickets:
                      <strong
                        className={`inline-flex items-center gap-0.5 ${
                          fans.seasonTicketTrend === 'Rising'
                            ? 'text-[#4ADE80]'
                            : fans.seasonTicketTrend === 'Falling'
                              ? 'text-[#F87171]'
                              : 'text-[#FCD34D]'
                        }`}
                      >
                        {fans.seasonTicketTrend === 'Rising' && <TrendingUp className="w-3 h-3" />}
                        {fans.seasonTicketTrend === 'Falling' && <TrendingDown className="w-3 h-3" />}
                        {fans.seasonTicketTrend}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold text-white leading-none tabular-nums">
                    {fans.confidence}%
                  </div>
                  <div
                    className={`text-[11px] font-semibold mt-0.5 ${
                      fans.confidence >= 68
                        ? 'text-[#4ADE80]'
                        : fans.confidence >= 45
                          ? 'text-[#FCD34D]'
                          : 'text-[#F87171]'
                    }`}
                  >
                    {fans.label}
                  </div>
                </div>
                <div
                  className={`w-11 h-11 rounded-xl border font-display text-xl font-bold flex items-center justify-center shrink-0 ${
                    fans.confidence >= 74
                      ? 'bg-[#22C55E]/18 border-[#22C55E]/45 text-[#4ADE80]'
                      : fans.confidence >= 52
                        ? 'bg-[#F5B942]/18 border-[#F5B942]/45 text-[#FCD34D]'
                        : 'bg-[#EF4444]/18 border-[#EF4444]/45 text-[#FCA5A5]'
                  }`}
                >
                  {fans.grade}
                </div>
              </div>
            </div>

            <div className="shrink-0 w-full h-2 bg-[#0E1A16] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  fans.confidence >= 68
                    ? 'bg-gradient-to-r from-[#F5B942] to-[#4ADE80]'
                    : fans.confidence >= 45
                      ? 'bg-[#F5B942]'
                      : 'bg-[#EF4444]'
                }`}
                style={{ width: `${fans.confidence}%` }}
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2.5">
              {/* Supporters Breakdown */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] uppercase tracking-wider text-[#A3B8AE] font-semibold">
                  Supporters Breakdown
                </div>
                {fans.breakdown.map((p) => (
                  <ConfidencePillarRow key={p.id} pillar={p} accent="gold" />
                ))}
              </div>

              {/* Supporters' View / Voices */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-[#FCD34D] font-semibold">
                  <MessageSquareQuote className="w-3.5 h-3.5" />
                  Supporters&apos; View
                </div>
                <div className="space-y-1.5">
                  {fans.views.map((v) => (
                    <div
                      key={v.group}
                      className="bg-[#0E1A16]/80 border border-[#2A4A3D] rounded-lg px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#ECF4F0]">{v.group}</span>
                        <span
                          className={`text-[9.5px] font-semibold px-1.5 py-[1px] rounded capitalize ${
                            v.mood === 'positive'
                              ? 'bg-[#22C55E]/15 text-[#4ADE80]'
                              : v.mood === 'negative'
                                ? 'bg-[#EF4444]/15 text-[#FCA5A5]'
                                : 'bg-[#F5B942]/15 text-[#FCD34D]'
                          }`}
                        >
                          {v.mood}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A3B8AE] leading-snug mt-0.5">
                        &ldquo;{v.quote}&rdquo;
                      </p>
                    </div>
                  ))}

                  {fans.latestSocialQuote && (
                    <div className="bg-[#1F382E]/55 border border-[#F5B942]/30 rounded-lg px-3 py-2">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-semibold text-[#FCD34D]">
                          Trending Fan Voice · {fans.latestSocialQuote.author}
                        </span>
                        <span className="font-mono text-[#6E8A7E]">
                          {fans.latestSocialQuote.handle}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#D8E6DF] leading-snug mt-0.5">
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
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
          {/* Left: Trophy Cabinet & Manager Achievements */}
          <div className="lg:col-span-5 min-h-0 flex flex-col gap-3 overflow-hidden">
            <div className="shrink-0 bg-[#162922] border border-[#2A4A3D] rounded-lg p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#FBBF24]" />
                <h2 className="font-display text-lg font-semibold text-white">Club Honours</h2>
              </div>
              <div className="divide-y divide-[#2A4A3D]/70 text-xs">
                {honours.length === 0 ? (
                  <p className="text-[#A3B8AE] py-2">No major silverware yet — make history with {club.name}.</p>
                ) : (
                  honours.map((h) => (
                    <div key={h.label} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white">{h.label}</div>
                        <div className="text-[10.5px] text-[#A3B8AE] font-mono">Last won {h.lastYear}</div>
                      </div>
                      <span className="font-display text-2xl font-bold text-[#FBBF24] tabular-nums">
                        {h.count}×
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg flex flex-col overflow-hidden">
              <div className="shrink-0 px-4 py-2.5 border-b border-[#2A4A3D] flex items-center justify-between">
                <span className="flex items-center gap-2 font-display text-lg font-semibold text-white">
                  <Award className="w-4 h-4 text-[#22C55E]" />
                  Achievements
                </span>
                <span className="font-mono text-[11px] text-[#A3B8AE]">{achievements.length} unlocked</span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#2A4A3D]/70">
                {achievements.length === 0 ? (
                  <p className="p-4 text-xs text-[#A3B8AE]">
                    Win matches, go unbeaten, build facilities, and chase titles to unlock club achievements.
                  </p>
                ) : (
                  achievements.map((a) => (
                    <div key={a.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              a.tier === 'gold'
                                ? 'bg-[#FBBF24]'
                                : a.tier === 'silver'
                                  ? 'bg-[#D8E6DF]'
                                  : 'bg-[#D97706]'
                            }`}
                          />
                          {a.title}
                        </div>
                        <div className="text-[11px] text-[#A3B8AE] mt-0.5">{a.detail}</div>
                      </div>
                      <span className="font-mono text-[10px] text-[#6E8A7E] shrink-0">
                        S{a.season} W{a.week}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right: All-time record + Season-by-Season History */}
          <div className="lg:col-span-7 min-h-0 flex flex-col gap-3 overflow-hidden">
            <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 bg-[#162922] border border-[#2A4A3D] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#2A4A3D]">
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] text-[#A3B8AE]">Record (W–D–L)</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {allTimeStats.wins}–{allTimeStats.draws}–{allTimeStats.losses}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] text-[#A3B8AE]">Goals (F:A)</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {allTimeStats.gf}:{allTimeStats.ga}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] text-[#A3B8AE]">Best Finish</div>
                <div className="font-display text-2xl font-bold text-[#4ADE80] tabular-nums">
                  {allTimeStats.bestFinish ? `#${allTimeStats.bestFinish}` : '—'}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[10.5px] text-[#A3B8AE]">Prize Money</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {formatCurrency(allTimeStats.totalPrize)}
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg flex flex-col overflow-hidden">
              <div className="shrink-0 px-4 py-2.5 border-b border-[#2A4A3D]">
                <h2 className="font-display text-lg font-semibold text-white">Season History</h2>
              </div>
              <div className="flex-1 min-h-0 overflow-auto">
                {career.seasonHistory.length === 0 ? (
                  <p className="p-4 text-xs text-[#A3B8AE]">
                    Complete Season {career.season} to log your first entry in the club record book.
                  </p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[#162922]">
                      <tr className="text-[#A3B8AE] border-b border-[#2A4A3D] font-mono">
                        <th className="py-2 pl-4 pr-2 text-left font-medium">Season</th>
                        <th className="py-2 px-2 text-right font-medium">Pos</th>
                        <th className="py-2 px-2 text-right font-medium">Pts</th>
                        <th className="py-2 px-2 text-right font-medium">GF:GA</th>
                        <th className="py-2 px-2 text-left font-sans font-medium">Champion</th>
                        <th className="py-2 pl-2 pr-4 text-right font-medium">Prize</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2A4A3D]/70 font-mono tabular-nums">
                      {career.seasonHistory.map((h) => (
                        <tr key={h.season} className="hover:bg-[#1F382E]/60">
                          <td className="py-2 pl-4 pr-2 text-white font-semibold">S{h.season}</td>
                          <td className={`py-2 px-2 text-right font-semibold ${h.userClubPos === 1 ? 'text-[#FBBF24]' : 'text-white'}`}>
                            #{h.userClubPos}
                          </td>
                          <td className="py-2 px-2 text-right text-[#D8E6DF]">{h.userClubPoints}</td>
                          <td className="py-2 px-2 text-right text-[#A3B8AE]">{h.userClubGF}:{h.userClubGA}</td>
                          <td className="py-2 px-2 font-sans text-[#ECF4F0]">
                            {onOpenClub ? (
                              <button
                                onClick={() => onOpenClub(h.championClubId)}
                                className="hover:text-[#4ADE80] hover:underline transition-colors text-left"
                              >
                                {h.championName}
                              </button>
                            ) : (
                              h.championName
                            )}
                          </td>
                          <td className="py-2 pl-2 pr-4 text-right text-[#4ADE80]">{formatCurrency(h.prizeMoney)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Facilities */}
      {subTab === 'facilities' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3.5 overflow-hidden">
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
                className="bg-[#162922] border border-[#2A4A3D] rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#0E1A16] border border-[#2A4A3D] flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5 text-[#22C55E]" />
                      </div>
                      <div>
                        <h3 className="font-display text-2xl font-bold text-white leading-none">{meta.label}</h3>
                        <p className="text-xs text-[#A3B8AE] mt-1">{meta.shortEffect}</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-white shrink-0">
                      Lv {lvl} / 5
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className={`h-2 rounded-sm ${
                          n <= lvl ? 'bg-[#22C55E]' : 'bg-[#0E1A16] border border-[#2A4A3D]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#2A4A3D] flex items-center justify-between gap-3">
                  <div className="font-mono text-xs tabular-nums">
                    {maxed ? (
                      <span className="text-[#4ADE80]">Maximum level reached</span>
                    ) : (
                      <>
                        <div className="text-[#A3B8AE] font-sans text-[11px]">Upgrade cost</div>
                        <div className="text-white font-semibold">{formatCurrency(cost)}</div>
                      </>
                    )}
                  </div>
                  <button
                    onClick={() => handleUpgrade(key)}
                    disabled={!canAfford}
                    className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      canAfford
                        ? 'bg-[#22C55E] text-[#052010] hover:bg-[#4ADE80]'
                        : 'bg-[#0E1A16] border border-[#2A4A3D] text-[#6E8A7E] cursor-not-allowed'
                    }`}
                  >
                    {maxed ? 'Maxed' : `Upgrade to Lv ${lvl + 1}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ConfidencePillarRow({
  pillar,
  accent,
}: {
  pillar: ConfidencePillar;
  accent: 'emerald' | 'gold';
}) {
  const barColor =
    pillar.status === 'met'
      ? accent === 'gold'
        ? 'bg-gradient-to-r from-[#F5B942] to-[#4ADE80]'
        : 'bg-gradient-to-r from-[#22C55E] to-[#4ADE80]'
      : pillar.status === 'on_track'
        ? 'bg-[#F5B942]'
        : 'bg-[#EF4444]';

  const statusBadge =
    pillar.status === 'met'
      ? { text: 'Strong', cls: 'bg-[#22C55E]/15 text-[#4ADE80]' }
      : pillar.status === 'on_track'
        ? { text: 'Mixed', cls: 'bg-[#F5B942]/15 text-[#FCD34D]' }
        : { text: 'At Risk', cls: 'bg-[#EF4444]/15 text-[#FCA5A5]' };

  return (
    <div className="bg-[#0E1A16]/70 border border-[#2A4A3D] rounded-lg px-3 py-2 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <span className="text-[11.5px] font-semibold text-[#ECF4F0] truncate">
            {pillar.label}
          </span>
          <span className="text-[9.5px] font-mono text-[#6E8A7E] shrink-0">
            {pillar.weight}% wt
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`text-[9.5px] font-semibold px-1.5 py-[1px] rounded ${statusBadge.cls}`}>
            {statusBadge.text}
          </span>
          <span className="font-mono text-[11.5px] font-bold text-white tabular-nums w-8 text-right">
            {pillar.score}%
          </span>
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-[#1F382E] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${pillar.score}%` }}
        />
      </div>

      <div className="text-[10.5px] text-[#A3B8AE] truncate">{pillar.detail}</div>
    </div>
  );
}

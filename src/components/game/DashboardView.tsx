import { useState } from 'react';
import { FastForward, MessageSquare, Play, Trophy } from 'lucide-react';
import stadiumHeroSrc from '../../assets/images/stadium_hero_night_1798309446272.jpg';
import {
  computeLeagueTable,
  formatCurrency,
  getBoardConfidence,
  getUserNextFixture,
  getWeeklyWageBill,
} from '../../game/careerEngine.ts';
import type { CareerState } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';

import { Heart } from 'lucide-react';
import { getFixtureDateLabel } from '../../game/careerEngine.ts';
import { RichEntityText } from './RichEntityText.tsx';

interface DashboardViewProps {
  career: CareerState;
  onPlayMatchday: () => void;
  onQuickSimWeek: () => void;
  onStartNextSeason: () => void;
  onTeamTalk: (tone: 'encourage' | 'demand' | 'praise') => string | undefined;
  onOpenClub: (clubId: string) => void;
  onOpenPlayer: (playerId: string) => void;
  onNavigate: (
    tab:
      | 'dashboard'
      | 'squad'
      | 'tactics'
      | 'schedule'
      | 'academy'
      | 'transfers'
      | 'social'
      | 'finances'
      | 'club'
      | 'league'
  ) => void;
}

const STADIUM_HERO_SRC = stadiumHeroSrc;

export function DashboardView({
  career,
  onPlayMatchday,
  onQuickSimWeek,
  onStartNextSeason,
  onTeamTalk,
  onOpenClub,
  onOpenPlayer,
  onNavigate,
}: DashboardViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const userClub = career.clubs[career.userClubId];
  const table = computeLeagueTable(career);
  const userRow = table.find((r) => r.clubId === career.userClubId) ?? table[0];
  const nextFixture = getUserNextFixture(career);
  const seasonComplete = career.currentWeek > career.totalWeeks;
  const board = getBoardConfidence(career);

  const homeClub = nextFixture ? career.clubs[nextFixture.homeClubId] : null;
  const awayClub = nextFixture ? career.clubs[nextFixture.awayClubId] : null;
  const isHome = nextFixture ? nextFixture.homeClubId === career.userClubId : true;

  const starters = userClub.players.filter((p) => p.isStarter);
  const avgFitness = Math.round(
    starters.reduce((s, p) => s + p.fitness, 0) / Math.max(1, starters.length)
  );
  const avgMorale = Math.round(
    userClub.players.reduce((s, p) => s + p.morale, 0) / Math.max(1, userClub.players.length)
  );
  const injuredCount = userClub.players.filter((p) => p.injuryWeeks > 0).length;
  const wageBill = getWeeklyWageBill(userClub);
  const squadAvgOvr = Math.round(
    starters.reduce((s, p) => s + p.overall, 0) / Math.max(1, starters.length)
  );
  const talkDoneThisWeek = career.teamTalkUsedWeek === career.currentWeek;

  const miniTable = (() => {
    const top = table.slice(0, 6);
    if (!top.some((r) => r.clubId === career.userClubId)) {
      return [...top.slice(0, 5), userRow];
    }
    return top;
  })();

  const recentPlayed = career.fixtures
    .filter((f) => f.played && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId))
    .sort((a, b) => b.week - a.week)
    .slice(0, 5);

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Split Hero: Next Fixture or Season Complete */}
      <section className="flex-[0.94] min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch overflow-hidden">
        <div className="lg:col-span-6 bg-[#162922] border border-[#2A4A3D] rounded-lg p-5 flex flex-col justify-between gap-2.5 overflow-hidden">
          {seasonComplete ? (
            <>
              <div className="space-y-2">
                <div className="text-[11px] text-[#22C55E]">
                  Season {career.season} Complete · Premier Division
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight text-balance">
                  Finished #{userRow.pos} with {userRow.pts} points
                </h1>
                <p className="text-xs sm:text-sm text-[#A3B8AE]">
                  {table[0].clubName} lifted the title with {table[0].pts} points. Review your final standings and advance to Season {career.season + 1}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={onStartNextSeason}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#22C55E] text-[#052010] rounded-md hover:bg-[#4ADE80] transition-colors whitespace-nowrap"
                >
                  <Trophy className="w-4 h-4" />
                  Start Season {career.season + 1}
                </button>
                <button
                  onClick={() => onNavigate('league')}
                  className="px-3.5 py-2 text-xs sm:text-sm font-medium bg-[#0E1A16] border border-[#2A4A3D] text-[#D8E6DF] rounded-md hover:border-[#22C55E] hover:text-white transition-colors whitespace-nowrap"
                >
                  Final Table
                </button>
              </div>
            </>
          ) : nextFixture && homeClub && awayClub ? (
            <>
              <div className="space-y-2">
                <div className="text-[11px] text-[#A3B8AE]">
                  Season {career.season} · Matchweek {career.currentWeek} of {career.totalWeeks} · {isHome ? 'Home' : 'Away'} · {nextFixture.pitchCondition.charAt(0).toUpperCase() + nextFixture.pitchCondition.slice(1)} pitch
                </div>
                <div className="flex flex-wrap items-center gap-3.5">
                  <button
                    onClick={() => onOpenClub(homeClub.id)}
                    className="flex items-center gap-2.5 group text-left"
                  >
                    <ClubLogo
                      clubId={homeClub.id}
                      primaryColor={homeClub.primaryColor}
                      secondaryColor={homeClub.secondaryColor}
                      shortName={homeClub.shortName}
                      size={38}
                    />
                    <span className="font-display text-2xl sm:text-3xl font-bold text-white group-hover:text-[#4ADE80] transition-colors leading-none">
                      {homeClub.name}
                    </span>
                  </button>
                  <span className="font-mono text-xs text-[#6E8A7E]">vs</span>
                  <button
                    onClick={() => onOpenClub(awayClub.id)}
                    className="flex items-center gap-2.5 group text-left"
                  >
                    <ClubLogo
                      clubId={awayClub.id}
                      primaryColor={awayClub.primaryColor}
                      secondaryColor={awayClub.secondaryColor}
                      shortName={awayClub.shortName}
                      size={38}
                    />
                    <span className="font-display text-2xl sm:text-3xl font-bold text-white group-hover:text-[#4ADE80] transition-colors leading-none">
                      {awayClub.name}
                    </span>
                  </button>
                </div>
                <p className="text-xs text-[#A3B8AE]">
                  {homeClub.stadium} · {homeClub.city}
                </p>
              </div>

              {/* Pre-Match Team Talk (Football Manager classic!) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#2A4A3D]">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#A3B8AE] mr-1">
                    <MessageSquare className="w-3 h-3 text-[#22C55E]" />
                    {talkDoneThisWeek ? 'Team talk done' : 'Pre-match talk:'}
                  </span>
                  {!talkDoneThisWeek ? (
                    <>
                      <button
                        onClick={() => onTeamTalk('encourage')}
                        className="px-2 py-0.5 text-[11px] bg-[#0E1A16] border border-[#2A4A3D] text-[#D8E6DF] rounded hover:border-[#22C55E] hover:text-white transition-colors"
                      >
                        Encourage
                      </button>
                      <button
                        onClick={() => onTeamTalk('praise')}
                        className="px-2 py-0.5 text-[11px] bg-[#0E1A16] border border-[#2A4A3D] text-[#D8E6DF] rounded hover:border-[#22C55E] hover:text-white transition-colors"
                      >
                        Praise
                      </button>
                      <button
                        onClick={() => onTeamTalk('demand')}
                        className="px-2 py-0.5 text-[11px] bg-[#0E1A16] border border-[#2A4A3D] text-[#D8E6DF] rounded hover:border-[#F59E0B] hover:text-white transition-colors"
                      >
                        Demand Focus
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] font-mono text-[#4ADE80] tabular-nums">
                      Squad morale {avgMorale}%
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={onPlayMatchday}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#22C55E] text-[#052010] rounded-md hover:bg-[#4ADE80] transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" />
                    Play Matchday
                  </button>
                  <button
                    onClick={onQuickSimWeek}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium bg-[#0E1A16] border border-[#2A4A3D] text-[#D8E6DF] rounded-md hover:border-[#22C55E] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <FastForward className="w-4 h-4" />
                    Quick Sim Week
                  </button>
                  <button
                    onClick={() => onNavigate('tactics')}
                    className="px-3 py-2 text-xs sm:text-sm font-medium text-[#A3B8AE] hover:text-white transition-colors whitespace-nowrap"
                  >
                    Tactics
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Stadium Hero Image kept right where user loved it */}
        <div className="lg:col-span-6 relative min-h-0 rounded-lg overflow-hidden border border-[#2A4A3D] bg-[#162922]">
          {!imgFailed ? (
            <img
              src={STADIUM_HERO_SRC}
              alt={`${userClub.stadium} pitch under evening floodlights`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#0F241D] via-[#0E1A16] to-[#162922]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0E1A16]/90 via-[#0E1A16]/30 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 p-4 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-3">
              <ClubLogo
                clubId={userClub.id}
                primaryColor={userClub.primaryColor}
                secondaryColor={userClub.secondaryColor}
                shortName={userClub.shortName}
                size={40}
              />
              <div>
                <div className="text-[11px] text-[#D8E6DF]">
                  {career.managerName} · {userClub.city}
                </div>
                <button
                  onClick={() => onOpenClub(userClub.id)}
                  className="font-display text-2xl font-bold text-white hover:text-[#4ADE80] transition-colors leading-tight text-left"
                >
                  {userClub.name}
                </button>
              </div>
            </div>
            <div className="font-mono text-xs tabular-nums text-right text-[#ECF4F0]">
              <div>XI Rating {squadAvgOvr} · {userClub.tactic.formation}</div>
              <div className="text-[#A3B8AE] text-[11px]">Board target: Top {userClub.boardTargetRank}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column KPI Strip */}
      <section className="shrink-0 grid grid-cols-2 lg:grid-cols-4 bg-[#162922] border border-[#2A4A3D] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#2A4A3D]">
        <KpiBlock
          label="League position"
          value={`#${userRow.pos}`}
          sub={`${userRow.pts} pts · ${userRow.played} played`}
        />
        <KpiBlock
          label="Transfer budget"
          value={formatCurrency(userClub.transferBudget)}
          sub={`Wages ${formatCurrency(wageBill)}/wk`}
          onClick={() => onNavigate('finances')}
        />
        <KpiBlock
          label="Fitness / Morale"
          value={`${avgFitness}% · ${avgMorale}%`}
          sub={injuredCount === 0 ? 'All players fit' : `${injuredCount} injured`}
        />
        <KpiBlock
          label="Board confidence"
          value={`${board.confidence}%`}
          sub={board.label}
          onClick={() => onNavigate('club')}
        />
      </section>

      {/* Lower Split: League Table + Social Media Feed + Club Inbox */}
      <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
        <div className="lg:col-span-5 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg flex flex-col overflow-hidden">
          <div className="shrink-0 px-3.5 py-2 border-b border-[#2A4A3D] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Premier Division</h2>
            <button
              onClick={() => onNavigate('league')}
              className="text-xs font-medium text-[#22C55E] hover:text-[#4ADE80] transition-colors whitespace-nowrap"
            >
              Full table
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="text-[#A3B8AE] border-b border-[#2A4A3D] font-mono text-[10.5px]">
                  <th className="py-1.5 pl-3 pr-1.5 text-left font-medium w-7">#</th>
                  <th className="py-1.5 px-1.5 text-left font-sans font-medium">Club</th>
                  <th className="py-1.5 px-1.5 text-right font-medium">P</th>
                  <th className="py-1.5 px-1.5 text-right font-medium">GD</th>
                  <th className="py-1.5 pl-1.5 pr-3 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A4A3D]/70 font-mono tabular-nums">
                {miniTable.map((row) => {
                  const isUser = row.clubId === career.userClubId;
                  const clubMeta = career.clubs[row.clubId];
                  return (
                    <tr
                      key={row.clubId}
                      className={isUser ? 'bg-[#22C55E]/10' : 'hover:bg-[#1F382E]/60'}
                    >
                      <td className="py-1.5 pl-3 pr-1.5 text-[#A3B8AE]">{row.pos}</td>
                      <td className="py-1.5 px-1.5 font-sans">
                        <button
                          onClick={() => onOpenClub(row.clubId)}
                          className="flex items-center gap-2 hover:text-[#4ADE80] transition-colors text-left"
                        >
                          <ClubLogo
                            clubId={row.clubId}
                            primaryColor={row.primaryColor}
                            secondaryColor={clubMeta?.secondaryColor}
                            shortName={clubMeta?.shortName ?? row.clubName.slice(0, 3)}
                            size={18}
                          />
                          <span className={isUser ? 'font-semibold text-white hover:text-[#4ADE80]' : 'text-[#ECF4F0] hover:text-[#4ADE80]'}>
                            {row.clubName}
                          </span>
                        </button>
                      </td>
                      <td className="py-1.5 px-1.5 text-right text-[#D8E6DF]">{row.played}</td>
                      <td className="py-1.5 px-1.5 text-right text-[#D8E6DF]">
                        {row.gd > 0 ? `+${row.gd}` : row.gd}
                      </td>
                      <td className="py-1.5 pl-1.5 pr-3 text-right font-semibold text-white">
                        {row.pts}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Social Media Feed directly on Dashboard */}
        <div className="lg:col-span-4 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg flex flex-col overflow-hidden">
          <div className="shrink-0 px-3.5 py-2 border-b border-[#2A4A3D] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Social Media</h2>
            <button
              onClick={() => onNavigate('social')}
              className="text-xs font-medium text-[#22C55E] hover:text-[#4ADE80] transition-colors whitespace-nowrap"
            >
              All posts
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#2A4A3D]/70">
            {(career.socialFeed ?? []).slice(0, 5).map((post) => {
              const roleColor =
                post.role === 'Journalist'
                  ? 'text-[#38BDF8]'
                  : post.role === 'Stats'
                    ? 'text-[#A78BFA]'
                    : post.role === 'Pundit'
                      ? 'text-[#FBBF24]'
                      : 'text-[#4ADE80]';
              return (
                <article key={post.id} className="px-3.5 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] font-semibold text-white truncate">{post.author}</span>
                      <span className={`text-[9.5px] font-medium ${roleColor}`}>{post.role}</span>
                    </div>
                    <span className="font-mono text-[10px] text-[#6E8A7E] shrink-0">
                      {getFixtureDateLabel(post.season, post.week).short}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#D8E6DF] leading-snug">
                    <RichEntityText
                      text={post.body}
                      career={career}
                      onOpenClub={onOpenClub}
                      onOpenPlayer={onOpenPlayer}
                    />
                  </p>
                  <div className="flex items-center gap-3 text-[10px] font-mono text-[#6E8A7E]">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-2.5 h-2.5" />
                      {post.likes.toLocaleString()}
                    </span>
                    <span>{post.handle}</span>
                  </div>
                </article>
              );
            })}
            {(career.socialFeed ?? []).length === 0 && (
              <div className="p-4 text-xs text-[#6E8A7E]">No social posts yet.</div>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg flex flex-col overflow-hidden">
          <div className="shrink-0 px-3.5 py-2 border-b border-[#2A4A3D] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Club Inbox</h2>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#2A4A3D]/70">
            {career.news.slice(0, 5).map((item) => (
              <div key={item.id} className="px-3.5 py-2 space-y-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-[11px] font-semibold truncate ${
                      item.tone === 'positive'
                        ? 'text-[#4ADE80]'
                        : item.tone === 'warning'
                          ? 'text-[#FBBF24]'
                          : 'text-white'
                    }`}
                  >
                    {item.headline}
                  </span>
                  <span className="font-mono text-[9.5px] text-[#6E8A7E] shrink-0">
                    W{item.week}
                  </span>
                </div>
                <p className="text-[11px] text-[#A3B8AE] leading-snug line-clamp-2">
                  <RichEntityText
                    text={item.detail}
                    career={career}
                    onOpenClub={onOpenClub}
                    onOpenPlayer={onOpenPlayer}
                  />
                </p>
              </div>
            ))}
          </div>
          {recentPlayed.length > 0 && (
            <div className="shrink-0 px-3.5 py-2 border-t border-[#2A4A3D] flex items-center justify-between text-[11px]">
              <span className="text-[#A3B8AE]">Form</span>
              <div className="flex items-center gap-1.5 font-mono tabular-nums">
                {recentPlayed.reverse().map((f) => {
                  const won =
                    (f.homeClubId === career.userClubId && f.homeGoals > f.awayGoals) ||
                    (f.awayClubId === career.userClubId && f.awayGoals > f.homeGoals);
                  const draw = f.homeGoals === f.awayGoals;
                  return (
                    <span
                      key={f.id}
                      className={
                        won ? 'text-[#4ADE80] font-semibold' : draw ? 'text-[#D8E6DF]' : 'text-[#F87171]'
                      }
                    >
                      {won ? 'W' : draw ? 'D' : 'L'}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function KpiBlock({
  label,
  value,
  sub,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`px-4 py-2.5 space-y-0.5 ${onClick ? 'cursor-pointer hover:bg-[#1F382E]/50 transition-colors' : ''}`}
    >
      <div className="text-[11px] text-[#A3B8AE]">{label}</div>
      <div className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums leading-none">
        {value}
      </div>
      <div className="font-mono text-[10.5px] text-[#A3B8AE] tabular-nums">{sub}</div>
    </div>
  );
}

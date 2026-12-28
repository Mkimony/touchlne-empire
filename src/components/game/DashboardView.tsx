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
import { PlayerFace } from './PlayerFace.tsx';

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
      | 'inbox'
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

  // Featured squad portraits shown directly on the PC home screen
  const starPlayer = [...userClub.players].sort((a, b) => b.overall - a.overall)[0];
  const topScorer = [...userClub.players].sort((a, b) => b.seasonGoals - a.seasonGoals || b.overall - a.overall)[0];
  const topProspect = [...(career.youthAcademy ?? userClub.players.filter((p) => p.age <= 21))].sort(
    (a, b) => b.potential - a.potential || b.overall - a.overall
  )[0];
  const featured = [
    starPlayer ? { label: 'Key Player', player: starPlayer, stat: `OVR ${starPlayer.overall}` } : null,
    topScorer && topScorer.id !== starPlayer?.id
      ? { label: 'Top Scorer', player: topScorer, stat: `${topScorer.seasonGoals} goals` }
      : null,
    topProspect && topProspect.id !== starPlayer?.id && topProspect.id !== topScorer?.id
      ? { label: 'Top Prospect', player: topProspect, stat: `POT ${topProspect.potential}` }
      : null,
  ].filter(Boolean) as Array<{ label: string; player: typeof userClub.players[number]; stat: string }>;

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#181F25] border border-[#2A343D] rounded-[3px] overflow-hidden">
      {/* Split Hero: Next Fixture or Season Complete */}
      <section className="flex-[0.9] min-h-0 grid grid-cols-1 lg:grid-cols-12 border-b border-[#2A343D] lg:divide-x divide-[#2A343D] items-stretch overflow-hidden">
        <div className="lg:col-span-6 p-5 flex flex-col justify-between gap-2.5 overflow-hidden">
          {seasonComplete ? (
            <>
              <div className="space-y-2">
                <div className="text-[11px] text-[#2EA043]">
                  Season {career.season} Complete · Premier Division
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight text-balance">
                  Finished #{userRow.pos} with {userRow.pts} points
                </h1>
                <p className="text-xs sm:text-sm text-[#94A3B0]">
                  {table[0].clubName} lifted the title with {table[0].pts} points. Review your final standings and advance to Season {career.season + 1}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={onStartNextSeason}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#238636] text-white rounded-[2px] hover:bg-[#3FB950] transition-colors whitespace-nowrap"
                >
                  <Trophy className="w-4 h-4" />
                  Start Season {career.season + 1}
                </button>
                <button
                  onClick={() => onNavigate('league')}
                  className="px-3.5 py-2 text-xs sm:text-sm font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#2EA043] hover:text-white transition-colors whitespace-nowrap"
                >
                  Final Table
                </button>
              </div>
            </>
          ) : nextFixture && homeClub && awayClub ? (
            <>
              <div className="space-y-2">
                <div className="text-[11px] text-[#94A3B0]">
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
                    <span className="font-display text-2xl sm:text-3xl font-bold text-white group-hover:text-[#3FB950] transition-colors leading-none">
                      {homeClub.name}
                    </span>
                  </button>
                  <span className="font-mono text-xs text-[#6A7985]">vs</span>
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
                    <span className="font-display text-2xl sm:text-3xl font-bold text-white group-hover:text-[#3FB950] transition-colors leading-none">
                      {awayClub.name}
                    </span>
                  </button>
                </div>
                <p className="text-xs text-[#94A3B0]">
                  {homeClub.stadium} · {homeClub.city}
                </p>
              </div>

              {/* Pre-Match Team Talk (Football Manager classic!) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#2A343D]">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#94A3B0] mr-1">
                    <MessageSquare className="w-3 h-3 text-[#2EA043]" />
                    {talkDoneThisWeek ? 'Team talk done' : 'Pre-match talk:'}
                  </span>
                  {!talkDoneThisWeek ? (
                    <>
                      <button
                        onClick={() => onTeamTalk('encourage')}
                        className="px-2 py-0.5 text-[11px] bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
                      >
                        Encourage
                      </button>
                      <button
                        onClick={() => onTeamTalk('praise')}
                        className="px-2 py-0.5 text-[11px] bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
                      >
                        Praise
                      </button>
                      <button
                        onClick={() => onTeamTalk('demand')}
                        className="px-2 py-0.5 text-[11px] bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#F59E0B] hover:text-white transition-colors"
                      >
                        Demand Focus
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] font-mono text-[#3FB950] tabular-nums">
                      Squad morale {avgMorale}%
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={onPlayMatchday}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#238636] text-white rounded-[2px] hover:bg-[#3FB950] transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" />
                    Play Matchday
                  </button>
                  <button
                    onClick={onQuickSimWeek}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#2EA043] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <FastForward className="w-4 h-4" />
                    Quick Sim Week
                  </button>
                  <button
                    onClick={() => onNavigate('tactics')}
                    className="px-3 py-2 text-xs sm:text-sm font-medium text-[#94A3B0] hover:text-white transition-colors whitespace-nowrap"
                  >
                    Tactics
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Stadium Hero Image kept right where user loved it */}
        <div className="lg:col-span-6 relative min-h-0 overflow-hidden bg-[#151B20]">
          {!imgFailed ? (
            <img
              src={STADIUM_HERO_SRC}
              alt={`${userClub.stadium} pitch under evening floodlights`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#141B20] via-[#11161A] to-[#181F25]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#11161A]/90 via-[#11161A]/30 to-transparent" />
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
                <div className="text-[11px] text-[#C9D3DC]">
                  {career.managerName} · {userClub.city}
                </div>
                <button
                  onClick={() => onOpenClub(userClub.id)}
                  className="font-display text-2xl font-bold text-white hover:text-[#3FB950] transition-colors leading-tight text-left"
                >
                  {userClub.name}
                </button>
              </div>
            </div>
            <div className="font-mono text-xs tabular-nums text-right text-[#E6ECF1]">
              <div>XI Rating {squadAvgOvr} · {userClub.tactic.formation}</div>
              <div className="text-[#94A3B0] text-[11px]">Board target: Top {userClub.boardTargetRank}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column KPI + Featured Faces Strip */}
      <section className="shrink-0 grid grid-cols-2 lg:grid-cols-4 border-b border-[#2A343D] divide-y lg:divide-y-0 lg:divide-x divide-[#2A343D] bg-[#151B20]/70">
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

      {featured.length > 0 && (
        <section className="shrink-0 grid grid-cols-1 md:grid-cols-3 border-b border-[#2A343D] divide-y md:divide-y-0 md:divide-x divide-[#2A343D] bg-[#181F25]">
          {featured.map((item) => (
            <button
              key={`${item.label}-${item.player.id}`}
              onClick={() => onOpenPlayer(item.player.id)}
              className="px-4 py-2 flex items-center gap-3 hover:bg-[#1E262E] transition-colors text-left"
            >
              <PlayerFace
                id={item.player.id}
                name={item.player.name}
                nationality={item.player.nationality}
                age={item.player.age}
                positionGroup={item.player.positionGroup}
                primaryColor={userClub.primaryColor}
                secondaryColor={userClub.secondaryColor}
                gkColor={userClub.gkColor}
                size={36}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] text-[#6A7985]">{item.label}</div>
                <div className="text-xs font-semibold text-[#E6ECF1] truncate">{item.player.name}</div>
              </div>
              <div className="font-mono text-[11px] font-semibold text-[#3FB950] tabular-nums shrink-0">
                {item.stat}
              </div>
            </button>
          ))}
        </section>
      )}

      {/* Lower Split: League Table + Social Media Feed + Club Inbox */}
      <section className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#2A343D] overflow-hidden">
        <div className="lg:col-span-5 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 px-3.5 py-2 bg-[#151B20] border-b border-[#2A343D] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Premier Division</h2>
            <button
              onClick={() => onNavigate('league')}
              className="text-xs font-medium text-[#2EA043] hover:text-[#3FB950] transition-colors whitespace-nowrap"
            >
              Full table
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="text-[#94A3B0] border-b border-[#2A343D] font-mono text-[10.5px]">
                  <th className="py-1.5 pl-3 pr-1.5 text-left font-medium w-7">#</th>
                  <th className="py-1.5 px-1.5 text-left font-sans font-medium">Club</th>
                  <th className="py-1.5 px-1.5 text-right font-medium">P</th>
                  <th className="py-1.5 px-1.5 text-right font-medium">GD</th>
                  <th className="py-1.5 pl-1.5 pr-3 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A343D]/70 font-mono tabular-nums">
                {miniTable.map((row) => {
                  const isUser = row.clubId === career.userClubId;
                  const clubMeta = career.clubs[row.clubId];
                  return (
                    <tr
                      key={row.clubId}
                      className={isUser ? 'bg-[#2EA043]/10' : 'hover:bg-[#202830]/60'}
                    >
                      <td className="py-1.5 pl-3 pr-1.5 text-[#94A3B0]">{row.pos}</td>
                      <td className="py-1.5 px-1.5 font-sans">
                        <button
                          onClick={() => onOpenClub(row.clubId)}
                          className="flex items-center gap-2 hover:text-[#3FB950] transition-colors text-left"
                        >
                          <ClubLogo
                            clubId={row.clubId}
                            primaryColor={row.primaryColor}
                            secondaryColor={clubMeta?.secondaryColor}
                            shortName={clubMeta?.shortName ?? row.clubName.slice(0, 3)}
                            size={18}
                          />
                          <span className={isUser ? 'font-semibold text-white hover:text-[#3FB950]' : 'text-[#E6ECF1] hover:text-[#3FB950]'}>
                            {row.clubName}
                          </span>
                        </button>
                      </td>
                      <td className="py-1.5 px-1.5 text-right text-[#C9D3DC]">{row.played}</td>
                      <td className="py-1.5 px-1.5 text-right text-[#C9D3DC]">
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
        <div className="lg:col-span-4 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 px-3.5 py-2 bg-[#151B20] border-b border-[#2A343D] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Social Media</h2>
            <button
              onClick={() => onNavigate('social')}
              className="text-xs font-medium text-[#2EA043] hover:text-[#3FB950] transition-colors whitespace-nowrap"
            >
              All posts
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#2A343D]/70">
            {(career.socialFeed ?? []).slice(0, 5).map((post) => {
              const roleColor =
                post.role === 'Journalist'
                  ? 'text-[#38BDF8]'
                  : post.role === 'Stats'
                    ? 'text-[#A78BFA]'
                    : post.role === 'Pundit'
                      ? 'text-[#FBBF24]'
                      : 'text-[#3FB950]';
              return (
                <article key={post.id} className="px-3.5 py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] font-semibold text-white truncate">{post.author}</span>
                      <span className={`text-[9.5px] font-medium ${roleColor}`}>{post.role}</span>
                    </div>
                    <span className="font-mono text-[10px] text-[#6A7985] shrink-0">
                      {getFixtureDateLabel(post.season, post.week).short}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#C9D3DC] leading-snug">
                    <RichEntityText
                      text={post.body}
                      career={career}
                      onOpenClub={onOpenClub}
                      onOpenPlayer={onOpenPlayer}
                    />
                  </p>
                  <div className="flex items-center gap-3 text-[10px] font-mono text-[#6A7985]">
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
              <div className="p-4 text-xs text-[#6A7985]">No social posts yet.</div>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 px-3.5 py-2 bg-[#151B20] border-b border-[#2A343D] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="font-display text-lg font-semibold text-white truncate">Club Inbox</h2>
              {(() => {
                const unread = (career.inbox ?? []).filter((m) => !m.read).length;
                return unread > 0 ? (
                  <span className="px-1.5 py-0 text-[10px] font-bold tabular-nums rounded-[2px] bg-[#238636] text-white leading-4">
                    {unread}
                  </span>
                ) : null;
              })()}
            </div>
            <button
              onClick={() => onNavigate('inbox')}
              className="text-xs font-medium text-[#2EA043] hover:text-[#3FB950] transition-colors whitespace-nowrap shrink-0"
            >
              Open inbox
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#2A343D]/70">
            {(career.inbox ?? []).length > 0
              ? (career.inbox ?? []).slice(0, 5).map((msg) => (
                  <button
                    key={msg.id}
                    onClick={() => onNavigate('inbox')}
                    className="w-full text-left px-3.5 py-2 space-y-0.5 hover:bg-[#202830]/60 transition-colors"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="flex items-center gap-1.5 min-w-0">
                        {!msg.read && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#3FB950] shrink-0" />
                        )}
                        <span
                          className={`text-[11px] font-semibold truncate ${
                            msg.requiresAction && !msg.actionTakenLabel
                              ? 'text-[#FBBF24]'
                              : msg.tone === 'positive'
                                ? 'text-[#3FB950]'
                                : msg.tone === 'warning'
                                  ? 'text-[#FBBF24]'
                                  : 'text-white'
                          }`}
                        >
                          {msg.subject}
                        </span>
                      </span>
                      <span className="font-mono text-[9.5px] text-[#6A7985] shrink-0">
                        W{msg.week}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#94A3B0]">
                      <span className="truncate">{msg.senderName}</span>
                      {msg.requiresAction && !msg.actionTakenLabel && (
                        <span className="text-[9.5px] font-semibold text-[#FBBF24] shrink-0">
                          Action
                        </span>
                      )}
                    </div>
                  </button>
                ))
              : career.news.slice(0, 5).map((item) => (
                  <div key={item.id} className="px-3.5 py-2 space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={`text-[11px] font-semibold truncate ${
                          item.tone === 'positive'
                            ? 'text-[#3FB950]'
                            : item.tone === 'warning'
                              ? 'text-[#FBBF24]'
                              : 'text-white'
                        }`}
                      >
                        {item.headline}
                      </span>
                      <span className="font-mono text-[9.5px] text-[#6A7985] shrink-0">
                        W{item.week}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B0] leading-snug line-clamp-2">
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
            <div className="shrink-0 px-3.5 py-2 border-t border-[#2A343D] flex items-center justify-between text-[11px]">
              <span className="text-[#94A3B0]">Form</span>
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
                        won ? 'text-[#3FB950] font-semibold' : draw ? 'text-[#C9D3DC]' : 'text-[#F87171]'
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
      className={`px-4 py-2.5 space-y-0.5 ${onClick ? 'cursor-pointer hover:bg-[#202830]/50 transition-colors' : ''}`}
    >
      <div className="text-[11px] text-[#94A3B0]">{label}</div>
      <div className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums leading-none">
        {value}
      </div>
      <div className="font-mono text-[10.5px] text-[#94A3B0] tabular-nums">{sub}</div>
    </div>
  );
}

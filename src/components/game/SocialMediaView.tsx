import { useMemo, useState } from 'react';
import { Heart, MessageCircle, Repeat2 } from 'lucide-react';
import { computeLeagueTable, getFixtureDateLabel } from '../../game/careerEngine.ts';
import type { CareerState, SocialCategory } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';

import { RichEntityText } from './RichEntityText.tsx';

type FeedFilter = 'all' | 'club' | SocialCategory;

interface SocialMediaViewProps {
  career: CareerState;
  onOpenClub: (clubId: string) => void;
  onOpenPlayer: (playerId: string) => void;
}

export function SocialMediaView({ career, onOpenClub, onOpenPlayer }: SocialMediaViewProps) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});

  const userClub = career.clubs[career.userClubId];
  const table = useMemo(() => computeLeagueTable(career), [career]);
  const userRow = table.find((r) => r.clubId === career.userClubId) ?? table[0];

  const posts = useMemo(() => {
    const list = career.socialFeed ?? [];
    return list.filter((p) => {
      if (filter === 'all') return true;
      if (filter === 'club') return p.isUserClub;
      return p.category === filter;
    });
  }, [career.socialFeed, filter]);

  const topScorer = useMemo(() => {
    return Object.values(career.clubs)
      .flatMap((c) => c.players.map((p) => ({ ...p, clubShort: c.shortName })))
      .sort((a, b) => b.seasonGoals - a.seasonGoals)[0];
  }, [career.clubs]);

  const toggleLike = (id: string) => {
    setLikedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Header & Filter */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A343D]">
        <div className="flex items-center gap-1 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
          {(
            [
              { id: 'all', label: 'All Feed' },
              { id: 'club', label: userClub.shortName },
              { id: 'match', label: 'Matches' },
              { id: 'transfer', label: 'Transfers' },
              { id: 'league', label: 'League' },
            ] as Array<{ id: FeedFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap ${
                filter === f.id ? 'bg-[#202830] text-white' : 'text-[#94A3B0] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-[#94A3B0] font-mono tabular-nums">
          {(career.socialFeed ?? []).length} posts
        </span>
      </div>

      {/* Main Split: Feed + Trending Rail */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
        <div className="lg:col-span-8 min-h-0 overflow-y-auto space-y-2.5 pr-1">
          {posts.map((post) => {
            const liked = Boolean(likedIds[post.id]);
            const dateLabel = getFixtureDateLabel(post.season, post.week).short;
            const roleColor =
              post.role === 'Journalist'
                ? 'text-[#38BDF8]'
                : post.role === 'Stats'
                  ? 'text-[#A78BFA]'
                  : post.role === 'Pundit'
                    ? 'text-[#FBBF24]'
                    : 'text-[#3FB950]';
            return (
              <article
                key={post.id}
                className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#11161A] border border-[#2A343D] flex items-center justify-center shrink-0">
                      {post.isUserClub ? (
                        <ClubLogo
                          clubId={userClub.id}
                          primaryColor={userClub.primaryColor}
                          secondaryColor={userClub.secondaryColor}
                          shortName={userClub.shortName}
                          size={24}
                        />
                      ) : (
                        <span className="font-display text-sm font-bold text-white">
                          {post.author.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {post.author}
                        </span>
                        <span className={`text-[10.5px] font-medium ${roleColor}`}>
                          {post.role}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#6A7985] truncate">
                        {post.handle} · S{post.season} W{post.week} ({dateLabel})
                      </div>
                    </div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                      post.sentiment === 'positive'
                        ? 'bg-[#2EA043]'
                        : post.sentiment === 'negative'
                          ? 'bg-[#EF4444]'
                          : 'bg-[#6A7985]'
                    }`}
                    title={post.sentiment}
                  />
                </div>

                <p className="text-sm text-[#E6ECF1] leading-relaxed">
                  <RichEntityText
                    text={post.body}
                    career={career}
                    onOpenClub={onOpenClub}
                    onOpenPlayer={onOpenPlayer}
                  />
                </p>

                <div className="flex items-center gap-6 pt-1 text-[11.5px] font-mono text-[#94A3B0] tabular-nums">
                  <button
                    onClick={() => toggleLike(post.id)}
                    className={`inline-flex items-center gap-1.5 transition-colors ${
                      liked ? 'text-[#FB7185]' : 'hover:text-white'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                    {(post.likes + (liked ? 1 : 0)).toLocaleString()}
                  </button>
                  <span className="inline-flex items-center gap-1.5">
                    <Repeat2 className="w-3.5 h-3.5" />
                    {post.reposts.toLocaleString()}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5" />
                    {Math.max(8, Math.round(post.reposts * 0.28)).toLocaleString()}
                  </span>
                </div>
              </article>
            );
          })}
          {posts.length === 0 && (
            <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-6 text-center text-xs text-[#94A3B0]">
              No posts in this category yet. Play or simulate a matchweek to generate reactions.
            </div>
          )}
        </div>

        {/* Trending Sidebar */}
        <aside className="lg:col-span-4 min-h-0 flex flex-col gap-3 overflow-hidden">
          <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-4 space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">Trending Topics</h2>
            <div className="space-y-2.5 text-xs">
              <div className="pb-2.5 border-b border-[#2A343D]">
                <div className="text-[10.5px] text-[#6A7985]">Club · Trending</div>
                <button
                  onClick={() => onOpenClub(userClub.id)}
                  className="font-semibold text-white hover:text-[#3FB950] hover:underline transition-colors mt-0.5 text-left"
                >
                  #{userClub.shortName}
                </button>
                <div className="text-[#94A3B0] mt-0.5">
                  Currently #{userRow.pos} with {userRow.pts} pts ({userRow.won}W {userRow.drawn}D {userRow.lost}L)
                </div>
              </div>
              <div className="pb-2.5 border-b border-[#2A343D]">
                <div className="text-[10.5px] text-[#6A7985]">League Leaders</div>
                <button
                  onClick={() => onOpenClub(table[0].clubId)}
                  className="font-semibold text-white hover:text-[#3FB950] hover:underline transition-colors mt-0.5 text-left"
                >
                  {table[0].clubName}
                </button>
                <div className="text-[#94A3B0] mt-0.5">
                  Leading the Premier Division on {table[0].pts} pts
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-[#6A7985]">Golden Boot Race</div>
                {topScorer && topScorer.seasonGoals > 0 ? (
                  <button
                    onClick={() => onOpenPlayer(topScorer.id)}
                    className="font-semibold text-white hover:text-[#3FB950] hover:underline transition-colors mt-0.5 text-left"
                  >
                    {topScorer.name}
                  </button>
                ) : (
                  <div className="font-semibold text-white mt-0.5">Wide open</div>
                )}
                <div className="text-[#94A3B0] mt-0.5">
                  {topScorer && topScorer.seasonGoals > 0
                    ? `${topScorer.seasonGoals} goals (${topScorer.clubShort})`
                    : 'Season just getting started'}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-4 space-y-2">
            <h3 className="font-display text-lg font-semibold text-white">Recent Form</h3>
            <div className="flex items-center gap-2 font-mono text-sm">
              {userRow.form.length === 0 ? (
                <span className="text-xs text-[#6A7985]">No matches played yet</span>
              ) : (
                userRow.form.map((r, i) => (
                  <span
                    key={i}
                    className={`w-7 h-7 rounded flex items-center justify-center font-bold text-xs ${
                      r === 'W'
                        ? 'bg-[#2EA043]/20 text-[#3FB950]'
                        : r === 'L'
                          ? 'bg-[#EF4444]/20 text-[#F87171]'
                          : 'bg-[#2A343D]/50 text-[#C9D3DC]'
                    }`}
                  >
                    {r}
                  </span>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

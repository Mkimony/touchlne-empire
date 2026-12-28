import React, { useMemo, useState, useEffect } from 'react';
import {
  Mail,
  CheckCheck,
  Briefcase,
  Handshake,
  Trophy,
  Users,
  ShieldAlert,
  ArrowRight,
  Check,
  X,
  ArrowLeftRight,
  Clock,
  ExternalLink,
} from 'lucide-react';
import type { CareerState, InboxCategory, InboxMessage } from '../../game/types.ts';
import { formatCurrency, getFixtureDateLabel } from '../../game/careerEngine.ts';
import { SPONSOR_SLOT_META } from '../../game/inboxAndCommercial.ts';

interface InboxViewProps {
  career: CareerState;
  onMarkRead: (messageId: string) => void;
  onMarkAllRead: () => void;
  onRespondBid: (bidId: string, action: 'accept' | 'reject' | 'counter', counterFee?: number) => void;
  onRespondSponsor: (dealId: string, accept: boolean) => void;
  onOpenPlayer: (playerId: string) => void;
  onOpenClub: (clubId: string) => void;
  onNavigateFinances: () => void;
}

const FILTER_TABS: Array<{ id: 'all' | InboxCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'bid', label: 'Bids' },
  { id: 'commercial', label: 'Commercial' },
  { id: 'competition', label: 'Competition' },
  { id: 'squad', label: 'Squad' },
  { id: 'match', label: 'Match' },
];

function getCategoryMeta(cat: InboxCategory): { label: string; icon: React.ComponentType<{ className?: string }>; color: string } {
  switch (cat) {
    case 'bid':
      return { label: 'Transfer Bid', icon: ArrowLeftRight, color: 'text-amber-300 border-amber-500/35 bg-amber-500/10' };
    case 'commercial':
      return { label: 'Commercial', icon: Briefcase, color: 'text-[#3FB950] border-[#238636]/45 bg-[#238636]/12' };
    case 'competition':
      return { label: 'Competition', icon: Trophy, color: 'text-sky-300 border-sky-500/35 bg-sky-500/10' };
    case 'squad':
      return { label: 'Squad', icon: Users, color: 'text-rose-300 border-rose-500/35 bg-rose-500/10' };
    case 'match':
    default:
      return { label: 'Match', icon: ShieldAlert, color: 'text-[#9BA8B4] border-[#2A343D] bg-[#151B20]' };
  }
}

export const InboxView: React.FC<InboxViewProps> = ({
  career,
  onMarkRead,
  onMarkAllRead,
  onRespondBid,
  onRespondSponsor,
  onOpenPlayer,
  onOpenClub,
  onNavigateFinances,
}) => {
  const messages = career.inbox ?? [];
  const [filter, setFilter] = useState<'all' | InboxCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(() => messages[0]?.id ?? null);
  const [counterDraft, setCounterDraft] = useState<number>(0);

  const filtered = useMemo(() => {
    if (filter === 'all') return messages;
    return messages.filter((m) => m.category === filter);
  }, [messages, filter]);

  const selected: InboxMessage | null = useMemo(() => {
    const found = filtered.find((m) => m.id === selectedId);
    return found ?? filtered[0] ?? null;
  }, [filtered, selectedId]);

  const unreadCount = useMemo(() => messages.filter((m) => !m.read).length, [messages]);
  const pendingActionCount = useMemo(
    () => messages.filter((m) => m.requiresAction && !m.actionTakenLabel).length,
    [messages]
  );

  const linkedBid = useMemo(
    () => (selected?.linkedBidId ? (career.transferBids ?? []).find((b) => b.id === selected.linkedBidId) ?? null : null),
    [career.transferBids, selected]
  );

  const linkedSponsor = useMemo(
    () =>
      selected?.linkedSponsorId
        ? (career.sponsorDeals ?? []).find((d) => d.id === selected.linkedSponsorId) ?? null
        : null,
    [career.sponsorDeals, selected]
  );

  useEffect(() => {
    if (linkedBid) {
      const suggested = Math.round((Math.max(linkedBid.offerFee * 1.15, linkedBid.playerValueAtBid * 1.05)) / 50_000) * 50_000;
      setCounterDraft(suggested);
    }
  }, [linkedBid?.id, linkedBid?.offerFee]);

  const handleSelect = (msg: InboxMessage) => {
    setSelectedId(msg.id);
    if (!msg.read) onMarkRead(msg.id);
  };

  const userClub = career.clubs[career.userClubId];

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#11161A] text-[#E6EDF3] overflow-hidden">
      {/* Top Bar */}
      <div className="shrink-0 px-4 py-2.5 bg-[#151B20] border-b border-[#2A343D] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-[2px] bg-[#202F2A] border border-[#238636]/50 flex items-center justify-center shrink-0">
            <Mail className="w-3.5 h-3.5 text-[#3FB950]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[13px] font-bold uppercase tracking-wider text-white">Inbox</h2>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold tabular-nums bg-[#238636] text-white rounded-[2px]">
                  {unreadCount} unread
                </span>
              )}
              {pendingActionCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold tabular-nums bg-amber-500/20 text-amber-300 border border-amber-500/35 rounded-[2px]">
                  {pendingActionCount} action{pendingActionCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#8B98A5]">
              Transfer offers, sponsorship deals, competition payouts &amp; squad alerts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onNavigateFinances}
            className="px-2.5 py-1.5 text-[11px] font-semibold text-[#C9D3DC] bg-[#181F25] hover:bg-[#222B33] border border-[#2A343D] rounded-[2px] flex items-center gap-1.5 transition cursor-pointer"
          >
            <Briefcase className="w-3 h-3 text-[#3FB950]" />
            Commercial &amp; Finances
          </button>
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={onMarkAllRead}
            className="px-2.5 py-1.5 text-[11px] font-semibold text-[#C9D3DC] bg-[#181F25] hover:bg-[#222B33] disabled:opacity-40 disabled:cursor-not-allowed border border-[#2A343D] rounded-[2px] flex items-center gap-1.5 transition cursor-pointer"
          >
            <CheckCheck className="w-3 h-3" />
            Mark all read
          </button>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="shrink-0 px-4 bg-[#151B20] border-b border-[#2A343D] flex items-center gap-1 overflow-x-auto">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          const count =
            tab.id === 'all'
              ? messages.filter((m) => !m.read).length
              : messages.filter((m) => m.category === tab.id && !m.read).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-2 text-[11px] font-semibold border-b-2 whitespace-nowrap transition flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'border-[#3FB950] text-white'
                  : 'border-transparent text-[#8B98A5] hover:text-[#E6EDF3]'
              }`}
            >
              {tab.label}
              {count > 0 && (
                <span className="px-1 py-0 text-[9px] font-bold tabular-nums bg-[#202F2A] text-[#3FB950] border border-[#238636]/40 rounded-[2px]">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Master-Detail Split */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left List */}
        <div className="w-[340px] max-w-[44%] shrink-0 border-r border-[#2A343D] bg-[#141A1F] flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto divide-y divide-[#222B33]">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#7D8A97]">
                No messages in this category.
              </div>
            ) : (
              filtered.map((msg) => {
                const isSelected = selected?.id === msg.id;
                const meta = getCategoryMeta(msg.category);
                const dateLabel = getFixtureDateLabel(msg.season, msg.week).short;
                const needsResp = Boolean(msg.requiresAction && !msg.actionTakenLabel);
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => handleSelect(msg)}
                    className={`w-full text-left px-3 py-2.5 transition cursor-pointer flex gap-2.5 ${
                      isSelected
                        ? 'bg-[#1D2824] border-l-2 border-l-[#3FB950]'
                        : 'bg-transparent hover:bg-[#181F25] border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="pt-1.5 shrink-0 w-2 flex flex-col items-center gap-1">
                      {!msg.read ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#3FB950]" />
                      ) : needsResp ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-transparent" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className={`text-[10px] font-bold uppercase tracking-wide truncate ${msg.read ? 'text-[#8B98A5]' : 'text-[#C9D3DC]'}`}>
                          {msg.senderName}
                        </span>
                        <span className="text-[10px] text-[#6D7B88] tabular-nums shrink-0">
                          S{msg.season} W{msg.week} · {dateLabel}
                        </span>
                      </div>
                      <div className={`text-[12px] leading-snug truncate ${msg.read ? 'text-[#C1CCD6] font-medium' : 'text-white font-semibold'}`}>
                        {msg.subject}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className={`px-1.5 py-0.25 text-[9px] font-semibold uppercase tracking-wide border rounded-[2px] ${meta.color}`}>
                          {meta.label}
                        </span>
                        {needsResp && (
                          <span className="px-1.5 py-0.25 text-[9px] font-semibold uppercase tracking-wide bg-amber-500/15 text-amber-300 border border-amber-500/35 rounded-[2px]">
                            Needs Reply
                          </span>
                        )}
                        {msg.actionTakenLabel && (
                          <span className="px-1.5 py-0.25 text-[9px] font-semibold text-[#8B98A5] bg-[#181F25] border border-[#2A343D] rounded-[2px] truncate">
                            {msg.actionTakenLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Reading Pane */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[#11161A] p-5">
          {!selected ? (
            <div className="h-full flex items-center justify-center text-[12px] text-[#7D8A97]">
              Select a message to read it.
            </div>
          ) : (
            <div className="max-w-3xl space-y-4">
              {/* Header */}
              <div className="bg-[#181F25] border border-[#2A343D] rounded-[2px] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      {(() => {
                        const meta = getCategoryMeta(selected.category);
                        const Icon = meta.icon;
                        return (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border rounded-[2px] ${meta.color}`}>
                            <Icon className="w-3 h-3" />
                            {meta.label}
                          </span>
                        );
                      })()}
                      <span className="text-[11px] text-[#7D8A97] tabular-nums">
                        Season {selected.season} · Week {selected.week} · {getFixtureDateLabel(selected.season, selected.week).full}
                      </span>
                    </div>
                    <h3 className="text-[16px] font-bold text-white leading-snug">
                      {selected.subject}
                    </h3>
                  </div>

                  {selected.actionTakenLabel && (
                    <span className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide bg-[#202F2A] text-[#3FB950] border border-[#238636]/45 rounded-[2px]">
                      {selected.actionTakenLabel}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#263038] text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="text-[#7D8A97]">From:</span>
                    <span className="font-semibold text-[#E6EDF3]">{selected.senderName}</span>
                    <span className="text-[#6D7B88]">({selected.senderRole})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {selected.linkedPlayerId && userClub?.players.some((p) => p.id === selected.linkedPlayerId) && (
                      <button
                        type="button"
                        onClick={() => onOpenPlayer(selected.linkedPlayerId!)}
                        className="px-2 py-1 text-[10px] font-semibold text-[#C9D3DC] bg-[#151B20] hover:bg-[#222B33] border border-[#2A343D] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        Player Profile <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    )}
                    {selected.linkedClubId && career.clubs[selected.linkedClubId] && (
                      <button
                        type="button"
                        onClick={() => onOpenClub(selected.linkedClubId!)}
                        className="px-2 py-1 text-[10px] font-semibold text-[#C9D3DC] bg-[#151B20] hover:bg-[#222B33] border border-[#2A343D] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        View Club <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Body */}
              <div className="bg-[#181F25] border border-[#2A343D] rounded-[2px] p-4">
                <div className="text-[13px] leading-relaxed text-[#D5DEE6] whitespace-pre-line">
                  {selected.body}
                </div>
              </div>

              {/* Interactive AI Transfer Bid Action Card */}
              {linkedBid && (
                <div className="bg-[#181F25] border border-amber-500/35 rounded-[2px] overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#1E2429] border-b border-[#2A343D] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ArrowLeftRight className="w-4 h-4 text-amber-300" />
                      <span className="text-[12px] font-bold uppercase tracking-wider text-white">
                        Transfer Offer — {linkedBid.buyerClubName}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {linkedBid.status === 'pending'
                        ? `Expires Week ${linkedBid.expiresWeek} · ${linkedBid.roundsLeft} counter${linkedBid.roundsLeft !== 1 ? 's' : ''} left`
                        : linkedBid.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-2.5">
                        <div className="text-[10px] uppercase text-[#7D8A97] font-semibold">Player</div>
                        <div className="text-[12px] font-bold text-white mt-0.5 truncate">{linkedBid.playerName}</div>
                        <div className="text-[10px] text-[#9BA8B4] tabular-nums">
                          {linkedBid.playerPosition} · OVR {linkedBid.playerOverall}
                        </div>
                      </div>
                      <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-2.5">
                        <div className="text-[10px] uppercase text-[#7D8A97] font-semibold">Current Offer</div>
                        <div className="text-[14px] font-bold text-[#3FB950] tabular-nums mt-0.5">
                          {formatCurrency(linkedBid.offerFee)}
                        </div>
                      </div>
                      <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-2.5">
                        <div className="text-[10px] uppercase text-[#7D8A97] font-semibold">Market Value</div>
                        <div className="text-[14px] font-bold text-[#E6EDF3] tabular-nums mt-0.5">
                          {formatCurrency(linkedBid.playerValueAtBid)}
                        </div>
                      </div>
                      <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-2.5">
                        <div className="text-[10px] uppercase text-[#7D8A97] font-semibold">Budget Share (85%)</div>
                        <div className="text-[14px] font-bold text-sky-300 tabular-nums mt-0.5">
                          {formatCurrency(Math.round(linkedBid.offerFee * 0.85))}
                        </div>
                      </div>
                    </div>

                    {linkedBid.status === 'pending' && (
                      <>
                        {/* Counter slider */}
                        <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-3">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-[11px] font-semibold text-[#C9D3DC]">
                              Counter-offer asking price
                            </span>
                            <span className="text-[13px] font-bold text-amber-300 tabular-nums">
                              {formatCurrency(counterDraft)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={linkedBid.offerFee}
                            max={Math.round((linkedBid.playerValueAtBid * 1.8) / 50_000) * 50_000}
                            step={50_000}
                            value={Math.min(
                              Math.round((linkedBid.playerValueAtBid * 1.8) / 50_000) * 50_000,
                              Math.max(linkedBid.offerFee, counterDraft)
                            )}
                            onChange={(e) => setCounterDraft(Number(e.target.value))}
                            className="w-full accent-[#3FB950] cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] text-[#7D8A97] tabular-nums mt-1">
                            <span>{formatCurrency(linkedBid.offerFee)} (current)</span>
                            <span>{formatCurrency(Math.round((linkedBid.playerValueAtBid * 1.8) / 50_000) * 50_000)}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onRespondBid(linkedBid.id, 'accept')}
                            className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide bg-[#238636] hover:bg-[#2EA043] text-white rounded-[2px] inline-flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Accept {formatCurrency(linkedBid.offerFee)}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondBid(linkedBid.id, 'counter', counterDraft)}
                            className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/45 rounded-[2px] inline-flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            Counter {formatCurrency(counterDraft)}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondBid(linkedBid.id, 'reject')}
                            className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide bg-[#151B20] hover:bg-rose-500/15 text-rose-300 border border-rose-500/35 rounded-[2px] inline-flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject Bid
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Interactive Commercial Sponsor Offer Card */}
              {linkedSponsor && (
                <div className="bg-[#181F25] border border-[#238636]/45 rounded-[2px] overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#1B2421] border-b border-[#2A343D] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Handshake className="w-4 h-4 text-[#3FB950]" />
                      <span className="text-[12px] font-bold uppercase tracking-wider text-white">
                        {SPONSOR_SLOT_META[linkedSponsor.slot].label} Deal — {linkedSponsor.sponsorName}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-[#3FB950]">
                      {linkedSponsor.status}
                    </span>
                  </div>

                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-2.5">
                        <div className="text-[10px] uppercase text-[#7D8A97] font-semibold">Upfront Bonus</div>
                        <div className="text-[14px] font-bold text-[#3FB950] tabular-nums mt-0.5">
                          {formatCurrency(linkedSponsor.upfrontBonus)}
                        </div>
                      </div>
                      <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-2.5">
                        <div className="text-[10px] uppercase text-[#7D8A97] font-semibold">Weekly Fee</div>
                        <div className="text-[14px] font-bold text-[#E6EDF3] tabular-nums mt-0.5">
                          {formatCurrency(linkedSponsor.weeklyFee)}/wk
                        </div>
                      </div>
                      <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-2.5">
                        <div className="text-[10px] uppercase text-[#7D8A97] font-semibold">Win Bonus</div>
                        <div className="text-[14px] font-bold text-sky-300 tabular-nums mt-0.5">
                          {formatCurrency(linkedSponsor.winBonusPerMatch)}
                        </div>
                      </div>
                      <div className="bg-[#13181D] border border-[#263038] rounded-[2px] p-2.5">
                        <div className="text-[10px] uppercase text-[#7D8A97] font-semibold">Duration</div>
                        <div className="text-[14px] font-bold text-[#E6EDF3] tabular-nums mt-0.5">
                          {linkedSponsor.durationSeasons} season{linkedSponsor.durationSeasons > 1 ? 's' : ''}
                        </div>
                      </div>
                    </div>

                    {linkedSponsor.status === 'offered' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onRespondSponsor(linkedSponsor.id, true)}
                          className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide bg-[#238636] hover:bg-[#2EA043] text-white rounded-[2px] inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept Deal (+{formatCurrency(linkedSponsor.upfrontBonus)})
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondSponsor(linkedSponsor.id, false)}
                          className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide bg-[#151B20] hover:bg-rose-500/15 text-rose-300 border border-rose-500/35 rounded-[2px] inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Decline Offer
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

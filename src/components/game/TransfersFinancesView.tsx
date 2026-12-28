import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { getEffectiveSlots } from '../../engine/roles.ts';
import type { PositionGroup } from '../../engine/types.ts';
import { formatCurrency, getPlayerPositionLabel, getWeeklyWageBill } from '../../game/careerEngine.ts';
import type { CareerState } from '../../game/types.ts';
import { PlayerFace } from './PlayerFace.tsx';

type TransferTab = 'market' | 'sell';
type PosFilter = 'ALL' | PositionGroup;
type ScoutFilter = 'ALL' | 'FREE' | 'WONDERKIDS' | 'BARGAINS';
type SortKey = 'ovr' | 'price' | 'age' | 'pot';

interface TransfersFinancesViewProps {
  career: CareerState;
  onBuyPlayer: (listingId: string) => { error?: string };
  onSellPlayer: (playerId: string) => { error?: string };
  onOpenPlayer: (playerId: string) => void;
  onOpenClub: (clubId: string) => void;
}

export function TransfersFinancesView({
  career,
  onBuyPlayer,
  onSellPlayer,
  onOpenPlayer,
  onOpenClub,
}: TransfersFinancesViewProps) {
  const [subTab, setSubTab] = useState<TransferTab>('market');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [scoutFilter, setScoutFilter] = useState<ScoutFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('ovr');
  const [query, setQuery] = useState<string>('');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const club = career.clubs[career.userClubId];
  const wageBill = getWeeklyWageBill(club);

  const filteredListings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return career.transferMarket
      .filter((l) => (posFilter === 'ALL' ? true : l.player.positionGroup === posFilter))
      .filter((l) => {
        if (scoutFilter === 'FREE') return l.sellerClubId === null;
        if (scoutFilter === 'WONDERKIDS') return l.player.age <= 21 && l.player.potential >= 70;
        if (scoutFilter === 'BARGAINS') return l.askingPrice <= 4000000 || l.sellerClubId === null;
        return true;
      })
      .filter((l) =>
        !q
          ? true
          : l.player.name.toLowerCase().includes(q) ||
            l.sellerClubName.toLowerCase().includes(q) ||
            l.player.nationality.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === 'price') return a.askingPrice - b.askingPrice;
        if (sortBy === 'age') return a.player.age - b.player.age;
        if (sortBy === 'pot') return b.player.potential - a.player.potential;
        return b.player.overall - a.player.overall;
      });
  }, [career.transferMarket, posFilter, scoutFilter, sortBy, query]);

  const sortedSquad = useMemo(
    () => [...club.players].sort((a, b) => b.value - a.value),
    [club.players]
  );

  const handleBuy = (listingId: string, name: string, price: number) => {
    const res = onBuyPlayer(listingId);
    if (res.error) setFeedback({ text: res.error, isError: true });
    else setFeedback({ text: `Signed ${name} for ${formatCurrency(price)}.`, isError: false });
  };

  const handleSell = (playerId: string, name: string) => {
    const res = onSellPlayer(playerId);
    if (res.error) setFeedback({ text: res.error, isError: true });
    else setFeedback({ text: `Completed sale of ${name}.`, isError: false });
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Sub-Tabs & Budget Summary */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A343D]">
        <div className="flex items-center gap-1 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
          {(
            [
              { id: 'market', label: 'Scouting & Market' },
              { id: 'sell', label: 'Sell Players' },
            ] as Array<{ id: TransferTab; label: string }>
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

        <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
          <div>
            <span className="text-[#94A3B0] font-sans mr-1.5">Budget</span>
            <span className="text-[#3FB950] font-semibold">{formatCurrency(club.transferBudget)}</span>
          </div>
          <div>
            <span className="text-[#94A3B0] font-sans mr-1.5">Wages/wk</span>
            <span className={wageBill > club.wageBudgetPerWeek ? 'text-[#F87171]' : 'text-[#C9D3DC]'}>
              {formatCurrency(wageBill)} / {formatCurrency(club.wageBudgetPerWeek)}
            </span>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`shrink-0 flex items-center justify-between gap-4 px-3.5 py-2 bg-[#181F25] border rounded-[2px] text-xs ${
            feedback.isError ? 'border-[#EF4444]/60 text-[#FCA5A5]' : 'border-[#2EA043]/60 text-[#6EE7B7]'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-[#94A3B0] hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {subTab === 'market' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6A7985] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search player or club..."
                  className="bg-[#181F25] border border-[#2A343D] rounded-[2px] pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-[#6A7985] focus:outline-none focus:border-[#2EA043] w-48"
                />
              </div>
              <div className="flex items-center gap-0.5 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
                {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as PosFilter[]).map((pos) => (
                  <button
                    key={pos}
                    onClick={() => setPosFilter(pos)}
                    className={`px-2 py-1 text-xs rounded transition-colors ${
                      posFilter === pos ? 'bg-[#202830] text-white font-medium' : 'text-[#94A3B0] hover:text-white'
                    }`}
                  >
                    {pos === 'ALL' ? 'All' : pos}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-0.5 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
                {(
                  [
                    { id: 'ALL', label: 'Any' },
                    { id: 'FREE', label: 'Free Agents' },
                    { id: 'WONDERKIDS', label: 'U21 Prospects' },
                    { id: 'BARGAINS', label: 'Value' },
                  ] as Array<{ id: ScoutFilter; label: string }>
                ).map((sf) => (
                  <button
                    key={sf.id}
                    onClick={() => setScoutFilter(sf.id)}
                    className={`px-2 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                      scoutFilter === sf.id ? 'bg-[#2EA043]/20 text-[#3FB950] font-medium' : 'text-[#94A3B0] hover:text-white'
                    }`}
                  >
                    {sf.label}
                  </button>
                ))}
              </div>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="bg-[#181F25] border border-[#2A343D] text-xs text-[#E6ECF1] px-2.5 py-1.5 rounded-[2px] focus:outline-none focus:border-[#2EA043]"
            >
              <option value="ovr">Sort: Overall</option>
              <option value="pot">Sort: Potential</option>
              <option value="price">Sort: Lowest Fee</option>
              <option value="age">Sort: Youngest</option>
            </select>
          </div>

          <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#181F25] z-10">
                  <tr className="text-[#94A3B0] border-b border-[#2A343D] font-mono">
                    <th className="py-2 pl-4 pr-2 text-left font-sans font-medium">Player</th>
                    <th className="py-2 px-2 text-left font-sans font-medium">Club</th>
                    <th className="py-2 px-2 text-left font-medium">Pos</th>
                    <th className="py-2 px-2 text-right font-medium">Age</th>
                    <th className="py-2 px-2 text-right font-medium">OVR → POT</th>
                    <th className="py-2 px-2 text-right font-medium">Wage/wk</th>
                    <th className="py-2 px-2 text-right font-medium">Fee</th>
                    <th className="py-2 pl-2 pr-4 text-right font-sans font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A343D]/70 tabular-nums">
                  {filteredListings.map((l) => {
                    const canAfford = club.transferBudget >= l.askingPrice;
                    const sellerClub = l.sellerClubId ? career.clubs[l.sellerClubId] : null;
                    return (
                      <tr key={l.id} className="hover:bg-[#202830]/60">
                        <td className="py-1.5 pl-4 pr-2 font-sans">
                          <div className="flex items-center gap-2.5">
                            <PlayerFace
                              id={l.player.id}
                              name={l.player.name}
                              nationality={l.player.nationality}
                              age={l.player.age}
                              positionGroup={l.player.positionGroup}
                              primaryColor={sellerClub?.primaryColor ?? '#2A343D'}
                              secondaryColor={sellerClub?.secondaryColor ?? '#E6ECF1'}
                              gkColor={sellerClub?.gkColor}
                              size={26}
                            />
                            <div className="min-w-0">
                              <button
                                onClick={() => onOpenPlayer(l.player.id)}
                                className="font-medium text-white hover:text-[#3FB950] hover:underline transition-colors text-left block leading-tight"
                              >
                                {l.player.name}
                              </button>
                              <div className="text-[10px] text-[#6A7985] leading-tight">
                                {l.player.nationality} · {l.player.defaultRole}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-[#C9D3DC] font-sans">
                          {l.sellerClubId ? (
                            <button
                              onClick={() => onOpenClub(l.sellerClubId!)}
                              className="hover:text-[#3FB950] hover:underline transition-colors text-left"
                            >
                              {l.sellerClubName}
                            </button>
                          ) : (
                            <span>{l.sellerClubName}</span>
                          )}
                        </td>
                        <td className="py-2 px-2 font-mono text-[#C9D3DC]">
                          {getPlayerPositionLabel(l.player, sellerClub ? getEffectiveSlots(sellerClub.tactic) : undefined)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[#C9D3DC]">{l.player.age}</td>
                        <td className="py-2 px-2 text-right font-mono">
                          <span className="font-semibold text-white">{l.player.overall}</span>
                          <span className="text-[#6A7985] mx-1">→</span>
                          <span className={l.player.potential >= 75 ? 'text-[#3FB950]' : 'text-[#94A3B0]'}>
                            {l.player.potential}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[#94A3B0]">{formatCurrency(l.player.wagePerWeek)}</td>
                        <td className="py-2 px-2 text-right font-mono font-semibold text-white">{formatCurrency(l.askingPrice)}</td>
                        <td className="py-2 pl-2 pr-4 text-right">
                          <button
                            onClick={() => handleBuy(l.id, l.player.name, l.askingPrice)}
                            disabled={!canAfford}
                            className={`px-3 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                              canAfford
                                ? 'bg-[#238636] text-white border-[#2EA043] hover:bg-[#3FB950]'
                                : 'bg-[#11161A] border-[#2A343D] text-[#6A7985] cursor-not-allowed'
                            }`}
                          >
                            {l.sellerClubId ? 'Sign' : 'Free Sign'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredListings.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-[#94A3B0]">
                        No transfer targets match your scouting filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'sell' && (
        <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
          <div className="shrink-0 px-4 py-2.5 border-b border-[#2A343D] flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Your Squad</h2>
            <span className="text-[11px] text-[#94A3B0]">85% of sale fee goes straight to your transfer budget</span>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-[#181F25] z-10">
                <tr className="text-[#94A3B0] border-b border-[#2A343D] font-mono">
                  <th className="py-2 pl-4 pr-2 text-left font-sans font-medium">Player</th>
                  <th className="py-2 px-2 text-left font-medium">Pos</th>
                  <th className="py-2 px-2 text-right font-medium">Age</th>
                  <th className="py-2 px-2 text-right font-medium">OVR</th>
                  <th className="py-2 px-2 text-right font-medium">Wage/wk</th>
                  <th className="py-2 px-2 text-right font-medium">Est. Sale</th>
                  <th className="py-2 pl-2 pr-4 text-right font-sans font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A343D]/70 tabular-nums">
                {sortedSquad.map((p) => {
                  const saleFee = Math.round((p.value * 0.92) / 50000) * 50000;
                  return (
                    <tr key={p.id} className="hover:bg-[#202830]/60">
                      <td className="py-1.5 pl-4 pr-2 font-sans">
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
                      <td className="py-2 px-2 font-mono text-[#C9D3DC]">
                        {getPlayerPositionLabel(p, getEffectiveSlots(club.tactic))}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-[#C9D3DC]">{p.age}</td>
                      <td className="py-2 px-2 text-right font-mono font-semibold text-white">{p.overall}</td>
                      <td className="py-2 px-2 text-right font-mono text-[#94A3B0]">{formatCurrency(p.wagePerWeek)}</td>
                      <td className="py-2 px-2 text-right font-mono font-semibold text-white">{formatCurrency(saleFee)}</td>
                      <td className="py-2 pl-2 pr-4 text-right">
                        <button
                          onClick={() => handleSell(p.id, p.name)}
                          className="px-3 py-1 text-xs font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#EF4444] hover:text-[#FCA5A5] transition-colors"
                        >
                          Sell
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowUp, ArrowUpDown, UserPlus } from 'lucide-react';
import { getEffectiveSlots } from '../../engine/roles.ts';
import { formatCurrency, getPlayerPositionLabel, MAX_SQUAD_SIZE } from '../../game/careerEngine.ts';
import { SQUAD_ROLE_META } from '../../game/staffAndContracts.ts';
import type { CareerState, ContractNegotiationResult, ContractOffer, ManagedPlayer } from '../../game/types.ts';
import { ContractTalksModal } from './ContractTalksModal.tsx';
import { PlayerFace } from './PlayerFace.tsx';

type PositionFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';
type SortKey =
  | 'number'
  | 'name'
  | 'pos'
  | 'age'
  | 'overall'
  | 'potential'
  | 'fitness'
  | 'morale'
  | 'seasonGoals'
  | 'value'
  | 'wagePerWeek'
  | 'contractWeeks';

interface SquadHubViewProps {
  career: CareerState;
  onSwapPlayers: (starterId: string, benchId: string) => void;
  onNegotiateContract: (
    playerId: string,
    offer: ContractOffer,
    round: number
  ) => ContractNegotiationResult;
  onPromoteYouth: () => { error?: string };
  onLoanPlayer: (playerId: string) => { error?: string; clubName?: string };
  onRecallLoan: (playerId: string) => { error?: string };
  onOpenPlayer: (playerId: string) => void;
}

const POS_ORDER: Record<ManagedPlayer['positionGroup'], number> = {
  GK: 0,
  DEF: 1,
  MID: 2,
  FWD: 3,
};

const SORT_OPTIONS: Array<{ key: SortKey; label: string; defaultDir: 'asc' | 'desc' }> = [
  { key: 'overall', label: 'OVR', defaultDir: 'desc' },
  { key: 'pos', label: 'Position', defaultDir: 'asc' },
  { key: 'age', label: 'Age', defaultDir: 'asc' },
  { key: 'potential', label: 'Potential', defaultDir: 'desc' },
  { key: 'fitness', label: 'Fitness', defaultDir: 'desc' },
  { key: 'morale', label: 'Morale', defaultDir: 'desc' },
  { key: 'seasonGoals', label: 'Goals', defaultDir: 'desc' },
  { key: 'value', label: 'Value', defaultDir: 'desc' },
  { key: 'wagePerWeek', label: 'Wage', defaultDir: 'desc' },
  { key: 'contractWeeks', label: 'Contract', defaultDir: 'asc' },
  { key: 'number', label: 'Number', defaultDir: 'asc' },
  { key: 'name', label: 'Name', defaultDir: 'asc' },
];

export function SquadHubView({
  career,
  onSwapPlayers,
  onNegotiateContract,
  onPromoteYouth,
  onLoanPlayer,
  onRecallLoan,
  onOpenPlayer,
}: SquadHubViewProps) {
  const [posFilter, setPosFilter] = useState<PositionFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('overall');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedStarterId, setSelectedStarterId] = useState<string | null>(null);
  const [contractPlayerId, setContractPlayerId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const club = career.clubs[career.userClubId];
  const slots = getEffectiveSlots(club.tactic);

  const handleSortClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      const meta = SORT_OPTIONS.find((o) => o.key === key);
      setSortKey(key);
      setSortDir(meta?.defaultDir ?? 'desc');
    }
  };

  const handleSortDropdown = (key: SortKey) => {
    const meta = SORT_OPTIONS.find((o) => o.key === key);
    setSortKey(key);
    setSortDir(meta?.defaultDir ?? 'desc');
  };

  const sortedPlayers = useMemo(() => {
    const list = club.players.filter((p) => posFilter === 'ALL' || p.positionGroup === posFilter);
    const mult = sortDir === 'asc' ? 1 : -1;

    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'number':
          cmp = a.number - b.number;
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'pos':
          cmp = POS_ORDER[a.positionGroup] - POS_ORDER[b.positionGroup] || b.overall - a.overall;
          break;
        case 'age':
          cmp = a.age - b.age;
          break;
        case 'overall':
          cmp = a.overall - b.overall;
          break;
        case 'potential':
          cmp = a.potential - b.potential;
          break;
        case 'fitness':
          cmp = a.fitness - b.fitness;
          break;
        case 'morale':
          cmp = a.morale - b.morale;
          break;
        case 'seasonGoals':
          cmp = a.seasonGoals - b.seasonGoals;
          break;
        case 'value':
          cmp = a.value - b.value;
          break;
        case 'wagePerWeek':
          cmp = a.wagePerWeek - b.wagePerWeek;
          break;
        case 'contractWeeks':
          cmp = a.contractWeeks - b.contractWeeks;
          break;
      }
      if (cmp !== 0) return cmp * mult;
      return b.overall - a.overall;
    });
  }, [club.players, posFilter, sortKey, sortDir]);

  const handleBenchClick = (benchPlayer: ManagedPlayer) => {
    if (!selectedStarterId) {
      setFeedback('Click Swap on an XI player first, then pick a SUB to bring in.');
      return;
    }
    onSwapPlayers(selectedStarterId, benchPlayer.id);
    setSelectedStarterId(null);
    setFeedback(`${benchPlayer.name} moved into the Starting XI.`);
  };

  const contractPlayer = contractPlayerId
    ? club.players.find((p) => p.id === contractPlayerId) ?? null
    : null;

  const handleYouth = () => {
    const res = onPromoteYouth();
    setFeedback(res.error ?? 'Promoted a new youth academy prospect to the squad.');
  };

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-2.5 h-2.5 opacity-35 inline ml-0.5" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-2.5 h-2.5 text-[#2EA043] inline ml-0.5" />
    ) : (
      <ArrowDown className="w-2.5 h-2.5 text-[#2EA043] inline ml-0.5" />
    );
  };

  const avgOvr = Math.round(
    club.players.reduce((s, p) => s + p.overall, 0) / Math.max(1, club.players.length)
  );
  const avgAge = (
    club.players.reduce((s, p) => s + p.age, 0) / Math.max(1, club.players.length)
  ).toFixed(1);

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Workspace Header */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#2A343D]">
        <h1 className="font-display text-2xl font-bold tracking-tight text-white leading-none">
          Squad · <span className="text-[#94A3B0] font-medium text-lg">{club.name}</span>
        </h1>

        <div className="flex items-center gap-3 text-xs">
          {feedback && (
            <button
              onClick={() => setFeedback(null)}
              className="text-[11px] text-[#3FB950] hover:text-white transition-colors truncate max-w-[280px]"
              title="Click to dismiss"
            >
              {feedback}
            </button>
          )}
          <span className="text-[#94A3B0] font-mono tabular-nums hidden md:inline">
            {club.players.length}/{MAX_SQUAD_SIZE} players · Avg OVR {avgOvr} · Avg Age {avgAge}
          </span>
          <button
            onClick={handleYouth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#2EA043] hover:text-white transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {career.youthCooldownWeeks > 0
              ? `Academy (${career.youthCooldownWeeks}w)`
              : 'Promote Youth'}
          </button>
        </div>
      </div>

      {/* Unified Sortable Squad Table (all players together irrespective of XI/bench) */}
      <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          {/* Toolbar: Position Filter + Sort Controls */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as PositionFilter[]).map((pos) => (
                <button
                  key={pos}
                  onClick={() => setPosFilter(pos)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                    posFilter === pos
                      ? 'bg-[#202830] text-white'
                      : 'text-[#94A3B0] hover:text-white'
                  }`}
                >
                  {pos === 'ALL' ? `All (${club.players.length})` : pos}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[11px] text-[#94A3B0]">Sort by</span>
              <select
                value={sortKey}
                onChange={(e) => handleSortDropdown(e.target.value as SortKey)}
                className="bg-[#181F25] border border-[#2A343D] rounded-[2px] px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#2EA043]"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#181F25] border border-[#2A343D] rounded-[2px] text-xs text-[#C9D3DC] hover:border-[#2EA043] hover:text-white transition-colors"
                title="Toggle sort direction"
              >
                {sortDir === 'asc' ? <ArrowUp className="w-3 h-3 text-[#2EA043]" /> : <ArrowDown className="w-3 h-3 text-[#2EA043]" />}
                {sortDir === 'asc' ? 'Asc' : 'Desc'}
              </button>
            </div>
          </div>

          {/* Single Unified Scrollable Squad Table */}
          <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-[11.5px] whitespace-nowrap">
                <thead className="sticky top-0 bg-[#181F25] z-10 shadow-[0_1px_0_0_#2A343D]">
                  <tr className="text-[#94A3B0] font-mono text-[10.5px] select-none">
                    <th className="py-2 pl-3 pr-1.5 text-left font-medium w-10">
                      <button onClick={() => handleSortClick('number')} className="hover:text-white transition-colors">
                        #{sortIndicator('number')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-left font-sans font-medium">
                      <button onClick={() => handleSortClick('name')} className="hover:text-white transition-colors">
                        Player{sortIndicator('name')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-left font-medium">
                      <button onClick={() => handleSortClick('pos')} className="hover:text-white transition-colors">
                        Pos{sortIndicator('pos')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('age')} className="hover:text-white transition-colors">
                        Age{sortIndicator('age')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('overall')} className="hover:text-white transition-colors">
                        OVR{sortIndicator('overall')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('potential')} className="hover:text-white transition-colors">
                        POT{sortIndicator('potential')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('fitness')} className="hover:text-white transition-colors">
                        Fit{sortIndicator('fitness')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('morale')} className="hover:text-white transition-colors">
                        Mor{sortIndicator('morale')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('seasonGoals')} className="hover:text-white transition-colors">
                        Gls{sortIndicator('seasonGoals')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('value')} className="hover:text-white transition-colors">
                        Value{sortIndicator('value')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('wagePerWeek')} className="hover:text-white transition-colors">
                        Wage{sortIndicator('wagePerWeek')}
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right font-medium">
                      <button onClick={() => handleSortClick('contractWeeks')} className="hover:text-white transition-colors">
                        Ctr{sortIndicator('contractWeeks')}
                      </button>
                    </th>
                    <th className="py-2 pl-2 pr-3 text-right font-sans font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A343D]/70 tabular-nums">
                  {sortedPlayers.map((p) => {
                    const isSelected = selectedStarterId === p.id;
                    const slotLabel = getPlayerPositionLabel(p, slots);
                    return (
                      <tr
                        key={p.id}
                        className={isSelected ? 'bg-[#2EA043]/15' : 'hover:bg-[#202830]/60'}
                      >
                        <td className="py-1.5 pl-3 pr-1.5 font-mono text-[#94A3B0]">{p.number}</td>
                        <td className="py-1 px-2 font-sans">
                          <div className="flex items-center gap-2">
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
                                className="font-medium text-[#E6ECF1] hover:text-[#3FB950] hover:underline transition-colors text-left block leading-tight"
                              >
                                {p.name}
                              </button>
                              <span className="text-[10px] text-[#6A7985] block leading-tight">
                                {p.nationality} · {p.defaultRole}
                                {p.promisedRole ? ` · ${SQUAD_ROLE_META[p.promisedRole].shortLabel}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[#C9D3DC]">{slotLabel}</td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#C9D3DC]">{p.age}</td>
                        <td className="py-1.5 px-2 text-right font-mono font-semibold text-white">
                          {p.overall}
                          {p.seasonGrowth > 0 && (
                            <span className="ml-0.5 text-[10px] text-[#3FB950]">+{p.seasonGrowth}</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#94A3B0]">{p.potential}</td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono ${
                            p.fitness < 72 ? 'text-[#FBBF24]' : 'text-[#3FB950]'
                          }`}
                        >
                          {p.fitness}%
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right font-mono ${
                            p.morale < 60
                              ? 'text-[#F87171]'
                              : p.morale < 75
                                ? 'text-[#FBBF24]'
                                : 'text-[#3FB950]'
                          }`}
                        >
                          {p.morale}%
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#C9D3DC]">
                          {p.seasonGoals}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#C9D3DC]">
                          {formatCurrency(p.value)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#94A3B0]">
                          {formatCurrency(p.wagePerWeek)}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono text-[#94A3B0]">
                          {p.loanOutClubName ? (
                            <span className="text-[#60A5FA]" title={`On loan at ${p.loanOutClubName}`}>
                              Loan {p.loanWeeks ?? 0}w
                            </span>
                          ) : (p.suspendedWeeks ?? 0) > 0 ? (
                            <span className="text-[#F59E0B]">Sus {p.suspendedWeeks}w</span>
                          ) : p.injuryWeeks > 0 ? (
                            <span className="text-[#F87171]">Inj {p.injuryWeeks}w</span>
                          ) : (
                            <span>
                              {p.contractWeeks}w
                              {(p.yellowCards ?? 0) > 0 && (
                                <span className="ml-1 text-[10px] text-[#FBBF24]" title={`${p.yellowCards} yellow cards`}>
                                  {p.yellowCards}Y
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 pl-2 pr-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {p.loanOutClubName ? (
                              <button
                                onClick={() => {
                                  const res = onRecallLoan(p.id);
                                  setFeedback(res.error ?? `${p.name} recalled from ${p.loanOutClubName}.`);
                                }}
                                className="px-2 py-0.5 text-[10.5px] rounded border bg-[#11161A] border-[#60A5FA]/60 text-[#60A5FA] hover:bg-[#60A5FA]/15 transition-colors"
                              >
                                Recall
                              </button>
                            ) : p.isStarter ? (
                              <button
                                onClick={() => setSelectedStarterId(isSelected ? null : p.id)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] rounded border transition-colors ${
                                  isSelected
                                    ? 'bg-[#238636] text-white border-[#2EA043] font-semibold'
                                    : 'bg-[#11161A] border-[#2A343D] text-[#C9D3DC] hover:border-[#2EA043] hover:text-white'
                                }`}
                              >
                                <ArrowLeftRight className="w-2.5 h-2.5" />
                                {isSelected ? 'Selected' : 'Swap'}
                              </button>
                            ) : (
                              <>
                                <button
                                  onClick={() => handleBenchClick(p)}
                                  className={`px-2 py-0.5 text-[10.5px] rounded border transition-colors ${
                                    selectedStarterId
                                      ? 'bg-[#2EA043]/20 border-[#2EA043] text-[#3FB950] hover:bg-[#2EA043] hover:text-[#FFFFFF]'
                                      : 'bg-[#11161A] border-[#2A343D] text-[#6A7985] hover:text-[#C9D3DC]'
                                  }`}
                                >
                                  Move XI
                                </button>
                                <button
                                  onClick={() => {
                                    const res = onLoanPlayer(p.id);
                                    setFeedback(res.error ?? `${p.name} loaned out to ${res.clubName}.`);
                                  }}
                                  className="px-1.5 py-0.5 text-[10.5px] rounded border bg-[#11161A] border-[#2A343D] text-[#94A3B0] hover:border-[#60A5FA] hover:text-[#60A5FA] transition-colors"
                                  title="Loan out player (saves 60% wages & boosts growth)"
                                >
                                  Loan
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => setContractPlayerId(p.id)}
                              className={`px-1.5 py-0.5 text-[10.5px] transition-colors ${
                                (p.contractRefusedWeeks ?? 0) > 0
                                  ? 'text-[#F87171] hover:text-white'
                                  : 'text-[#94A3B0] hover:text-white'
                              }`}
                              title="Open contract talks"
                            >
                              Contract
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

      {contractPlayer && (
        <ContractTalksModal
          club={club}
          player={contractPlayer}
          onClose={() => setContractPlayerId(null)}
          onSubmitOffer={(pid, offer, round) => {
            const res = onNegotiateContract(pid, offer, round);
            if (res.outcome === 'accepted' || res.outcome === 'rejected') {
              setFeedback(res.message);
            }
            return res;
          }}
        />
      )}
    </div>
  );
}

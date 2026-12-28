import { useMemo, useState } from 'react';
import { FileSignature, X } from 'lucide-react';
import { formatCurrency, getWeeklyWageBill } from '../../game/careerEngine.ts';
import {
  computeContractDemand,
  SQUAD_ROLE_META,
  SQUAD_ROLE_ORDER,
} from '../../game/staffAndContracts.ts';
import type {
  Club,
  ContractNegotiationResult,
  ContractOffer,
  ManagedPlayer,
  SquadRole,
} from '../../game/types.ts';
import { PlayerFace } from './PlayerFace.tsx';

interface ContractTalksModalProps {
  club: Club;
  player: ManagedPlayer;
  onClose: () => void;
  onSubmitOffer: (
    playerId: string,
    offer: ContractOffer,
    round: number
  ) => ContractNegotiationResult;
}

export function ContractTalksModal({
  club,
  player,
  onClose,
  onSubmitOffer,
}: ContractTalksModalProps) {
  const demand = useMemo(() => computeContractDemand(player, club), [player, club]);
  const currentWageBill = useMemo(() => getWeeklyWageBill(club), [club]);

  const [wage, setWage] = useState<number>(demand.desiredWage);
  const [bonus, setBonus] = useState<number>(demand.desiredBonus);
  const [years, setYears] = useState<1 | 2 | 3 | 4>(demand.desiredYears);
  const [role, setRole] = useState<SquadRole>(demand.desiredRole);
  const [round, setRound] = useState<number>(1);
  const [status, setStatus] = useState<'idle' | 'counter' | 'accepted' | 'rejected'>(
    demand.willingToSign ? 'idle' : 'rejected'
  );
  const [agentMessage, setAgentMessage] = useState<string>(
    demand.willingToSign
      ? `Initial demands: ${formatCurrency(demand.desiredWage)}/wk, ${formatCurrency(demand.desiredBonus)} bonus, ${demand.desiredYears}y deal as ${SQUAD_ROLE_META[demand.desiredRole].label}.`
      : demand.refusalReason ?? 'Player is not willing to negotiate right now.'
  );
  const [lastCounter, setLastCounter] = useState<ContractOffer | null>(null);

  const projectedBill = currentWageBill - player.wagePerWeek + wage;
  const overWageBudget = projectedBill > club.wageBudgetPerWeek;
  const canAffordBonus = club.cash >= bonus;
  const isClosed = status === 'accepted' || status === 'rejected';

  const handleOffer = () => {
    if (isClosed) return;
    const res = onSubmitOffer(
      player.id,
      { wagePerWeek: wage, signingBonus: bonus, years, role },
      round
    );
    setAgentMessage(res.message);
    if (res.outcome === 'accepted') {
      setStatus('accepted');
      setLastCounter(null);
    } else if (res.outcome === 'rejected') {
      setStatus('rejected');
      setLastCounter(null);
    } else if (res.outcome === 'counter') {
      setStatus('counter');
      setRound((r) => Math.min(3, r + 1));
      setLastCounter(res.counterOffer ?? null);
    }
  };

  const applyCounter = () => {
    if (!lastCounter) return;
    setWage(lastCounter.wagePerWeek);
    setBonus(lastCounter.signingBonus);
    setYears(lastCounter.years);
    setRole(lastCounter.role);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#181F25] border border-[#2A343D] rounded-[3px] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#151B20] border-b border-[#2A343D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileSignature className="w-4 h-4 text-[#2EA043]" />
            <h2 className="font-display text-lg font-bold text-white leading-none">
              Contract Negotiations
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#94A3B0] hover:text-white transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Player Identity */}
        <div className="px-4 py-3 border-b border-[#2A343D] flex items-center justify-between gap-4 bg-[#151B20]/40">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerFace
              id={player.id}
              name={player.name}
              nationality={player.nationality}
              age={player.age}
              positionGroup={player.positionGroup}
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              gkColor={club.gkColor}
              size={52}
              className="border border-[#2A343D]"
            />
            <div className="min-w-0">
              <div className="font-display text-xl font-bold text-white leading-tight truncate">
                {player.name}
              </div>
              <div className="text-[11px] text-[#94A3B0] font-mono">
                Age {player.age} · OVR {player.overall} · POT {player.potential} · Morale {player.morale}%
              </div>
              <div className="text-[11px] text-[#6A7985] font-mono">
                Current: {formatCurrency(player.wagePerWeek)}/wk · {player.contractWeeks}w left
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[10px] text-[#6A7985] uppercase tracking-wide">Patience</div>
            <div className="flex items-center justify-end gap-1 mt-1">
              {[1, 2, 3].map((pip) => {
                const used =
                  status === 'rejected'
                    ? true
                    : status === 'accepted'
                      ? false
                      : pip < round;
                return (
                  <span
                    key={pip}
                    className={`w-4 h-1.5 inline-block ${
                      status === 'rejected'
                        ? 'bg-[#EF4444]'
                        : status === 'accepted'
                          ? 'bg-[#2EA043]'
                          : used
                            ? 'bg-[#3B4854]'
                            : 'bg-[#D29922]'
                    }`}
                  />
                );
              })}
            </div>
            <div className="text-[10.5px] font-mono text-[#94A3B0] mt-1">
              {status === 'accepted'
                ? 'Signed'
                : status === 'rejected'
                  ? 'Walked out'
                  : `Round ${round} / 3`}
            </div>
          </div>
        </div>

        {/* Agent Response Strip */}
        <div
          className={`px-4 py-2.5 border-b border-[#2A343D] text-xs flex items-center justify-between gap-3 ${
            status === 'accepted'
              ? 'bg-[#2EA043]/15 text-[#6EE7B7]'
              : status === 'rejected'
                ? 'bg-[#EF4444]/12 text-[#FCA5A5]'
                : status === 'counter'
                  ? 'bg-[#D29922]/12 text-[#FBBF24]'
                  : 'bg-[#11161A]/60 text-[#C9D3DC]'
          }`}
        >
          <span>{agentMessage}</span>
          {lastCounter && status === 'counter' && (
            <button
              onClick={applyCounter}
              className="shrink-0 px-2.5 py-1 text-[11px] font-semibold bg-[#202830] border border-[#D29922]/60 text-[#E3B341] rounded-[2px] hover:bg-[#2A343D] transition-colors whitespace-nowrap"
            >
              Match Counter
            </button>
          )}
        </div>

        {/* Offer Terms */}
        <div className="p-4 space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Wage */}
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B0]">Weekly Wage</span>
                <span className="font-mono font-semibold text-white">{formatCurrency(wage)}/wk</span>
              </div>
              <input
                type="range"
                disabled={isClosed}
                min={Math.max(1000, Math.round((demand.desiredWage * 0.5) / 500) * 500)}
                max={Math.round((demand.desiredWage * 1.45) / 500) * 500}
                step={500}
                value={wage}
                onChange={(e) => setWage(Number(e.target.value))}
                className="w-full accent-[#2EA043]"
              />
              <div className="flex justify-between text-[10px] font-mono text-[#6A7985]">
                <span>Demand: {formatCurrency(demand.desiredWage)}</span>
                <span className={overWageBudget ? 'text-[#F87171]' : 'text-[#94A3B0]'}>
                  Bill: {formatCurrency(projectedBill)} / {formatCurrency(club.wageBudgetPerWeek)}
                </span>
              </div>
            </label>

            {/* Signing Bonus */}
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#94A3B0]">Signing-On Fee</span>
                <span className={`font-mono font-semibold ${canAffordBonus ? 'text-white' : 'text-[#F87171]'}`}>
                  {formatCurrency(bonus)}
                </span>
              </div>
              <input
                type="range"
                disabled={isClosed}
                min={0}
                max={Math.max(100_000, Math.round((demand.desiredBonus * 1.8) / 5000) * 5000)}
                step={5000}
                value={bonus}
                onChange={(e) => setBonus(Number(e.target.value))}
                className="w-full accent-[#2EA043]"
              />
              <div className="flex justify-between text-[10px] font-mono text-[#6A7985]">
                <span>Demand: {formatCurrency(demand.desiredBonus)}</span>
                <span>Cash: {formatCurrency(club.cash)}</span>
              </div>
            </label>
          </div>

          {/* Length & Squad Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <span className="text-[#94A3B0] block">Contract Length</span>
              <div className="grid grid-cols-4 gap-1">
                {([1, 2, 3, 4] as const).map((y) => (
                  <button
                    key={y}
                    disabled={isClosed}
                    onClick={() => setYears(y)}
                    className={`py-1.5 font-mono text-xs rounded-[2px] border transition-colors ${
                      years === y
                        ? 'bg-[#202830] border-[#2EA043] text-white font-semibold'
                        : 'bg-[#11161A] border-[#2A343D] text-[#94A3B0] hover:text-white'
                    }`}
                  >
                    {y}y
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-[#6A7985] font-mono">
                Prefers {demand.desiredYears}-year contract ({demand.desiredYears * 52}w)
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-[#94A3B0] block">Squad-Role Promise</span>
              <select
                disabled={isClosed}
                value={role}
                onChange={(e) => setRole(e.target.value as SquadRole)}
                className="w-full bg-[#11161A] border border-[#2A343D] rounded-[2px] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#2EA043]"
              >
                {SQUAD_ROLE_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {SQUAD_ROLE_META[r].label} ({SQUAD_ROLE_META[r].expectedStartsPct})
                  </option>
                ))}
              </select>
              <div className="text-[10px] text-[#6A7985]">
                {SQUAD_ROLE_META[role].desc}
              </div>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-[#151B20] border-t border-[#2A343D] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#94A3B0]">
            {overWageBudget ? 'Warning: offer exceeds weekly wage budget.' : 'Total package evaluated by player & agent.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:text-white transition-colors"
            >
              {isClosed ? 'Close' : 'Walk Away'}
            </button>
            {!isClosed && (
              <button
                onClick={handleOffer}
                disabled={!canAffordBonus}
                className={`px-4 py-1.5 text-xs font-semibold rounded-[2px] transition-colors ${
                  canAffordBonus
                    ? 'bg-[#238636] text-white hover:bg-[#3FB950]'
                    : 'bg-[#202830] text-[#6A7985] cursor-not-allowed'
                }`}
              >
                Submit Offer
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

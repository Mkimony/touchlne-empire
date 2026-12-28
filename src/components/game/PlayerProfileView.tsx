import { useState } from 'react';
import { ArrowLeft, FileSignature, ShoppingBag, UserPlus } from 'lucide-react';
import { getEffectiveSlots } from '../../engine/roles.ts';
import type { PlayerAttributes } from '../../engine/types.ts';
import { findPlayerLocation, formatCurrency, getPlayerPositionLabel } from '../../game/careerEngine.ts';
import type { CareerState, ContractNegotiationResult, ContractOffer } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';
import { ContractTalksModal } from './ContractTalksModal.tsx';
import { PlayerFace } from './PlayerFace.tsx';

interface PlayerProfileViewProps {
  career: CareerState;
  playerId: string;
  onBack: () => void;
  onOpenClub: (clubId: string) => void;
  onNegotiateContract: (
    playerId: string,
    offer: ContractOffer,
    round: number
  ) => ContractNegotiationResult;
  onBuyListing: (listingId: string) => { error?: string };
  onPromoteAcademy: (playerId: string) => { error?: string };
  onLoanPlayer: (playerId: string) => { error?: string; clubName?: string };
  onRecallLoan: (playerId: string) => { error?: string };
}

const TECHNICAL_ATTRS: Array<{ key: keyof PlayerAttributes; label: string }> = [
  { key: 'finishing', label: 'Finishing' },
  { key: 'passing', label: 'Passing' },
  { key: 'technique', label: 'Technique' },
  { key: 'dribbling', label: 'Dribbling' },
  { key: 'crossing', label: 'Crossing' },
  { key: 'longShots', label: 'Long Shots' },
  { key: 'heading', label: 'Heading' },
  { key: 'tackling', label: 'Tackling' },
  { key: 'freeKick', label: 'Free Kicks' },
  { key: 'penaltyTaking', label: 'Penalties' },
];

const MENTAL_ATTRS: Array<{ key: keyof PlayerAttributes; label: string }> = [
  { key: 'decisions', label: 'Decisions' },
  { key: 'composure', label: 'Composure' },
  { key: 'vision', label: 'Vision' },
  { key: 'anticipation', label: 'Anticipation' },
  { key: 'positioning', label: 'Positioning' },
  { key: 'offTheBall', label: 'Off the Ball' },
  { key: 'workRate', label: 'Work Rate' },
  { key: 'aggression', label: 'Aggression' },
];

const PHYSICAL_ATTRS: Array<{ key: keyof PlayerAttributes; label: string }> = [
  { key: 'pace', label: 'Pace' },
  { key: 'acceleration', label: 'Acceleration' },
  { key: 'agility', label: 'Agility' },
  { key: 'balance', label: 'Balance' },
  { key: 'stamina', label: 'Stamina' },
  { key: 'strength', label: 'Strength' },
];

const GK_ATTRS: Array<{ key: keyof PlayerAttributes; label: string }> = [
  { key: 'reflexes', label: 'Reflexes' },
  { key: 'handling', label: 'Handling' },
  { key: 'oneOnOnes', label: '1-on-1s' },
  { key: 'aerialReach', label: 'Aerial Reach' },
  { key: 'commandOfArea', label: 'Command' },
  { key: 'kicking', label: 'Kicking' },
];

function attrColor(val: number): string {
  if (val >= 80) return '#2EA043';
  if (val >= 68) return '#38BDF8';
  if (val >= 55) return '#F59E0B';
  return '#EF4444';
}

export function PlayerProfileView({
  career,
  playerId,
  onBack,
  onOpenClub,
  onNegotiateContract,
  onBuyListing,
  onPromoteAcademy,
  onLoanPlayer,
  onRecallLoan,
}: PlayerProfileViewProps) {
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const [showContractModal, setShowContractModal] = useState(false);
  const found = findPlayerLocation(career, playerId);

  if (!found) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm text-[#94A3B0]">Player record is no longer available.</p>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#181F25] border border-[#2A343D] text-white rounded-[2px] hover:border-[#2EA043] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Go Back
        </button>
      </div>
    );
  }

  const { player: p, club, source, listingId, askingPrice } = found;
  const isUserPlayer = source === 'club' && club?.id === career.userClubId;
  const userClub = career.clubs[career.userClubId];
  const canAffordBuy = source === 'market' && askingPrice !== undefined && userClub.transferBudget >= askingPrice;

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Top Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A343D]">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#2EA043] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>

        <div className="flex items-center gap-2.5">
          {feedback && (
            <button
              onClick={() => setFeedback(null)}
              className={`text-xs hover:text-white transition-colors ${
                feedback.isError ? 'text-[#FCA5A5]' : 'text-[#3FB950]'
              }`}
            >
              {feedback.text}
            </button>
          )}
          {isUserPlayer && p.loanOutClubName && (
            <button
              onClick={() => {
                const res = onRecallLoan(p.id);
                setFeedback(
                  res.error
                    ? { text: res.error, isError: true }
                    : { text: `${p.name} recalled from ${p.loanOutClubName}.`, isError: false }
                );
              }}
              className="px-3 py-1.5 text-xs font-semibold bg-[#181F25] border border-[#60A5FA]/70 text-[#60A5FA] rounded-[2px] hover:bg-[#60A5FA]/15 transition-colors"
            >
              Recall from Loan
            </button>
          )}
          {isUserPlayer && !p.loanOutClubName && !p.isStarter && (
            <button
              onClick={() => {
                const res = onLoanPlayer(p.id);
                setFeedback(
                  res.error
                    ? { text: res.error, isError: true }
                    : { text: `${p.name} loaned out to ${res.clubName}.`, isError: false }
                );
              }}
              className="px-3 py-1.5 text-xs font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#60A5FA] hover:text-[#60A5FA] transition-colors"
            >
              Loan Out
            </button>
          )}
          {isUserPlayer && (
            <button
              onClick={() => setShowContractModal(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[2px] transition-colors ${
                (p.contractRefusedWeeks ?? 0) > 0
                  ? 'bg-[#2C1A1C] border border-[#EF4444]/60 text-[#FCA5A5] hover:bg-[#3A1E22]'
                  : 'bg-[#238636] text-white hover:bg-[#3FB950]'
              }`}
            >
              <FileSignature className="w-3.5 h-3.5" />
              Contract Talks
            </button>
          )}
          {source === 'market' && listingId && (
            <button
              onClick={() => {
                const res = onBuyListing(listingId);
                setFeedback(
                  res.error
                    ? { text: res.error, isError: true }
                    : { text: `Signed ${p.name}!`, isError: false }
                );
              }}
              disabled={!canAffordBuy}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[2px] transition-colors ${
                canAffordBuy
                  ? 'bg-[#238636] text-white hover:bg-[#3FB950]'
                  : 'bg-[#181F25] border border-[#2A343D] text-[#6A7985] cursor-not-allowed'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {club ? `Sign (${formatCurrency(askingPrice ?? 0)})` : 'Sign Free Agent'}
            </button>
          )}
          {source === 'academy' && (
            <button
              onClick={() => {
                const res = onPromoteAcademy(p.id);
                setFeedback(
                  res.error
                    ? { text: res.error, isError: true }
                    : { text: `Promoted ${p.name} to the senior squad!`, isError: false }
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#238636] text-white rounded-[2px] hover:bg-[#3FB950] transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Promote to First Team
            </button>
          )}
        </div>
      </div>

      {/* Identity Header */}
      <section className="shrink-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <PlayerFace
            id={p.id}
            name={p.name}
            nationality={p.nationality}
            age={p.age}
            positionGroup={p.positionGroup}
            primaryColor={club?.primaryColor ?? '#2A343D'}
            secondaryColor={club?.secondaryColor ?? '#E6ECF1'}
            gkColor={club?.gkColor}
            size={96}
            className="border border-[#2A343D]"
          />
          <div>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="font-mono text-lg font-bold text-[#6A7985] tabular-nums">#{p.number}</span>
              <h1 className="font-display text-3xl font-bold text-[#E6ECF1] leading-none">{p.name}</h1>
              <span className="font-mono text-xs text-[#94A3B0]">
                {getPlayerPositionLabel(p, club ? getEffectiveSlots(club.tactic) : undefined)} · {p.defaultRole}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B0] mt-1.5">
              {club ? (
                <button
                  onClick={() => onOpenClub(club.id)}
                  className="inline-flex items-center gap-1.5 text-[#E6ECF1] hover:text-[#3FB950] hover:underline transition-colors"
                >
                  <ClubLogo
                    clubId={club.id}
                    primaryColor={club.primaryColor}
                    secondaryColor={club.secondaryColor}
                    shortName={club.shortName}
                    size={16}
                  />
                  {club.name}
                  {source === 'academy' && <span className="text-[#94A3B0]">(Youth Academy)</span>}
                </button>
              ) : (
                <span className="text-[#3FB950]">Free Agent</span>
              )}
              <span>·</span>
              <span>{p.nationality}</span>
              <span>·</span>
              <span>Age {p.age}</span>
            </div>
          </div>
        </div>

        {/* 4 Compact Key Ratings */}
        <div className="flex items-center gap-5 font-mono tabular-nums">
          <div className="text-center">
            <div className="text-[10px] font-sans text-[#94A3B0]">OVR</div>
            <div className="font-display text-3xl font-bold text-white leading-none">{p.overall}</div>
          </div>
          <div className="text-center">
            <div className="text-[10px] font-sans text-[#94A3B0]">POT</div>
            <div className="font-display text-3xl font-bold text-[#3FB950] leading-none">{p.potential}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-sans text-[#94A3B0]">Value</div>
            <div className="text-sm font-semibold text-white">{formatCurrency(p.value)}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-sans text-[#94A3B0]">Wage / Contract</div>
            <div className="text-sm font-semibold text-[#C9D3DC]">
              {formatCurrency(p.wagePerWeek)}/wk · {p.contractWeeks}w
            </div>
          </div>
        </div>
      </section>

      {/* Condition & Season Stats Row */}
      <section className="shrink-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-[#181F25] border border-[#2A343D] rounded-[3px] divide-x divide-[#2A343D] font-mono tabular-nums">
        <StatCell label="Fitness" value={`${p.fitness}%`} color={p.fitness < 72 ? '#FBBF24' : '#3FB950'} />
        <StatCell label="Morale" value={`${p.morale}%`} color={p.morale < 60 ? '#F87171' : '#3FB950'} />
        <StatCell label="Appearances" value={`${p.appearances}`} />
        <StatCell
          label={p.positionGroup === 'GK' ? 'Clean Sheets' : 'Season Goals'}
          value={`${p.positionGroup === 'GK' ? p.seasonCleanSheets : p.seasonGoals}`}
        />
        <StatCell label="Growth" value={p.seasonGrowth > 0 ? `+${p.seasonGrowth}` : '0'} color={p.seasonGrowth > 0 ? '#3FB950' : '#C9D3DC'} />
        <StatCell
          label="Status / Cards"
          value={
            p.loanOutClubName
              ? `Loan (${p.loanWeeks ?? 0}w)`
              : (p.suspendedWeeks ?? 0) > 0
                ? `Banned ${p.suspendedWeeks}w`
                : p.injuryWeeks > 0
                  ? `Inj ${p.injuryWeeks}w`
                  : `${p.yellowCards ?? 0}Y / ${p.redCards ?? 0}R`
          }
          color={
            p.loanOutClubName
              ? '#60A5FA'
              : (p.suspendedWeeks ?? 0) > 0
                ? '#F59E0B'
                : p.injuryWeeks > 0
                  ? '#F87171'
                  : '#3FB950'
          }
        />
      </section>

      {/* Full Engine Attribute Grid (Flat 3-column FM PC panel) */}
      <section className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#2A343D] overflow-hidden">
        <AttrGroup
          title={p.positionGroup === 'GK' ? 'Goalkeeping' : 'Technical'}
          attrs={p.positionGroup === 'GK' ? GK_ATTRS : TECHNICAL_ATTRS}
          values={p.attrs}
        />
        <AttrGroup title="Mental" attrs={MENTAL_ATTRS} values={p.attrs} />
        <div className="min-h-0 flex flex-col divide-y divide-[#2A343D] overflow-hidden">
          <AttrGroup title="Physical" attrs={PHYSICAL_ATTRS} values={p.attrs} />
          {p.positionGroup === 'GK' && (
            <AttrGroup title="Technical" attrs={TECHNICAL_ATTRS.slice(0, 4)} values={p.attrs} />
          )}
        </div>
      </section>

      {showContractModal && isUserPlayer && club && (
        <ContractTalksModal
          club={club}
          player={p}
          onClose={() => setShowContractModal(false)}
          onSubmitOffer={(pid, offer, round) => {
            const res = onNegotiateContract(pid, offer, round);
            if (res.outcome === 'accepted') setFeedback({ text: res.message, isError: false });
            else if (res.outcome === 'rejected') setFeedback({ text: res.message, isError: true });
            return res;
          }}
        />
      )}
    </div>
  );
}

function StatCell({ label, value, color = '#FFFFFF' }: { label: string; value: string; color?: string }) {
  return (
    <div className="px-3.5 py-2">
      <div className="text-[10.5px] font-sans text-[#94A3B0]">{label}</div>
      <div className="text-lg font-bold leading-tight" style={{ color }}>
        {value}
      </div>
    </div>
  );
}

function AttrGroup({
  title,
  attrs,
  values,
}: {
  title: string;
  attrs: Array<{ key: keyof PlayerAttributes; label: string }>;
  values: PlayerAttributes;
}) {
  return (
    <div className="min-h-0 flex flex-col overflow-hidden">
      <div className="shrink-0 px-4 py-2 bg-[#151B20] border-b border-[#2A343D] text-xs font-semibold text-[#E6ECF1]">
        {title}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#232C34]">
        {attrs.map(({ key, label }) => {
          const v = Math.round(values[key]);
          return (
            <div key={key} className="px-4 py-1.5 flex items-center justify-between gap-3 text-xs hover:bg-[#1E262E]/50">
              <span className="text-[#C9D3DC]">{label}</span>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="w-20 h-1.5 bg-[#11161A] overflow-hidden hidden sm:block">
                  <div
                    className="h-full"
                    style={{ width: `${Math.max(4, Math.min(100, v))}%`, backgroundColor: attrColor(v) }}
                  />
                </div>
                <span className="font-mono font-semibold tabular-nums w-6 text-right" style={{ color: attrColor(v) }}>
                  {v}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

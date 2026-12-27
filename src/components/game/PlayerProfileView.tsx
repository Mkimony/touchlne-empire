import { useState } from 'react';
import { ArrowLeft, FileSignature, ShoppingBag, UserPlus } from 'lucide-react';
import type { PlayerAttributes } from '../../engine/types.ts';
import { findPlayerLocation, formatCurrency } from '../../game/careerEngine.ts';
import type { CareerState } from '../../game/types.ts';
import { ClubLogo } from './ClubLogo.tsx';

interface PlayerProfileViewProps {
  career: CareerState;
  playerId: string;
  onBack: () => void;
  onOpenClub: (clubId: string) => void;
  onRenewContract: (playerId: string) => { error?: string };
  onBuyListing: (listingId: string) => { error?: string };
  onPromoteAcademy: (playerId: string) => { error?: string };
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
  if (val >= 80) return '#22C55E';
  if (val >= 68) return '#38BDF8';
  if (val >= 55) return '#F59E0B';
  return '#EF4444';
}

export function PlayerProfileView({
  career,
  playerId,
  onBack,
  onOpenClub,
  onRenewContract,
  onBuyListing,
  onPromoteAcademy,
}: PlayerProfileViewProps) {
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const found = findPlayerLocation(career, playerId);

  if (!found) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm text-[#A3B8AE]">Player record is no longer available.</p>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#162922] border border-[#2A4A3D] text-white rounded-md hover:border-[#22C55E] transition-colors"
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
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A4A3D]">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#162922] border border-[#2A4A3D] text-[#D8E6DF] rounded-md hover:border-[#22C55E] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>

        <div className="flex items-center gap-2.5">
          {feedback && (
            <button
              onClick={() => setFeedback(null)}
              className={`text-xs hover:text-white transition-colors ${
                feedback.isError ? 'text-[#FCA5A5]' : 'text-[#4ADE80]'
              }`}
            >
              {feedback.text}
            </button>
          )}
          {isUserPlayer && (
            <button
              onClick={() => {
                const res = onRenewContract(p.id);
                setFeedback(
                  res.error
                    ? { text: res.error, isError: true }
                    : { text: `Extended ${p.name}'s contract by 52 weeks.`, isError: false }
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#22C55E] text-[#052010] rounded-md hover:bg-[#4ADE80] transition-colors"
            >
              <FileSignature className="w-3.5 h-3.5" />
              Renew Contract (+52w)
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                canAffordBuy
                  ? 'bg-[#22C55E] text-[#052010] hover:bg-[#4ADE80]'
                  : 'bg-[#162922] border border-[#2A4A3D] text-[#6E8A7E] cursor-not-allowed'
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#22C55E] text-[#052010] rounded-md hover:bg-[#4ADE80] transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Promote to First Team
            </button>
          )}
        </div>
      </div>

      {/* Identity Header */}
      <section className="shrink-0 bg-[#162922] border border-[#2A4A3D] rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-lg bg-[#0E1A16] border border-[#2A4A3D] flex items-center justify-center font-display text-2xl font-bold text-white tabular-nums">
            {p.number}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-3xl font-bold text-white leading-none">{p.name}</h1>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#0E1A16] border border-[#2A4A3D] text-[#D8E6DF]">
                {p.positionGroup} · {p.defaultRole}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A3B8AE] mt-1.5">
              {club ? (
                <button
                  onClick={() => onOpenClub(club.id)}
                  className="inline-flex items-center gap-1.5 text-[#ECF4F0] hover:text-[#4ADE80] hover:underline transition-colors"
                >
                  <ClubLogo
                    clubId={club.id}
                    primaryColor={club.primaryColor}
                    secondaryColor={club.secondaryColor}
                    shortName={club.shortName}
                    size={16}
                  />
                  {club.name}
                  {source === 'academy' && <span className="text-[#A3B8AE]">(Youth Academy)</span>}
                </button>
              ) : (
                <span className="text-[#4ADE80]">Free Agent</span>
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
            <div className="text-[10px] font-sans text-[#A3B8AE]">OVR</div>
            <div className="font-display text-3xl font-bold text-white leading-none">{p.overall}</div>
          </div>
          <div className="text-center">
            <div className="text-[10px] font-sans text-[#A3B8AE]">POT</div>
            <div className="font-display text-3xl font-bold text-[#4ADE80] leading-none">{p.potential}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-sans text-[#A3B8AE]">Value</div>
            <div className="text-sm font-semibold text-white">{formatCurrency(p.value)}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-sans text-[#A3B8AE]">Wage / Contract</div>
            <div className="text-sm font-semibold text-[#D8E6DF]">
              {formatCurrency(p.wagePerWeek)}/wk · {p.contractWeeks}w
            </div>
          </div>
        </div>
      </section>

      {/* Condition & Season Stats Row */}
      <section className="shrink-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-[#162922] border border-[#2A4A3D] rounded-lg divide-x divide-[#2A4A3D] font-mono tabular-nums">
        <StatCell label="Fitness" value={`${p.fitness}%`} color={p.fitness < 72 ? '#FBBF24' : '#4ADE80'} />
        <StatCell label="Morale" value={`${p.morale}%`} color={p.morale < 60 ? '#F87171' : '#4ADE80'} />
        <StatCell label="Appearances" value={`${p.appearances}`} />
        <StatCell
          label={p.positionGroup === 'GK' ? 'Clean Sheets' : 'Season Goals'}
          value={`${p.positionGroup === 'GK' ? p.seasonCleanSheets : p.seasonGoals}`}
        />
        <StatCell label="Growth" value={p.seasonGrowth > 0 ? `+${p.seasonGrowth}` : '0'} color={p.seasonGrowth > 0 ? '#4ADE80' : '#D8E6DF'} />
        <StatCell
          label="Injury"
          value={p.injuryWeeks > 0 ? `${p.injuryWeeks}w out` : 'Fit'}
          color={p.injuryWeeks > 0 ? '#F87171' : '#4ADE80'}
        />
      </section>

      {/* Full Engine Attribute Grid */}
      <section className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-3 gap-3.5 overflow-hidden">
        <AttrGroup
          title={p.positionGroup === 'GK' ? 'Goalkeeping' : 'Technical'}
          attrs={p.positionGroup === 'GK' ? GK_ATTRS : TECHNICAL_ATTRS}
          values={p.attrs}
        />
        <AttrGroup title="Mental" attrs={MENTAL_ATTRS} values={p.attrs} />
        <div className="min-h-0 flex flex-col gap-3 overflow-hidden">
          <AttrGroup title="Physical" attrs={PHYSICAL_ATTRS} values={p.attrs} />
          {p.positionGroup === 'GK' && (
            <AttrGroup title="Technical" attrs={TECHNICAL_ATTRS.slice(0, 4)} values={p.attrs} />
          )}
        </div>
      </section>
    </div>
  );
}

function StatCell({ label, value, color = '#FFFFFF' }: { label: string; value: string; color?: string }) {
  return (
    <div className="px-3.5 py-2">
      <div className="text-[10.5px] font-sans text-[#A3B8AE]">{label}</div>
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
    <div className="min-h-0 bg-[#162922] border border-[#2A4A3D] rounded-lg p-4 flex flex-col overflow-hidden">
      <h2 className="shrink-0 font-display text-lg font-semibold text-white mb-2.5">{title}</h2>
      <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
        {attrs.map(({ key, label }) => {
          const v = Math.round(values[key]);
          return (
            <div key={key} className="space-y-0.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#D8E6DF]">{label}</span>
                <span className="font-mono font-semibold tabular-nums" style={{ color: attrColor(v) }}>
                  {v}
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#0E1A16] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(4, Math.min(100, v))}%`, backgroundColor: attrColor(v) }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

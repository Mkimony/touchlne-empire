import { useMemo, useState } from 'react';
import { ArrowLeftRight, Handshake, Ticket } from 'lucide-react';
import {
  formatCurrency,
  getClubWeeklyFinanceProjection,
  getWeeklyWageBill,
  TICKET_TIERS,
} from '../../game/careerEngine.ts';
import { SPONSOR_SLOT_META } from '../../game/inboxAndCommercial.ts';
import type {
  CareerState,
  FinanceCategory,
  TicketPriceTier,
} from '../../game/types.ts';

type FinanceTab = 'breakdown' | 'ledger';
type LedgerFilter = 'all' | 'income' | 'expenses' | 'transfers';

interface FinancesViewProps {
  career: CareerState;
  onAdjustBudget: (transferToWageAmount: number) => void;
  onChangeTicketTier: (tier: TicketPriceTier) => void;
  onOpenInbox?: () => void;
}

const INCOME_CATEGORIES: FinanceCategory[] = [
  'Matchday',
  'TV Rights',
  'Sponsorship',
  'Merchandise',
  'Competition Entry',
  'Transfer Out',
  'Prize Money',
  'Board Grant',
];

const EXPENSE_CATEGORIES: FinanceCategory[] = [
  'Wages',
  'Staff & Academy',
  'Facilities',
  'Transfer In',
  'Contract',
];

export function FinancesView({
  career,
  onAdjustBudget,
  onChangeTicketTier,
  onOpenInbox,
}: FinancesViewProps) {
  const [subTab, setSubTab] = useState<FinanceTab>('breakdown');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');

  const club = career.clubs[career.userClubId];
  const wageBill = getWeeklyWageBill(club);
  const wageCapPct = Math.min(100, Math.round((wageBill / Math.max(1, club.wageBudgetPerWeek)) * 100));
  const proj = useMemo(
    () => getClubWeeklyFinanceProjection(club, career.sponsorDeals),
    [club, career.sponsorDeals]
  );
  const activeSponsors = useMemo(
    () => (career.sponsorDeals ?? []).filter((d) => d.status === 'active'),
    [career.sponsorDeals]
  );
  const pendingSponsorOffers = useMemo(
    () => (career.sponsorDeals ?? []).filter((d) => d.status === 'offered').length,
    [career.sponsorDeals]
  );

  // Season-to-date breakdown computed strictly from actual ledger entries
  const seasonBreakdown = useMemo(() => {
    const entries = career.finances.filter((e) => e.season === career.season);
    const byCat = new Map<FinanceCategory, number>();
    let totalIncome = 0;
    let totalExpenses = 0;

    for (const e of entries) {
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
      if (e.amount >= 0) totalIncome += e.amount;
      else totalExpenses += Math.abs(e.amount);
    }

    const incomeRows = INCOME_CATEGORIES.map((cat) => ({
      cat,
      total: Math.max(0, byCat.get(cat) ?? 0),
    })).filter((r) => r.total > 0);

    const expenseRows = EXPENSE_CATEGORIES.map((cat) => ({
      cat,
      total: Math.max(0, Math.abs(byCat.get(cat) ?? 0)),
    })).filter((r) => r.total > 0);

    const maxRow = Math.max(
      1,
      ...incomeRows.map((r) => r.total),
      ...expenseRows.map((r) => r.total)
    );

    return { incomeRows, expenseRows, totalIncome, totalExpenses, maxRow };
  }, [career.finances, career.season]);

  const filteredLedger = useMemo(() => {
    return career.finances.filter((e) => {
      if (ledgerFilter === 'income') return e.amount >= 0;
      if (ledgerFilter === 'expenses') return e.amount < 0;
      if (ledgerFilter === 'transfers') {
        return e.category === 'Transfer In' || e.category === 'Transfer Out' || e.category === 'Contract';
      }
      return true;
    });
  }, [career.finances, ledgerFilter]);

  const canMoveToWages = club.transferBudget >= 1000000;
  const canMoveToTransfer = club.wageBudgetPerWeek - wageBill >= 45000;

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Sub-Tabs */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-[#2A343D]">
        <div className="flex items-center gap-1 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px]">
          {(
            [
              { id: 'breakdown', label: 'Finances Breakdown' },
              { id: 'ledger', label: 'Ledger' },
            ] as Array<{ id: FinanceTab; label: string }>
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

        <span className="font-mono text-xs text-[#94A3B0] tabular-nums hidden sm:inline">
          {club.stadium} · {club.capacity.toLocaleString()} seats
        </span>
      </div>

      {/* Top 4-KPI Financial Summary Strip */}
      <section className="shrink-0 grid grid-cols-2 lg:grid-cols-4 bg-[#181F25] border border-[#2A343D] rounded-[3px] divide-y lg:divide-y-0 lg:divide-x divide-[#2A343D]">
        <div className="px-4 py-2.5 space-y-0.5">
          <div className="text-[11px] text-[#94A3B0]">Club cash balance</div>
          <div className={`font-display text-2xl sm:text-3xl font-bold tabular-nums leading-none ${club.cash >= 0 ? 'text-white' : 'text-[#F87171]'}`}>
            {formatCurrency(club.cash)}
          </div>
          <div className="font-mono text-[10.5px] text-[#94A3B0] tabular-nums">
            Season net {formatCurrency(seasonBreakdown.totalIncome - seasonBreakdown.totalExpenses)}
          </div>
        </div>
        <div className="px-4 py-2.5 space-y-0.5">
          <div className="text-[11px] text-[#94A3B0]">Transfer budget</div>
          <div className="font-display text-2xl sm:text-3xl font-bold text-[#3FB950] tabular-nums leading-none">
            {formatCurrency(club.transferBudget)}
          </div>
          <div className="font-mono text-[10.5px] text-[#94A3B0] tabular-nums">
            Available for signings
          </div>
        </div>
        <div className="px-4 py-2.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#94A3B0]">
            <span>Weekly wages / cap</span>
            <span className={`font-mono tabular-nums ${wageBill > club.wageBudgetPerWeek ? 'text-[#F87171]' : 'text-[#3FB950]'}`}>
              {wageCapPct}%
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-white tabular-nums leading-none">
            {formatCurrency(wageBill)}
            <span className="text-sm font-normal text-[#94A3B0] ml-1">/ {formatCurrency(club.wageBudgetPerWeek)}</span>
          </div>
          <div className="w-full h-1.5 bg-[#11161A] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${wageBill > club.wageBudgetPerWeek ? 'bg-[#EF4444]' : 'bg-[#2EA043]'}`}
              style={{ width: `${wageCapPct}%` }}
            />
          </div>
        </div>
        <div className="px-4 py-2.5 space-y-0.5">
          <div className="text-[11px] text-[#94A3B0]">Projected weekly net</div>
          <div className={`font-display text-2xl sm:text-3xl font-bold tabular-nums leading-none ${proj.weeklyNet >= 0 ? 'text-[#3FB950]' : 'text-[#F87171]'}`}>
            {proj.weeklyNet >= 0 ? '+' : ''}{formatCurrency(proj.weeklyNet)}
          </div>
          <div className="font-mono text-[10.5px] text-[#94A3B0] tabular-nums">
            In {formatCurrency(proj.weeklyTotalIncome)} · Out {formatCurrency(proj.weeklyTotalExpenses)}
          </div>
        </div>
      </section>

      {/* TAB 1: Income vs Expenses Breakdown + Budget Slider + Ticket Pricing */}
      {subTab === 'breakdown' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden">
          {/* Left: Season Income & Expenditure Bars */}
          <div className="lg:col-span-7 min-h-0 grid grid-rows-2 gap-3 overflow-hidden">
            {/* Income Breakdown */}
            <div className="min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] p-3.5 flex flex-col overflow-hidden">
              <div className="shrink-0 flex items-baseline justify-between mb-2">
                <h2 className="font-display text-lg font-semibold text-white">Income Breakdown (Season {career.season})</h2>
                <span className="font-mono text-xs font-semibold text-[#3FB950] tabular-nums">
                  +{formatCurrency(seasonBreakdown.totalIncome)}
                </span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                {seasonBreakdown.incomeRows.map((row) => (
                  <BarRow
                    key={row.cat}
                    label={row.cat}
                    value={formatCurrency(row.total)}
                    pct={Math.max(4, Math.round((row.total / seasonBreakdown.maxRow) * 100))}
                    color="#2EA043"
                  />
                ))}
                {seasonBreakdown.incomeRows.length === 0 && (
                  <div className="text-xs text-[#6A7985] py-4">Play Matchweek 1 to record income entries.</div>
                )}
              </div>
            </div>

            {/* Expenditure Breakdown */}
            <div className="min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] p-3.5 flex flex-col overflow-hidden">
              <div className="shrink-0 flex items-baseline justify-between mb-2">
                <h2 className="font-display text-lg font-semibold text-white">Expenditure Breakdown (Season {career.season})</h2>
                <span className="font-mono text-xs font-semibold text-[#F87171] tabular-nums">
                  -{formatCurrency(seasonBreakdown.totalExpenses)}
                </span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                {seasonBreakdown.expenseRows.length > 0 ? (
                  seasonBreakdown.expenseRows.map((row) => (
                    <BarRow
                      key={row.cat}
                      label={row.cat}
                      value={formatCurrency(row.total)}
                      pct={Math.max(4, Math.round((row.total / seasonBreakdown.maxRow) * 100))}
                      color="#EF4444"
                    />
                  ))
                ) : (
                  <div className="space-y-2">
                    <BarRow
                      label="Projected Wages / wk"
                      value={formatCurrency(proj.weeklyWages)}
                      pct={Math.round((proj.weeklyWages / Math.max(1, proj.weeklyTotalExpenses)) * 100)}
                      color="#EF4444"
                    />
                    <BarRow
                      label="Projected Staff & Academy / wk"
                      value={formatCurrency(proj.weeklyStaffAndAcademy)}
                      pct={Math.round((proj.weeklyStaffAndAcademy / Math.max(1, proj.weeklyTotalExpenses)) * 100)}
                      color="#F97316"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Weekly Run-Rate + Budget Allocation + Ticket Tier */}
          <div className="lg:col-span-5 min-h-0 flex flex-col gap-3 overflow-hidden">
            {/* Weekly Projection */}
            <div className="shrink-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] p-3.5 space-y-2">
              <h2 className="font-display text-lg font-semibold text-white leading-tight">Weekly Cash Flow Projection</h2>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                <span className="font-sans text-[#94A3B0]">Matchday (avg/wk)</span>
                <span className="text-right text-[#3FB950]">+{formatCurrency(proj.weeklyMatchdayAvg)}</span>
                <span className="font-sans text-[#94A3B0]">TV &amp; Broadcast</span>
                <span className="text-right text-[#3FB950]">+{formatCurrency(proj.weeklyTvRights)}</span>
                <span className="font-sans text-[#94A3B0]">Sponsorship</span>
                <span className="text-right text-[#3FB950]">+{formatCurrency(proj.weeklySponsorship)}</span>
                <span className="font-sans text-[#94A3B0]">Merchandise</span>
                <span className="text-right text-[#3FB950]">+{formatCurrency(proj.weeklyMerchandise)}</span>
                <span className="font-sans text-[#94A3B0] pt-1 border-t border-[#2A343D]">Squad Wages</span>
                <span className="text-right text-[#F87171] pt-1 border-t border-[#2A343D]">-{formatCurrency(proj.weeklyWages)}</span>
                <span className="font-sans text-[#94A3B0]">Staff &amp; Academy</span>
                <span className="text-right text-[#F87171]">-{formatCurrency(proj.weeklyStaffAndAcademy)}</span>
              </div>
            </div>

            {/* Budget Reallocation (FM / EA FC classic!) */}
            <div className="shrink-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-white flex items-center gap-1.5">
                  <ArrowLeftRight className="w-4 h-4 text-[#2EA043]" />
                  Budget Allocation
                </h3>
                <span className="text-[10.5px] font-mono text-[#94A3B0]">€1M ≈ €45K/wk</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onAdjustBudget(1000000)}
                  disabled={!canMoveToWages}
                  className="px-3 py-2 text-xs font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#2EA043] hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  +€45K/wk Wages
                  <div className="text-[10px] font-mono text-[#94A3B0]">-€1.0M Transfer</div>
                </button>
                <button
                  onClick={() => onAdjustBudget(-1000000)}
                  disabled={!canMoveToTransfer}
                  className="px-3 py-2 text-xs font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#2EA043] hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  +€1.0M Transfer
                  <div className="text-[10px] font-mono text-[#94A3B0]">-€45K/wk Wages</div>
                </button>
              </div>
            </div>

            {/* Ticket Pricing Tier (FIFA Manager classic!) */}
            <div className="shrink-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-white flex items-center gap-1.5">
                  <Ticket className="w-4 h-4 text-[#2EA043]" />
                  Matchday Tickets
                </h3>
                <span className="font-mono text-[11px] text-[#E6ECF1] tabular-nums">
                  ~{proj.expectedAttendance.toLocaleString()} fans ({formatCurrency(proj.expectedHomeGate)}/home)
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['budget', 'standard', 'premium'] as TicketPriceTier[]).map((tierId) => {
                  const t = TICKET_TIERS[tierId];
                  const active = (club.ticketPriceTier ?? 'standard') === tierId;
                  return (
                    <button
                      key={tierId}
                      onClick={() => onChangeTicketTier(tierId)}
                      className={`p-2 rounded-[2px] border text-left transition-colors ${
                        active
                          ? 'bg-[#202830] border-[#2EA043]'
                          : 'bg-[#11161A] border-[#2A343D] hover:border-[#3B4854]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs font-semibold text-white">{t.label}</span>
                        <span className="font-mono text-xs text-[#2EA043]">€{t.price}</span>
                      </div>
                      <div className="text-[10px] text-[#94A3B0] mt-0.5">
                        {Math.round(t.fillMin * 100)}–{Math.round(t.fillMax * 100)}% fill
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Commercial Sponsors */}
            <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] p-3.5 flex flex-col gap-2 overflow-hidden">
              <div className="shrink-0 flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-white flex items-center gap-1.5">
                  <Handshake className="w-4 h-4 text-[#2EA043]" />
                  Commercial Sponsors
                </h3>
                {onOpenInbox && (
                  <button
                    type="button"
                    onClick={onOpenInbox}
                    className="px-2 py-0.5 text-[10.5px] font-semibold bg-[#11161A] hover:bg-[#202830] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] transition-colors cursor-pointer"
                  >
                    {pendingSponsorOffers > 0
                      ? `${pendingSponsorOffers} offer${pendingSponsorOffers > 1 ? 's' : ''} in Inbox`
                      : 'View Inbox'}
                  </button>
                )}
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
                {activeSponsors.length === 0 ? (
                  <div className="text-[11px] text-[#8B98A5] py-2">
                    No active sponsor contracts signed yet. Check your Inbox to accept commercial offers.
                  </div>
                ) : (
                  activeSponsors.map((deal) => (
                    <div
                      key={deal.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#11161A] border border-[#263038] rounded-[2px] text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{deal.sponsorName}</div>
                        <div className="text-[10px] text-[#8B98A5]">
                          {SPONSOR_SLOT_META[deal.slot].label} · {deal.seasonsRemaining}s left
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-[#3FB950] font-semibold">+{formatCurrency(deal.weeklyFee)}/wk</div>
                        <div className="text-[10px] text-[#8B98A5]">+{formatCurrency(deal.winBonusPerMatch)}/win</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Full Financial Ledger */}
      {subTab === 'ledger' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          <div className="shrink-0 flex items-center gap-1 p-0.5 bg-[#181F25] border border-[#2A343D] rounded-[3px] w-fit">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'income', label: 'Income' },
                { id: 'expenses', label: 'Expenses' },
                { id: 'transfers', label: 'Transfers & Contracts' },
              ] as Array<{ id: LedgerFilter; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setLedgerFilter(f.id)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                  ledgerFilter === f.id ? 'bg-[#202830] text-white' : 'text-[#94A3B0] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#181F25] z-10">
                  <tr className="text-[#94A3B0] border-b border-[#2A343D] font-mono">
                    <th className="py-2 pl-4 pr-2 text-left font-medium w-20">Week</th>
                    <th className="py-2 px-2 text-left font-sans font-medium">Category</th>
                    <th className="py-2 px-2 text-left font-sans font-medium">Description</th>
                    <th className="py-2 pl-2 pr-4 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A343D]/70 tabular-nums">
                  {filteredLedger.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#202830]/60">
                      <td className="py-2 pl-4 pr-2 font-mono text-[#94A3B0]">S{entry.season} W{entry.week}</td>
                      <td className="py-2 px-2 font-sans text-[#C9D3DC]">{entry.category}</td>
                      <td className="py-2 px-2 font-sans text-white">{entry.description}</td>
                      <td
                        className={`py-2 pl-2 pr-4 text-right font-mono font-semibold ${
                          entry.amount >= 0 ? 'text-[#3FB950]' : 'text-[#F87171]'
                        }`}
                      >
                        {entry.amount >= 0 ? '+' : ''}{formatCurrency(entry.amount)}
                      </td>
                    </tr>
                  ))}
                  {filteredLedger.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#94A3B0]">
                        No ledger entries in this filter yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BarRow({
  label,
  value,
  pct,
  color,
}: {
  label: string;
  value: string;
  pct: number;
  color: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#C9D3DC]">{label}</span>
        <span className="font-mono font-semibold text-white tabular-nums">{value}</span>
      </div>
      <div className="w-full h-2 bg-[#11161A] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

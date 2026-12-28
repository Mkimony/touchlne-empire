import { SeededRNG } from '../engine/rng.ts';
import type {
  CareerState,
  Club,
  InboxMessage,
  SponsorDeal,
  SponsorSlot,
  TransferBid,
} from './types.ts';

export const SPONSOR_SLOT_META: Record<
  SponsorSlot,
  { label: string; upfrontMult: number; weeklyMult: number; winMult: number }
> = {
  front_of_shirt: {
    label: 'Front of Shirt',
    upfrontMult: 1.0,
    weeklyMult: 1.0,
    winMult: 1.0,
  },
  sleeve: {
    label: 'Kit Sleeve',
    upfrontMult: 0.42,
    weeklyMult: 0.45,
    winMult: 0.5,
  },
  training_kit: {
    label: 'Training Kit',
    upfrontMult: 0.35,
    weeklyMult: 0.38,
    winMult: 0.4,
  },
  stadium_naming: {
    label: 'Stadium Partner',
    upfrontMult: 1.25,
    weeklyMult: 0.72,
    winMult: 0.65,
  },
};

export const COMPETITION_PAYOUTS = {
  leagueEntryBase: 3_500_000,
  cupEntry: 650_000,
  cupR1Advance: 450_000,
  cupQFAdvance: 900_000,
  cupSFAdvance: 1_800_000,
  cupRunnerUp: 2_500_000,
  cupWinner: 6_500_000,
};

const SPONSOR_BRANDS: Record<SponsorSlot, Array<{ name: string; pitch: string }>> = {
  front_of_shirt: [
    { name: 'Helios Energy', pitch: 'Main shirt sponsorship with guaranteed upfront cash and match-win incentives.' },
    { name: 'Nordic Air', pitch: 'Airline front-of-shirt deal geared toward high-profile league visibility.' },
    { name: 'Kestrel Bank', pitch: 'Long-term principal partner backing club stability and commercial growth.' },
    { name: 'Apex Mobility', pitch: 'Fast-growing electric vehicle brand offering strong weekly installments.' },
  ],
  sleeve: [
    { name: 'VeloPay', pitch: 'Digital payments sleeve badge with fast signing payout.' },
    { name: 'Cinder Logistics', pitch: 'Freight & shipping group offering a reliable sleeve fee.' },
    { name: 'Meridian Watches', pitch: 'Precision timepiece brand rewarding every competitive win.' },
  ],
  training_kit: [
    { name: 'CoreHydrate', pitch: 'Sports nutrition partner covering training-ground apparel.' },
    { name: 'StrideTech', pitch: 'Performance analytics & GPS vest sponsor for the senior squad.' },
    { name: 'Alder Sports', pitch: 'Training wear supplier with strong performance bonuses.' },
  ],
  stadium_naming: [
    { name: 'Ironworks Arena Group', pitch: 'Multi-season commercial partner for stadium branding and hospitality.' },
    { name: 'HarbourPoint Telecom', pitch: 'Major upfront naming-rights capital injection for stadium investment.' },
    { name: 'Crownstone Capital', pitch: 'High-value venue sponsorship tied to top-flight participation.' },
  ],
};

function roundTo(val: number, step: number): number {
  return Math.round(val / step) * step;
}

function fmtEur(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `€${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `€${Math.round(abs / 1_000)}K`;
  return `€${Math.round(abs)}`;
}

export function generateSponsorOffer(
  seed: number,
  club: Club,
  slot: SponsorSlot,
  season: number,
  week: number,
  variant = 0
): SponsorDeal {
  const rng = new SeededRNG(seed + season * 919 + week * 43 + slot.charCodeAt(0) * 31 + variant * 17);
  const meta = SPONSOR_SLOT_META[slot];
  const brands = SPONSOR_BRANDS[slot];
  const brand = brands[rng.int(0, brands.length - 1)];

  const repScale = 0.6 + (club.reputation / 70) * 0.9;
  const variance = rng.range(0.88, 1.18);
  const upfrontBonus = Math.max(
    150_000,
    roundTo(1_400_000 * repScale * meta.upfrontMult * variance, 50_000)
  );
  const weeklyFee = Math.max(
    12_000,
    roundTo(42_000 * repScale * meta.weeklyMult * variance, 2_000)
  );
  const winBonusPerMatch = Math.max(
    10_000,
    roundTo(35_000 * repScale * meta.winMult * rng.range(0.85, 1.25), 5_000)
  );
  const durationSeasons = rng.chance(0.55) ? 2 : 1;

  return {
    id: `spn-${slot}-s${season}w${week}-${variant}`,
    slot,
    sponsorName: brand.name,
    upfrontBonus,
    weeklyFee,
    durationSeasons,
    seasonsRemaining: durationSeasons,
    status: 'offered',
    winBonusPerMatch,
    description: brand.pitch,
  };
}

export function generateInitialSponsorOffers(
  seed: number,
  club: Club,
  season: number
): SponsorDeal[] {
  return [
    generateSponsorOffer(seed, club, 'front_of_shirt', season, 1, 0),
    generateSponsorOffer(seed, club, 'sleeve', season, 1, 1),
  ];
}

export function getActiveSponsorWeeklyFee(deals?: SponsorDeal[]): number {
  if (!deals) return 0;
  return deals
    .filter((d) => d.status === 'active')
    .reduce((sum, d) => sum + d.weeklyFee, 0);
}

export function getActiveSponsorWinBonus(deals?: SponsorDeal[]): number {
  if (!deals) return 0;
  return deals
    .filter((d) => d.status === 'active')
    .reduce((sum, d) => sum + d.winBonusPerMatch, 0);
}

export function buildWelcomeInbox(
  club: Club,
  managerName: string,
  seed: number,
  sponsorOffers: SponsorDeal[],
  season: number
): InboxMessage[] {
  const messages: InboxMessage[] = [
    {
      id: `msg-welcome-${seed}-s${season}`,
      season,
      week: 1,
      category: 'competition',
      senderName: 'League Board',
      senderRole: 'Premier Division',
      subject: `Welcome to ${club.name}, ${managerName} — Competition Entry Grants Paid`,
      body: `Your club has been officially registered for Season ${season} of the Premier Division and the Domestic Cup.\n\n• Premier Division Entry Grant: ${fmtEur(COMPETITION_PAYOUTS.leagueEntryBase)}\n• Domestic Cup Entry Fee: ${fmtEur(COMPETITION_PAYOUTS.cupEntry)}\n\nAdditional round bonuses are paid automatically as you progress in the Cup (€450K R1, €900K QF, €1.8M SF, €2.5M runner-up, €6.5M winner).`,
      read: false,
      tone: 'positive',
    },
  ];

  for (const deal of sponsorOffers) {
    messages.unshift({
      id: `msg-spn-${deal.id}`,
      season,
      week: 1,
      category: 'commercial',
      senderName: deal.sponsorName,
      senderRole: 'Commercial Partner',
      subject: `${SPONSOR_SLOT_META[deal.slot].label} Sponsorship Offer — ${deal.sponsorName}`,
      body: `${deal.description}\n\n• Upfront Signing Bonus: ${fmtEur(deal.upfrontBonus)}\n• Weekly Income: ${fmtEur(deal.weeklyFee)}/wk\n• Win Bonus: ${fmtEur(deal.winBonusPerMatch)} per competitive win\n• Term: ${deal.durationSeasons} season${deal.durationSeasons > 1 ? 's' : ''}`,
      read: false,
      requiresAction: true,
      linkedSponsorId: deal.id,
      tone: 'positive',
    });
  }

  return messages;
}

export function generateAiTransferBid(
  state: CareerState,
  rng: SeededRNG
): { bid: TransferBid; message: InboxMessage } | null {
  const userClub = state.clubs[state.userClubId];
  if (!userClub || userClub.players.length <= 16) return null;

  // Don't flood the inbox: keep at most 3 pending AI bids at a time
  const pending = (state.transferBids ?? []).filter((b) => b.status === 'pending');
  if (pending.length >= 3) return null;
  const alreadyTargeted = new Set(pending.map((b) => b.playerId));

  // Eligible targets: healthy, not loaned out, not already targeted
  const candidates = userClub.players.filter(
    (p) => !p.loanOutClubName && !alreadyTargeted.has(p.id) && p.overall >= 54
  );
  if (candidates.length === 0) return null;

  // Slightly favor younger / higher-OVR / high-potential players
  const weighted = [...candidates].sort(
    (a, b) =>
      b.overall + (b.age <= 24 ? 6 : 0) + (b.potential - b.overall) * 0.6 -
      (a.overall + (a.age <= 24 ? 6 : 0) + (a.potential - a.overall) * 0.6)
  );
  const pickIdx = Math.min(weighted.length - 1, rng.int(0, Math.min(9, weighted.length - 1)));
  const target = weighted[pickIdx];

  // Pick a real AI buyer club with capacity and budget feel
  const otherClubs = state.clubOrder
    .filter((id) => id !== state.userClubId && state.clubs[id] && state.clubs[id].players.length < 27)
    .map((id) => state.clubs[id]);
  if (otherClubs.length === 0) return null;

  // Prefer clubs with higher/comparable reputation for top players
  const suitable = otherClubs.filter((c) => c.reputation >= target.overall - 14);
  const buyerPool = suitable.length > 0 ? suitable : otherClubs;
  const buyer = buyerPool[rng.int(0, buyerPool.length - 1)];

  const offerMult = rng.range(0.84, 1.12);
  const offerFee = Math.max(250_000, roundTo(target.value * offerMult, 50_000));
  const maxBuyerFee = Math.max(offerFee, roundTo(target.value * rng.range(1.12, 1.38), 50_000));
  const bidId = `bid-${buyer.id}-${target.id}-s${state.season}w${state.currentWeek}`;

  const bid: TransferBid = {
    id: bidId,
    season: state.season,
    week: state.currentWeek,
    expiresWeek: Math.min(state.totalWeeks, state.currentWeek + 3),
    buyerClubId: buyer.id,
    buyerClubName: buyer.name,
    playerId: target.id,
    playerName: target.name,
    playerOverall: target.overall,
    playerPosition: target.preferredPosition ?? target.positionGroup,
    offerFee,
    playerValueAtBid: target.value,
    maxBuyerFee,
    status: 'pending',
    roundsLeft: 2,
  };

  const message: InboxMessage = {
    id: `msg-${bidId}`,
    season: state.season,
    week: state.currentWeek,
    category: 'bid',
    senderName: `${buyer.name} Recruitment`,
    senderRole: 'Transfer Offer',
    subject: `Transfer Bid: ${fmtEur(offerFee)} for ${target.name}`,
    body: `${buyer.name} have submitted an official ${fmtEur(offerFee)} offer for ${target.age}-year-old ${bid.playerPosition} ${target.name} (OVR ${target.overall}, market value ${fmtEur(target.value)}).\n\n85% of any accepted sale fee goes directly into your transfer budget. Respond before Week ${bid.expiresWeek} or the offer expires.`,
    read: false,
    requiresAction: true,
    linkedBidId: bid.id,
    linkedPlayerId: target.id,
    linkedClubId: buyer.id,
    tone: offerFee >= target.value ? 'positive' : 'neutral',
  };

  return { bid, message };
}

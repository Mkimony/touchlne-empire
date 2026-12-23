import { PlayerAttributes, PlayerProfile, PositionGroup, RoleId, Squad } from './types.ts';
import { clamp } from './rng.ts';

function buildAttrs(base: number, overrides: Partial<PlayerAttributes> = {}): PlayerAttributes {
  const b = clamp(base, 15, 95);
  return {
    passing: b,
    technique: b,
    dribbling: b,
    finishing: b,
    longShots: b,
    crossing: b,
    heading: b,
    tackling: b,
    freeKick: b,
    penaltyTaking: b,
    decisions: b,
    composure: b,
    vision: b,
    anticipation: b,
    positioning: b,
    offTheBall: b,
    workRate: b,
    aggression: b,
    pace: b,
    acceleration: b,
    agility: b,
    balance: b,
    stamina: b,
    strength: b,
    reflexes: b,
    handling: b,
    oneOnOnes: b,
    aerialReach: b,
    commandOfArea: b,
    kicking: b,
    ...overrides,
  };
}

/**
 * Pure mirrored average-50 squad used strictly for engine realism,
 * xG decile calibration, and unbiased home-advantage isolation.
 */
export function createMirroredSquad(side: 'home' | 'away', ratingOffset = 0): Squad {
  const b = clamp(50 + ratingOffset, 20, 92);
  const tag = side === 'home' ? 'A' : 'B';
  const makePlayer = (
    num: number,
    name: string,
    group: PositionGroup,
    role: RoleId,
    overrides: Partial<PlayerAttributes> = {}
  ): PlayerProfile => {
    const shifted: Partial<PlayerAttributes> = {};
    for (const key of Object.keys(overrides) as Array<keyof PlayerAttributes>) {
      const delta = (overrides[key] ?? 50) - 50;
      shifted[key] = clamp(b + delta, 15, 96);
    }
    return {
      id: `${side}-${num}`,
      number: num,
      name,
      positionGroup: group,
      defaultRole: role,
      attrs: buildAttrs(b, shifted),
    };
  };

  return {
    id: `mirror-${side}-${ratingOffset}`,
    name: ratingOffset === 0 ? `Baseline XI ${tag}` : ratingOffset > 0 ? `Elite XI (+${ratingOffset})` : `Lower XI (${ratingOffset})`,
    shortName: ratingOffset === 0 ? `BS${tag}` : ratingOffset > 0 ? `EL${tag}` : `LW${tag}`,
    primaryColor: side === 'home' ? '#10B981' : '#38BDF8',
    secondaryColor: side === 'home' ? '#064E3B' : '#0C4A6E',
    gkColor: side === 'home' ? '#F59E0B' : '#F472B6',
    players: [
      makePlayer(1, `Keeper ${tag}`, 'GK', 'GK'),
      makePlayer(2, `LB ${tag}`, 'DEF', 'FB'),
      makePlayer(4, `LCB ${tag}`, 'DEF', 'CD'),
      makePlayer(5, `RCB ${tag}`, 'DEF', 'CD'),
      makePlayer(3, `RB ${tag}`, 'DEF', 'FB'),
      makePlayer(6, `DM ${tag}`, 'MID', 'DM'),
      makePlayer(8, `LCM ${tag}`, 'MID', 'CM'),
      makePlayer(10, `RCM ${tag}`, 'MID', 'BBM'),
      makePlayer(11, `LW ${tag}`, 'FWD', 'IW'),
      makePlayer(7, `RW ${tag}`, 'FWD', 'W'),
      makePlayer(9, `ST ${tag}`, 'FWD', 'P'),
    ],
  };
}

/**
 * Contrasting archetype Squad A — Technical Possession side (higher passing/vision/agility)
 */
export function createNorthstarSquad(): Squad {
  return {
    id: 'northstar-city',
    name: 'Northstar City',
    shortName: 'NSC',
    primaryColor: '#10B981',
    secondaryColor: '#064E3B',
    gkColor: '#F59E0B',
    players: [
      {
        id: 'nsc-1', number: 1, name: 'L. Lindqvist', positionGroup: 'GK', defaultRole: 'SK',
        attrs: buildAttrs(58, { reflexes: 66, handling: 60, oneOnOnes: 62, kicking: 70, composure: 68, passing: 66, aerialReach: 56, commandOfArea: 60 }),
      },
      {
        id: 'nsc-2', number: 3, name: 'R. Delgado', positionGroup: 'DEF', defaultRole: 'FB',
        attrs: buildAttrs(58, { pace: 68, acceleration: 70, crossing: 66, passing: 66, dribbling: 62, stamina: 70, tackling: 58 }),
      },
      {
        id: 'nsc-4', number: 4, name: 'M. Vermeer', positionGroup: 'DEF', defaultRole: 'BPD',
        attrs: buildAttrs(60, { passing: 72, vision: 66, composure: 70, tackling: 62, positioning: 64, heading: 62, strength: 62 }),
      },
      {
        id: 'nsc-5', number: 5, name: 'D. Okafor', positionGroup: 'DEF', defaultRole: 'CD',
        attrs: buildAttrs(60, { tackling: 68, heading: 68, strength: 70, anticipation: 64, positioning: 64, pace: 60, passing: 58 }),
      },
      {
        id: 'nsc-3', number: 2, name: 'T. Nakamura', positionGroup: 'DEF', defaultRole: 'WB',
        attrs: buildAttrs(59, { pace: 72, stamina: 74, crossing: 68, dribbling: 66, passing: 65, workRate: 72, tackling: 56 }),
      },
      {
        id: 'nsc-6', number: 6, name: 'S. Morales', positionGroup: 'MID', defaultRole: 'DLP',
        attrs: buildAttrs(61, { passing: 76, vision: 76, composure: 74, decisions: 72, technique: 72, anticipation: 64, positioning: 66, tackling: 58 }),
      },
      {
        id: 'nsc-8', number: 8, name: 'H. Bergstrom', positionGroup: 'MID', defaultRole: 'BBM',
        attrs: buildAttrs(60, { stamina: 74, workRate: 72, passing: 68, dribbling: 66, longShots: 64, tackling: 60, offTheBall: 66 }),
      },
      {
        id: 'nsc-10', number: 10, name: 'A. Valente', positionGroup: 'MID', defaultRole: 'MEZ',
        attrs: buildAttrs(61, { dribbling: 74, vision: 74, passing: 72, technique: 74, agility: 72, composure: 70, finishing: 62, longShots: 66 }),
      },
      {
        id: 'nsc-11', number: 11, name: 'K. Haddad', positionGroup: 'FWD', defaultRole: 'IW',
        attrs: buildAttrs(60, { dribbling: 74, pace: 72, acceleration: 74, finishing: 66, passing: 66, offTheBall: 68, agility: 72 }),
      },
      {
        id: 'nsc-7', number: 7, name: 'J. Ferreira', positionGroup: 'FWD', defaultRole: 'W',
        attrs: buildAttrs(59, { pace: 74, crossing: 72, dribbling: 70, acceleration: 74, stamina: 68, finishing: 58 }),
      },
      {
        id: 'nsc-9', number: 9, name: 'E. Conti', positionGroup: 'FWD', defaultRole: 'F9',
        attrs: buildAttrs(61, { finishing: 70, composure: 70, offTheBall: 72, passing: 68, vision: 68, dribbling: 68, penaltyTaking: 72, freeKick: 66 }),
      },
    ],
  };
}

/**
 * Contrasting archetype Squad B — Physical Counter / Aerial Direct side
 */
export function createIronbridgeSquad(): Squad {
  return {
    id: 'ironbridge-utd',
    name: 'Ironbridge United',
    shortName: 'IRU',
    primaryColor: '#38BDF8',
    secondaryColor: '#0C4A6E',
    gkColor: '#F472B6',
    players: [
      {
        id: 'iru-1', number: 1, name: 'P. Kovacs', positionGroup: 'GK', defaultRole: 'GK',
        attrs: buildAttrs(58, { reflexes: 68, handling: 66, aerialReach: 70, commandOfArea: 68, oneOnOnes: 64, kicking: 62 }),
      },
      {
        id: 'iru-2', number: 3, name: 'C. Brennan', positionGroup: 'DEF', defaultRole: 'FB',
        attrs: buildAttrs(58, { tackling: 66, strength: 66, workRate: 70, stamina: 70, crossing: 62, heading: 64, pace: 60 }),
      },
      {
        id: 'iru-4', number: 4, name: 'G. Petrov', positionGroup: 'DEF', defaultRole: 'STOPPER',
        attrs: buildAttrs(60, { tackling: 72, strength: 76, heading: 76, aggression: 70, positioning: 64, anticipation: 64, pace: 54 }),
      },
      {
        id: 'iru-5', number: 5, name: 'B. Gallagher', positionGroup: 'DEF', defaultRole: 'COVER',
        attrs: buildAttrs(60, { positioning: 70, anticipation: 68, tackling: 68, heading: 70, pace: 64, strength: 68, composure: 64 }),
      },
      {
        id: 'iru-3', number: 2, name: 'F. Diallo', positionGroup: 'DEF', defaultRole: 'WB',
        attrs: buildAttrs(59, { pace: 74, acceleration: 74, stamina: 72, strength: 64, tackling: 62, crossing: 64 }),
      },
      {
        id: 'iru-6', number: 6, name: 'O. Mensah', positionGroup: 'MID', defaultRole: 'DM',
        attrs: buildAttrs(60, { tackling: 72, strength: 74, workRate: 74, stamina: 74, positioning: 68, aggression: 68, passing: 58 }),
      },
      {
        id: 'iru-8', number: 8, name: 'R. Novak', positionGroup: 'MID', defaultRole: 'CM',
        attrs: buildAttrs(59, { passing: 64, workRate: 70, stamina: 70, tackling: 64, longShots: 68, freeKick: 72, decisions: 64 }),
      },
      {
        id: 'iru-10', number: 10, name: 'N. Sorensen', positionGroup: 'MID', defaultRole: 'AM',
        attrs: buildAttrs(59, { vision: 68, passing: 66, longShots: 70, offTheBall: 66, composure: 64, freeKick: 68, finishing: 62 }),
      },
      {
        id: 'iru-11', number: 11, name: 'M. Kone', positionGroup: 'FWD', defaultRole: 'W',
        attrs: buildAttrs(60, { pace: 78, acceleration: 78, dribbling: 68, crossing: 68, stamina: 70, offTheBall: 66 }),
      },
      {
        id: 'iru-7', number: 7, name: 'S. McAllister', positionGroup: 'FWD', defaultRole: 'TF',
        attrs: buildAttrs(61, { heading: 78, strength: 78, finishing: 66, balance: 70, offTheBall: 66, composure: 64, penaltyTaking: 68 }),
      },
      {
        id: 'iru-9', number: 9, name: 'I. Traore', positionGroup: 'FWD', defaultRole: 'P',
        attrs: buildAttrs(61, { pace: 76, acceleration: 76, finishing: 72, offTheBall: 72, composure: 66, anticipation: 68, penaltyTaking: 70 }),
      },
    ],
  };
}

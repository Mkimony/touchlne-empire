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
    primaryColor: side === 'home' ? '#DC2626' : '#2563EB',
    secondaryColor: side === 'home' ? '#7F1D1D' : '#1E3A8A',
    gkColor: side === 'home' ? '#F59E0B' : '#2EA043',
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
    primaryColor: '#DC2626',
    secondaryColor: '#7F1D1D',
    gkColor: '#F59E0B',
    players: [
      {
        id: 'nsc-1', number: 1, name: 'L. Lindqvist', positionGroup: 'GK', defaultRole: 'SK',
        attrs: buildAttrs(36, {
          reflexes: 69, handling: 61, oneOnOnes: 65, aerialReach: 55, commandOfArea: 61, kicking: 73,
          passing: 67, technique: 54, dribbling: 38, finishing: 24, longShots: 22, crossing: 26, heading: 46, tackling: 29, freeKick: 33, penaltyTaking: 28,
          decisions: 62, composure: 71, vision: 57, anticipation: 64, positioning: 63, offTheBall: 27, workRate: 49, aggression: 44,
          pace: 47, acceleration: 52, agility: 64, balance: 59, stamina: 45, strength: 63,
        }),
      },
      {
        id: 'nsc-2', number: 3, name: 'R. Delgado', positionGroup: 'DEF', defaultRole: 'FB',
        attrs: buildAttrs(48, {
          passing: 65, technique: 60, dribbling: 62, finishing: 41, longShots: 46, crossing: 68, heading: 52, tackling: 61, freeKick: 49, penaltyTaking: 42,
          decisions: 57, composure: 58, vision: 54, anticipation: 61, positioning: 59, offTheBall: 57, workRate: 69, aggression: 56,
          pace: 71, acceleration: 74, agility: 67, balance: 61, stamina: 73, strength: 54,
          reflexes: 22, handling: 21, oneOnOnes: 20, aerialReach: 24, commandOfArea: 19, kicking: 34,
        }),
      },
      {
        id: 'nsc-4', number: 4, name: 'M. Vermeer', positionGroup: 'DEF', defaultRole: 'BPD',
        attrs: buildAttrs(47, {
          passing: 74, technique: 66, dribbling: 54, finishing: 34, longShots: 48, crossing: 42, heading: 64, tackling: 64, freeKick: 52, penaltyTaking: 49,
          decisions: 67, composure: 73, vision: 68, anticipation: 65, positioning: 66, offTheBall: 41, workRate: 56, aggression: 52,
          pace: 56, acceleration: 53, agility: 52, balance: 64, stamina: 61, strength: 68,
          reflexes: 21, handling: 22, oneOnOnes: 20, aerialReach: 26, commandOfArea: 22, kicking: 38,
        }),
      },
      {
        id: 'nsc-5', number: 5, name: 'D. Okafor', positionGroup: 'DEF', defaultRole: 'CD',
        attrs: buildAttrs(44, {
          passing: 56, technique: 49, dribbling: 43, finishing: 31, longShots: 35, crossing: 36, heading: 72, tackling: 70, freeKick: 32, penaltyTaking: 37,
          decisions: 60, composure: 58, vision: 45, anticipation: 66, positioning: 67, offTheBall: 38, workRate: 62, aggression: 71,
          pace: 63, acceleration: 59, agility: 54, balance: 66, stamina: 64, strength: 76,
          reflexes: 20, handling: 19, oneOnOnes: 18, aerialReach: 28, commandOfArea: 21, kicking: 32,
        }),
      },
      {
        id: 'nsc-3', number: 2, name: 'T. Nakamura', positionGroup: 'DEF', defaultRole: 'WB',
        attrs: buildAttrs(49, {
          passing: 66, technique: 65, dribbling: 68, finishing: 44, longShots: 47, crossing: 71, heading: 46, tackling: 56, freeKick: 53, penaltyTaking: 43,
          decisions: 58, composure: 59, vision: 57, anticipation: 58, positioning: 55, offTheBall: 64, workRate: 76, aggression: 49,
          pace: 75, acceleration: 78, agility: 73, balance: 64, stamina: 79, strength: 51,
          reflexes: 21, handling: 20, oneOnOnes: 19, aerialReach: 22, commandOfArea: 20, kicking: 33,
        }),
      },
      {
        id: 'nsc-6', number: 6, name: 'S. Morales', positionGroup: 'MID', defaultRole: 'DLP',
        attrs: buildAttrs(52, {
          passing: 77, technique: 74, dribbling: 63, finishing: 45, longShots: 59, crossing: 52, heading: 48, tackling: 58, freeKick: 66, penaltyTaking: 62,
          decisions: 73, composure: 76, vision: 78, anticipation: 67, positioning: 66, offTheBall: 57, workRate: 64, aggression: 47,
          pace: 54, acceleration: 57, agility: 66, balance: 69, stamina: 68, strength: 53,
          reflexes: 22, handling: 20, oneOnOnes: 19, aerialReach: 23, commandOfArea: 21, kicking: 40,
        }),
      },
      {
        id: 'nsc-8', number: 8, name: 'H. Bergstrom', positionGroup: 'MID', defaultRole: 'BBM',
        attrs: buildAttrs(54, {
          passing: 67, technique: 63, dribbling: 65, finishing: 54, longShots: 66, crossing: 54, heading: 61, tackling: 63, freeKick: 50, penaltyTaking: 55,
          decisions: 62, composure: 60, vision: 58, anticipation: 64, positioning: 61, offTheBall: 68, workRate: 77, aggression: 66,
          pace: 66, acceleration: 63, agility: 59, balance: 65, stamina: 79, strength: 69,
          reflexes: 21, handling: 21, oneOnOnes: 19, aerialReach: 25, commandOfArea: 20, kicking: 37,
        }),
      },
      {
        id: 'nsc-10', number: 10, name: 'A. Valente', positionGroup: 'MID', defaultRole: 'MEZ',
        attrs: buildAttrs(51, {
          passing: 73, technique: 76, dribbling: 75, finishing: 64, longShots: 69, crossing: 63, heading: 43, tackling: 48, freeKick: 68, penaltyTaking: 63,
          decisions: 66, composure: 71, vision: 75, anticipation: 61, positioning: 52, offTheBall: 70, workRate: 60, aggression: 44,
          pace: 69, acceleration: 72, agility: 76, balance: 67, stamina: 64, strength: 49,
          reflexes: 20, handling: 19, oneOnOnes: 18, aerialReach: 21, commandOfArea: 19, kicking: 35,
        }),
      },
      {
        id: 'nsc-11', number: 11, name: 'K. Haddad', positionGroup: 'FWD', defaultRole: 'IW',
        attrs: buildAttrs(49, {
          passing: 65, technique: 72, dribbling: 76, finishing: 68, longShots: 64, crossing: 61, heading: 44, tackling: 34, freeKick: 58, penaltyTaking: 61,
          decisions: 59, composure: 63, vision: 64, anticipation: 65, positioning: 42, offTheBall: 71, workRate: 58, aggression: 41,
          pace: 75, acceleration: 79, agility: 77, balance: 66, stamina: 63, strength: 48,
          reflexes: 20, handling: 18, oneOnOnes: 18, aerialReach: 21, commandOfArea: 18, kicking: 30,
        }),
      },
      {
        id: 'nsc-7', number: 7, name: 'J. Ferreira', positionGroup: 'FWD', defaultRole: 'W',
        attrs: buildAttrs(48, {
          passing: 62, technique: 68, dribbling: 72, finishing: 57, longShots: 53, crossing: 74, heading: 42, tackling: 36, freeKick: 55, penaltyTaking: 49,
          decisions: 56, composure: 57, vision: 60, anticipation: 61, positioning: 43, offTheBall: 67, workRate: 63, aggression: 46,
          pace: 78, acceleration: 80, agility: 75, balance: 63, stamina: 71, strength: 46,
          reflexes: 19, handling: 18, oneOnOnes: 17, aerialReach: 20, commandOfArea: 18, kicking: 29,
        }),
      },
      {
        id: 'nsc-9', number: 9, name: 'E. Conti', positionGroup: 'FWD', defaultRole: 'F9',
        attrs: buildAttrs(50, {
          passing: 69, technique: 71, dribbling: 69, finishing: 72, longShots: 62, crossing: 48, heading: 56, tackling: 32, freeKick: 67, penaltyTaking: 74,
          decisions: 66, composure: 73, vision: 70, anticipation: 69, positioning: 44, offTheBall: 74, workRate: 59, aggression: 48,
          pace: 66, acceleration: 68, agility: 67, balance: 64, stamina: 62, strength: 60,
          reflexes: 19, handling: 18, oneOnOnes: 18, aerialReach: 22, commandOfArea: 18, kicking: 31,
        }),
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
    primaryColor: '#2563EB',
    secondaryColor: '#1E3A8A',
    gkColor: '#2EA043',
    players: [
      {
        id: 'iru-1', number: 1, name: 'P. Kovacs', positionGroup: 'GK', defaultRole: 'GK',
        attrs: buildAttrs(34, {
          reflexes: 70, handling: 68, oneOnOnes: 63, aerialReach: 74, commandOfArea: 71, kicking: 61,
          passing: 44, technique: 38, dribbling: 26, finishing: 21, longShots: 20, crossing: 23, heading: 52, tackling: 27, freeKick: 25, penaltyTaking: 22,
          decisions: 61, composure: 63, vision: 42, anticipation: 65, positioning: 67, offTheBall: 22, workRate: 52, aggression: 58,
          pace: 41, acceleration: 44, agility: 56, balance: 63, stamina: 49, strength: 74,
        }),
      },
      {
        id: 'iru-2', number: 3, name: 'C. Brennan', positionGroup: 'DEF', defaultRole: 'FB',
        attrs: buildAttrs(46, {
          passing: 54, technique: 51, dribbling: 49, finishing: 36, longShots: 42, crossing: 63, heading: 65, tackling: 68, freeKick: 41, penaltyTaking: 39,
          decisions: 59, composure: 56, vision: 47, anticipation: 62, positioning: 64, offTheBall: 51, workRate: 73, aggression: 68,
          pace: 62, acceleration: 60, agility: 54, balance: 63, stamina: 74, strength: 69,
          reflexes: 21, handling: 20, oneOnOnes: 19, aerialReach: 26, commandOfArea: 21, kicking: 33,
        }),
      },
      {
        id: 'iru-4', number: 4, name: 'G. Petrov', positionGroup: 'DEF', defaultRole: 'STOPPER',
        attrs: buildAttrs(41, {
          passing: 47, technique: 43, dribbling: 36, finishing: 29, longShots: 33, crossing: 30, heading: 78, tackling: 73, freeKick: 28, penaltyTaking: 34,
          decisions: 58, composure: 55, vision: 39, anticipation: 65, positioning: 66, offTheBall: 35, workRate: 64, aggression: 76,
          pace: 51, acceleration: 47, agility: 44, balance: 68, stamina: 63, strength: 81,
          reflexes: 20, handling: 19, oneOnOnes: 18, aerialReach: 30, commandOfArea: 23, kicking: 31,
        }),
      },
      {
        id: 'iru-5', number: 5, name: 'B. Gallagher', positionGroup: 'DEF', defaultRole: 'COVER',
        attrs: buildAttrs(44, {
          passing: 56, technique: 51, dribbling: 44, finishing: 31, longShots: 38, crossing: 34, heading: 71, tackling: 69, freeKick: 33, penaltyTaking: 36,
          decisions: 65, composure: 66, vision: 49, anticipation: 70, positioning: 72, offTheBall: 39, workRate: 61, aggression: 62,
          pace: 65, acceleration: 62, agility: 56, balance: 63, stamina: 62, strength: 70,
          reflexes: 20, handling: 20, oneOnOnes: 19, aerialReach: 27, commandOfArea: 22, kicking: 34,
        }),
      },
      {
        id: 'iru-3', number: 2, name: 'F. Diallo', positionGroup: 'DEF', defaultRole: 'WB',
        attrs: buildAttrs(47, {
          passing: 57, technique: 56, dribbling: 60, finishing: 39, longShots: 43, crossing: 65, heading: 54, tackling: 62, freeKick: 39, penaltyTaking: 38,
          decisions: 55, composure: 54, vision: 49, anticipation: 59, positioning: 57, offTheBall: 61, workRate: 71, aggression: 62,
          pace: 77, acceleration: 79, agility: 69, balance: 62, stamina: 76, strength: 66,
          reflexes: 21, handling: 20, oneOnOnes: 19, aerialReach: 24, commandOfArea: 20, kicking: 31,
        }),
      },
      {
        id: 'iru-6', number: 6, name: 'O. Mensah', positionGroup: 'MID', defaultRole: 'DM',
        attrs: buildAttrs(48, {
          passing: 59, technique: 54, dribbling: 51, finishing: 38, longShots: 52, crossing: 41, heading: 67, tackling: 74, freeKick: 42, penaltyTaking: 44,
          decisions: 64, composure: 62, vision: 51, anticipation: 68, positioning: 70, offTheBall: 48, workRate: 78, aggression: 73,
          pace: 63, acceleration: 61, agility: 55, balance: 67, stamina: 79, strength: 77,
          reflexes: 20, handling: 19, oneOnOnes: 18, aerialReach: 26, commandOfArea: 21, kicking: 34,
        }),
      },
      {
        id: 'iru-8', number: 8, name: 'R. Novak', positionGroup: 'MID', defaultRole: 'CM',
        attrs: buildAttrs(52, {
          passing: 66, technique: 61, dribbling: 57, finishing: 51, longShots: 71, crossing: 55, heading: 56, tackling: 64, freeKick: 74, penaltyTaking: 63,
          decisions: 65, composure: 61, vision: 60, anticipation: 59, positioning: 60, offTheBall: 58, workRate: 72, aggression: 62,
          pace: 59, acceleration: 56, agility: 53, balance: 63, stamina: 73, strength: 68,
          reflexes: 21, handling: 20, oneOnOnes: 19, aerialReach: 24, commandOfArea: 20, kicking: 38,
        }),
      },
      {
        id: 'iru-10', number: 10, name: 'N. Sorensen', positionGroup: 'MID', defaultRole: 'AM',
        attrs: buildAttrs(49, {
          passing: 68, technique: 65, dribbling: 62, finishing: 64, longShots: 72, crossing: 57, heading: 49, tackling: 44, freeKick: 70, penaltyTaking: 64,
          decisions: 63, composure: 66, vision: 70, anticipation: 60, positioning: 49, offTheBall: 67, workRate: 57, aggression: 46,
          pace: 61, acceleration: 64, agility: 63, balance: 61, stamina: 59, strength: 55,
          reflexes: 20, handling: 19, oneOnOnes: 18, aerialReach: 22, commandOfArea: 19, kicking: 34,
        }),
      },
      {
        id: 'iru-11', number: 11, name: 'M. Kone', positionGroup: 'FWD', defaultRole: 'W',
        attrs: buildAttrs(47, {
          passing: 54, technique: 61, dribbling: 69, finishing: 59, longShots: 52, crossing: 70, heading: 52, tackling: 36, freeKick: 44, penaltyTaking: 48,
          decisions: 54, composure: 55, vision: 51, anticipation: 61, positioning: 40, offTheBall: 68, workRate: 65, aggression: 51,
          pace: 82, acceleration: 84, agility: 74, balance: 62, stamina: 73, strength: 60,
          reflexes: 19, handling: 18, oneOnOnes: 18, aerialReach: 22, commandOfArea: 18, kicking: 28,
        }),
      },
      {
        id: 'iru-7', number: 7, name: 'S. McAllister', positionGroup: 'FWD', defaultRole: 'TF',
        attrs: buildAttrs(45, {
          passing: 52, technique: 54, dribbling: 49, finishing: 69, longShots: 56, crossing: 38, heading: 80, tackling: 35, freeKick: 42, penaltyTaking: 70,
          decisions: 60, composure: 66, vision: 49, anticipation: 65, positioning: 46, offTheBall: 67, workRate: 66, aggression: 72,
          pace: 54, acceleration: 51, agility: 47, balance: 72, stamina: 64, strength: 82,
          reflexes: 19, handling: 18, oneOnOnes: 18, aerialReach: 29, commandOfArea: 20, kicking: 30,
        }),
      },
      {
        id: 'iru-9', number: 9, name: 'I. Traore', positionGroup: 'FWD', defaultRole: 'P',
        attrs: buildAttrs(46, {
          passing: 49, technique: 57, dribbling: 62, finishing: 74, longShots: 55, crossing: 42, heading: 61, tackling: 29, freeKick: 40, penaltyTaking: 72,
          decisions: 57, composure: 67, vision: 48, anticipation: 70, positioning: 42, offTheBall: 75, workRate: 58, aggression: 56,
          pace: 79, acceleration: 81, agility: 71, balance: 63, stamina: 65, strength: 64,
          reflexes: 19, handling: 18, oneOnOnes: 17, aerialReach: 24, commandOfArea: 18, kicking: 29,
        }),
      },
    ],
  };
}

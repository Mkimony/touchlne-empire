import { Fragment, useMemo } from 'react';
import type { CareerState } from '../../game/types.ts';

interface RichEntityTextProps {
  text: string;
  career: CareerState;
  onOpenClub?: (clubId: string) => void;
  onOpenPlayer?: (playerId: string) => void;
}

interface EntityMatch {
  label: string;
  kind: 'club' | 'player';
  id: string;
}

/**
 * Splits freeform text (such as social posts or inbox headlines) and makes any
 * mentioned club name or player name clickable to open its profile page.
 */
export function RichEntityText({
  text,
  career,
  onOpenClub,
  onOpenPlayer,
}: RichEntityTextProps) {
  const { regex, map } = useMemo(() => {
    const entries: EntityMatch[] = [];
    if (onOpenClub) {
      for (const c of Object.values(career.clubs)) {
        entries.push({ label: c.name, kind: 'club', id: c.id });
      }
    }
    if (onOpenPlayer) {
      for (const c of Object.values(career.clubs)) {
        for (const p of c.players) {
          entries.push({ label: p.name, kind: 'player', id: p.id });
        }
      }
      for (const p of career.youthAcademy ?? []) {
        entries.push({ label: p.name, kind: 'player', id: p.id });
      }
      for (const l of career.transferMarket) {
        entries.push({ label: l.player.name, kind: 'player', id: l.player.id });
      }
    }
    // Sort longest first so full names match cleanly
    const dedup = new Map<string, EntityMatch>();
    for (const e of entries) {
      if (e.label.length >= 4 && !dedup.has(e.label.toLowerCase())) {
        dedup.set(e.label.toLowerCase(), e);
      }
    }
    const sorted = [...dedup.values()].sort((a, b) => b.label.length - a.label.length);
    if (sorted.length === 0) return { regex: null as RegExp | null, map: dedup };

    const escaped = sorted.map((e) => e.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return {
      regex: new RegExp(`(${escaped.join('|')})`, 'gi'),
      map: dedup,
    };
  }, [career.clubs, career.youthAcademy, career.transferMarket, onOpenClub, onOpenPlayer]);

  if (!regex || !text) return <>{text}</>;

  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, idx) => {
        const hit = map.get(part.toLowerCase());
        if (!hit) return <Fragment key={idx}>{part}</Fragment>;
        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hit.kind === 'club') onOpenClub?.(hit.id);
              else onOpenPlayer?.(hit.id);
            }}
            className="text-white font-medium underline decoration-[#2EA043]/40 underline-offset-2 hover:text-[#3FB950] hover:decoration-[#3FB950] transition-colors inline"
          >
            {part}
          </button>
        );
      })}
    </>
  );
}

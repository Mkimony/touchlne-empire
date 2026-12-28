import { memo, useEffect, useState } from 'react';
import { getCachedPortraitSync, renderPlayerPortrait } from './faceCompositor.ts';

export interface PlayerFaceProps {
  id: string;
  name?: string;
  nationality?: string;
  age?: number;
  positionGroup?: 'GK' | 'DEF' | 'MID' | 'FWD';
  primaryColor?: string;
  secondaryColor?: string;
  gkColor?: string;
  size?: number;
  className?: string;
}

export const PlayerFace = memo(function PlayerFace({
  id,
  name = '',
  nationality,
  age = 24,
  positionGroup,
  primaryColor,
  secondaryColor,
  gkColor,
  size = 36,
  className = '',
}: PlayerFaceProps) {
  const [src, setSrc] = useState<string | null>(() =>
    getCachedPortraitSync({
      id,
      name,
      nationality,
      age,
      positionGroup,
      primaryColor,
      secondaryColor,
      gkColor,
    })
  );

  useEffect(() => {
    const params = {
      id,
      name,
      nationality,
      age,
      positionGroup,
      primaryColor,
      secondaryColor,
      gkColor,
    };
    const cached = getCachedPortraitSync(params);
    if (cached) {
      setSrc(cached);
      return;
    }
    let active = true;
    renderPlayerPortrait(params)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        // Leave clean studio fallback frame on unexpected decode failure
      });
    return () => {
      active = false;
    };
  }, [id, name, nationality, age, positionGroup, primaryColor, secondaryColor, gkColor]);

  const radius = Math.max(2, Math.round(size * 0.06));
  const initials = (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-1)[0]
    ?.slice(0, 2)
    .toUpperCase() || '?';

  return (
    <div
      className={`shrink-0 overflow-hidden bg-[#151B20] border border-[#2A343D] flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size, borderRadius: radius }}
    >
      {src ? (
        <img
          src={src}
          alt={name ? `${name} portrait` : 'Player portrait'}
          draggable={false}
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-top block"
        />
      ) : (
        <span
          className="font-mono font-semibold text-[#6A7985]"
          style={{ fontSize: Math.max(9, Math.round(size * 0.3)) }}
        >
          {initials}
        </span>
      )}
    </div>
  );
});

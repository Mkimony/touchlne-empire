import type { CSSProperties } from 'react';

interface ClubLogoProps {
  clubId?: string;
  primaryColor: string;
  secondaryColor?: string;
  shortName: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

/**
 * Custom vector crest SVGs for every club in Touchline Empire.
 * Each club gets its own shield silhouette, geometric mark, and high-contrast monogram.
 */
export function ClubLogo({
  clubId,
  primaryColor,
  secondaryColor = '#0F172A',
  shortName,
  size = 28,
  className = '',
  style,
}: ClubLogoProps) {
  const fg = isLightColor(primaryColor) ? '#11161A' : '#FFFFFF';
  const accent = isLightColor(primaryColor) ? secondaryColor : '#FFFFFF';
  const stroke = isLightColor(primaryColor) ? '#0F172A' : 'rgba(255,255,255,0.85)';
  const label = shortName.slice(0, 3).toUpperCase();
  const showText = size >= 24;

  // Pick silhouette path per club so crests feel genuinely varied
  const renderCrest = () => {
    switch (clubId) {
      case 'northstar-city':
        // Classic heater shield + north star
        return (
          <>
            <path
              d="M20 3 L35 7 V20 C35 29 27.5 34.5 20 37 C12.5 34.5 5 29 5 20 V7 Z"
              fill={primaryColor}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <path
              d="M20 6.5 L31.5 9.6 V19.5 C31.5 26.6 25.8 31.1 20 33.4 V6.5 Z"
              fill={secondaryColor}
              opacity="0.45"
            />
            {/* 4-point North Star */}
            <path
              d="M20 8.5 L21.7 13.6 L26.8 15 L21.7 16.4 L20 21.5 L18.3 16.4 L13.2 15 L18.3 13.6 Z"
              fill={accent}
            />
            {showText && (
              <text
                x="20"
                y="29.2"
                textAnchor="middle"
                fill={fg}
                fontSize="7.4"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'ironbridge-utd':
        // Angular foundry crest + iron arch bridge
        return (
          <>
            <path
              d="M6 5 H34 L36 18 L20 37 L4 18 Z"
              fill={primaryColor}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <rect x="6.5" y="7" width="27" height="4.5" fill={secondaryColor} />
            {/* Steel arch bridge */}
            <path d="M9 21 Q20 11.5 31 21" stroke={accent} strokeWidth="2.1" fill="none" />
            <line x1="8" y1="21" x2="32" y2="21" stroke={accent} strokeWidth="1.8" />
            <line x1="14" y1="17.5" x2="14" y2="21" stroke={accent} strokeWidth="1.1" />
            <line x1="20" y1="15.8" x2="20" y2="21" stroke={accent} strokeWidth="1.1" />
            <line x1="26" y1="17.5" x2="26" y2="21" stroke={accent} strokeWidth="1.1" />
            {showText && (
              <text
                x="20"
                y="29.8"
                textAnchor="middle"
                fill={fg}
                fontSize="7.4"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'ashford-athletic':
        // Roundel badge + twin upward chevrons (pressing energy)
        return (
          <>
            <circle cx="20" cy="20" r="17" fill={primaryColor} stroke={stroke} strokeWidth="1.6" />
            <circle cx="20" cy="20" r="13.2" fill="none" stroke={secondaryColor} strokeWidth="2" />
            <path
              d="M12.5 16.5 L20 10 L27.5 16.5 M12.5 21.5 L20 15 L27.5 21.5"
              stroke={accent}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            {showText && (
              <text
                x="20"
                y="29.8"
                textAnchor="middle"
                fill={fg}
                fontSize="7.4"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'harborview-fc':
        // Maritime shield + twin sea waves
        return (
          <>
            <path
              d="M6 6 C14 3.5 26 3.5 34 6 V22 C34 30 27 34.5 20 37 C13 34.5 6 30 6 22 Z"
              fill={primaryColor}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <path
              d="M6 19.5 C10 16.5 15 16.5 20 19.5 C25 22.5 30 22.5 34 19.5 V22 C34 30 27 34.5 20 37 C13 34.5 6 30 6 22 Z"
              fill={secondaryColor}
              opacity="0.7"
            />
            <path
              d="M10 14.5 Q15 10.5 20 14.5 T30 14.5"
              stroke={accent}
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="20" cy="9.5" r="1.9" fill={accent} />
            {showText && (
              <text
                x="20"
                y="29"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="7.4"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'redmoor-rovers':
        // Classic vertical stripes shield + moor tower
        return (
          <>
            <defs>
              <clipPath id="clip-rmr">
                <path d="M6 5 H34 V21 C34 29 27 34.5 20 37 C13 34.5 6 29 6 21 Z" />
              </clipPath>
            </defs>
            <g clipPath="url(#clip-rmr)">
              <rect x="6" y="5" width="28" height="32" fill={primaryColor} />
              <rect x="11.5" y="5" width="4.5" height="32" fill={secondaryColor} opacity="0.75" />
              <rect x="24" y="5" width="4.5" height="32" fill={secondaryColor} opacity="0.75" />
            </g>
            <path
              d="M6 5 H34 V21 C34 29 27 34.5 20 37 C13 34.5 6 29 6 21 Z"
              fill="none"
              stroke={stroke}
              strokeWidth="1.6"
            />
            <rect x="11" y="21.5" width="18" height="9" rx="1.5" fill={secondaryColor} stroke={accent} strokeWidth="0.9" />
            <path d="M15 17 V11 H17 V13 H19 V11 H21 V13 H23 V11 H25 V17 Z" fill={accent} />
            {showText && (
              <text
                x="20"
                y="28.3"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="7"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'kingsbridge-town':
        // Regal crest + 3-point crown
        return (
          <>
            <path
              d="M7 7 Q20 3 33 7 V20.5 C33 29 26.5 34 20 37 C13.5 34 7 29 7 20.5 Z"
              fill={primaryColor}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <path
              d="M11 19 L12.5 11 L17 15 L20 9.5 L23 15 L27.5 11 L29 19 Z"
              fill="#FACC15"
              stroke="#4C1D95"
              strokeWidth="0.7"
            />
            {showText && (
              <text
                x="20"
                y="29.3"
                textAnchor="middle"
                fill={fg}
                fontSize="7.4"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'cinderford-city':
        // Diamond badge + flame/forge chevron
        return (
          <>
            <path
              d="M20 3 L36 20 L20 37 L4 20 Z"
              fill={primaryColor}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <path
              d="M20 7.5 L31.5 20 L20 32.5 L8.5 20 Z"
              fill={secondaryColor}
              opacity="0.55"
            />
            <path
              d="M20 9.5 C23.5 13.5 24 16 20 19.5 C16 16 16.5 13.5 20 9.5 Z"
              fill="#FEF3C7"
            />
            {showText && (
              <text
                x="20"
                y="26.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="7.2"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.5"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'silverstone-albion':
        // Sleek aerodynamic crest + speed diagonal sash
        return (
          <>
            <defs>
              <clipPath id="clip-sla">
                <path d="M6 5 H34 V21 C34 29 27.5 34.5 20 37 C12.5 34.5 6 29 6 21 Z" />
              </clipPath>
            </defs>
            <g clipPath="url(#clip-sla)">
              <rect x="6" y="5" width="28" height="32" fill={primaryColor} />
              <path d="M2 27 L34 6 L38 11 L6 32 Z" fill={secondaryColor} opacity="0.9" />
            </g>
            <path
              d="M6 5 H34 V21 C34 29 27.5 34.5 20 37 C12.5 34.5 6 29 6 21 Z"
              fill="none"
              stroke={secondaryColor}
              strokeWidth="1.8"
            />
            <circle cx="14" cy="11.5" r="2.2" fill={secondaryColor} />
            {showText && (
              <text
                x="23.5"
                y="29.5"
                textAnchor="middle"
                fill="#11161A"
                fontSize="7.2"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.5"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'brookfield-borough':
        // Hexagonal modern crest + brook ribbon
        return (
          <>
            <path
              d="M20 3.5 L34.5 11.5 V26.5 L20 36.5 L5.5 26.5 V11.5 Z"
              fill={primaryColor}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <path
              d="M9 17.5 Q14.5 13 20 17.5 T31 17.5"
              stroke={accent}
              strokeWidth="2.1"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M11 12.5 L20 8 L29 12.5"
              stroke={secondaryColor}
              strokeWidth="1.8"
              fill="none"
              strokeLinecap="round"
            />
            {showText && (
              <text
                x="20"
                y="28.2"
                textAnchor="middle"
                fill={fg}
                fontSize="7.3"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'blackheath-vale':
        // Fortified shield + crossbars
        return (
          <>
            <path
              d="M6 5 H34 V20 C34 29.5 27.5 34.5 20 37 C12.5 34.5 6 29.5 6 20 Z"
              fill={secondaryColor}
              stroke={stroke}
              strokeWidth="1.6"
            />
            <rect x="6" y="13" width="28" height="4.5" fill={primaryColor} />
            <rect x="17.8" y="5" width="4.4" height="16" fill={primaryColor} />
            <circle cx="20" cy="15.2" r="2.2" fill="#F8FAFC" />
            {showText && (
              <text
                x="20"
                y="29.3"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="7.4"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'meridian-sporting':
        // Globe / meridian roundel
        return (
          <>
            <circle cx="20" cy="20" r="17" fill={primaryColor} stroke={stroke} strokeWidth="1.6" />
            <ellipse cx="20" cy="15" rx="9" ry="5.5" fill="none" stroke={accent} strokeWidth="1.5" />
            <line x1="20" y1="6" x2="20" y2="21.5" stroke={accent} strokeWidth="1.5" />
            <line x1="9" y1="15" x2="31" y2="15" stroke={secondaryColor} strokeWidth="1.5" />
            <circle cx="20" cy="15" r="2.2" fill={secondaryColor} />
            {showText && (
              <text
                x="20"
                y="29.6"
                textAnchor="middle"
                fill={fg}
                fontSize="7.4"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.6"
              >
                {label}
              </text>
            )}
          </>
        );

      case 'westminster-wolves':
        // Bold golden chevron shield + wolf fang marks
        return (
          <>
            <path
              d="M6 5 H34 L33 21 C32.5 29 26.5 34.5 20 37 C13.5 34.5 7.5 29 7 21 Z"
              fill={primaryColor}
              stroke="#1E293B"
              strokeWidth="1.6"
            />
            <path d="M10.5 8 L15 19 L19.5 11.5 L20 11.5 L24.5 19 L29 8 Z" fill="#1E293B" />
            <path d="M12.8 11 L15 16.5 L17.2 11 Z" fill="#FDE047" />
            <path d="M22.8 11 L25 16.5 L27.2 11 Z" fill="#FDE047" />
            {showText && (
              <text
                x="20"
                y="29.8"
                textAnchor="middle"
                fill="#11161A"
                fontSize="7.2"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.5"
              >
                {label}
              </text>
            )}
          </>
        );

      default:
        return (
          <>
            <path
              d="M6 5 H34 V20.5 C34 29 27 34.5 20 37 C13 34.5 6 29 6 20.5 Z"
              fill={primaryColor}
              stroke={stroke}
              strokeWidth="1.6"
            />
            {showText && (
              <text
                x="20"
                y="24"
                textAnchor="middle"
                fill={fg}
                fontSize="8.2"
                fontWeight="800"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="0.5"
              >
                {label}
              </text>
            )}
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className={`shrink-0 inline-block ${className}`}
      style={style}
      aria-hidden="true"
    >
      {renderCrest()}
    </svg>
  );
}

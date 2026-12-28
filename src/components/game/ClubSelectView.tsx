import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import stadiumHeroSrc from '../../assets/images/stadium_hero_night_1798309446272.jpg';
import { formatCurrency } from '../../game/careerEngine.ts';
import { CLUB_BLUEPRINTS } from '../../game/worldGen.ts';
import { ClubLogo } from './ClubLogo.tsx';

interface ClubSelectViewProps {
  onStartCareer: (clubId: string, managerName: string) => void;
  onQuickSandbox?: () => void;
  onCancel?: () => void;
  initialClubId?: string;
  initialManagerName?: string;
}

const STADIUM_HERO_SRC = stadiumHeroSrc;

export function ClubSelectView({
  onStartCareer,
  onQuickSandbox,
  onCancel,
  initialClubId = 'northstar-city',
  initialManagerName = 'Alex Mercer',
}: ClubSelectViewProps) {
  const [selectedClubId, setSelectedClubId] = useState<string>(initialClubId);
  const [managerName, setManagerName] = useState<string>(initialManagerName);
  const [imgFailed, setImgFailed] = useState<boolean>(false);

  const selected = CLUB_BLUEPRINTS.find((c) => c.id === selectedClubId) ?? CLUB_BLUEPRINTS[0];

  return (
    <div className="h-screen overflow-hidden bg-[#11161A] text-[#E6ECF1] flex flex-col">
      {/* Compact Header Bar */}
      <header className="shrink-0 h-12 bg-[#11161A] border-b border-[#2A343D] px-5 flex items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          <span className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Touchline Empire
          </span>
          <span className="hidden sm:inline text-xs text-[#94A3B0] whitespace-nowrap">
            12 Clubs · 22 Matchweeks · Live 3D Match Engine
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {onCancel && (
            <button
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#3B4854] hover:text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Club
            </button>
          )}
          <button
            onClick={() => onStartCareer(selectedClubId, managerName.trim() || 'Manager')}
            className="px-4 py-1.5 text-xs font-semibold bg-[#238636] text-white rounded-[2px] hover:bg-[#3FB950] transition-colors whitespace-nowrap shrink-0"
          >
            Manage {selected.shortName}
          </button>
        </div>
      </header>

      {/* Single-screen main workspace */}
      <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-5 py-3.5 flex flex-col gap-3.5 overflow-hidden">
        {/* Hero Split */}
        <section className="flex-[1.08] min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch overflow-hidden">
          <div className="lg:col-span-5 bg-[#181F25] border border-[#2A343D] rounded-[3px] p-5 flex flex-col justify-between gap-3 overflow-hidden">
            <div className="space-y-2">
              <div className="text-[11px] text-[#94A3B0]">
                Premier Division · Team Selection
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-[1.02] text-balance">
                Take charge of the touchline
              </h1>
              <p className="text-xs sm:text-sm text-[#94A3B0] leading-snug max-w-prose">
                Pick a club, build your squad through transfers and training, set your tactics, and watch every matchday live.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[11px] text-[#C9D3DC]">Manager name</span>
                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  maxLength={32}
                  placeholder="Enter your name"
                  className="w-full bg-[#11161A] border border-[#2A343D] rounded-[2px] px-3 py-1.5 text-sm text-white placeholder:text-[#6A7985] focus:outline-none focus:border-[#2EA043]"
                />
              </label>

              <div className="pt-2.5 border-t border-[#2A343D] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ClubLogo
                    clubId={selected.id}
                    primaryColor={selected.primaryColor}
                    secondaryColor={selected.secondaryColor}
                    shortName={selected.shortName}
                    size={44}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#94A3B0]">Selected club</div>
                    <div className="font-display text-2xl font-semibold text-white truncate leading-tight">
                      {selected.name}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono text-xs tabular-nums shrink-0">
                  <div className="text-white font-semibold">{formatCurrency(selected.budget)}</div>
                  <div className="text-[#94A3B0] text-[11px]">Target top {selected.targetRank}</div>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => onStartCareer(selectedClubId, managerName.trim() || 'Manager')}
                  className="flex-1 px-4 py-2 text-xs sm:text-sm font-semibold bg-[#238636] text-white rounded-[2px] hover:bg-[#3FB950] transition-colors whitespace-nowrap"
                >
                  Start Career · {selected.shortName}
                </button>
                {onQuickSandbox && (
                  <button
                    onClick={onQuickSandbox}
                    className="px-3.5 py-2 text-xs sm:text-sm font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#2EA043] hover:text-white transition-colors whitespace-nowrap"
                  >
                    Quick Match
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-0 rounded-[3px] overflow-hidden border border-[#2A343D] bg-[#181F25]">
            {!imgFailed ? (
              <img
                src={STADIUM_HERO_SRC}
                alt="Floodlit football stadium pitch at twilight ready for kickoff"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#141B20] via-[#11161A] to-[#181F25]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#11161A]/92 via-[#11161A]/28 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-5 flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <ClubLogo
                  clubId={selected.id}
                  primaryColor={selected.primaryColor}
                  secondaryColor={selected.secondaryColor}
                  shortName={selected.shortName}
                  size={48}
                />
                <div>
                  <div className="text-xs text-[#C9D3DC]">
                    {selected.city} · {selected.stadium}
                  </div>
                  <div className="font-display text-3xl font-bold text-white leading-tight">
                    {selected.name}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-5 font-mono text-xs tabular-nums text-[#E6ECF1]">
                <div>
                  <div className="text-[#94A3B0] font-sans text-[10.5px]">Capacity</div>
                  <div className="font-semibold">{selected.capacity.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[#94A3B0] font-sans text-[10.5px]">Formation</div>
                  <div className="font-semibold">{selected.formation}</div>
                </div>
                <div>
                  <div className="text-[#94A3B0] font-sans text-[10.5px]">Style</div>
                  <div className="font-sans font-medium">{selected.styleLabel}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 12-Club Grid — fits all 12 clubs cleanly with custom crests */}
        <section className="shrink-0 flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-white">
              Choose your club
            </h2>
            <span className="text-[11px] text-[#94A3B0]">
              12 clubs · double round-robin league · automatic local save
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2">
            {CLUB_BLUEPRINTS.map((club) => {
              const active = club.id === selectedClubId;
              return (
                <button
                  key={club.id}
                  onClick={() => setSelectedClubId(club.id)}
                  className={`text-left p-2.5 rounded-[3px] border transition-colors flex flex-col justify-between gap-1.5 ${
                    active
                      ? 'bg-[#202830] border-[#2EA043]'
                      : 'bg-[#181F25] border-[#2A343D] hover:border-[#3B4854]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <ClubLogo
                      clubId={club.id}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      shortName={club.shortName}
                      size={32}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-xs text-white truncate leading-tight">
                        {club.name}
                      </div>
                      <div className="text-[10.5px] text-[#94A3B0] truncate">
                        {club.formation} · OVR {club.baseRating}
                      </div>
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-[#2A343D] flex items-center justify-between font-mono text-[10.5px] tabular-nums">
                    <span className="text-[#E6ECF1]">{formatCurrency(club.budget)}</span>
                    <span className="text-[#94A3B0]">Top {club.targetRank}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

import { useState } from 'react';
import { FolderOpen, Play, PlusCircle, Trophy } from 'lucide-react';
import stadiumHeroSrc from '../../assets/images/stadium_hero_night_1798309446272.jpg';
import type { CareerState } from '../../game/types.ts';
import type { SaveSlotMeta } from '../../game/storage.ts';
import { ClubLogo } from './ClubLogo.tsx';
import { SaveGameModal } from './SaveGameModal.tsx';

interface MainMenuViewProps {
  career: CareerState | null;
  saveSlots: Array<SaveSlotMeta | null>;
  onContinue: () => void;
  onNewCareer: () => void;
  onLoadSlot: (slot: number) => void;
  onDeleteSlot: (slot: number) => void;
}

export function MainMenuView({
  career,
  saveSlots,
  onContinue,
  onNewCareer,
  onLoadSlot,
  onDeleteSlot,
}: MainMenuViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [showLoadModal, setShowLoadModal] = useState(false);

  const activeClub = career ? career.clubs[career.userClubId] : null;
  const hasAnySlot = saveSlots.some(Boolean);

  return (
    <div className="h-screen w-screen overflow-hidden relative bg-[#11161A] text-[#E6ECF1] flex items-center justify-center">
      {/* Full-bleed dark stadium background */}
      {!imgFailed ? (
        <img
          src={stadiumHeroSrc}
          alt="Floodlit football stadium at night"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#141B20] via-[#11161A] to-[#181F25]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#11161A] via-[#11161A]/70 to-[#11161A]/55" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#11161A]/95 via-[#11161A]/60 to-transparent" />

      {/* Centered Single-Screen Menu Layout */}
      <div className="relative z-10 w-full max-w-[1040px] px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Brand Title & Actions */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#2EA043]">
              <Trophy className="w-3.5 h-3.5" />
              Football Management Simulation
            </div>
            <h1 className="font-display text-6xl sm:text-7xl font-bold tracking-tight text-white leading-[0.95]">
              Touchline Empire
            </h1>
            <p className="text-sm text-[#C9D3DC]/85 max-w-[44ch] leading-relaxed">
              Build your club, shape custom tactics on the pitch, manage training and transfers, and watch every matchday unfold in real time.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 max-w-[340px]">
            {career && activeClub && (
              <button
                onClick={onContinue}
                className="w-full px-4 py-3 rounded-[3px] bg-[#238636] hover:bg-[#2EA043] text-white transition-colors flex items-center justify-between gap-3 shadow-md"
              >
                <span className="inline-flex items-center gap-2.5 font-semibold text-sm">
                  <Play className="w-4 h-4 fill-current" />
                  Continue Career
                </span>
                <span className="font-mono text-[11px] font-bold opacity-85">
                  S{career.season} · W{Math.min(career.currentWeek, career.totalWeeks)}
                </span>
              </button>
            )}

            <button
              onClick={onNewCareer}
              className={`w-full px-4 py-3 rounded-[3px] border transition-colors flex items-center justify-between gap-3 ${
                career
                  ? 'bg-[#181F25]/90 border-[#2A343D] hover:border-[#2EA043] text-white'
                  : 'bg-[#2EA043] border-[#2EA043] hover:bg-[#3FB950] text-[#FFFFFF] shadow-md'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 font-semibold text-sm">
                <PlusCircle className="w-4 h-4" />
                New Career
              </span>
              <span className={`font-mono text-[11px] ${career ? 'text-[#94A3B0]' : 'opacity-80'}`}>
                12 Clubs
              </span>
            </button>

            <button
              onClick={() => setShowLoadModal(true)}
              className="w-full px-4 py-3 rounded-[3px] bg-[#181F25]/90 border border-[#2A343D] hover:border-[#2EA043] text-white transition-colors flex items-center justify-between gap-3"
            >
              <span className="inline-flex items-center gap-2.5 font-semibold text-sm">
                <FolderOpen className="w-4 h-4 text-[#2EA043]" />
                Load Game
              </span>
              <span className="font-mono text-[11px] text-[#94A3B0]">
                {saveSlots.filter(Boolean).length}/{saveSlots.length} Slots
              </span>
            </button>
          </div>
        </div>

        {/* Right: Active Career Card Preview (only when a career exists) */}
        <div className="lg:col-span-5 hidden lg:block">
          {career && activeClub ? (
            <div className="bg-[#151B20]/85 backdrop-blur-sm border border-[#2A343D] rounded-[3px] p-5 space-y-4 shadow-md">
              <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#94A3B0]">
                Latest Save
              </div>
              <div className="flex items-center gap-3.5">
                <ClubLogo
                  clubId={activeClub.id}
                  primaryColor={activeClub.primaryColor}
                  secondaryColor={activeClub.secondaryColor}
                  shortName={activeClub.shortName}
                  size={52}
                />
                <div className="min-w-0">
                  <div className="font-display text-2xl font-bold text-white leading-tight truncate">
                    {activeClub.name}
                  </div>
                  <div className="text-xs text-[#94A3B0] truncate">
                    Manager: {career.managerName}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#2A343D] font-mono text-xs tabular-nums">
                <div>
                  <div className="text-[10px] text-[#6A7985] font-sans">Season</div>
                  <div className="text-white font-semibold">{career.season}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#6A7985] font-sans">Matchweek</div>
                  <div className="text-white font-semibold">
                    {Math.min(career.currentWeek, career.totalWeeks)}/{career.totalWeeks}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#6A7985] font-sans">Formation</div>
                  <div className="text-[#2EA043] font-semibold">{activeClub.tactic.formation}</div>
                </div>
              </div>
              {hasAnySlot && (
                <button
                  onClick={() => setShowLoadModal(true)}
                  className="w-full py-1.5 text-[11px] font-medium text-[#C9D3DC] bg-[#181F25] border border-[#2A343D] rounded hover:border-[#2EA043] hover:text-white transition-colors"
                >
                  Browse All Save Slots
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#151B20]/70 backdrop-blur-sm border border-[#2A343D] rounded-[3px] p-5 space-y-2.5 text-xs text-[#94A3B0]">
              <div className="font-display text-xl font-bold text-white">Ready to kick off?</div>
              <p className="leading-relaxed">
                Choose from 12 Premier Division clubs, customize formations and player roles on the pitch, save multiple tactics, and manage multiple career slots locally.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Load Game Modal */}
      {showLoadModal && (
        <SaveGameModal
          mode="load"
          slots={saveSlots}
          currentCareer={career}
          onClose={() => setShowLoadModal(false)}
          onSaveSlot={() => {}}
          onLoadSlot={(slot) => {
            setShowLoadModal(false);
            onLoadSlot(slot);
          }}
          onDeleteSlot={onDeleteSlot}
        />
      )}
    </div>
  );
}

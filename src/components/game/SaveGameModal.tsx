import { useState } from 'react';
import { FolderOpen, Play, Plus, Trash2, X } from 'lucide-react';
import { formatCurrency } from '../../game/careerEngine.ts';
import type { CareerState } from '../../game/types.ts';
import { MAX_SAVE_SLOTS, SaveSlotMeta } from '../../game/storage.ts';
import { ClubLogo } from './ClubLogo.tsx';

interface SaveGameModalProps {
  mode: 'both' | 'load';
  slots: Array<SaveSlotMeta | null>;
  currentCareer: CareerState | null;
  onClose: () => void;
  onSaveSlot: (slot: number, label: string) => void;
  onLoadSlot: (slot: number) => void;
  onDeleteSlot: (slot: number) => void;
}

function formatSavedTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function SaveGameModal({
  mode,
  slots,
  currentCareer,
  onClose,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
}: SaveGameModalProps) {
  const activeClub = currentCareer ? currentCareer.clubs[currentCareer.userClubId] : null;
  const defaultLabel = activeClub
    ? `${activeClub.name} · S${currentCareer!.season} W${Math.min(currentCareer!.currentWeek, currentCareer!.totalWeeks)}`
    : '';

  const [label, setLabel] = useState(defaultLabel);
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] bg-[#151B20] border border-[#2A343D] rounded-[3px] shadow-md overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#2A343D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#2EA043]" />
            <h2 className="font-display text-xl font-bold text-white leading-none">
              {mode === 'load' ? 'Load Saved Game' : 'Save & Load Game'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded border border-[#2A343D] text-[#94A3B0] hover:text-white hover:border-[#3B4854] transition-colors"
            aria-label="Close save menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save Name Input */}
        {mode === 'both' && currentCareer && (
          <div className="px-4 py-3 border-b border-[#2A343D] bg-[#181F25]/60 space-y-1.5">
            <label className="text-[11px] font-medium text-[#C9D3DC]">Save name</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={40}
              placeholder="e.g. Title Push Season 2"
              className="w-full bg-[#11161A] border border-[#2A343D] rounded-[2px] px-3 py-1.5 text-xs text-white placeholder:text-[#6A7985] focus:outline-none focus:border-[#2EA043]"
            />
          </div>
        )}

        {/* Slots List */}
        <div className="p-4 space-y-2.5">
          {Array.from({ length: MAX_SAVE_SLOTS }).map((_, idx) => {
            const slotNum = idx + 1;
            const meta = slots[idx] ?? null;

            return (
              <div
                key={slotNum}
                className="bg-[#181F25] border border-[#2A343D] rounded-[3px] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {meta ? (
                    <ClubLogo
                      clubId={meta.clubId}
                      primaryColor={meta.primaryColor}
                      secondaryColor={meta.secondaryColor}
                      shortName={meta.clubShortName}
                      size={32}
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full border border-dashed border-[#3B4854] flex items-center justify-center font-mono text-[10px] text-[#6A7985] shrink-0">
                      {slotNum}
                    </div>
                  )}

                  <div className="min-w-0">
                    {meta ? (
                      <>
                        <div className="text-xs font-semibold text-white truncate">
                          Slot {slotNum}: {meta.label}
                        </div>
                        <div className="text-[10.5px] font-mono text-[#94A3B0] truncate tabular-nums">
                          {meta.managerName} · S{meta.season} W{meta.week}/{meta.totalWeeks} · {formatCurrency(meta.cash)} · {formatSavedTime(meta.savedAt)}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs font-medium text-[#94A3B0]">Slot {slotNum} — Empty</div>
                        <div className="text-[10.5px] text-[#6A7985]">Available save slot</div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {mode === 'both' && currentCareer && (
                    <button
                      onClick={() => {
                        onSaveSlot(slotNum, label);
                        setFeedback(`Saved career to Slot ${slotNum}.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#238636] text-white rounded hover:bg-[#3FB950] transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      {meta ? 'Overwrite' : 'Save'}
                    </button>
                  )}

                  {meta && (
                    <>
                      <button
                        onClick={() => onLoadSlot(slotNum)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#11161A] border border-[#2A343D] text-white rounded hover:border-[#2EA043] transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 text-[#2EA043]" />
                        Load
                      </button>
                      <button
                        onClick={() => {
                          onDeleteSlot(slotNum);
                          setFeedback(`Deleted Slot ${slotNum}.`);
                        }}
                        title={`Delete Slot ${slotNum}`}
                        className="p-1.5 bg-[#11161A] border border-[#2A343D] text-[#94A3B0] rounded hover:border-[#EF4444] hover:text-[#FCA5A5] transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {feedback && (
            <div className="text-[11px] font-medium text-[#3FB950] pt-1 text-center">
              {feedback}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

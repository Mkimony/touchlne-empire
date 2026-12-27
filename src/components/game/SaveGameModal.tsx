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
        className="w-full max-w-[520px] bg-[#10201A] border border-[#2A4A3D] rounded-xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#2A4A3D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#22C55E]" />
            <h2 className="font-display text-xl font-bold text-white leading-none">
              {mode === 'load' ? 'Load Saved Game' : 'Save & Load Game'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded border border-[#2A4A3D] text-[#A3B8AE] hover:text-white hover:border-[#3F6A58] transition-colors"
            aria-label="Close save menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save Name Input */}
        {mode === 'both' && currentCareer && (
          <div className="px-4 py-3 border-b border-[#2A4A3D] bg-[#162922]/60 space-y-1.5">
            <label className="text-[11px] font-medium text-[#D8E6DF]">Save name</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={40}
              placeholder="e.g. Title Push Season 2"
              className="w-full bg-[#0E1A16] border border-[#2A4A3D] rounded-md px-3 py-1.5 text-xs text-white placeholder:text-[#6E8A7E] focus:outline-none focus:border-[#22C55E]"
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
                className="bg-[#162922] border border-[#2A4A3D] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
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
                    <div className="w-8 h-8 rounded-full border border-dashed border-[#3A6352] flex items-center justify-center font-mono text-[10px] text-[#6E8A7E] shrink-0">
                      {slotNum}
                    </div>
                  )}

                  <div className="min-w-0">
                    {meta ? (
                      <>
                        <div className="text-xs font-semibold text-white truncate">
                          Slot {slotNum}: {meta.label}
                        </div>
                        <div className="text-[10.5px] font-mono text-[#A3B8AE] truncate tabular-nums">
                          {meta.managerName} · S{meta.season} W{meta.week}/{meta.totalWeeks} · {formatCurrency(meta.cash)} · {formatSavedTime(meta.savedAt)}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs font-medium text-[#A3B8AE]">Slot {slotNum} — Empty</div>
                        <div className="text-[10.5px] text-[#6E8A7E]">Available save slot</div>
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#22C55E] text-[#052010] rounded hover:bg-[#4ADE80] transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      {meta ? 'Overwrite' : 'Save'}
                    </button>
                  )}

                  {meta && (
                    <>
                      <button
                        onClick={() => onLoadSlot(slotNum)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#0E1A16] border border-[#2A4A3D] text-white rounded hover:border-[#22C55E] transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 text-[#22C55E]" />
                        Load
                      </button>
                      <button
                        onClick={() => {
                          onDeleteSlot(slotNum);
                          setFeedback(`Deleted Slot ${slotNum}.`);
                        }}
                        title={`Delete Slot ${slotNum}`}
                        className="p-1.5 bg-[#0E1A16] border border-[#2A4A3D] text-[#A3B8AE] rounded hover:border-[#EF4444] hover:text-[#FCA5A5] transition-colors"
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
            <div className="text-[11px] font-medium text-[#4ADE80] pt-1 text-center">
              {feedback}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

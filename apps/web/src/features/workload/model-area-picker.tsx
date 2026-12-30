import type { CellCheckDto } from '@rqc/shared';
import { useDeferredValue, useId, useRef, useState } from 'react';

import { inputClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { CloseIcon, PlusIcon } from '@/components/ui/icons';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { useChecklistMutation, useModelOptions, workloadApi } from './workload-api';

function parseModels(value: string | undefined): string[] {
  return value
    ? [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
    : [];
}

function areaRank(area: string): number {
  const lower = area.toLowerCase();
  const hasCutting = lower.includes('cutting');
  const hasSewing = lower.includes('sewing');
  const hasAssembling = lower.includes('assembling');
  if (hasCutting && !hasSewing && !hasAssembling) return 0;
  if (hasSewing && !hasAssembling) return 1;
  if (hasAssembling && !hasSewing) return 2;
  if (hasAssembling && hasSewing) return 3;
  return 4;
}

/** Urutkan area: Cutting -> Sewing -> Assembling -> Assembling / Sewing. */
export function sortAreas(areas: string[]): string[] {
  return [...areas].sort((a, b) => {
    const rankDiff = areaRank(a) - areaRank(b);
    return rankDiff !== 0 ? rankDiff : a.localeCompare(b);
  });
}

export interface ModelAreaEntry {
  model: string;
  areas: string[];
}

/** Ubah `areaModels` (area -> "M1, M2") dan `model` menjadi daftar `Model -> Areas[]` terurut. */
export function deriveModelEntries(cell: CellCheckDto, orderedAreas: string[]): ModelAreaEntry[] {
  const map = new Map<string, string[]>();
  for (const area of orderedAreas) {
    for (const model of parseModels(cell.areaModels?.[area])) {
      const list = map.get(model);
      if (list) list.push(area);
      else map.set(model, [area]);
    }
  }
  for (const model of parseModels(cell.model)) {
    if (!map.has(model)) map.set(model, []);
  }
  return [...map.entries()].map(([model, areas]) => ({ model, areas }));
}

function ModelCombobox({
  cellId,
  excludedModels,
  disabled,
  onSelect,
}: {
  cellId: string;
  excludedModels: Set<string>;
  disabled: boolean;
  onSelect: (model: string) => void;
}) {
  const inputId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim());
  const options = useModelOptions(cellId, deferredQuery, open);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="relative">
      <input
        id={inputId}
        role="combobox"
        aria-label="Pilih Model"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        className={cn(inputClass, 'pr-11')}
        autoComplete="off"
        placeholder="Cari atau pilih Model"
        disabled={disabled}
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={close}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
      />
      {open && (
        <button
          type="button"
          aria-label="Tutup daftar Model"
          onMouseDown={(event) => {
            event.preventDefault();
            close();
          }}
          className="text-muted absolute inset-y-0 right-0 flex w-11 items-center justify-center"
        >
          <CloseIcon className="size-5" />
        </button>
      )}

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="border-line bg-surface absolute inset-x-0 z-20 mt-1 max-h-72 divide-y overflow-y-auto rounded-lg border shadow-lg"
        >
          <li className="text-muted bg-canvas px-3 py-2 text-xs">
            Pilih Model terlebih dahulu, lalu pilih satu atau lebih Area.
          </li>
          {options.isPending && <li className="text-muted p-3 text-sm">Memuat…</li>}
          {options.error && (
            <li role="alert" className="text-fail p-3 text-sm">
              {errorMessage(options.error)}
            </li>
          )}
          {options.data?.length === 0 && (
            <li className="text-muted p-3 text-sm">Model tidak ditemukan.</li>
          )}
          {options.data?.map((option) => {
            const alreadyAdded = excludedModels.has(option.model);
            return (
              <li
                key={option.model}
                role="option"
                aria-selected={alreadyAdded}
                aria-disabled={alreadyAdded}
                onMouseDown={(event) => {
                  event.preventDefault();
                  if (alreadyAdded) return;
                  close();
                  onSelect(option.model);
                }}
                className={cn(
                  'flex items-center justify-between gap-2 p-3',
                  alreadyAdded
                    ? 'bg-canvas text-muted cursor-not-allowed'
                    : 'hover:bg-canvas cursor-pointer',
                )}
              >
                <span className="font-semibold">{option.model}</span>
                {alreadyAdded && <span className="text-xs font-semibold">Sudah ditambahkan</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface DraftRow {
  id: string;
  model: string;
}

/**
 * Pemilihan Model -> Area (multi-pilih, urut Cutting, Sewing, Assembling).
 * Mendukung penambahan lebih dari 1 Model, masing-masing dengan pilihan Area-nya sendiri.
 */
export function ModelAreaPicker({
  cell,
  areas,
  readOnly,
}: {
  cell: CellCheckDto;
  areas: string[];
  readOnly: boolean;
}) {
  const orderedAreas = sortAreas(areas);
  const [optimisticAreas, setOptimisticAreas] = useState<Record<string, string>>({});
  const seqRef = useRef<Record<string, number>>({});
  const mergedAreaModels: Record<string, string> = {
    ...(cell.areaModels ?? {}),
    ...optimisticAreas,
  };
  const effectiveCell: CellCheckDto = { ...cell, areaModels: mergedAreaModels };

  const savedEntries = deriveModelEntries(effectiveCell, orderedAreas);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);

  const updateArea = useChecklistMutation(
    ({ area, models }: { area: string; models: string[] }) =>
      workloadApi.updateCell(cell.id, { area, models }),
  );
  const saveModels = useChecklistMutation((models: string[]) =>
    workloadApi.updateCell(cell.id, { models }),
  );

  const removeModel = useChecklistMutation(async (modelToRemove: string) => {
    const affectedAreas = orderedAreas.filter((area) =>
      parseModels(mergedAreaModels[area]).includes(modelToRemove),
    );
    if (affectedAreas.length === 0) {
      const remaining = parseModels(cell.model).filter((m) => m !== modelToRemove);
      return workloadApi.updateCell(cell.id, { models: remaining });
    }
    let lastResponse = await workloadApi.updateCell(cell.id, {
      area: affectedAreas[0] ?? orderedAreas[0] ?? '',
      models: parseModels(mergedAreaModels[affectedAreas[0] ?? '']).filter(
        (m) => m !== modelToRemove,
      ),
    });
    for (const area of affectedAreas.slice(1)) {
      const nextModels = parseModels(mergedAreaModels[area]).filter((m) => m !== modelToRemove);
      lastResponse = await workloadApi.updateCell(cell.id, { area, models: nextModels });
    }
    return lastResponse;
  });

  const savedModelSet = new Set(savedEntries.map((entry) => entry.model));
  const takenAreas = new Set(savedEntries.flatMap((entry) => entry.areas));
  // Sembunyikan draft yang sudah tersimpan di server (minimal 1 area sudah dipilih).
  const activeDrafts = drafts.filter((draft) => !draft.model || !savedModelSet.has(draft.model));
  const usedModels = new Set([
    ...savedModelSet,
    ...activeDrafts.map((draft) => draft.model).filter(Boolean),
  ]);

  // Jika belum ada model sama sekali dan belum ada draft, tampilkan 1 baris pilih model awal.
  const showInitialRow = !readOnly && savedEntries.length === 0 && activeDrafts.length === 0;
  const visibleDrafts: DraftRow[] = showInitialRow
    ? [{ id: 'initial', model: '' }]
    : activeDrafts;

  const isPending = removeModel.isPending;
  const error = updateArea.error ?? saveModels.error ?? removeModel.error;

  const toggleArea = (model: string, area: string) => {
    const current = parseModels(mergedAreaModels[area]);
    const next = current.includes(model)
      ? current.filter((item) => item !== model)
      : [...current, model];
    // Pastikan draft tetap menyimpan model jika semua areanya dilepas.
    if (next.length === 0) {
      const remainingAreas = orderedAreas.filter(
        (item) => item !== area && parseModels(mergedAreaModels[item]).includes(model),
      );
      if (remainingAreas.length === 0) {
        setDrafts((prev) =>
          prev.some((d) => d.model === model)
            ? prev
            : [...prev, { id: `draft-${Date.now()}-${model}`, model }],
        );
      }
    }

    const nextSeq = (seqRef.current[area] ?? 0) + 1;
    seqRef.current[area] = nextSeq;
    setOptimisticAreas((prev) => ({ ...prev, [area]: next.join(', ') }));

    updateArea.mutate(
      { area, models: next },
      {
        onSettled: () => {
          if (seqRef.current[area] !== nextSeq) return;
          setOptimisticAreas((prev) => {
            if (!(area in prev)) return prev;
            const copy = { ...prev };
            delete copy[area];
            return copy;
          });
        },
      },
    );
  };

  const handleRemoveSavedModel = (modelToRemove: string) => {
    const affectedAreas = orderedAreas.filter((area) =>
      parseModels(mergedAreaModels[area]).includes(modelToRemove),
    );
    const areaSeqs: Record<string, number> = {};
    setOptimisticAreas((prev) => {
      const next = { ...prev };
      for (const area of affectedAreas) {
        const seq = (seqRef.current[area] ?? 0) + 1;
        seqRef.current[area] = seq;
        areaSeqs[area] = seq;
        next[area] = parseModels(mergedAreaModels[area])
          .filter((m) => m !== modelToRemove)
          .join(', ');
      }
      return next;
    });

    removeModel.mutate(modelToRemove, {
      onSettled: () => {
        setOptimisticAreas((prev) => {
          const copy = { ...prev };
          for (const [area, seq] of Object.entries(areaSeqs)) {
            if (seqRef.current[area] === seq) delete copy[area];
          }
          return copy;
        });
      },
    });
  };

  const handleSelectDraftModel = (draftId: string, model: string) => {
    setDrafts((prev) => {
      const exists = prev.some((d) => d.id === draftId);
      if (!exists) return [...prev, { id: `draft-${Date.now()}`, model }];
      return prev.map((d) => (d.id === draftId ? { ...d, model } : d));
    });
    const nextModels = [...new Set([...usedModels, model].filter(Boolean))];
    saveModels.mutate(nextModels);
  };

  const handleRemoveDraft = (draftId: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== draftId));
  };

  const handleAddNewModel = () => {
    setDrafts((prev) => [...prev, { id: `draft-${Date.now()}-${prev.length}`, model: '' }]);
  };

  const hasEmptyDraft = visibleDrafts.some((draft) => !draft.model);

  return (
    <div className="space-y-3">
      {readOnly && savedEntries.length === 0 && (
        <p className="text-muted text-sm">Model belum dipilih</p>
      )}

      {savedEntries.map((entry) => (
        <div
          key={entry.model}
          className="border-line bg-canvas space-y-2 rounded-lg border p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{entry.model}</span>
            {!readOnly && (
              <button
                type="button"
                aria-label={`Hapus Model ${entry.model}`}
                disabled={isPending}
                onClick={() => handleRemoveSavedModel(entry.model)}
                className="text-muted hover:text-fail text-xs font-semibold disabled:opacity-50"
              >
                Hapus
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Area untuk ${entry.model}`}>
            {orderedAreas.map((area) => {
              const selected = entry.areas.includes(area);
              if (!selected && (readOnly || takenAreas.has(area))) return null;
              return (
                <button
                  key={area}
                  type="button"
                  aria-pressed={selected}
                  disabled={readOnly || isPending}
                  onClick={() => toggleArea(entry.model, area)}
                  className={cn(
                    'min-h-9 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60',
                    selected
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line bg-surface hover:border-accent hover:text-accent',
                  )}
                >
                  {area}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {!readOnly &&
        visibleDrafts.map((draft, index) => (
          <div
            key={draft.id}
            className="border-line bg-canvas space-y-2 rounded-lg border p-3"
          >
            {!draft.model ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted text-xs font-semibold">
                    {savedEntries.length > 0 || index > 0 ? 'Tambah Model Baru' : 'Pilih Model'}
                  </span>
                  {(savedEntries.length > 0 || index > 0) && (
                    <button
                      type="button"
                      onClick={() => handleRemoveDraft(draft.id)}
                      className="text-muted hover:text-fail text-xs font-semibold"
                    >
                      Batal
                    </button>
                  )}
                </div>
                <ModelCombobox
                  cellId={cell.id}
                  excludedModels={usedModels}
                  disabled={isPending}
                  onSelect={(model) => handleSelectDraftModel(draft.id, model)}
                />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{draft.model}</span>
                  <button
                    type="button"
                    aria-label={`Hapus Model ${draft.model}`}
                    onClick={() => handleRemoveDraft(draft.id)}
                    className="text-muted hover:text-fail text-xs font-semibold"
                  >
                    Hapus
                  </button>
                </div>
                <p className="text-muted text-xs">Pilih area (bisa lebih dari 1):</p>
                {(() => {
                  const availableForDraft = orderedAreas.filter((area) => !takenAreas.has(area));
                  return availableForDraft.length === 0 ? (
                    <p className="text-muted text-xs">Semua area sudah dipilih oleh model lain.</p>
                  ) : (
                    <div
                      className="flex flex-wrap gap-1.5"
                      role="group"
                      aria-label={`Area untuk ${draft.model}`}
                    >
                      {availableForDraft.map((area) => (
                        <button
                          key={area}
                          type="button"
                          aria-pressed={false}
                          disabled={isPending}
                          onClick={() => toggleArea(draft.model, area)}
                          className="border-line bg-surface hover:border-accent hover:text-accent min-h-9 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-60"
                        >
                          {area}
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        ))}

      {!readOnly && !hasEmptyDraft && (savedEntries.length > 0 || activeDrafts.length > 0) && (
        <Button
          type="button"
          variant="soft"
          className="w-full sm:w-auto"
          onClick={handleAddNewModel}
        >
          <PlusIcon className="size-4" />
          Tambah Model
        </Button>
      )}

      {error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(error)}
        </p>
      )}
    </div>
  );
}

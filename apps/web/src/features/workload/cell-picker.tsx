import { type FactoryOption, formatCell, MAX_CELL_NUMBER } from '@rqc/shared';
import type { CellSelection } from '@rqc/validation';
import { type FormEvent, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { CloseIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';

export function CellPicker({
  factories,
  areaLabel,
  submitLabel,
  pending,
  onSubmit,
}: {
  factories: FactoryOption[];
  areaLabel?: string;
  submitLabel: string;
  pending: boolean;
  onSubmit: (cells: CellSelection[]) => void;
}) {
  const [factoryId, setFactoryId] = useState<number | null>(null);
  const [cellText, setCellText] = useState('');
  const [selected, setSelected] = useState<CellSelection[]>([]);

  const cellNumber = Number(cellText);
  const typed =
    factoryId && Number.isInteger(cellNumber) && cellNumber >= 1 && cellNumber <= MAX_CELL_NUMBER
      ? { factoryId, cellNumber }
      : null;
  const isSame = (a: CellSelection, b: CellSelection) =>
    a.factoryId === b.factoryId && a.cellNumber === b.cellNumber;
  // Cell yang sedang diketik ikut dikirim walau belum ditekan "Tambah".
  const chosen = typed && !selected.some((cell) => isSame(cell, typed))
    ? [...selected, typed]
    : selected;

  const add = () => {
    if (!typed) return;
    setSelected(chosen);
    setCellText('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (chosen.length > 0) onSubmit(chosen);
  };

  const factoryName = (id: number) => factories.find((factory) => factory.id === id)?.name;

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset>
        <legend className={labelClass}>Factory</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {factories.map((factory) => (
            <button
              key={factory.id}
              type="button"
              aria-pressed={factoryId === factory.id}
              onClick={() => setFactoryId(factory.id)}
              className={cn(
                'min-h-11 rounded-lg border text-sm font-semibold',
                factoryId === factory.id
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line bg-surface',
              )}
            >
              {factory.name}
            </button>
          ))}
        </div>
      </fieldset>

      {areaLabel && (
        <div>
          <span className={labelClass}>Area</span>
          <p className="border-line bg-canvas text-ink min-h-11 content-center rounded-lg border px-3 py-2 text-sm font-semibold">
            {areaLabel}
          </p>
        </div>
      )}

      <div>
        <label htmlFor="cell-number" className={labelClass}>
          Nomor Cell
        </label>
        <div className="flex gap-2">
          <input
            id="cell-number"
            className={inputClass}
            inputMode="numeric"
            maxLength={2}
            placeholder="Contoh: 3"
            value={cellText}
            onChange={(event) => setCellText(event.target.value.replace(/\D/g, ''))}
          />
          <Button variant="soft" disabled={!typed} onClick={add}>
            Tambah
          </Button>
        </div>
        <p className="text-muted mt-1 text-sm">
          Pegang lebih dari satu Cell? Tekan Tambah, lalu isi Cell berikutnya.
        </p>
      </div>

      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Cell dipilih">
          {selected.map((cell) => (
            <li
              key={`${cell.factoryId}-${cell.cellNumber}`}
              className="bg-accent-soft text-accent flex items-center rounded-full pl-3 text-sm font-semibold"
            >
              {factoryName(cell.factoryId)} · {formatCell(cell.cellNumber)}
              <button
                type="button"
                aria-label={`Batalkan ${formatCell(cell.cellNumber)}`}
                className="flex size-11 items-center justify-center"
                onClick={() => setSelected(selected.filter((other) => !isSame(other, cell)))}
              >
                <CloseIcon className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Button type="submit" className="w-full" disabled={chosen.length === 0 || pending}>
        {pending ? 'Menyiapkan…' : submitLabel}
      </Button>
    </form>
  );
}

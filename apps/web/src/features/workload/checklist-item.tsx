import type { ActivityResult, ChecklistItemDto } from '@rqc/shared';

import { SavedField } from '@/components/forms/saved-field';
import { Badge } from '@/components/ui/badge';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { DefectFindings } from './defect-findings';
import { useChecklistMutation, workloadApi } from './workload-api';

const OPTIONS: { value: ActivityResult; label: string }[] = [
  { value: 'OK', label: 'OK' },
  { value: 'NOT_OK', label: 'NOT OK' },
  { value: 'NA', label: 'NA' },
];

export function ChecklistItem({
  item,
  area,
  readOnly,
}: {
  item: ChecklistItemDto;
  /** Area blok jam, untuk memilih daftar defect yang sesuai. */
  area: string;
  readOnly: boolean;
}) {
  const setResult = useChecklistMutation((result: ActivityResult) =>
    workloadApi.updateItem(item.id, { result }),
  );
  const setRemarks = useChecklistMutation((remarks: string) =>
    workloadApi.updateItem(item.id, { remarks }),
  );

  const isValidation = item.type === 'VALIDATION';
  // Pilihan terlihat langsung, sebelum server menjawab.
  const result = setResult.isPending ? setResult.variables : item.result;
  const resultLabel = 'Follow SOP';
  const error = setResult.error ?? setRemarks.error;
  // Sama dengan aturan server: NA dan NOT OK validasi tanpa remarks.
  const defectsInstead = isValidation && result === 'NOT_OK';
  const showRemarks = result !== 'NA' && !defectsInstead;
  const remarksRequired = !isValidation && result === 'NOT_OK';

  return (
    <li className="space-y-3 py-4">
      <div>
        {isValidation && <Badge tone="info">Validation SOP</Badge>}
        <h4 className="mt-1 font-semibold">
          {item.number}. {item.title}
        </h4>
        {item.details.length > 0 && (
          <ul className="text-muted mt-1 list-disc space-y-1 pl-5 text-sm">
            {item.details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <p className="text-muted mb-1 text-xs font-medium">{resultLabel}</p>
        <div
          role="group"
          aria-label={`${resultLabel}: ${item.title}`}
          className="grid grid-cols-3 gap-2"
        >
          {OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={result === option.value}
              disabled={readOnly}
              onClick={() => setResult.mutate(option.value)}
              className={cn(
                'min-h-11 rounded-lg border text-sm font-bold',
                result === option.value
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line bg-surface text-ink',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {showRemarks && (!readOnly || item.remarks) && (
        <SavedField
          label={remarksRequired ? 'Remarks' : 'Remarks (opsional)'}
          required={remarksRequired}
          readOnly={readOnly}
          maxLength={1000}
          placeholder="Tambahkan keterangan"
          value={item.remarks}
          onSave={(remarks) => setRemarks.mutateAsync(remarks)}
        />
      )}

      {isValidation && item.result === 'NOT_OK' && (
        <DefectFindings item={item} area={area} readOnly={readOnly} />
      )}

      {error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(error)}
        </p>
      )}

      {!readOnly && item.result && item.issues.length > 0 && (
        <ul className="text-fail text-sm">
          {item.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

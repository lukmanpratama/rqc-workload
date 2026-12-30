import type { ActivityResult, ChecklistItemDto } from '@rqc/shared';
import type { UpdateItemInput } from '@rqc/validation';

import { SavedField } from '@/components/forms/saved-field';
import { Badge } from '@/components/ui/badge';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { DefectFindings } from './defect-findings';
import { ChecklistItemPhotos } from './checklist-item-photos';
import { useChecklistMutation, workloadApi } from './workload-api';

const OPTIONS: { value: ActivityResult; label: string }[] = [
  { value: 'OK', label: 'OK' },
  { value: 'NOT_OK', label: 'NOT OK' },
  { value: 'NA', label: 'NA' },
];

const SELECTED: Record<ActivityResult, string> = {
  OK: 'border-ok bg-ok text-white',
  NOT_OK: 'border-fail bg-fail text-white',
  NA: 'border-muted bg-muted text-white',
};

function FollowSop({
  label,
  value,
  readOnly,
  onSelect,
}: {
  label: string;
  value: ActivityResult | null | undefined;
  readOnly: boolean;
  onSelect: (result: ActivityResult) => void;
}) {
  return (
    <div role="group" aria-label={`Follow SOP: ${label}`} className="grid grid-cols-3 gap-2">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          disabled={readOnly}
          onClick={() => onSelect(option.value)}
          className={cn(
            'min-h-11 rounded-lg border text-sm font-semibold',
            value === option.value ? SELECTED[option.value] : 'border-line bg-surface text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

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
  const setResult = useChecklistMutation(
    (input: Pick<UpdateItemInput, 'result' | 'detail'>) => workloadApi.updateItem(item.id, input),
  );
  const setRemarks = useChecklistMutation((remarks: string) =>
    workloadApi.updateItem(item.id, { remarks }),
  );
  const setSupervisor = useChecklistMutation((supervisor: string) =>
    workloadApi.updateItem(item.id, { supervisor }),
  );
  const setImprovementNotes = useChecklistMutation((improvementNotes: string) =>
    workloadApi.updateItem(item.id, { improvementNotes }),
  );

  const isValidation = item.type === 'VALIDATION';
  const hasDetails = item.details.length > 0;
  // Pilihan terlihat langsung, sebelum server menjawab.
  const pending = setResult.isPending ? setResult.variables : undefined;
  const detailValue = (index: number) =>
    pending?.detail?.index === index ? pending.detail.result : item.detailResults[index];
  const result = hasDetails ? item.result : (pending?.result ?? item.result);
  const error =
    setResult.error ?? setRemarks.error ?? setSupervisor.error ?? setImprovementNotes.error;
  // Sama dengan aturan server: remarks hanya untuk NOT OK pada point standar.
  const showRemarks = !isValidation && result === 'NOT_OK';
  const started = item.result !== null || item.detailResults.some((value) => value !== null);

  return (
    <li className="space-y-3 py-4">
      <div className="space-y-1">
        {isValidation && <Badge tone="info">Validation SOP</Badge>}
        <h4 className="font-semibold">
          {item.number}. {item.title}
        </h4>
        <p className="text-muted text-xs">Follow SOP</p>
      </div>

      {hasDetails ? (
        // Setiap sub-point dinilai sendiri; hasil point dihitung server.
        <ol className="divide-line divide-y">
          {item.details.map((detail, index) => (
            <li key={detail} className="space-y-2 py-3 first:pt-0 last:pb-0">
              <p className="text-sm">{detail}</p>
              <FollowSop
                label={detail}
                value={detailValue(index)}
                readOnly={readOnly}
                onSelect={(value) => setResult.mutate({ detail: { index, result: value } })}
              />
            </li>
          ))}
        </ol>
      ) : (
        <FollowSop
          label={item.title}
          value={result}
          readOnly={readOnly}
          onSelect={(value) => setResult.mutate({ result: value })}
        />
      )}

      {showRemarks && (
        <>
          <SavedField
            label="Remarks"
            required
            readOnly={readOnly}
            maxLength={1000}
            placeholder="Jelaskan temuan NOT OK"
            value={item.remarks}
            onSave={(remarks) => setRemarks.mutateAsync(remarks)}
          />
          <SavedField
            label="Pengawas"
            readOnly={readOnly}
            maxLength={150}
            placeholder="Nama pengawas"
            value={item.supervisor}
            onSave={(supervisor) => setSupervisor.mutateAsync(supervisor)}
          />
        </>
      )}

      {!isValidation && item.result === 'NOT_OK' && (
        <ChecklistItemPhotos
          item={item}
          readOnly={readOnly}
          onSaveImprovementNotes={(notes) => setImprovementNotes.mutateAsync(notes)}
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

      {!readOnly && started && item.issues.length > 0 && (
        <ul className="text-fail text-sm">
          {item.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

import type { ChecklistItemDto, FindingDto } from '@rqc/shared';
import { defectAreaOf, MAX_PHOTOS_PER_FINDING, PHOTO_MIME_TYPES } from '@rqc/shared';
import { useId } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { SavedField } from '@/components/forms/saved-field';
import { Button } from '@/components/ui/button';
import { CameraIcon, CloseIcon, PlusIcon } from '@/components/ui/icons';
import { apiUrl, errorMessage } from '@/lib/api-client';

import { shrinkImage } from './shrink-image';
import { useChecklistMutation, useDefectOptions, workloadApi } from './workload-api';

function DefectNameSelect({
  area,
  value,
  readOnly,
  disabled,
  onChange,
}: {
  area: string;
  value: string;
  readOnly: boolean;
  disabled: boolean;
  onChange: (name: string) => void;
}) {
  const id = useId();
  const defects = useDefectOptions();
  const defectArea = defectAreaOf(area);
  const options = (defects.data ?? []).filter(
    (defect) => !defectArea || defect.area === defectArea,
  );
  const description = options.find((defect) => defect.name === value)?.description;

  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        Defect Name{!readOnly && <span className="text-fail"> *</span>}
      </label>
      {readOnly ? (
        <p id={id} className="min-h-11 content-center">
          {value || '–'}
        </p>
      ) : (
        <select
          id={id}
          className={inputClass}
          value={value}
          disabled={disabled || defects.isPending}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="" disabled>
            {defects.isPending ? 'Memuat daftar defect…' : 'Pilih defect'}
          </option>
          {/* Nilai lama yang tidak ada di master tetap terlihat. */}
          {value && !options.some((defect) => defect.name === value) && (
            <option value={value}>{value}</option>
          )}
          {options.map((defect) => (
            <option key={`${defect.area}|${defect.name}`} value={defect.name}>
              {defect.name}
            </option>
          ))}
        </select>
      )}
      {description && <p className="text-muted mt-1 text-xs">{description}</p>}
      {defects.error && (
        <p role="alert" className="text-fail mt-1 text-sm">
          {errorMessage(defects.error)}
        </p>
      )}
    </div>
  );
}

function FindingForm({
  finding,
  number,
  area,
  readOnly,
}: {
  finding: FindingDto;
  number: number;
  area: string;
  readOnly: boolean;
}) {
  const update = useChecklistMutation((input: Parameters<typeof workloadApi.updateFinding>[1]) =>
    workloadApi.updateFinding(finding.id, input),
  );
  const remove = useChecklistMutation(() => workloadApi.removeFinding(finding.id));
  const upload = useChecklistMutation(async (file: File) =>
    workloadApi.addPhoto(finding.id, await shrinkImage(file)),
  );
  const removePhoto = useChecklistMutation((photoId: string) => workloadApi.removePhoto(photoId));
  const error = update.error ?? remove.error ?? upload.error ?? removePhoto.error;

  return (
    <fieldset className="border-line space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-semibold">Defect {number}</legend>

      <DefectNameSelect
        area={area}
        readOnly={readOnly}
        value={finding.defectName}
        disabled={update.isPending}
        onChange={(defectName) => update.mutate({ defectName })}
      />
      <SavedField
        label="Qty Defect"
        required
        readOnly={readOnly}
        inputMode="numeric"
        maxLength={6}
        placeholder="Jumlah defect"
        value={finding.qty?.toString() ?? ''}
        onSave={(text) =>
          update.mutateAsync({
            // Isian bukan angka dikirim sebagai 0 agar ditolak server dengan pesan jelas.
            qty: text === '' ? null : /^\d+$/.test(text) ? Number(text) : 0,
          })
        }
      />

      <div>
        <p className="mb-1 text-sm font-medium">
          Defect Photo{!readOnly && <span className="text-fail"> *</span>}
        </p>
        <ul className="flex flex-wrap gap-3">
          {finding.photos.map((photo, index) => (
            <li key={photo.id} className="relative">
              <a href={apiUrl(`/workload/photos/${photo.id}`)} target="_blank" rel="noreferrer">
                <img
                  src={apiUrl(`/workload/photos/${photo.id}`)}
                  alt={`Foto defect ${number}, ke-${index + 1}`}
                  className="border-line size-24 rounded-lg border object-cover"
                />
              </a>
              {!readOnly && (
                <button
                  type="button"
                  aria-label={`Hapus foto ke-${index + 1}`}
                  disabled={removePhoto.isPending}
                  onClick={() => removePhoto.mutate(photo.id)}
                  className="bg-ink absolute -top-2 -right-2 flex size-8 items-center justify-center rounded-full text-white"
                >
                  <CloseIcon className="size-4" />
                </button>
              )}
            </li>
          ))}
          {!readOnly && finding.photos.length < MAX_PHOTOS_PER_FINDING && (
            <li>
              <label className="border-accent/50 text-accent has-focus-visible:outline-accent flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-center text-xs font-semibold has-focus-visible:outline-2">
                <CameraIcon />
                {upload.isPending ? 'Mengunggah…' : 'Upload Photo'}
                <input
                  type="file"
                  accept={PHOTO_MIME_TYPES.join(',')}
                  className="sr-only"
                  disabled={upload.isPending}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) upload.mutate(file);
                  }}
                />
              </label>
            </li>
          )}
        </ul>
      </div>

      {error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(error)}
        </p>
      )}

      {!readOnly && (
        <button
          type="button"
          disabled={remove.isPending}
          onClick={() => remove.mutate(undefined)}
          className="text-fail min-h-11 text-sm font-semibold"
        >
          Hapus defect {number}
        </button>
      )}
    </fieldset>
  );
}

/** Hanya dirender untuk point Validation SOP dengan hasil NOT OK. */
export function DefectFindings({
  item,
  area,
  readOnly,
}: {
  item: ChecklistItemDto;
  area: string;
  readOnly: boolean;
}) {
  const add = useChecklistMutation(() => workloadApi.addFinding(item.id));

  return (
    <div className="space-y-3">
      <h5 className="font-semibold">Defect Finding</h5>
      {item.findings.map((finding, index) => (
        <FindingForm
          key={finding.id}
          finding={finding}
          number={index + 1}
          area={area}
          readOnly={readOnly}
        />
      ))}
      {add.error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(add.error)}
        </p>
      )}
      {!readOnly && (
        <Button
          variant="soft"
          className="w-full"
          disabled={add.isPending}
          onClick={() => add.mutate(undefined)}
        >
          <PlusIcon className="size-5" />
          Tambah Defect Finding
        </Button>
      )}
    </div>
  );
}

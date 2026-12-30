import type { ChecklistItemDto } from '@rqc/shared';
import { MAX_PHOTOS_PER_ITEM, PHOTO_MIME_TYPES } from '@rqc/shared';

import { SavedField } from '@/components/forms/saved-field';
import { CameraIcon, CloseIcon } from '@/components/ui/icons';
import { apiUrl, errorMessage } from '@/lib/api-client';

import { shrinkImage } from './shrink-image';
import { useChecklistMutation, workloadApi } from './workload-api';

function ItemPhotoSection({
  title,
  altPrefix,
  deletePrefix,
  uploadLabel,
  photos,
  readOnly,
  uploading,
  deleting,
  onUpload,
  onRemove,
}: {
  title: string;
  altPrefix: string;
  deletePrefix: string;
  uploadLabel: string;
  photos: ChecklistItemDto['photos'];
  readOnly: boolean;
  uploading: boolean;
  deleting: boolean;
  onUpload: (file: File) => void;
  onRemove: (photoId: string) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}</p>
      {photos.length === 0 && readOnly ? (
        <p className="text-muted text-sm">Tidak ada foto.</p>
      ) : (
        <ul className="flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative">
              <a href={apiUrl(`/workload/photos/${photo.id}`)} target="_blank" rel="noreferrer">
                <img
                  src={apiUrl(`/workload/photos/${photo.id}`)}
                  alt={`${altPrefix} ke-${index + 1}`}
                  className="border-line size-24 rounded-lg border object-cover"
                />
              </a>
              {!readOnly && (
                <button
                  type="button"
                  aria-label={`${deletePrefix} ke-${index + 1}`}
                  disabled={deleting}
                  onClick={() => onRemove(photo.id)}
                  className="bg-ink absolute -top-2 -right-2 flex size-8 items-center justify-center rounded-full text-white"
                >
                  <CloseIcon className="size-4" />
                </button>
              )}
            </li>
          ))}
          {!readOnly && photos.length < MAX_PHOTOS_PER_ITEM && (
            <li>
              <label className="border-accent/50 text-accent has-focus-visible:outline-accent flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-center text-xs font-semibold has-focus-visible:outline-2">
                <CameraIcon />
                {uploading ? 'Mengunggah…' : uploadLabel}
                <input
                  type="file"
                  accept={PHOTO_MIME_TYPES.join(',')}
                  className="sr-only"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) onUpload(file);
                  }}
                />
              </label>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export function ChecklistItemPhotos({
  item,
  readOnly,
  onSaveImprovementNotes,
}: {
  item: ChecklistItemDto;
  readOnly: boolean;
  onSaveImprovementNotes?: (notes: string) => Promise<unknown>;
}) {
  const uploadFinding = useChecklistMutation(async (file: File) =>
    workloadApi.addItemPhoto(item.id, await shrinkImage(file), 'FINDING'),
  );
  const uploadImprovement = useChecklistMutation(async (file: File) =>
    workloadApi.addItemPhoto(item.id, await shrinkImage(file), 'IMPROVEMENT'),
  );
  const remove = useChecklistMutation((photoId: string) => workloadApi.removeItemPhoto(photoId));
  const error = uploadFinding.error ?? uploadImprovement.error ?? remove.error;

  return (
    <div className="space-y-4">
      <ItemPhotoSection
        title="Foto checklist (opsional)"
        altPrefix="Foto checklist"
        deletePrefix="Hapus foto checklist"
        uploadLabel="Upload Foto"
        photos={item.photos}
        readOnly={readOnly}
        uploading={uploadFinding.isPending}
        deleting={remove.isPending}
        onUpload={(file) => uploadFinding.mutate(file)}
        onRemove={(photoId) => remove.mutate(photoId)}
      />
      {onSaveImprovementNotes && (
        <SavedField
          label="Keterangan Improvement / Perbaikan"
          readOnly={readOnly}
          maxLength={1000}
          placeholder="Jelaskan tindakan improvement / perbaikan"
          value={item.improvementNotes ?? ''}
          onSave={onSaveImprovementNotes}
        />
      )}
      <ItemPhotoSection
        title="Foto Improvement / Perbaikan (opsional)"
        altPrefix="Foto improvement"
        deletePrefix="Hapus foto improvement"
        uploadLabel="Upload Foto Perbaikan"
        photos={item.improvementPhotos ?? []}
        readOnly={readOnly}
        uploading={uploadImprovement.isPending}
        deleting={remove.isPending}
        onUpload={(file) => uploadImprovement.mutate(file)}
        onRemove={(photoId) => remove.mutate(photoId)}
      />
      {error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(error)}
        </p>
      )}
    </div>
  );
}

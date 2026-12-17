import type { ChecklistItemDto } from '@rqc/shared';
import { MAX_PHOTOS_PER_ITEM, PHOTO_MIME_TYPES } from '@rqc/shared';

import { CameraIcon, CloseIcon } from '@/components/ui/icons';
import { apiUrl, errorMessage } from '@/lib/api-client';

import { shrinkImage } from './shrink-image';
import { useChecklistMutation, workloadApi } from './workload-api';

export function ChecklistItemPhotos({
  item,
  readOnly,
}: {
  item: ChecklistItemDto;
  readOnly: boolean;
}) {
  const upload = useChecklistMutation(async (file: File) =>
    workloadApi.addItemPhoto(item.id, await shrinkImage(file)),
  );
  const remove = useChecklistMutation((photoId: string) => workloadApi.removeItemPhoto(photoId));
  const error = upload.error ?? remove.error;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Foto checklist (opsional)</p>
      {item.photos.length === 0 && readOnly ? (
        <p className="text-muted text-sm">Tidak ada foto.</p>
      ) : (
        <ul className="flex flex-wrap gap-3">
          {item.photos.map((photo, index) => (
            <li key={photo.id} className="relative">
              <a href={apiUrl(`/workload/photos/${photo.id}`)} target="_blank" rel="noreferrer">
                <img
                  src={apiUrl(`/workload/photos/${photo.id}`)}
                  alt={`Foto checklist ke-${index + 1}`}
                  className="border-line size-24 rounded-lg border object-cover"
                />
              </a>
              {!readOnly && (
                <button
                  type="button"
                  aria-label={`Hapus foto checklist ke-${index + 1}`}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(photo.id)}
                  className="bg-ink absolute -top-2 -right-2 flex size-8 items-center justify-center rounded-full text-white"
                >
                  <CloseIcon className="size-4" />
                </button>
              )}
            </li>
          ))}
          {!readOnly && item.photos.length < MAX_PHOTOS_PER_ITEM && (
            <li>
              <label className="border-accent/50 text-accent has-focus-visible:outline-accent flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-center text-xs font-semibold has-focus-visible:outline-2">
                <CameraIcon />
                {upload.isPending ? 'Mengunggah…' : 'Upload Foto'}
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
      )}
      {error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(error)}
        </p>
      )}
    </div>
  );
}

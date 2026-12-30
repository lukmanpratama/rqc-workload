import {
  type AdminCellDetailDto,
  type AdminCellRowDto,
  type AdminFindingDto,
  type AdminItemDto,
  type ImportResultDto,
  MAX_PHOTOS_PER_FINDING,
  MAX_PHOTOS_PER_ITEM,
  PHOTO_MIME_TYPES,
} from '@rqc/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CameraIcon, CloseIcon } from '@/components/ui/icons';
import { useMe } from '@/features/auth/use-auth';
import { shrinkImage } from '@/features/workload/shrink-image';
import { apiRequest, apiUrl, errorMessage } from '@/lib/api-client';

import {
  adminApi,
  exportUrl,
  type Params,
  useAdminChecklistFacets,
  useAdminDetail,
  useAdminMutation,
  useAdminPage,
} from './admin-api';
import { AdminActionButton, ModalCloseButton } from './admin-ui';
import { AdminDefectDropdown } from './defect-dropdown';
import { ColumnFilterMenu } from './master-manager';

const RESULTS = [
  { value: '', label: 'Belum dipilih' },
  { value: 'OK', label: 'OK' },
  { value: 'NOT_OK', label: 'NOT OK' },
  { value: 'NA', label: 'NA' },
];

function PhotoGallery({ photos, label }: { photos: string[]; label: string }) {
  if (photos.length === 0) return null;
  return (
    <ul aria-label={label} className="mt-1.5 flex flex-wrap gap-2">
      {photos.map((photoId, index) => (
        <li key={photoId}>
          <a href={apiUrl(`/dashboard/photos/${photoId}`)} target="_blank" rel="noreferrer">
            <img
              src={apiUrl(`/dashboard/photos/${photoId}`)}
              alt={`${label} ${index + 1}`}
              className="border-line size-16 rounded-md border object-cover"
            />
          </a>
        </li>
      ))}
    </ul>
  );
}

function EditablePhotoGallery({
  photos,
  label,
  uploadLabel,
  maxPhotos,
  busy,
  onUpload,
  onRemove,
}: {
  photos: string[];
  label: string;
  uploadLabel: string;
  maxPhotos: number;
  busy: boolean;
  onUpload: (file: File) => void;
  onRemove: (photoId: string) => void;
}) {
  return (
    <div className="mt-1.5">
      <p className="text-muted mb-1 text-[11px] font-semibold">{label}</p>
      <ul aria-label={label} className="flex flex-wrap gap-2">
        {photos.map((photoId, index) => (
          <li key={photoId} className="relative">
            <a href={apiUrl(`/dashboard/photos/${photoId}`)} target="_blank" rel="noreferrer">
              <img
                src={apiUrl(`/dashboard/photos/${photoId}`)}
                alt={`${label} ${index + 1}`}
                className="border-line size-16 rounded-md border object-cover"
              />
            </a>
            <button
              type="button"
              aria-label={`Hapus ${label} ${index + 1}`}
              disabled={busy}
              onClick={() => onRemove(photoId)}
              className="bg-ink absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full text-white"
            >
              <CloseIcon className="size-3.5" />
            </button>
          </li>
        ))}
        {photos.length < maxPhotos && (
          <li>
            <label className="border-accent/50 text-accent flex size-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border-2 border-dashed text-center text-[10px] font-semibold">
              <CameraIcon className="size-4" />
              {busy ? '…' : uploadLabel}
              <input
                type="file"
                accept={PHOTO_MIME_TYPES.join(',')}
                className="sr-only"
                disabled={busy}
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
    </div>
  );
}

function FindingEditor({
  finding,
  photoBusy,
  onSave,
  onUploadPhoto,
  onRemovePhoto,
}: {
  finding: AdminFindingDto;
  photoBusy: boolean;
  onSave: (change: { defectName?: string; qty?: number | null; improvementNotes?: string }) => void;
  onUploadPhoto: (kind: 'FINDING' | 'IMPROVEMENT', file: File) => void;
  onRemovePhoto: (photoId: string) => void;
}) {
  const [defectName, setDefectName] = useState(finding.defectName);
  const [qtyText, setQtyText] = useState(finding.qty === null ? '' : String(finding.qty));
  const [improvementNotes, setImprovementNotes] = useState(finding.improvementNotes ?? '');

  const saveQty = () => {
    const trimmed = qtyText.trim();
    const parsed = trimmed === '' ? null : Number.parseInt(trimmed, 10);
    if (trimmed !== '' && (!Number.isFinite(parsed) || (parsed ?? 0) < 1)) {
      setQtyText(finding.qty === null ? '' : String(finding.qty));
      return;
    }
    if (parsed !== finding.qty) onSave({ qty: parsed });
  };

  return (
    <li className="border-line bg-canvas space-y-2 rounded-lg border p-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <AdminDefectDropdown
          ariaLabel={`Defect name: ${finding.id}`}
          className="min-w-44 flex-1"
          value={defectName}
          onSelect={(nextName) => {
            setDefectName(nextName);
            if (nextName !== finding.defectName) onSave({ defectName: nextName });
          }}
        />
        <input
          aria-label={`Qty defect: ${finding.id}`}
          type="number"
          min={1}
          max={100000}
          className={`${inputClass} w-28`}
          placeholder="Qty"
          value={qtyText}
          onChange={(event) => setQtyText(event.target.value)}
          onBlur={saveQty}
        />
      </div>
      <EditablePhotoGallery
        photos={finding.photos}
        label="Photo Defect"
        uploadLabel="Upload"
        maxPhotos={MAX_PHOTOS_PER_FINDING}
        busy={photoBusy}
        onUpload={(file) => onUploadPhoto('FINDING', file)}
        onRemove={onRemovePhoto}
      />
      <input
        aria-label={`Keterangan improvement: ${finding.id}`}
        className={inputClass}
        placeholder="Keterangan Improvement / Perbaikan"
        maxLength={1000}
        value={improvementNotes}
        onChange={(event) => setImprovementNotes(event.target.value)}
        onBlur={() => {
          if (improvementNotes !== (finding.improvementNotes ?? '')) {
            onSave({ improvementNotes });
          }
        }}
      />
      <EditablePhotoGallery
        photos={finding.improvementPhotos ?? []}
        label="Photo Improvement"
        uploadLabel="Upload"
        maxPhotos={MAX_PHOTOS_PER_FINDING}
        busy={photoBusy}
        onUpload={(file) => onUploadPhoto('IMPROVEMENT', file)}
        onRemove={onRemovePhoto}
      />
    </li>
  );
}

function ItemEditor({
  item,
  photoBusy,
  onSave,
  onSaveFinding,
  onUploadItemPhoto,
  onRemoveItemPhoto,
  onUploadFindingPhoto,
  onRemoveFindingPhoto,
}: {
  item: AdminItemDto;
  photoBusy: boolean;
  onSave: (change: object) => void;
  onSaveFinding: (
    findingId: string,
    change: { defectName?: string; qty?: number | null; improvementNotes?: string },
  ) => void;
  onUploadItemPhoto: (kind: 'FINDING' | 'IMPROVEMENT', file: File) => void;
  onRemoveItemPhoto: (photoId: string) => void;
  onUploadFindingPhoto: (findingId: string, kind: 'FINDING' | 'IMPROVEMENT', file: File) => void;
  onRemoveFindingPhoto: (photoId: string) => void;
}) {
  const [remarks, setRemarks] = useState(item.remarks);
  const [supervisor, setSupervisor] = useState(item.supervisor);
  const [improvementNotes, setImprovementNotes] = useState(item.improvementNotes ?? '');
  const canHaveRemarks = item.type !== 'VALIDATION' && item.result === 'NOT_OK';
  const showImprovement = item.type !== 'VALIDATION' && item.result === 'NOT_OK';

  return (
    <li className="border-line space-y-2 border-b py-3 last:border-b-0">
      <p className="text-sm">
        <span className="text-muted">
          {item.startTime}–{item.endTime} · {item.area} · {item.process || '–'} · No {item.number}
          {item.type === 'VALIDATION' && ` · Validasi (${item.findingCount} defect)`}
        </span>
        <span className="mt-1 block font-semibold">{item.title}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Hasil: ${item.title}`}
          className={`${inputClass} max-w-40`}
          value={item.result ?? ''}
          onChange={(event) => onSave({ result: event.target.value || null })}
        >
          {RESULTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {canHaveRemarks && (
          <>
            <input
              aria-label={`Remarks: ${item.title}`}
              className={`${inputClass} min-w-48 flex-1`}
              placeholder="Remarks"
              maxLength={1000}
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              onBlur={() => remarks !== item.remarks && onSave({ remarks })}
            />
            <input
              aria-label={`Pengawas: ${item.title}`}
              className={`${inputClass} min-w-40 sm:max-w-56`}
              placeholder="Nama pengawas"
              maxLength={150}
              value={supervisor}
              onChange={(event) => setSupervisor(event.target.value)}
              onBlur={() => supervisor !== item.supervisor && onSave({ supervisor })}
            />
          </>
        )}
      </div>
      {(showImprovement || item.photos.length > 0) && (
        <EditablePhotoGallery
          photos={item.photos}
          label="Foto Checklist"
          uploadLabel="Upload"
          maxPhotos={MAX_PHOTOS_PER_ITEM}
          busy={photoBusy}
          onUpload={(file) => onUploadItemPhoto('FINDING', file)}
          onRemove={onRemoveItemPhoto}
        />
      )}
      {showImprovement && (
        <div className="space-y-2">
          <input
            aria-label={`Keterangan improvement: ${item.title}`}
            className={inputClass}
            placeholder="Keterangan Improvement / Perbaikan"
            maxLength={1000}
            value={improvementNotes}
            onChange={(event) => setImprovementNotes(event.target.value)}
            onBlur={() =>
              improvementNotes !== (item.improvementNotes ?? '') && onSave({ improvementNotes })
            }
          />
          <EditablePhotoGallery
            photos={item.improvementPhotos ?? []}
            label="Foto Improvement"
            uploadLabel="Upload"
            maxPhotos={MAX_PHOTOS_PER_ITEM}
            busy={photoBusy}
            onUpload={(file) => onUploadItemPhoto('IMPROVEMENT', file)}
            onRemove={onRemoveItemPhoto}
          />
        </div>
      )}
      {item.findings.length > 0 && (
        <ul className="space-y-2">
          {item.findings.map((finding) => (
            <FindingEditor
              key={`${finding.id}:${finding.defectName}:${finding.qty}:${finding.improvementNotes ?? ''}`}
              finding={finding}
              photoBusy={photoBusy}
              onSave={(change) => onSaveFinding(finding.id, change)}
              onUploadPhoto={(kind, file) => onUploadFindingPhoto(finding.id, kind, file)}
              onRemovePhoto={onRemoveFindingPhoto}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function CellMetaEditor({
  cell,
  saving,
  onSave,
}: {
  cell: AdminCellDetailDto;
  saving: boolean;
  onSave: (change: { factoryName: string; cellNumber: number; model: string }) => void;
}) {
  const modelListId = useId();
  const initialCellNumber =
    cell.cellNumber ?? (Number.parseInt(cell.cell.replace(/\D+/g, ''), 10) || 1);
  const [factoryName, setFactoryName] = useState(cell.factory);
  const [cellNumber, setCellNumber] = useState(String(initialCellNumber));
  const [model, setModel] = useState(cell.model);

  const factoriesQuery = useQuery({
    queryKey: ['admin', 'factory-options'],
    queryFn: async ({ signal }) =>
      (await apiRequest<string[]>('/admin/factory-options', { signal })).data,
    staleTime: 10 * 60_000,
  });
  const modelsQuery = useQuery({
    queryKey: ['admin', 'model-options'],
    queryFn: async ({ signal }) =>
      (await apiRequest<string[]>('/admin/model-options', { signal })).data,
    staleTime: 10 * 60_000,
  });

  const factoryOptions = factoriesQuery.data?.length
    ? factoriesQuery.data.includes(factoryName)
      ? factoriesQuery.data
      : [factoryName, ...factoriesQuery.data]
    : [factoryName];

  return (
    <form
      className="border-line bg-canvas grid gap-2 rounded-lg border p-3 sm:grid-cols-4"
      onSubmit={(event) => {
        event.preventDefault();
        const num = Number.parseInt(cellNumber, 10);
        if (!Number.isFinite(num) || num < 1 || num > 99) return;
        onSave({ factoryName, cellNumber: num, model: model.trim() });
      }}
    >
      <div>
        <label htmlFor="edit-cell-factory" className={labelClass}>
          Factory
        </label>
        <select
          id="edit-cell-factory"
          className={inputClass}
          value={factoryName}
          onChange={(e) => setFactoryName(e.target.value)}
        >
          {factoryOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="edit-cell-number" className={labelClass}>
          Cell
        </label>
        <input
          id="edit-cell-number"
          type="number"
          min={1}
          max={99}
          className={inputClass}
          value={cellNumber}
          onChange={(e) => setCellNumber(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="edit-cell-model" className={labelClass}>
          Model
        </label>
        <input
          id="edit-cell-model"
          list={modelListId}
          className={inputClass}
          placeholder="Nama model…"
          maxLength={200}
          value={model}
          onChange={(e) => setModel(e.target.value)}
        />
        <datalist id={modelListId}>
          {(modelsQuery.data ?? []).map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </div>
      <div className="flex items-end">
        <Button type="submit" disabled={saving} className="w-full">
          {saving ? 'Menyimpan…' : 'Simpan Info Cell'}
        </Button>
      </div>
    </form>
  );
}

function CellDetail({
  id,
  mode,
  canEdit = true,
  onClose,
  onView,
  onEdit,
}: {
  id: string;
  mode: 'view' | 'edit';
  canEdit?: boolean;
  onClose: () => void;
  onView: () => void;
  onEdit: () => void;
}) {
  const queryClient = useQueryClient();
  const detail = useAdminDetail<AdminCellDetailDto>('cells', id);
  const changeCell = useAdminMutation((change: object) => adminApi.update('cells', id, change));
  const changeItem = useAdminMutation(({ itemId, change }: { itemId: string; change: object }) =>
    adminApi.update('items', itemId, change),
  );
  const changeFinding = useAdminMutation(
    ({ findingId, change }: { findingId: string; change: object }) =>
      adminApi.update('findings', findingId, change),
  );
  const uploadPhoto = useMutation({
    mutationFn: async ({
      url,
      file,
    }: {
      url: string;
      file: File;
    }) => {
      const form = new FormData();
      form.set('photo', await shrinkImage(file));
      return (await apiRequest<AdminCellDetailDto>(url, { method: 'POST', body: form })).data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });
  const deletePhoto = useMutation({
    mutationFn: async (url: string) =>
      (await apiRequest<AdminCellDetailDto>(url, { method: 'DELETE' })).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });
  const reopen = useAdminMutation(() => adminApi.update('cells', id, { reopen: true }));
  const removeCell = useAdminMutation(() => adminApi.remove('cells', id));
  const removeChecklist = useAdminMutation((checklistId: string) =>
    adminApi.remove('checklists', checklistId),
  );
  const error =
    detail.error ??
    changeCell.error ??
    changeItem.error ??
    changeFinding.error ??
    uploadPhoto.error ??
    deletePhoto.error ??
    reopen.error ??
    removeCell.error ??
    removeChecklist.error;
  const photoBusy = uploadPhoto.isPending || deletePhoto.isPending;
  const cell = detail.data;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'view' ? 'Lihat checklist' : 'Edit checklist'}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
    >
      <div className="border-line bg-surface max-h-[90dvh] w-[min(64rem,100%)] overflow-y-auto rounded-xl border p-5 shadow-xl">
      {detail.isPending ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted">Memuat…</p>
          <ModalCloseButton onClick={onClose} />
        </div>
      ) : !cell ? (
        <div className="flex items-start justify-between gap-3">
          <p role="alert" className="text-fail">
            {errorMessage(detail.error)}
          </p>
          <ModalCloseButton onClick={onClose} />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start gap-3">
            <div className="mr-auto">
              <h3 className="text-lg font-bold">
                {mode === 'view' ? 'Detail Checklist' : 'Edit Checklist'} · {cell.factory} ·{' '}
                {cell.cell}
              </h3>
              <p className="text-muted text-sm">
                {cell.date} · {cell.nik} · {cell.rqc}
              </p>
              <p className="text-sm">
                Model {cell.model || '–'}
                {cell.poNumber ? ` · PO ${cell.poNumber}` : ''}
                {cell.article ? ` · ${cell.article}` : ''}
              </p>
              <p className="mt-1 flex gap-2 text-xs">
                <Badge tone={cell.sent ? 'ok' : 'neutral'}>{cell.sent ? 'Terkirim' : 'Draft'}</Badge>
                <Badge tone="ok">{cell.ok} OK</Badge>
                <Badge tone="fail">{cell.notOk} Not OK</Badge>
                <Badge tone="neutral">{cell.na} NA</Badge>
                {cell.pending > 0 && <Badge tone="info">{cell.pending} belum dinilai</Badge>}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'view' ? (
                canEdit ? <Button onClick={onEdit}>Edit</Button> : null
              ) : (
                <>
                  <Button variant="outline" onClick={onView}>
                    Lihat
                  </Button>
                  {cell.sent && (
                    <Button
                      variant="outline"
                      disabled={reopen.isPending}
                      onClick={() => reopen.mutate()}
                    >
                      Buka kembali
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    className="text-fail"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Hapus Cell ini beserta seluruh isi dan foto defect-nya?\n\n${cell.factory} · ${cell.cell} · ${cell.date}`,
                        )
                      ) {
                        removeCell.mutate(undefined, { onSuccess: onClose });
                      }
                    }}
                  >
                    Hapus Cell
                  </Button>
                  <Button
                    variant="outline"
                    className="text-fail"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Hapus SELURUH checklist ${cell.rqc} tanggal ${cell.date} (semua Cell di dalamnya)?`,
                        )
                      ) {
                        removeChecklist.mutate(cell.checklistId, { onSuccess: onClose });
                      }
                    }}
                  >
                    Hapus semua Cell hari itu
                  </Button>
                </>
              )}
              <ModalCloseButton onClick={onClose} />
            </div>
          </div>

          {mode === 'edit' && (
            <CellMetaEditor
              key={`${cell.id}:${cell.factory}:${cell.cell}:${cell.model}`}
              cell={cell}
              saving={changeCell.isPending}
              onSave={(change) => changeCell.mutate(change)}
            />
          )}
          {error && (
            <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
              {errorMessage(error)}
            </p>
          )}
          {mode === 'edit' && cell.sent && (
            <p className="text-muted text-xs">
              Cell ini sudah dikirim RQC. Perubahan admin langsung tersimpan.
            </p>
          )}

          {mode === 'view' ? (
            <ul className="divide-line divide-y">
              {cell.items.map((item) => (
                <li key={item.id} className="space-y-1 py-3 text-sm">
                  <p className="text-muted text-xs">
                    {item.startTime}–{item.endTime} · {item.area} · {item.process || '–'} · No{' '}
                    {item.number}
                  </p>
                  <p className="font-semibold">{item.title}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      tone={
                        item.result === 'OK'
                          ? 'ok'
                          : item.result === 'NOT_OK'
                            ? 'fail'
                            : 'neutral'
                      }
                    >
                      {item.result ?? 'Belum dipilih'}
                    </Badge>
                    {item.findingCount > 0 && (
                      <span className="text-muted">{item.findingCount} defect finding</span>
                    )}
                  </div>
                  {item.remarks && <p>Remarks: {item.remarks}</p>}
                  {item.supervisor && <p>Pengawas: {item.supervisor}</p>}
                  {item.improvementNotes && <p>Keterangan Improvement: {item.improvementNotes}</p>}
                  <PhotoGallery photos={item.photos} label="Foto checklist" />
                  <PhotoGallery photos={item.improvementPhotos ?? []} label="Foto improvement" />
                  {item.findings.length > 0 && (
                    <div className="bg-fail-soft mt-1.5 space-y-2 rounded-lg p-2.5">
                      <p className="text-fail text-xs font-bold">Defect</p>
                      <ul className="space-y-2">
                        {item.findings.map((finding) => (
                          <li key={finding.id} className="text-xs">
                            <p className="font-semibold">
                              {finding.defectName || '–'} · Qty defect: {finding.qty ?? '–'}
                            </p>
                            {finding.improvementNotes && (
                              <p className="mt-0.5">
                                Keterangan Improvement: {finding.improvementNotes}
                              </p>
                            )}
                            <PhotoGallery
                              photos={finding.photos}
                              label={`Foto defect ${finding.defectName || 'temuan'}`}
                            />
                            <PhotoGallery
                              photos={finding.improvementPhotos ?? []}
                              label={`Foto improvement ${finding.defectName || 'temuan'}`}
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <ul>
              {cell.items.map((item) => (
                <ItemEditor
                  key={`${item.id}:${item.result}:${item.remarks}:${item.supervisor}:${item.improvementNotes ?? ''}`}
                  item={item}
                  photoBusy={photoBusy}
                  onSave={(change) => changeItem.mutate({ itemId: item.id, change })}
                  onSaveFinding={(findingId, change) =>
                    changeFinding.mutate({ findingId, change })
                  }
                  onUploadItemPhoto={(kind, file) =>
                    uploadPhoto.mutate({ url: `/admin/items/${item.id}/photos?kind=${kind}`, file })
                  }
                  onRemoveItemPhoto={(photoId) =>
                    deletePhoto.mutate(`/admin/item-photos/${photoId}`)
                  }
                  onUploadFindingPhoto={(findingId, kind, file) =>
                    uploadPhoto.mutate({
                      url: `/admin/findings/${findingId}/photos?kind=${kind}`,
                      file,
                    })
                  }
                  onRemoveFindingPhoto={(photoId) =>
                    deletePhoto.mutate(`/admin/photos/${photoId}`)
                  }
                />
              ))}
            </ul>
          )}
        </div>
      )}
      </div>
    </div>,
    document.body,
  );
}

type SortField =
  | 'date'
  | 'factory'
  | 'cell'
  | 'nik'
  | 'rqc'
  | 'model'
  | 'ok'
  | 'notOk'
  | 'na'
  | 'pending'
  | 'status';

const TABLE_COLUMNS: { key: SortField; label: string }[] = [
  { key: 'date', label: 'Tanggal' },
  { key: 'factory', label: 'Factory' },
  { key: 'cell', label: 'Cell' },
  { key: 'nik', label: 'NIK' },
  { key: 'rqc', label: 'RQC' },
  { key: 'model', label: 'Model' },
  { key: 'ok', label: 'OK' },
  { key: 'notOk', label: 'Not OK' },
  { key: 'na', label: 'NA' },
  { key: 'pending', label: 'Belum' },
  { key: 'status', label: 'Status' },
];

const COLUMN_FILTER_PARAMS: Record<SortField, string> = {
  date: 'filterDate',
  factory: 'filterFactory',
  cell: 'filterCell',
  nik: 'filterNik',
  rqc: 'filterRqc',
  model: 'filterModel',
  ok: 'filterOk',
  notOk: 'filterNotOk',
  na: 'filterNa',
  pending: 'filterPending',
  status: 'filterStatus',
};
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export function ChecklistsPage() {
  const me = useMe();
  const canEdit = me.data?.role !== 'SPV';
  const [filters, setFilters] = useState({ from: '', to: '', factory: '', status: 'all', q: '' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [columnFilters, setColumnFilters] = useState<
    Record<SortField, string[] | null>
  >({
    date: null,
    factory: null,
    cell: null,
    nik: null,
    rqc: null,
    model: null,
    ok: null,
    notOk: null,
    na: null,
    pending: null,
    status: null,
  });
  const [openFilterKey, setOpenFilterKey] = useState<SortField | null>(null);
  const [openFilterAnchor, setOpenFilterAnchor] = useState<HTMLElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkNotice, setBulkNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [openCell, setOpenCell] = useState<{
    id: string;
    mode: 'view' | 'edit';
  } | null>(null);
  const pageCheckboxRef = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState<{ sortBy: SortField; sortOrder: 'asc' | 'desc' }>({
    sortBy: 'date',
    sortOrder: 'desc',
  });
  const params: Params = {
    ...filters,
    ...Object.fromEntries(
      TABLE_COLUMNS.map(({ key }) => [
        COLUMN_FILTER_PARAMS[key],
        columnFilters[key] === null ? undefined : JSON.stringify(columnFilters[key]),
      ]),
    ),
    ...sort,
    page,
    limit: pageSize,
  };
  const list = useAdminPage<AdminCellRowDto>('cells', params);
  const facets = useAdminChecklistFacets(openFilterKey, params);
  const rows = list.data?.items ?? [];
  const meta = list.data?.meta;
  const allVisibleSelected =
    rows.length > 0 && rows.every((row) => selectedIds.has(row.id));
  const someVisibleSelected = rows.some((row) => selectedIds.has(row.id));
  const set = (key: keyof typeof filters, value: string) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
    setSelectedIds(new Set());
  };
  const sortBy = (key: SortField) => {
    setSort((current) => ({
      sortBy: key,
      sortOrder: current.sortBy === key && current.sortOrder === 'asc' ? 'desc' : 'asc',
    }));
    setPage(1);
  };
  const filterOptions = (facets.data ?? []).map((option) => ({
    ...option,
    label:
      openFilterKey === 'date'
        ? new Intl.DateTimeFormat('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          }).format(new Date(`${option.value}T00:00:00Z`))
        : option.value,
  }));
  const queryClient = useQueryClient();
  const importInputRef = useRef<HTMLInputElement>(null);
  const importChecklist = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.set('file', file);
      return (await apiRequest<ImportResultDto>('/admin/cells/import', { method: 'POST', body: form })).data;
    },
    onSuccess: async (res) => {
      setBulkNotice({
        text: `Import checklist selesai: ${res.added} cell ditambah, ${res.updated} point diperbarui, ${res.skipped} baris dilewati.`,
        error: false,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'cells'] });
    },
    onError: (err) => {
      setBulkNotice({ text: errorMessage(err), error: true });
    },
    onSettled: () => {
      if (importInputRef.current) importInputRef.current.value = '';
    },
  });

  const removeSelected = useAdminMutation(async (ids: string[]) => {
    const results = await Promise.allSettled(ids.map((id) => adminApi.remove('cells', id)));
    return {
      completed: results.filter((result) => result.status === 'fulfilled').length,
      failures: results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason] : [],
      ),
    };
  });

  useEffect(() => {
    if (pageCheckboxRef.current) {
      pageCheckboxRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected]);

  const togglePageSelection = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const row of rows) {
        if (allVisibleSelected) next.delete(row.id);
        else next.add(row.id);
      }
      return next;
    });
  };

  const deleteSelected = () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    if (!window.confirm(`Hapus ${ids.length} Cell beserta seluruh item dan foto defect-nya?`)) {
      return;
    }
    setBulkNotice(null);
    removeSelected.mutate(ids, {
      onSuccess: ({ completed, failures }) => {
        setSelectedIds(new Set());
        setPage(1);
        setBulkNotice({
          text: failures.length
            ? `${completed} Cell dihapus, ${failures.length} gagal: ${errorMessage(failures[0])}`
            : `${completed} Cell berhasil dihapus.`,
          error: failures.length > 0,
        });
      },
    });
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="mr-auto text-xl font-bold">Data Checklist</h2>
        {canEdit && selectedIds.size > 0 && (
          <Button
            variant="outline"
            className="text-fail"
            disabled={removeSelected.isPending}
            onClick={deleteSelected}
          >
            {removeSelected.isPending ? 'Menghapus…' : `Hapus dipilih (${selectedIds.size})`}
          </Button>
        )}
        <Button asChild variant="outline">
          <a href={exportUrl('cells-export', filters)}>Ekspor CSV</a>
        </Button>
        <Button asChild variant="outline">
          <a href={exportUrl('cells-export-xlsx', filters)}>Ekspor Excel</a>
        </Button>
        <Button asChild variant="outline">
          <a href={exportUrl('cells-export-pdf', filters)}>Ekspor PDF</a>
        </Button>
      </div>

      {canEdit && (
        <div className="border-line bg-surface flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm">
        <span className="font-semibold">Import Checklist (CSV / Excel)</span>
        <input
          ref={importInputRef}
          type="file"
          accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          aria-label="Import file checklist"
          disabled={importChecklist.isPending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) importChecklist.mutate(file);
          }}
        />
        <Button asChild variant="outline" className="min-h-9 px-3 text-xs">
          <a href={exportUrl('cells-template', { format: 'xlsx' })}>Template Excel</a>
        </Button>
        <Button asChild variant="outline" className="min-h-9 px-3 text-xs">
          <a href={exportUrl('cells-template', { format: 'csv' })}>Template CSV</a>
        </Button>
        {importChecklist.isPending && <span className="text-muted">Mengimpor…</span>}
        </div>
      )}

      <div className="border-line bg-surface grid gap-3 rounded-xl border p-3 sm:grid-cols-5">
        <div>
          <label htmlFor="f-from" className={labelClass}>
            Dari
          </label>
          <input
            id="f-from"
            type="date"
            className={inputClass}
            value={filters.from}
            onChange={(e) => set('from', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="f-to" className={labelClass}>
            Sampai
          </label>
          <input
            id="f-to"
            type="date"
            className={inputClass}
            value={filters.to}
            onChange={(e) => set('to', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="f-factory" className={labelClass}>
            Factory
          </label>
          <select
            id="f-factory"
            className={inputClass}
            value={filters.factory}
            onChange={(e) => set('factory', e.target.value)}
          >
            <option value="">Semua</option>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={`Factory ${n}`}>{`Factory ${n}`}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-status" className={labelClass}>
            Status
          </label>
          <select
            id="f-status"
            className={inputClass}
            value={filters.status}
            onChange={(e) => set('status', e.target.value)}
          >
            <option value="all">Semua</option>
            <option value="sent">Terkirim</option>
            <option value="draft">Draft</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-q" className={labelClass}>
            NIK / nama / Model
          </label>
          <input
            id="f-q"
            type="search"
            className={inputClass}
            value={filters.q}
            onChange={(e) => set('q', e.target.value)}
          />
        </div>
      </div>

      {list.error && (
        <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
          {errorMessage(list.error)}
        </p>
      )}
      {bulkNotice && (
        <p
          role={bulkNotice.error ? 'alert' : 'status'}
          className={
            bulkNotice.error
              ? 'bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm'
              : 'bg-ok-soft text-ok rounded-lg px-3 py-2 text-sm'
          }
        >
          {bulkNotice.text}
        </p>
      )}

      {openCell && (
        <CellDetail
          key={openCell.id}
          id={openCell.id}
          mode={openCell.mode}
          canEdit={canEdit}
          onClose={() => {
            setOpenCell(null);
            setPage(1);
            setSelectedIds(new Set());
          }}
          onView={() => setOpenCell({ id: openCell.id, mode: 'view' })}
          onEdit={() => setOpenCell({ id: openCell.id, mode: 'edit' })}
        />
      )}

      <div className="border-line bg-surface overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="bg-canvas text-muted text-xs uppercase">
            <tr>
              {canEdit && (
                <th className="w-10 px-3 py-2">
                  <input
                    ref={pageCheckboxRef}
                    type="checkbox"
                    aria-label="Pilih semua pada halaman"
                    checked={allVisibleSelected}
                    onChange={togglePageSelection}
                  />
                </th>
              )}
              {TABLE_COLUMNS.map(({ key, label }) => (
                <th
                  key={key}
                  aria-sort={
                    sort.sortBy === key
                      ? sort.sortOrder === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="relative px-3 py-2 font-semibold whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-ink"
                      onClick={() => sortBy(key)}
                    >
                      {label}
                      <span
                        aria-hidden="true"
                        className={sort.sortBy === key ? 'text-accent' : 'text-muted'}
                      >
                        {sort.sortBy === key ? (sort.sortOrder === 'asc' ? '↑' : '↓') : '↕'}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Filter ${label}`}
                      aria-expanded={openFilterKey === key}
                      onClick={(event) => {
                        if (openFilterKey === key) {
                          setOpenFilterKey(null);
                          setOpenFilterAnchor(null);
                        } else {
                          setOpenFilterKey(key);
                          setOpenFilterAnchor(event.currentTarget);
                        }
                      }}
                      className={
                        columnFilters[key] !== null
                          ? 'text-accent'
                          : 'text-muted hover:text-ink'
                      }
                    >
                      <svg
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                        className="size-3 fill-current"
                      >
                        <path d="M1 2h14L9.5 8v4.5l-3 1V8L1 2Z" />
                      </svg>
                    </button>
                  </div>
                  {openFilterKey === key && (
                    <ColumnFilterMenu
                      key={`${key}-${facets.isPending}`}
                      header={label}
                      options={filterOptions}
                      selectedValues={columnFilters[key]}
                      currentSort={sort.sortBy === key ? sort.sortOrder : null}
                      anchorElement={openFilterAnchor}
                      loading={facets.isPending}
                      loadError={facets.error}
                      onSort={(order) => {
                        setSort({ sortBy: key, sortOrder: order });
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                      onCancel={() => {
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                      onApply={(values) => {
                        setColumnFilters((current) => ({ ...current, [key]: values }));
                        setPage(1);
                        setSelectedIds(new Set());
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                    />
                  )}
                </th>
              ))}
              <th className="px-3 py-2">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {list.isPending && (
              <tr>
                <td className="text-muted px-3 py-4" colSpan={TABLE_COLUMNS.length + (canEdit ? 2 : 1)}>
                  Memuat…
                </td>
              </tr>
            )}
            {!list.isPending && rows.length === 0 && (
              <tr>
                <td className="text-muted px-3 py-4" colSpan={TABLE_COLUMNS.length + (canEdit ? 2 : 1)}>
                  Tidak ada data.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id} className={row.id === openCell?.id ? 'bg-accent-soft' : undefined}>
                {canEdit && (
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Pilih ${row.factory} · ${row.cell} · ${row.date}`}
                      checked={selectedIds.has(row.id)}
                      onChange={() =>
                        setSelectedIds((current) => {
                          const next = new Set(current);
                          if (next.has(row.id)) next.delete(row.id);
                          else next.add(row.id);
                          return next;
                        })
                      }
                    />
                  </td>
                )}
                <td className="px-3 py-2 whitespace-nowrap">{row.date}</td>
                <td className="px-3 py-2 whitespace-nowrap">{row.factory}</td>
                <td className="px-3 py-2 whitespace-nowrap">{row.cell}</td>
                <td className="px-3 py-2">{row.nik}</td>
                <td className="px-3 py-2">{row.rqc}</td>
                <td className="px-3 py-2">{row.model || '–'}</td>
                <td className="text-ok px-3 py-2 font-semibold">{row.ok}</td>
                <td className="text-fail px-3 py-2 font-semibold">{row.notOk}</td>
                <td className="px-3 py-2">{row.na}</td>
                <td className="px-3 py-2">{row.pending}</td>
                <td className="px-3 py-2">
                  <Badge tone={row.sent ? 'ok' : 'neutral'}>
                    {row.sent ? 'Terkirim' : 'Draft'}
                  </Badge>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <div className="flex gap-1.5">
                    <AdminActionButton
                      onClick={() => setOpenCell({ id: row.id, mode: 'view' })}
                    >
                      Lihat
                    </AdminActionButton>
                    {canEdit && (
                      <AdminActionButton
                        onClick={() => setOpenCell({ id: row.id, mode: 'edit' })}
                      >
                        Edit
                      </AdminActionButton>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2">
          <label htmlFor="checklist-page-size" className="text-muted">
            Tampilkan
          </label>
          <select
            id="checklist-page-size"
            aria-label="Jumlah data per halaman"
            className={`${inputClass} w-20`}
            value={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <span className="text-muted">
            {meta
              ? meta.total === 0
                ? '0 Cell'
                : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, meta.total)} dari ${meta.total} Cell`
              : 'Memuat data…'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted">
            Halaman {page} dari {Math.max(meta?.totalPages ?? 0, 1)}
          </span>
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Sebelumnya
          </Button>
          <Button
            variant="outline"
            disabled={!meta || page >= meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </section>
  );
}

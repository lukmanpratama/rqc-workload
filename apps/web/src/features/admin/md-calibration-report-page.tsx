import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  MdCalibrationAdminDto,
  MdCalibrationAdminOptionsDto,
  MdCalibrationAdminSlotDto,
  MdCalibrationPointSummaryDto,
  MdCalibrationResult,
  MdCalibrationSlotStatus,
  MdMachineCondition,
  PaginationMeta,
} from '@rqc/shared';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { exportUrl } from '@/features/admin/admin-api';
import { AdminActionButton, ModalCloseButton } from '@/features/admin/admin-ui';
import { ColumnFilterMenu } from '@/features/admin/master-manager';
import { useMe } from '@/features/auth/use-auth';
import { apiRequest, apiUrl, errorMessage } from '@/lib/api-client';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

type MdSortKey = 'date' | 'serialNumber' | 'factory' | 'rqc' | 'status';

interface FacetOption {
  value: string;
  label?: string;
  count: number;
}

interface MdCalibrationFacetsDto {
  dates: FacetOption[];
  serials: FacetOption[];
  factories: FacetOption[];
  rqcs: FacetOption[];
  statuses: FacetOption[];
}

const FILTERABLE_COLUMNS: { key: MdSortKey; label: string }[] = [
  { key: 'date', label: 'Tanggal' },
  { key: 'serialNumber', label: 'Serial Number' },
  { key: 'factory', label: 'Factory / Cell' },
  { key: 'rqc', label: 'RQC' },
];

const INITIAL_COLUMN_FILTERS: Record<MdSortKey, string[] | null> = {
  date: null,
  serialNumber: null,
  factory: null,
  rqc: null,
  status: null,
};

const SLOT_OPTIONS = Array.from({ length: 10 }, (_, index) => {
  const start = 7 + index;
  return {
    number: index + 1,
    label: `${String(start).padStart(2, '0')}:00–${String(start + 1).padStart(2, '0')}:00`,
  };
});

interface CalibrationPage {
  items: MdCalibrationAdminDto[];
  meta: PaginationMeta;
}

interface SlotFormState {
  status: MdCalibrationSlotStatus;
  acrylic: MdCalibrationResult | '';
  ferrous: MdCalibrationResult | '';
  ferrousAcrylic: MdCalibrationResult | '';
  nonFerrous: MdCalibrationResult | '';
  conditionalMachine: MdMachineCondition | '';
  remarks: string;
}

interface CreateFormState extends SlotFormState {
  machineId: string;
  userId: string;
  date: string;
  slotNumber: number;
}

function todayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function value(text: string | null | undefined): string {
  return text?.trim() || '—';
}

function resultText(result: string | null): string {
  if (result === 'NOT_OK') return 'NOT OK';
  return result ?? '—';
}

function statusLabel(status: MdCalibrationSlotStatus): string {
  if (status === 'SUBMITTED') return 'Selesai';
  if (status === 'IN_PROGRESS') return 'Berjalan';
  return 'Belum dimulai';
}

function statusTone(status: MdCalibrationSlotStatus): 'ok' | 'info' | 'neutral' {
  if (status === 'SUBMITTED') return 'ok';
  if (status === 'IN_PROGRESS') return 'info';
  return 'neutral';
}

function formatScannedAt(iso: string | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

function PointSummaryCell({
  summary,
  totalSlots,
  okLabel,
  failLabel,
}: {
  summary: MdCalibrationPointSummaryDto;
  totalSlots: number;
  okLabel: string;
  failLabel: string;
}) {
  if (summary.filled === 0) return <span className="text-muted">—</span>;
  if (summary.fail > 0) {
    return (
      <span className="text-fail font-semibold">
        {summary.fail} {failLabel}
        {summary.pass > 0 ? ` · ${summary.pass} ${okLabel}` : ''}
      </span>
    );
  }
  return (
    <span className="text-ok font-semibold">
      {okLabel} ({summary.pass}/{totalSlots})
    </span>
  );
}

function emptyCreateForm(): CreateFormState {
  return {
    machineId: '',
    userId: '',
    date: todayDateString(),
    slotNumber: 1,
    status: 'NOT_STARTED',
    acrylic: '',
    ferrous: '',
    ferrousAcrylic: '',
    nonFerrous: '',
    conditionalMachine: '',
    remarks: '',
  };
}

function slotFormFromRow(slot: MdCalibrationAdminSlotDto): SlotFormState {
  return {
    status: slot.status,
    acrylic: slot.acrylic ?? '',
    ferrous: slot.ferrous ?? '',
    ferrousAcrylic: slot.ferrousAcrylic ?? '',
    nonFerrous: slot.nonFerrous ?? '',
    conditionalMachine: slot.conditionalMachine ?? '',
    remarks: slot.remarks,
  };
}

function validateSlotForm(form: SlotFormState) {
  const missingSubmittedPoints =
    form.status === 'SUBMITTED' &&
    (!form.acrylic ||
      !form.ferrous ||
      !form.ferrousAcrylic ||
      !form.nonFerrous ||
      !form.conditionalMachine);
  const missingRemarks =
    form.status === 'SUBMITTED' &&
    form.conditionalMachine === 'NOT_OK' &&
    !form.remarks.trim();
  return { missingSubmittedPoints, missingRemarks };
}

function SlotEditorRow({
  slot,
  onSaved,
}: {
  slot: MdCalibrationAdminSlotDto;
  onSaved: (updatedSession: MdCalibrationAdminDto, message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<SlotFormState>(() => slotFormFromRow(slot));
  const { missingSubmittedPoints, missingRemarks } = validateSlotForm(form);

  const saveSlot = useMutation({
    mutationFn: async () =>
      (
        await apiRequest<MdCalibrationAdminDto>(`/admin/md-calibrations/slots/${slot.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: form.status,
            acrylic: form.acrylic || null,
            ferrous: form.ferrous || null,
            ferrousAcrylic: form.ferrousAcrylic || null,
            nonFerrous: form.nonFerrous || null,
            conditionalMachine: form.conditionalMachine || null,
            remarks: form.conditionalMachine === 'OK' ? '' : form.remarks,
          }),
        })
      ).data,
    onSuccess: async (updatedSession) => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'md-calibrations'] });
      setOpen(false);
      onSaved(updatedSession, `Jadwal ${slot.startTime}–${slot.endTime} diperbarui.`);
    },
  });

  return (
    <li className="border-line rounded-lg border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm"
      >
        <span className="font-semibold">
          {slot.startTime}–{slot.endTime}
        </span>
        <span className="flex items-center gap-2">
          <Badge tone={statusTone(slot.status)}>{statusLabel(slot.status)}</Badge>
          <span className="text-accent text-xs font-semibold">{open ? 'Tutup' : 'Ubah jam'}</span>
        </span>
      </button>

      {open && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            saveSlot.mutate();
          }}
          className="border-line grid gap-3 border-t p-3 sm:grid-cols-2"
        >
          <div>
            <label htmlFor={`slot-status-${slot.id}`} className={labelClass}>
              Status
            </label>
            <select
              id={`slot-status-${slot.id}`}
              className={inputClass}
              value={form.status}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  status: event.target.value as MdCalibrationSlotStatus,
                }))
              }
            >
              <option value="NOT_STARTED">Belum dimulai</option>
              <option value="IN_PROGRESS">Berjalan</option>
              <option value="SUBMITTED">Selesai</option>
            </select>
          </div>

          {(
            [
              ['acrylic', 'Acrylic'],
              ['ferrous', 'Ferrous'],
              ['ferrousAcrylic', 'Ferrous & Acrylic'],
              ['nonFerrous', 'Non Ferrous'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`slot-${key}-${slot.id}`} className={labelClass}>
                {label}
              </label>
              <select
                id={`slot-${key}-${slot.id}`}
                className={inputClass}
                value={form[key]}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    [key]: event.target.value as MdCalibrationResult | '',
                  }))
                }
              >
                <option value="">Belum diisi</option>
                <option value="PASS">PASS</option>
                <option value="FAIL">FAIL</option>
              </select>
            </div>
          ))}

          <div>
            <label htmlFor={`slot-cond-${slot.id}`} className={labelClass}>
              Conditional Machine
            </label>
            <select
              id={`slot-cond-${slot.id}`}
              className={inputClass}
              value={form.conditionalMachine}
              onChange={(event) => {
                const next = event.target.value as MdMachineCondition | '';
                setForm((current) => ({
                  ...current,
                  conditionalMachine: next,
                  remarks: next === 'OK' ? '' : current.remarks,
                }));
              }}
            >
              <option value="">Belum diisi</option>
              <option value="OK">OK</option>
              <option value="NOT_OK">NOT OK</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor={`slot-remarks-${slot.id}`} className={labelClass}>
              Remarks
            </label>
            <textarea
              id={`slot-remarks-${slot.id}`}
              maxLength={1000}
              rows={2}
              className={inputClass}
              value={form.remarks}
              onChange={(event) =>
                setForm((current) => ({ ...current, remarks: event.target.value }))
              }
            />
          </div>

          {saveSlot.error && (
            <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-xs sm:col-span-2">
              {errorMessage(saveSlot.error)}
            </p>
          )}
          {missingSubmittedPoints && (
            <p className="text-fail text-xs sm:col-span-2">
              Lengkapi seluruh 5 poin kalibrasi untuk status Selesai.
            </p>
          )}
          {missingRemarks && (
            <p className="text-fail text-xs sm:col-span-2">
              Remarks wajib diisi jika Conditional Machine NOT OK.
            </p>
          )}

          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button
              type="submit"
              disabled={saveSlot.isPending || missingSubmittedPoints || missingRemarks}
            >
              {saveSlot.isPending ? 'Menyimpan…' : 'Simpan Jam'}
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

function CalibrationDialog({
  modal,
  onClose,
  onSwitchToEdit,
  onUpdatedRow,
  onCreated,
}: {
  modal:
    | { mode: 'create' }
    | { mode: 'view'; row: MdCalibrationAdminDto }
    | { mode: 'edit'; row: MdCalibrationAdminDto };
  onClose: () => void;
  onSwitchToEdit: (row: MdCalibrationAdminDto) => void;
  onUpdatedRow: (row: MdCalibrationAdminDto, message: string) => void;
  onCreated: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CreateFormState>(() => emptyCreateForm());
  const [slotNotice, setSlotNotice] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ['admin', 'md-calibrations', 'options'],
    enabled: modal.mode === 'create',
    queryFn: async ({ signal }) =>
      (
        await apiRequest<MdCalibrationAdminOptionsDto>('/admin/md-calibrations/options', {
          signal,
        })
      ).data,
  });

  const machineId = form.machineId || (optionsQuery.data?.machines[0]?.id ?? '');
  const userId = form.userId || (optionsQuery.data?.users[0]?.id ?? '');
  const { missingSubmittedPoints, missingRemarks } = validateSlotForm(form);

  const createMutation = useMutation({
    mutationFn: async () =>
      apiRequest<MdCalibrationAdminDto>('/admin/md-calibrations', {
        method: 'POST',
        body: JSON.stringify({
          machineId,
          userId,
          date: form.date,
          slotNumber: form.slotNumber,
          status: form.status,
          acrylic: form.acrylic || null,
          ferrous: form.ferrous || null,
          ferrousAcrylic: form.ferrousAcrylic || null,
          nonFerrous: form.nonFerrous || null,
          conditionalMachine: form.conditionalMachine || null,
          remarks: form.conditionalMachine === 'OK' ? '' : form.remarks,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'md-calibrations'] });
      onCreated('Data kalibrasi MD ditambahkan.');
    },
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="md-calibration-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="border-line bg-surface text-ink max-h-[90dvh] w-[min(64rem,100%)] overflow-y-auto rounded-xl border p-5 shadow-xl">
      {modal.mode === 'view' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 id="md-calibration-dialog-title" className="text-lg font-bold">
                Detail Kalibrasi · {modal.row.serialNumber}
              </h3>
              <p className="text-muted text-sm">
                {modal.row.date} · {modal.row.rqcName} ({modal.row.rqcNik}) ·{' '}
                {modal.row.completedSlots} / {modal.row.totalSlots} jam selesai
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={statusTone(modal.row.status)}>{statusLabel(modal.row.status)}</Badge>
              <ModalCloseButton onClick={onClose} />
            </div>
          </div>

          <dl className="border-line bg-canvas/50 grid gap-3 rounded-xl border p-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted text-xs font-semibold">Waktu Scan QR</dt>
              <dd className="mt-0.5 font-medium">{formatScannedAt(modal.row.scannedAt)}</dd>
            </div>
            <div>
              <dt className="text-muted text-xs font-semibold">Type Mesin</dt>
              <dd className="mt-0.5">{value(modal.row.typeMesin)}</dd>
            </div>
            <div>
              <dt className="text-muted text-xs font-semibold">Area Calibration</dt>
              <dd className="mt-0.5">{value(modal.row.areaCalibration)}</dd>
            </div>
            <div>
              <dt className="text-muted text-xs font-semibold">Factory / Cell</dt>
              <dd className="mt-0.5">
                {value(modal.row.factory)} / {value(modal.row.cell)}
              </dd>
            </div>
            <div>
              <dt className="text-muted text-xs font-semibold">Building</dt>
              <dd className="mt-0.5">{value(modal.row.building)}</dd>
            </div>
            <div>
              <dt className="text-muted text-xs font-semibold">QR Code</dt>
              <dd className="mt-0.5">{modal.row.qrCode}</dd>
            </div>
          </dl>

          <div className="border-line overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead className="bg-canvas text-muted">
                <tr>
                  {[
                    'Jam',
                    'Acrylic',
                    'Ferrous',
                    'Ferrous & Acrylic',
                    'Non Ferrous',
                    'Conditional Machine',
                    'Remarks',
                    'Foto',
                    'Status',
                  ].map((heading) => (
                    <th key={heading} className="border-line border-b px-3 py-2.5 font-semibold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {modal.row.slots.map((slot) => (
                  <tr key={slot.id} className="border-line border-b align-top last:border-0">
                    <td className="whitespace-nowrap px-3 py-2.5 font-semibold">
                      {slot.startTime}–{slot.endTime}
                    </td>
                    <td className="px-3 py-2.5">{resultText(slot.acrylic)}</td>
                    <td className="px-3 py-2.5">{resultText(slot.ferrous)}</td>
                    <td className="px-3 py-2.5">{resultText(slot.ferrousAcrylic)}</td>
                    <td className="px-3 py-2.5">{resultText(slot.nonFerrous)}</td>
                    <td className="px-3 py-2.5">{resultText(slot.conditionalMachine)}</td>
                    <td className="max-w-48 whitespace-pre-wrap px-3 py-2.5">
                      {value(slot.remarks)}
                    </td>
                    <td className="px-3 py-2.5">
                      {slot.photos.length > 0 ? (
                        <ul className="flex flex-wrap gap-1.5">
                          {slot.photos.map((photoId) => (
                            <li key={photoId}>
                              <a
                                href={apiUrl(`/admin/md-calibrations/photos/${photoId}`)}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <img
                                  src={apiUrl(`/admin/md-calibrations/photos/${photoId}`)}
                                  alt={`Foto checklist ${modal.row.serialNumber}`}
                                  className="border-line size-12 rounded border object-cover"
                                />
                              </a>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={statusTone(slot.status)}>{statusLabel(slot.status)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => onSwitchToEdit(modal.row)}>Ubah</Button>
            <Button variant="outline" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      ) : modal.mode === 'edit' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 id="md-calibration-dialog-title" className="text-lg font-bold">
                Ubah Kalibrasi · {modal.row.serialNumber}
              </h3>
              <p className="text-muted text-sm">
                {modal.row.date} · {modal.row.rqcName} ({modal.row.rqcNik}) · Pilih jam untuk mengubah hasil.
              </p>
            </div>
            <ModalCloseButton onClick={onClose} />
          </div>

          {slotNotice && (
            <p role="status" className="bg-ok-soft text-ok rounded-lg px-3 py-2 text-sm">
              {slotNotice}
            </p>
          )}

          <ul className="space-y-2">
            {modal.row.slots.map((slot) => (
              <SlotEditorRow
                key={`${slot.id}-${slot.status}-${slot.remarks}`}
                slot={slot}
                onSaved={(updatedSession, message) => {
                  setSlotNotice(message);
                  onUpdatedRow(updatedSession, message);
                }}
              />
            ))}
          </ul>
        </div>
      ) : (
        <form onSubmit={submitCreate} className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-start justify-between gap-3 sm:col-span-2">
            <h3 id="md-calibration-dialog-title" className="text-lg font-bold">
              Tambah Data Kalibrasi MD
            </h3>
            <ModalCloseButton onClick={onClose} />
          </div>

          <div>
            <label htmlFor="mc-machine" className={labelClass}>
              Mesin Metal Detector
            </label>
            <select
              id="mc-machine"
              required
              className={inputClass}
              value={machineId}
              onChange={(event) =>
                setForm((current) => ({ ...current, machineId: event.target.value }))
              }
            >
              {optionsQuery.isPending && <option value="">Memuat mesin…</option>}
              {optionsQuery.data?.machines.map((machine) => (
                <option key={machine.id} value={machine.id}>
                  {machine.serialNumber}
                  {machine.factory ? ` · ${machine.factory}` : ''}
                  {machine.cell ? ` / ${machine.cell}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="mc-user" className={labelClass}>
              RQC
            </label>
            <select
              id="mc-user"
              required
              className={inputClass}
              value={userId}
              onChange={(event) =>
                setForm((current) => ({ ...current, userId: event.target.value }))
              }
            >
              {optionsQuery.isPending && <option value="">Memuat user RQC…</option>}
              {optionsQuery.data?.users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} ({user.nik})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="mc-date" className={labelClass}>
              Tanggal
            </label>
            <input
              id="mc-date"
              type="date"
              required
              className={inputClass}
              value={form.date}
              onChange={(event) =>
                setForm((current) => ({ ...current, date: event.target.value }))
              }
            />
          </div>
          <div>
            <label htmlFor="mc-slot" className={labelClass}>
              Jam Kalibrasi Awal
            </label>
            <select
              id="mc-slot"
              className={inputClass}
              value={form.slotNumber}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  slotNumber: Number(event.target.value),
                }))
              }
            >
              {SLOT_OPTIONS.map((slot) => (
                <option key={slot.number} value={slot.number}>
                  {slot.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mc-status" className={labelClass}>
              Status Jam Awal
            </label>
            <select
              id="mc-status"
              className={inputClass}
              value={form.status}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  status: event.target.value as MdCalibrationSlotStatus,
                }))
              }
            >
              <option value="NOT_STARTED">Belum dimulai</option>
              <option value="IN_PROGRESS">Berjalan</option>
              <option value="SUBMITTED">Selesai</option>
            </select>
          </div>

          {(
            [
              ['acrylic', 'Acrylic'],
              ['ferrous', 'Ferrous'],
              ['ferrousAcrylic', 'Ferrous & Acrylic'],
              ['nonFerrous', 'Non Ferrous'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`mc-${key}`} className={labelClass}>
                {label}
              </label>
              <select
                id={`mc-${key}`}
                className={inputClass}
                value={form[key]}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    [key]: event.target.value as MdCalibrationResult | '',
                  }))
                }
              >
                <option value="">Belum diisi</option>
                <option value="PASS">PASS</option>
                <option value="FAIL">FAIL</option>
              </select>
            </div>
          ))}

          <div>
            <label htmlFor="mc-conditional" className={labelClass}>
              Conditional Machine
            </label>
            <select
              id="mc-conditional"
              className={inputClass}
              value={form.conditionalMachine}
              onChange={(event) => {
                const next = event.target.value as MdMachineCondition | '';
                setForm((current) => ({
                  ...current,
                  conditionalMachine: next,
                  remarks: next === 'OK' ? '' : current.remarks,
                }));
              }}
            >
              <option value="">Belum diisi</option>
              <option value="OK">OK</option>
              <option value="NOT_OK">NOT OK</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="mc-remarks" className={labelClass}>
              Remarks
            </label>
            <textarea
              id="mc-remarks"
              maxLength={1000}
              rows={2}
              className={inputClass}
              value={form.remarks}
              onChange={(event) =>
                setForm((current) => ({ ...current, remarks: event.target.value }))
              }
              placeholder="Catatan temuan (wajib diisi jika Conditional Machine NOT OK dan status Selesai)"
            />
          </div>

          {(createMutation.error || optionsQuery.error) && (
            <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm sm:col-span-2">
              {errorMessage(createMutation.error ?? optionsQuery.error)}
            </p>
          )}
          {missingSubmittedPoints && (
            <p className="text-fail text-xs sm:col-span-2">
              Lengkapi seluruh 5 poin kalibrasi untuk menyimpan dengan status Selesai.
            </p>
          )}
          {missingRemarks && (
            <p className="text-fail text-xs sm:col-span-2">
              Remarks wajib diisi jika Conditional Machine NOT OK.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
            <Button
              type="submit"
              disabled={
                createMutation.isPending ||
                missingSubmittedPoints ||
                missingRemarks ||
                !machineId ||
                !userId
              }
            >
              {createMutation.isPending ? 'Menyimpan…' : 'Simpan'}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
          </div>
        </form>
      )}
      </div>
    </div>,
    document.body,
  );
}

export function MdCalibrationReportPage() {
  const me = useMe();
  const canEdit = me.data?.role !== 'SPV';
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [sort, setSort] = useState<{ sortBy: '' | MdSortKey; sortOrder: 'asc' | 'desc' }>({
    sortBy: '',
    sortOrder: 'asc',
  });
  const [columnFilters, setColumnFilters] =
    useState<Record<MdSortKey, string[] | null>>(INITIAL_COLUMN_FILTERS);
  const [openFilterKey, setOpenFilterKey] = useState<MdSortKey | null>(null);
  const [openFilterAnchor, setOpenFilterAnchor] = useState<HTMLButtonElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [modal, setModal] = useState<
    | { mode: 'create' }
    | { mode: 'view'; row: MdCalibrationAdminDto }
    | { mode: 'edit'; row: MdCalibrationAdminDto }
    | null
  >(null);
  const pageCheckboxRef = useRef<HTMLInputElement>(null);

  const params = useMemo(() => {
    const sp = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
    });
    if (search.trim()) sp.set('q', search.trim());
    if (from) sp.set('from', from);
    if (to) sp.set('to', to);
    if (status) sp.set('status', status);
    if (sort.sortBy) {
      sp.set('sortBy', sort.sortBy);
      sp.set('sortOrder', sort.sortOrder);
    }
    if (columnFilters.date) sp.set('filterDate', JSON.stringify(columnFilters.date));
    if (columnFilters.serialNumber)
      sp.set('filterSerial', JSON.stringify(columnFilters.serialNumber));
    if (columnFilters.factory) sp.set('filterFactory', JSON.stringify(columnFilters.factory));
    if (columnFilters.rqc) sp.set('filterRqc', JSON.stringify(columnFilters.rqc));
    if (columnFilters.status) sp.set('filterStatus', JSON.stringify(columnFilters.status));
    return sp;
  }, [page, pageSize, search, from, to, status, sort, columnFilters]);

  const report = useQuery({
    queryKey: [
      'admin',
      'md-calibrations',
      page,
      pageSize,
      search,
      from,
      to,
      status,
      sort,
      columnFilters,
    ],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<CalibrationPage> => {
      const response = await apiRequest<MdCalibrationAdminDto[]>(
        `/admin/md-calibrations?${params.toString()}`,
        { signal },
      );
      return { items: response.data, meta: response.meta! };
    },
  });

  const facets = useQuery({
    queryKey: ['admin', 'md-calibrations', 'facets', { search, from, to, status }],
    queryFn: async ({ signal }) => {
      const sp = new URLSearchParams();
      if (search.trim()) sp.set('q', search.trim());
      if (from) sp.set('from', from);
      if (to) sp.set('to', to);
      if (status) sp.set('status', status);
      return (
        await apiRequest<MdCalibrationFacetsDto>(
          `/admin/md-calibrations/facets?${sp.toString()}`,
          { signal },
        )
      ).data;
    },
  });

  const removeOne = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ id: string }>(`/admin/md-calibrations/${id}`, { method: 'DELETE' }),
    onSuccess: async (_result, deletedId) => {
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(deletedId);
        return next;
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'md-calibrations'] });
      setNotice({ text: 'Data kalibrasi MD berhasil dihapus.', error: false });
    },
    onError: (error) => {
      setNotice({ text: errorMessage(error), error: true });
    },
  });

  const removeSelected = useMutation({
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(
        ids.map((id) =>
          apiRequest<{ id: string }>(`/admin/md-calibrations/${id}`, { method: 'DELETE' }),
        ),
      );
      return {
        completed: results.filter((result) => result.status === 'fulfilled').length,
        failures: results.flatMap((result) =>
          result.status === 'rejected' ? [result.reason] : [],
        ),
      };
    },
    onSuccess: async ({ completed, failures }) => {
      setSelectedIds(new Set());
      setPage(1);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'md-calibrations'] });
      setNotice({
        text: failures.length
          ? `${completed} data dihapus, ${failures.length} gagal: ${errorMessage(failures[0])}`
          : `${completed} data kalibrasi berhasil dihapus.`,
        error: failures.length > 0,
      });
    },
  });

  const rows = report.data?.items ?? [];
  const totalPages = report.data?.meta.totalPages ?? 0;
  const allVisibleSelected = rows.length > 0 && rows.every((row) => selectedIds.has(row.id));
  const someVisibleSelected = rows.some((row) => selectedIds.has(row.id));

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

  const deleteRow = (row: MdCalibrationAdminDto) => {
    setConfirmState({
      message: `Hapus seluruh data kalibrasi ${row.serialNumber} tanggal ${row.date}?`,
      onConfirm: () => {
        setNotice(null);
        removeOne.mutate(row.id);
      },
    });
  };

  const deleteSelected = () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setConfirmState({
      message: `Hapus ${ids.length} data kalibrasi yang dipilih?`,
      onConfirm: () => {
        setNotice(null);
        removeSelected.mutate(ids);
      },
    });
  };

  const sortBy = (key: MdSortKey) => {
    setSort((current) => ({
      sortBy: key,
      sortOrder: current.sortBy === key && current.sortOrder === 'asc' ? 'desc' : 'asc',
    }));
    setPage(1);
  };

  const optionsFor = (key: MdSortKey): FacetOption[] => {
    const data = facets.data;
    if (!data) return [];
    const map: Record<MdSortKey, FacetOption[]> = {
      date: data.dates,
      serialNumber: data.serials,
      factory: data.factories,
      rqc: data.rqcs,
      status: data.statuses,
    };
    return map[key];
  };

  const hasHeaderFilters = Object.values(columnFilters).some((v) => v !== null);
  const meta = report.data?.meta;

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h2 className="text-xl font-bold">MD Calibration</h2>
          <p className="text-muted mt-1 text-sm">
            Ringkasan kalibrasi per tanggal dan mesin. Klik Lihat untuk detail per jam.
          </p>
        </div>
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
        {canEdit && <Button onClick={() => setModal({ mode: 'create' })}>+ Tambah</Button>}
        <Button asChild variant="outline">
          <a
            href={exportUrl('md-calibrations/export', {
              q: search.trim(),
              from,
              to,
              status,
            })}
          >
            Ekspor CSV
          </a>
        </Button>
      </header>

      <div className="border-line bg-surface grid gap-3 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="space-y-1 text-sm font-medium">
          Cari
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
              setSelectedIds(new Set());
            }}
            placeholder="Serial, RQC, factory, remarks…"
            className="border-line bg-surface block min-h-11 w-full rounded-lg border px-3"
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Dari tanggal
          <input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => {
              setFrom(event.target.value);
              setPage(1);
              setSelectedIds(new Set());
            }}
            className="border-line bg-surface block min-h-11 w-full rounded-lg border px-3"
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Sampai tanggal
          <input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => {
              setTo(event.target.value);
              setPage(1);
              setSelectedIds(new Set());
            }}
            className="border-line bg-surface block min-h-11 w-full rounded-lg border px-3"
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
              setSelectedIds(new Set());
            }}
            className="border-line bg-surface block min-h-11 w-full rounded-lg border px-3"
          >
            <option value="">Semua status</option>
            <option value="NOT_STARTED">Belum dimulai</option>
            <option value="IN_PROGRESS">Berjalan</option>
            <option value="SUBMITTED">Selesai</option>
          </select>
        </label>
        <p className="text-muted self-end pb-3 text-sm">
          {report.data?.meta.total ?? 0} kalibrasi
        </p>
      </div>

      {report.error && (
        <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
          Gagal memuat data kalibrasi: {errorMessage(report.error)}
        </p>
      )}
      {notice && (
        <p
          role={notice.error ? 'alert' : 'status'}
          className={
            notice.error
              ? 'bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm'
              : 'bg-ok-soft text-ok rounded-lg px-3 py-2 text-sm'
          }
        >
          {notice.text}
        </p>
      )}

      {hasHeaderFilters && (
        <div className="bg-accent-soft flex items-center justify-between rounded-lg px-3 py-2 text-xs">
          <span className="text-accent font-medium">Filter header kolom sedang aktif.</span>
          <button
            type="button"
            className="text-accent font-semibold underline"
            onClick={() => {
              setColumnFilters(INITIAL_COLUMN_FILTERS);
              setPage(1);
            }}
          >
            Reset filter kolom
          </button>
        </div>
      )}

      {confirmState &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi hapus"
            onClick={(event) => {
              if (event.target === event.currentTarget) setConfirmState(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="border-line bg-surface w-full max-w-md space-y-4 rounded-xl border p-5 shadow-xl">
              <p className="text-sm font-medium">{confirmState.message}</p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setConfirmState(null)}>
                  Batal
                </Button>
                <Button
                  className="bg-fail hover:bg-fail/90 text-white"
                  onClick={() => {
                    const run = confirmState.onConfirm;
                    setConfirmState(null);
                    run();
                  }}
                >
                  Hapus
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {modal && (
        <CalibrationDialog
          key={modal.mode === 'create' ? 'create' : `${modal.mode}-${modal.row.id}`}
          modal={modal}
          onClose={() => setModal(null)}
          onSwitchToEdit={(row) => setModal({ mode: 'edit', row })}
          onUpdatedRow={(updatedRow, message) => {
            setModal({ mode: 'edit', row: updatedRow });
            setNotice({ text: message, error: false });
          }}
          onCreated={(message) => {
            setModal(null);
            setNotice({ text: message, error: false });
          }}
        />
      )}

      <div className="border-line bg-surface overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[1150px] border-collapse text-left text-sm">
          <thead className="bg-canvas text-muted">
            <tr>
              {canEdit && (
                <th className="border-line w-10 border-b px-3 py-3">
                  <input
                    ref={pageCheckboxRef}
                    type="checkbox"
                    aria-label="Pilih semua pada halaman"
                    checked={allVisibleSelected}
                    onChange={togglePageSelection}
                  />
                </th>
              )}
              {FILTERABLE_COLUMNS.map(({ key, label }) => (
                <th
                  key={key}
                  scope="col"
                  aria-sort={
                    sort.sortBy === key
                      ? sort.sortOrder === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="border-line relative border-b px-3 py-3 font-semibold whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="hover:text-ink inline-flex items-center gap-1"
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
                        columnFilters[key] !== null ? 'text-accent' : 'text-muted hover:text-ink'
                      }
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3 fill-current">
                        <path d="M1 2h14L9.5 8v4.5l-3 1V8L1 2Z" />
                      </svg>
                    </button>
                  </div>
                  {openFilterKey === key && (
                    <ColumnFilterMenu
                      key={`${key}-${facets.isPending}`}
                      header={label}
                      options={optionsFor(key)}
                      selectedValues={columnFilters[key]}
                      currentSort={sort.sortBy === key ? sort.sortOrder : null}
                      anchorElement={openFilterAnchor}
                      loading={facets.isPending}
                      loadError={facets.error}
                      onSort={(order) => {
                        setSort({ sortBy: key, sortOrder: order });
                        setPage(1);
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
              {['Acrylic', 'Ferrous', 'Ferrous & Acrylic', 'Non Ferrous', 'Conditional Machine'].map(
                (heading) => (
                  <th
                    key={heading}
                    scope="col"
                    className="border-line border-b px-3 py-3 font-semibold"
                  >
                    {heading}
                  </th>
                ),
              )}
              <th
                scope="col"
                aria-sort={
                  sort.sortBy === 'status'
                    ? sort.sortOrder === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
                className="border-line relative border-b px-3 py-3 font-semibold whitespace-nowrap"
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="hover:text-ink inline-flex items-center gap-1"
                    onClick={() => sortBy('status')}
                  >
                    Status
                    <span
                      aria-hidden="true"
                      className={sort.sortBy === 'status' ? 'text-accent' : 'text-muted'}
                    >
                      {sort.sortBy === 'status' ? (sort.sortOrder === 'asc' ? '↑' : '↓') : '↕'}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Filter Status"
                    aria-expanded={openFilterKey === 'status'}
                    onClick={(event) => {
                      if (openFilterKey === 'status') {
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      } else {
                        setOpenFilterKey('status');
                        setOpenFilterAnchor(event.currentTarget);
                      }
                    }}
                    className={
                      columnFilters.status !== null ? 'text-accent' : 'text-muted hover:text-ink'
                    }
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3 fill-current">
                      <path d="M1 2h14L9.5 8v4.5l-3 1V8L1 2Z" />
                    </svg>
                  </button>
                </div>
                {openFilterKey === 'status' && (
                  <ColumnFilterMenu
                    key={`status-${facets.isPending}`}
                    header="Status"
                    options={optionsFor('status')}
                    selectedValues={columnFilters.status}
                    currentSort={sort.sortBy === 'status' ? sort.sortOrder : null}
                    anchorElement={openFilterAnchor}
                    loading={facets.isPending}
                    loadError={facets.error}
                    onSort={(order) => {
                      setSort({ sortBy: 'status', sortOrder: order });
                      setPage(1);
                      setOpenFilterKey(null);
                      setOpenFilterAnchor(null);
                    }}
                    onCancel={() => {
                      setOpenFilterKey(null);
                      setOpenFilterAnchor(null);
                    }}
                    onApply={(values) => {
                      setColumnFilters((current) => ({ ...current, status: values }));
                      setPage(1);
                      setSelectedIds(new Set());
                      setOpenFilterKey(null);
                      setOpenFilterAnchor(null);
                    }}
                  />
                )}
              </th>
              <th scope="col" className="border-line border-b px-3 py-3 font-semibold">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {report.isPending && (
              <tr>
                <td colSpan={canEdit ? 12 : 11} className="text-muted px-3 py-8 text-center">
                  Memuat data kalibrasi…
                </td>
              </tr>
            )}
            {!report.isPending && rows.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 12 : 11} className="text-muted px-3 py-8 text-center">
                  Tidak ada data kalibrasi.
                </td>
              </tr>
            )}
            {rows.map((item) => (
              <tr key={item.id} className="border-line border-b align-top last:border-0">
                {canEdit && (
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Pilih ${item.serialNumber} ${item.date}`}
                      checked={selectedIds.has(item.id)}
                      onChange={() =>
                        setSelectedIds((current) => {
                          const next = new Set(current);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        })
                      }
                    />
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-3">{item.date}</td>
                <td className="px-3 py-3 font-medium">
                  {item.serialNumber}
                  {item.typeMesin && (
                    <span className="text-muted block text-xs font-normal">{item.typeMesin}</span>
                  )}
                </td>
                <td className="px-3 py-3">
                  {value(item.factory)} / {value(item.cell)}
                </td>
                <td className="px-3 py-3">
                  {item.rqcName}
                  <span className="text-muted block text-xs">{item.rqcNik}</span>
                </td>
                <td className="px-3 py-3">
                  <PointSummaryCell
                    summary={item.summary.acrylic}
                    totalSlots={item.totalSlots}
                    okLabel="PASS"
                    failLabel="FAIL"
                  />
                </td>
                <td className="px-3 py-3">
                  <PointSummaryCell
                    summary={item.summary.ferrous}
                    totalSlots={item.totalSlots}
                    okLabel="PASS"
                    failLabel="FAIL"
                  />
                </td>
                <td className="px-3 py-3">
                  <PointSummaryCell
                    summary={item.summary.ferrousAcrylic}
                    totalSlots={item.totalSlots}
                    okLabel="PASS"
                    failLabel="FAIL"
                  />
                </td>
                <td className="px-3 py-3">
                  <PointSummaryCell
                    summary={item.summary.nonFerrous}
                    totalSlots={item.totalSlots}
                    okLabel="PASS"
                    failLabel="FAIL"
                  />
                </td>
                <td className="px-3 py-3">
                  <PointSummaryCell
                    summary={item.summary.conditionalMachine}
                    totalSlots={item.totalSlots}
                    okLabel="OK"
                    failLabel="NOT OK"
                  />
                </td>
                <td className="px-3 py-3">
                  <Badge tone={statusTone(item.status)}>{statusLabel(item.status)}</Badge>
                  <span className="text-muted mt-1 block text-xs">
                    {item.completedSlots} / {item.totalSlots} jam
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-3">
                  <div className="flex gap-1.5">
                    <AdminActionButton onClick={() => setModal({ mode: 'view', row: item })}>
                      Lihat
                    </AdminActionButton>
                    {canEdit && (
                      <>
                        <AdminActionButton onClick={() => setModal({ mode: 'edit', row: item })}>
                          Ubah
                        </AdminActionButton>
                        <AdminActionButton
                          tone="danger"
                          disabled={removeOne.isPending}
                          onClick={() => deleteRow(item)}
                        >
                          Hapus
                        </AdminActionButton>
                      </>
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
          <label htmlFor="md-cal-page-size" className="text-muted">
            Tampilkan
          </label>
          <select
            id="md-cal-page-size"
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
                ? '0 kalibrasi'
                : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, meta.total)} dari ${meta.total} kalibrasi`
              : 'Memuat data…'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <p className="text-muted">
            Halaman {meta?.page ?? page} dari {Math.max(totalPages, 1)}
          </p>
          <button
            type="button"
            className="border-line rounded-lg border px-3 py-2 disabled:opacity-50"
            disabled={page <= 1 || report.isFetching}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Sebelumnya
          </button>
          <button
            type="button"
            className="border-line rounded-lg border px-3 py-2 disabled:opacity-50"
            disabled={page >= totalPages || report.isFetching}
            onClick={() => setPage((current) => current + 1)}
          >
            Berikutnya
          </button>
        </div>
      </div>
    </section>
  );
}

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
import { type FormEvent, useEffect, useRef, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { exportUrl } from '@/features/admin/admin-api';
import { apiRequest, apiUrl, errorMessage } from '@/lib/api-client';

const PAGE_SIZE = 25;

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
  const dialogRef = useRef<HTMLDialogElement>(null);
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
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="md-calibration-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="border-line bg-surface text-ink m-auto max-h-[90dvh] w-[min(64rem,calc(100%-2rem))] overflow-y-auto rounded-xl border p-5 shadow-xl backdrop:bg-black/50"
    >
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
            <Badge tone={statusTone(modal.row.status)}>{statusLabel(modal.row.status)}</Badge>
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
            <Button variant="outline" onClick={onClose}>
              Tutup
            </Button>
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
          <h3 id="md-calibration-dialog-title" className="text-lg font-bold sm:col-span-2">
            Tambah Data Kalibrasi MD
          </h3>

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
    </dialog>
  );
}

export function MdCalibrationReportPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [modal, setModal] = useState<
    | { mode: 'create' }
    | { mode: 'view'; row: MdCalibrationAdminDto }
    | { mode: 'edit'; row: MdCalibrationAdminDto }
    | null
  >(null);
  const pageCheckboxRef = useRef<HTMLInputElement>(null);

  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
  });
  if (search.trim()) params.set('q', search.trim());
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (status) params.set('status', status);

  const report = useQuery({
    queryKey: ['admin', 'md-calibrations', page, search, from, to, status],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<CalibrationPage> => {
      const response = await apiRequest<MdCalibrationAdminDto[]>(
        `/admin/md-calibrations?${params.toString()}`,
        { signal },
      );
      return { items: response.data, meta: response.meta! };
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
    if (
      !window.confirm(
        `Hapus seluruh data kalibrasi ${row.serialNumber} tanggal ${row.date}?`,
      )
    ) {
      return;
    }
    setNotice(null);
    removeOne.mutate(row.id);
  };

  const deleteSelected = () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    if (!window.confirm(`Hapus ${ids.length} data kalibrasi yang dipilih?`)) return;
    setNotice(null);
    removeSelected.mutate(ids);
  };

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h2 className="text-xl font-bold">MD Calibration</h2>
          <p className="text-muted mt-1 text-sm">
            Ringkasan kalibrasi per tanggal dan mesin. Klik Lihat untuk detail per jam.
          </p>
        </div>
        {selectedIds.size > 0 && (
          <Button
            variant="outline"
            className="text-fail"
            disabled={removeSelected.isPending}
            onClick={deleteSelected}
          >
            {removeSelected.isPending ? 'Menghapus…' : `Hapus dipilih (${selectedIds.size})`}
          </Button>
        )}
        <Button onClick={() => setModal({ mode: 'create' })}>+ Tambah</Button>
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
              <th className="border-line w-10 border-b px-3 py-3">
                <input
                  ref={pageCheckboxRef}
                  type="checkbox"
                  aria-label="Pilih semua pada halaman"
                  checked={allVisibleSelected}
                  onChange={togglePageSelection}
                />
              </th>
              {[
                'Tanggal',
                'Serial Number',
                'Factory / Cell',
                'RQC',
                'Acrylic',
                'Ferrous',
                'Ferrous & Acrylic',
                'Non Ferrous',
                'Conditional Machine',
                'Status',
                'Aksi',
              ].map((heading) => (
                <th key={heading} scope="col" className="border-line border-b px-3 py-3 font-semibold">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.isPending && (
              <tr>
                <td colSpan={12} className="text-muted px-3 py-8 text-center">
                  Memuat data kalibrasi…
                </td>
              </tr>
            )}
            {!report.isPending && rows.length === 0 && (
              <tr>
                <td colSpan={12} className="text-muted px-3 py-8 text-center">
                  Tidak ada data kalibrasi.
                </td>
              </tr>
            )}
            {rows.map((item) => (
              <tr key={item.id} className="border-line border-b align-top last:border-0">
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
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      className="px-2"
                      onClick={() => setModal({ mode: 'view', row: item })}
                    >
                      Lihat
                    </Button>
                    <Button
                      variant="outline"
                      className="px-2"
                      onClick={() => setModal({ mode: 'edit', row: item })}
                    >
                      Ubah
                    </Button>
                    <Button
                      variant="outline"
                      className="text-fail px-2"
                      disabled={removeOne.isPending}
                      onClick={() => deleteRow(item)}
                    >
                      Hapus
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="text-muted">
          Halaman {report.data?.meta.page ?? page} dari {Math.max(totalPages, 1)}
        </p>
        <div className="flex gap-2">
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

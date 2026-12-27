import type {
  MdCalibrationMachineDto,
  MdMachineDto,
  MdCalibrationResult,
  MdCalibrationSessionDto,
  MdCalibrationSlotDto,
} from '@rqc/shared';
import type { MdCalibrationSlotDraftInput } from '@rqc/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { CameraIcon, ChevronDownIcon, QrCodeIcon } from '@/components/ui/icons';
import { apiUrl, errorMessage } from '@/lib/api-client';

import { mdCalibrationApi } from './md-calibration-api';
import { shrinkImage } from '../workload/shrink-image';

const QrScanner = lazy(() =>
  import('./qr-scanner').then((module) => ({ default: module.QrScanner })),
);

const RESULT_LABELS = [
  { key: 'acrylic', label: 'ACRYLIC', options: ['PASS', 'FAIL'] },
  { key: 'ferrous', label: 'FERROUS', options: ['PASS', 'FAIL'] },
  { key: 'ferrousAcrylic', label: 'FERROUS & ACRYLIC', options: ['PASS', 'FAIL'] },
  { key: 'nonFerrous', label: 'NON FERROUS', options: ['PASS', 'FAIL'] },
  { key: 'conditionalMachine', label: 'CONDITIONAL MACHINE', options: ['OK', 'NOT_OK'] },
] as const;

interface ScannedMachine {
  machine: MdMachineDto;
  session: MdCalibrationSessionDto;
}

type Results = {
  acrylic: MdCalibrationResult;
  ferrous: MdCalibrationResult;
  ferrousAcrylic: MdCalibrationResult;
  nonFerrous: MdCalibrationResult;
  conditionalMachine: 'OK' | 'NOT_OK';
};

function SlotResults({
  slot,
  pending,
  onDraftChange,
  onUploadPhoto,
}: {
  slot: MdCalibrationSlotDto;
  pending: boolean;
  onDraftChange: (slotId: string, draft: MdCalibrationSlotDraftInput) => void;
  onUploadPhoto: (slotId: string, file: File) => void;
}) {
  const [remarksDraft, setRemarksDraft] = useState<string | null>(null);
  const remarks = remarksDraft ?? slot.remarks;
  const remarksTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (remarksTimerRef.current !== null) {
        window.clearTimeout(remarksTimerRef.current);
      }
    };
  }, []);

  const results: Partial<Results> = {
    acrylic: slot.acrylic ?? undefined,
    ferrous: slot.ferrous ?? undefined,
    ferrousAcrylic: slot.ferrousAcrylic ?? undefined,
    nonFerrous: slot.nonFerrous ?? undefined,
    conditionalMachine: slot.conditionalMachine ?? undefined,
  };
  const conditionalNotOk = results.conditionalMachine === 'NOT_OK';

  return (
    <div className="space-y-4 border-t border-line pt-4">
      {RESULT_LABELS.map(({ key, label, options }) => (
        <fieldset key={key} className="space-y-2">
          <legend className="text-xs font-semibold">
            {label} <span className="text-fail">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={results[key] === option}
                disabled={pending}
                onClick={() => {
                  if (key === 'conditionalMachine') {
                    if (option === 'OK' || option === 'NOT_OK') {
                      if (option === 'OK') {
                        if (remarksTimerRef.current !== null) {
                          window.clearTimeout(remarksTimerRef.current);
                          remarksTimerRef.current = null;
                        }
                        setRemarksDraft(null);
                      }
                      onDraftChange(slot.id, {
                        conditionalMachine: option,
                        ...(option === 'OK' ? { remarks: '' } : {}),
                      });
                    }
                  } else if (option === 'PASS' || option === 'FAIL') {
                    const value: MdCalibrationResult = option;
                    onDraftChange(slot.id, { [key]: value });
                  }
                }}
                className={`min-h-11 rounded-lg border text-sm font-bold ${
                  results[key] === option
                    ? option === 'FAIL' || option === 'NOT_OK'
                      ? 'border-fail bg-fail text-white'
                      : 'border-ok bg-ok text-white'
                    : 'border-line bg-surface'
                }`}
              >
                {option === 'NOT_OK' ? 'NOT OK' : option}
              </button>
            ))}
          </div>
        </fieldset>
      ))}

      {conditionalNotOk && (
        <label className="block space-y-1 text-sm">
          <span>
            Remarks <span className="text-fail">*</span>
          </span>
          <textarea
            required
            maxLength={1000}
            value={remarks}
            disabled={pending}
            onChange={(event) => {
              const nextValue = event.target.value;
              setRemarksDraft(nextValue);
              if (remarksTimerRef.current !== null) {
                window.clearTimeout(remarksTimerRef.current);
              }
              remarksTimerRef.current = window.setTimeout(() => {
                remarksTimerRef.current = null;
                if (nextValue !== slot.remarks) {
                  onDraftChange(slot.id, { remarks: nextValue });
                }
              }, 500);
            }}
            onBlur={() => {
              if (remarksTimerRef.current !== null) {
                window.clearTimeout(remarksTimerRef.current);
                remarksTimerRef.current = null;
              }
              if (remarks !== slot.remarks) {
                onDraftChange(slot.id, { remarks });
              }
              setRemarksDraft(null);
            }}
            placeholder="Jelaskan temuan NOT OK"
            className="border-line bg-surface min-h-20 w-full rounded-lg border p-3 text-base"
          />
        </label>
      )}

      {conditionalNotOk && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Foto checklist (opsional)</p>
          {slot.photos.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {slot.photos.map((photo, index) => (
                <li key={photo.id}>
                  <a
                    href={apiUrl(`/md-calibration/photos/${photo.id}`)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      src={apiUrl(`/md-calibration/photos/${photo.id}`)}
                      alt={`Foto checklist ke-${index + 1}`}
                      className="border-line size-20 rounded-lg border object-cover"
                    />
                  </a>
                </li>
              ))}
            </ul>
          )}
          {slot.photos.length < 5 && (
            <label className="border-accent/50 text-accent flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs font-semibold">
              <CameraIcon className="size-5" />
              Upload Foto
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="sr-only"
                disabled={pending}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) onUploadPhoto(slot.id, file);
                }}
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function CalibrationProgressRing({ done, total }: { done: number; total: number }) {
  const clamped = Math.max(0, Math.min(done, total));
  const [animatedDone, setAnimatedDone] = useState(0);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setAnimatedDone(clamped);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [clamped]);

  const progress = total > 0 ? (animatedDone / total) * 100 : 0;

  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" className="size-9 shrink-0 -rotate-90">
      <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" className="stroke-line" />
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="none"
        strokeWidth="4"
        pathLength="100"
        strokeDasharray="100 100"
        strokeLinecap={animatedDone > 0 ? 'round' : 'butt'}
        style={{
          strokeDashoffset: 100 - progress,
          opacity: animatedDone > 0 ? 1 : 0,
          transition: 'stroke-dashoffset 500ms ease-out, opacity 300ms ease-out, stroke 300ms ease-out',
        }}
        className={`motion-reduce:!transition-none ${
          clamped === total ? 'stroke-ok' : 'stroke-accent'
        }`}
      />
    </svg>
  );
}

function CalibrationSlots({
  session,
  onDraftChange,
  onUploadPhoto,
  pending,
  error,
}: {
  session: MdCalibrationSessionDto;
  onDraftChange: (slotId: string, draft: MdCalibrationSlotDraftInput) => void;
  onUploadPhoto: (slotId: string, file: File) => void;
  pending: boolean;
  error: string | null;
}) {
  const [expandedSlotId, setExpandedSlotId] = useState<string | null>(null);

  return (
    <section aria-labelledby="schedule-title" className="space-y-2">
      <h2 id="schedule-title" className="font-bold">
        Jadwal Kalibrasi · {session.date}
      </h2>
      {session.slots.map((slot) => {
        const open = expandedSlotId === slot.id;
        const results = [
          slot.acrylic,
          slot.ferrous,
          slot.ferrousAcrylic,
          slot.nonFerrous,
          slot.conditionalMachine,
        ];
        const done = results.filter((result) => result !== null).length;
        const notOk =
          results.filter((result) => result === 'FAIL' || result === 'NOT_OK').length;
        const status =
          slot.status === 'SUBMITTED'
            ? ({ tone: 'ok', label: 'Completed' } as const)
            : slot.status === 'IN_PROGRESS' || done > 0
              ? ({ tone: 'info', label: 'In Progress' } as const)
              : ({ tone: 'neutral', label: 'Belum dimulai' } as const);
        const panelId = `calibration-slot-${slot.id}`;

        return (
          <section
            key={slot.id}
            className={`bg-surface rounded-xl border ${open ? 'border-accent' : 'border-line'}`}
          >
            <h3>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                disabled={pending}
                onClick={() => setExpandedSlotId(open ? null : slot.id)}
                className="flex w-full items-center gap-3 p-3 text-left disabled:opacity-60"
              >
                <CalibrationProgressRing done={done} total={5} />
                <span className="mr-auto min-w-0">
                  <span className="block font-bold">
                    {slot.startTime} – {slot.endTime}
                  </span>
                  <span className="text-muted block text-xs">
                    {done} / 5 point
                    {notOk > 0 && (
                      <span className="text-fail font-semibold"> · {notOk} NOT OK</span>
                    )}
                  </span>
                </span>
                <Badge tone={status.tone}>{status.label}</Badge>
                <ChevronDownIcon
                  className={`text-muted size-5 ${open ? 'rotate-180' : ''}`}
                />
              </button>
            </h3>

            {open && (
              <div id={panelId} className="border-line space-y-3 border-t px-3 pt-4 pb-3">
                {slot.status === 'SUBMITTED' ? (
                  <div className="space-y-3">
                    <ul className="space-y-2 text-sm">
                      {RESULT_LABELS.map(({ key, label }) => (
                        <li key={key} className="flex justify-between gap-2">
                          <span>{label}</span>
                          <span className="font-semibold">
                            {slot[key] === 'NOT_OK' ? 'NOT OK' : slot[key]}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {slot.conditionalMachine === 'NOT_OK' && slot.remarks && (
                      <p className="text-sm">Remarks: {slot.remarks}</p>
                    )}
                    {slot.conditionalMachine === 'NOT_OK' && (
                      <div className="space-y-2">
                        {slot.photos.length > 0 && (
                          <ul className="flex flex-wrap gap-2">
                            {slot.photos.map((photo, index) => (
                              <li key={photo.id}>
                                <a
                                  href={apiUrl(`/md-calibration/photos/${photo.id}`)}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <img
                                    src={apiUrl(`/md-calibration/photos/${photo.id}`)}
                                    alt={`Foto checklist ke-${index + 1}`}
                                    className="border-line size-20 rounded-lg border object-cover"
                                  />
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                        {slot.photos.length < 5 && (
                          <label className="border-accent/50 text-accent flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs font-semibold">
                            <CameraIcon className="size-5" />
                            Upload Foto
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              capture="environment"
                              className="sr-only"
                              disabled={pending}
                              onChange={(event) => {
                                const file = event.target.files?.[0];
                                event.target.value = '';
                                if (file) onUploadPhoto(slot.id, file);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <SlotResults
                    key={slot.id}
                    slot={slot}
                    pending={pending}
                    onDraftChange={onDraftChange}
                    onUploadPhoto={onUploadPhoto}
                  />
                )}
                {error && <p role="alert" className="text-fail text-sm">{error}</p>}
              </div>
            )}
          </section>
        );
      })}
    </section>
  );
}

export function MdCalibrationPage() {
  const [input, setInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scannedMachines, setScannedMachines] = useState<ScannedMachine[]>([]);
  const [hiddenMachineIds, setHiddenMachineIds] = useState<Set<string>>(new Set());
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const draftSeqRef = useRef<Map<string, number>>(new Map());
  const todayMachines = useQuery({
    queryKey: ['md-calibration', 'today'],
    queryFn: mdCalibrationApi.listToday,
    retry: false,
  });

  const showActionError = useCallback((error: Error) => {
    setActionError(errorMessage(error));
  }, []);

  const syncTodayQuery = useCallback(
    (entry: MdCalibrationMachineDto) => {
      queryClient.setQueryData<MdCalibrationMachineDto[]>(
        ['md-calibration', 'today'],
        (current) => {
          if (!current) return [entry];
          const exists = current.some((item) => item.machine.id === entry.machine.id);
          return exists
            ? current.map((item) => (item.machine.id === entry.machine.id ? entry : item))
            : [...current, entry];
        },
      );
    },
    [queryClient],
  );

  const addScannedMachine = useCallback(
    (entry: ScannedMachine) => {
      setHiddenMachineIds((current) => {
        if (!current.has(entry.machine.id)) return current;
        const next = new Set(current);
        next.delete(entry.machine.id);
        return next;
      });
      setScannedMachines((current) => {
        if (current.some(({ machine }) => machine.id === entry.machine.id)) {
          return current.map((item) =>
            item.machine.id === entry.machine.id ? entry : item,
          );
        }
        return [...current, entry];
      });
      syncTodayQuery(entry);
      setSelectedMachineId(entry.machine.id);
      setActionError(null);
    },
    [syncTodayQuery],
  );

  const updateMachineSession = useCallback(
    (machineId: string, session: MdCalibrationSessionDto, invalidate = true) => {
      setScannedMachines((current) => {
        if (current.some((entry) => entry.machine.id === machineId)) {
          return current.map((entry) =>
            entry.machine.id === machineId ? { ...entry, session } : entry,
          );
        }
        const fromToday = queryClient
          .getQueryData<MdCalibrationMachineDto[]>(['md-calibration', 'today'])
          ?.find((entry) => entry.machine.id === machineId);
        return fromToday ? [...current, { machine: fromToday.machine, session }] : current;
      });
      queryClient.setQueryData<MdCalibrationMachineDto[]>(
        ['md-calibration', 'today'],
        (current) =>
          current?.map((entry) =>
            entry.machine.id === machineId ? { ...entry, session } : entry,
          ),
      );
      setActionError(null);
      if (invalidate) {
        void queryClient.invalidateQueries({ queryKey: ['md-calibration', 'today'] });
      }
    },
    [queryClient],
  );

  const deleteSession = useMutation({
    mutationFn: ({ sessionId }: { sessionId: string; machineId: string }) =>
      mdCalibrationApi.deleteSession(sessionId),
    onSuccess: (_data, { machineId }) => {
      setScannedMachines((current) => current.filter((entry) => entry.machine.id !== machineId));
      setHiddenMachineIds((current) => new Set(current).add(machineId));
      queryClient.setQueryData<MdCalibrationMachineDto[]>(
        ['md-calibration', 'today'],
        (current) => current?.filter((entry) => entry.machine.id !== machineId),
      );
      void queryClient.invalidateQueries({ queryKey: ['md-calibration'] });
      setActionError(null);
    },
    onError: showActionError,
  });
  const createSession = useMutation({
    mutationFn: ({ machineId }: { machineId: string; machine: MdMachineDto }) =>
      mdCalibrationApi.createSession(machineId),
    onSuccess: (session, { machine }) => {
      addScannedMachine({ machine, session });
      void queryClient.invalidateQueries({ queryKey: ['md-calibration', 'today'] });
    },
    onError: showActionError,
  });
  const createSessionForMachine = createSession.mutate;
  const lookupMachine = useMutation({
    mutationFn: (code: string) => mdCalibrationApi.lookup(code),
    onSuccess: ({ machine, session }) => {
      const existing = scannedMachines.find((entry) => entry.machine.id === machine.id);
      if (existing) {
        addScannedMachine(existing);
      } else if (session) {
        addScannedMachine({ machine, session });
      } else {
        createSessionForMachine({ machineId: machine.id, machine });
      }
    },
    onError: showActionError,
    retry: false,
  });
  const lookupMachineForCode = lookupMachine.mutate;
  const saveSlotDraft = useMutation({
    mutationFn: ({
      slotId,
      draft,
    }: {
      machineId: string;
      slotId: string;
      draft: MdCalibrationSlotDraftInput;
      seq: number;
    }) => mdCalibrationApi.saveSlotDraft(slotId, draft),
    onSuccess: (session, { machineId, slotId, seq }) => {
      if ((draftSeqRef.current.get(slotId) ?? 0) === seq) {
        updateMachineSession(machineId, session, false);
      }
    },
    onError: showActionError,
  });
  const uploadPhoto = useMutation({
    mutationFn: async ({
      slotId,
      file,
    }: {
      machineId: string;
      slotId: string;
      file: File;
    }) =>
      mdCalibrationApi.addPhoto(slotId, await shrinkImage(file)),
    onSuccess: (session, { machineId }) => updateMachineSession(machineId, session),
    onError: showActionError,
  });

  const acceptCode = useCallback(
    (code: string) => {
      const value = code.trim();
      if (!value) return;
      setInput(value);
      setScanning(false);
      setActionError(null);

      const existing = scannedMachines.find(
        ({ machine }) =>
          machine.serialNumber === value ||
          machine.qrCode === value ||
          machine.barcode === value,
      );
      if (existing) {
        addScannedMachine(existing);
        return;
      }

      lookupMachineForCode(value);
    },
    [addScannedMachine, lookupMachineForCode, scannedMachines],
  );

  const machinesById = new Map(
    (todayMachines.data ?? []).map((entry) => [entry.machine.id, entry] as const),
  );
  for (const entry of scannedMachines) machinesById.set(entry.machine.id, entry);
  const machineEntries = [...machinesById.values()].filter(
    ({ machine }) => !hiddenMachineIds.has(machine.id),
  );
  const selectedMachine =
    machineEntries.find(({ machine }) => machine.id === selectedMachineId) ??
    (selectedMachineId === null ? machineEntries[0] ?? null : null);
  const pending =
    lookupMachine.isPending ||
    createSession.isPending ||
    deleteSession.isPending ||
    uploadPhoto.isPending;
  const finishedMachines = machineEntries.filter(
    ({ session }) =>
      session.slots.length > 0 && session.slots.every((slot) => slot.status === 'SUBMITTED'),
  ).length;

  const slotDoneCount = (slot: MdCalibrationSlotDto) =>
    [
      slot.acrylic,
      slot.ferrous,
      slot.ferrousAcrylic,
      slot.nonFerrous,
      slot.conditionalMachine,
    ].filter((result) => result !== null).length;

  const machineDailyProgress = (session: MdCalibrationSessionDto) => {
    const total = session.slots.length * 5;
    const done = session.slots.reduce((sum, slot) => sum + slotDoneCount(slot), 0);
    return { done, total };
  };

  const machineTabLabel = (machine: MdMachineDto) =>
    [machine.factory, machine.areaCalibration, machine.cell]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(' · ') ||
    machine.building?.trim() ||
    'Mesin';

  return (
    <div className="space-y-4">
      {(scanning || !selectedMachine) && (
        <section className="border-accent/40 bg-surface space-y-3 rounded-xl border p-4 text-center">
          {scanning ? (
            <div className="text-left">
              <Suspense fallback={<p className="text-sm">Memuat pemindai QR…</p>}>
                <QrScanner onDetected={acceptCode} onClose={() => setScanning(false)} />
              </Suspense>
            </div>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() => setScanning(true)}
              className="border-accent text-accent flex min-h-16 w-full flex-col items-center justify-center rounded-lg border text-sm font-semibold disabled:opacity-50"
            >
              <QrCodeIcon className="size-5" />
              <span>+ SCAN MESIN</span>
              <span className="text-muted text-xs font-normal">
                Scan QR Code untuk menambahkan mesin berikutnya
              </span>
            </button>
          )}
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              acceptCode(input);
            }}
          >
            <label className="sr-only" htmlFor="machine-code">
              Serial number mesin
            </label>
            <input
              id="machine-code"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Atau masukkan serial number"
              className="border-line bg-surface min-h-11 min-w-0 flex-1 rounded-lg border px-3"
            />
            <button
              type="submit"
              disabled={!input.trim() || pending}
              className="bg-accent text-accent-ink min-h-11 rounded-lg px-4 font-bold disabled:opacity-50"
            >
              Cari
            </button>
          </form>
        </section>
      )}

      {selectedMachine && (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold">
              {new Intl.DateTimeFormat('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              }).format(new Date(`${selectedMachine.session.date}T00:00:00`))}
            </p>
            <Badge
              tone={
                machineEntries.length > 0 && finishedMachines === machineEntries.length
                  ? 'ok'
                  : 'neutral'
              }
            >
              {finishedMachines} / {machineEntries.length} Mesin selesai
            </Badge>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {machineEntries.map(({ machine: scanned, session }) => {
                const active = scanned.id === selectedMachine.machine.id;
                const progress = machineDailyProgress(session);
                return (
                  <button
                    key={scanned.id}
                    type="button"
                    aria-pressed={active}
                    disabled={pending}
                    onClick={() => {
                      setSelectedMachineId(scanned.id);
                      setActionError(null);
                    }}
                    className={`shrink-0 rounded-lg border px-3 py-2 text-left text-xs ${
                      active
                        ? 'border-accent bg-accent text-white'
                        : 'border-line bg-surface text-ink'
                    }`}
                  >
                    <span className="block font-bold">{machineTabLabel(scanned)}</span>
                    <span className="mt-1 block">
                      {progress.done} / {progress.total} point
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setScanning(true)}
                className="bg-accent/10 text-accent min-h-11 rounded-lg px-3 text-sm font-semibold disabled:opacity-50"
              >
                + Scan Mesin
              </button>
              <button
                type="button"
                disabled={pending || !selectedMachine}
                onClick={() => {
                  const target = selectedMachine;
                  const remaining = machineEntries.filter(
                    ({ machine }) => machine.id !== target.machine.id,
                  );
                  deleteSession.mutate(
                    { sessionId: target.session.id, machineId: target.machine.id },
                    {
                      onSuccess: () => {
                        setSelectedMachineId(remaining[0]?.machine.id ?? null);
                      },
                    },
                  );
                }}
                className="border-line text-fail min-h-11 rounded-lg border px-3 text-sm font-semibold disabled:opacity-50"
              >
                {deleteSession.isPending ? 'Menghapus…' : 'Hapus Mesin'}
              </button>
            </div>
          </div>

          <section className="border-line bg-surface rounded-xl border p-4">
            <h2 className="font-bold">Informasi Mesin</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted">Serial Number</dt>
              <dd className="font-medium">{selectedMachine.machine.serialNumber}</dd>
              <dt className="text-muted">Tipe Mesin</dt>
              <dd className="font-medium">{selectedMachine.machine.typeMesin}</dd>
              <dt className="text-muted">Factory</dt>
              <dd className="font-medium">{selectedMachine.machine.factory}</dd>
              <dt className="text-muted">Building</dt>
              <dd className="font-medium">{selectedMachine.machine.building}</dd>
              <dt className="text-muted">Cell</dt>
              <dd className="font-medium">{selectedMachine.machine.cell}</dd>
              <dt className="text-muted">Area</dt>
              <dd className="font-medium">{selectedMachine.machine.areaCalibration}</dd>
            </dl>
          </section>

          <CalibrationSlots
            key={selectedMachine.machine.id}
            session={selectedMachine.session}
            onDraftChange={(slotId, draft) => {
              const nextSession: MdCalibrationSessionDto = {
                ...selectedMachine.session,
                slots: selectedMachine.session.slots.map((slot) => {
                  if (slot.id !== slotId) return slot;
                  const updated = { ...slot, ...draft };
                  const complete =
                    updated.acrylic !== null &&
                    updated.ferrous !== null &&
                    updated.ferrousAcrylic !== null &&
                    updated.nonFerrous !== null &&
                    updated.conditionalMachine !== null &&
                    (updated.conditionalMachine !== 'NOT_OK' || updated.remarks.trim().length > 0);
                  const hasAny =
                    updated.acrylic !== null ||
                    updated.ferrous !== null ||
                    updated.ferrousAcrylic !== null ||
                    updated.nonFerrous !== null ||
                    updated.conditionalMachine !== null;
                  return {
                    ...updated,
                    status: complete ? 'SUBMITTED' : hasAny ? 'IN_PROGRESS' : 'NOT_STARTED',
                  };
                }),
              };
              updateMachineSession(selectedMachine.machine.id, nextSession, false);
              const nextSeq = (draftSeqRef.current.get(slotId) ?? 0) + 1;
              draftSeqRef.current.set(slotId, nextSeq);
              saveSlotDraft.mutate({
                machineId: selectedMachine.machine.id,
                slotId,
                draft,
                seq: nextSeq,
              });
            }}
            onUploadPhoto={(slotId, file) =>
              uploadPhoto.mutate({
                machineId: selectedMachine.machine.id,
                slotId,
                file,
              })
            }
            pending={pending}
            error={actionError}
          />
        </>
      )}

      {actionError &&
        (!selectedMachine || lookupMachine.isError || createSession.isError) && (
        <p role="alert" className="text-fail text-sm">{actionError}</p>
      )}
      {todayMachines.isPending && (
        <p role="status" className="text-muted text-sm">Memuat kalibrasi tersimpan…</p>
      )}
      {todayMachines.error && (
        <p role="alert" className="text-fail text-sm">
          Gagal memuat kalibrasi tersimpan: {errorMessage(todayMachines.error)}
        </p>
      )}
      {lookupMachine.isPending && (
        <p role="status" className="text-muted text-sm">Memeriksa mesin…</p>
      )}
      {createSession.isPending && (
        <p role="status" className="text-muted text-sm">Menyiapkan jadwal kalibrasi…</p>
      )}
    </div>
  );
}

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MdMachineDto } from '@rqc/shared';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { apiRequest, apiUrl, errorMessage } from '@/lib/api-client';
import type { Column, Field } from '@/features/admin/master-manager';
import { MasterManager } from '@/features/admin/master-manager';

interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}

function value(value: string | null): string {
  return value?.trim() || '—';
}

const machineFields: Field[] = [
  { name: 'serialNumber', label: 'Serial Number', required: true, maxLength: 100 },
  { name: 'qrCode', label: 'QR Code (kosong = Serial Number)', maxLength: 255 },
  { name: 'typeMesin', label: 'Type', maxLength: 100 },
  { name: 'areaCalibration', label: 'Area Calibration', maxLength: 100 },
  { name: 'fileCertification', label: 'File Certification', maxLength: 5_000, wide: true },
  { name: 'factory', label: 'Factory', maxLength: 100 },
  { name: 'cell', label: 'Cell', maxLength: 100 },
  { name: 'building', label: 'Building', maxLength: 100 },
];

const machineColumns: Column<MdMachineDto>[] = [
  {
    header: 'Serial Number',
    sortKey: 'serialNumber',
    value: (machine) => machine.serialNumber,
    cell: (machine) => <span className="font-medium">{machine.serialNumber}</span>,
  },
  {
    header: 'Type',
    sortKey: 'typeMesin',
    value: (machine) => machine.typeMesin ?? '',
    cell: (machine) => value(machine.typeMesin),
  },
  {
    header: 'Area Calibration',
    sortKey: 'areaCalibration',
    value: (machine) => machine.areaCalibration ?? '',
    cell: (machine) => value(machine.areaCalibration),
  },
  {
    header: 'File Certification',
    sortKey: 'fileCertification',
    value: (machine) => machine.fileCertification ?? '',
    cell: (machine) => (
      <span className="block max-w-48 truncate" title={machine.fileCertification ?? ''}>
        {value(machine.fileCertification)}
      </span>
    ),
  },
  {
    header: 'Factory',
    sortKey: 'factory',
    value: (machine) => machine.factory ?? '',
    cell: (machine) => value(machine.factory),
  },
  {
    header: 'Cell',
    sortKey: 'cell',
    value: (machine) => machine.cell ?? '',
    cell: (machine) => value(machine.cell),
  },
  {
    header: 'Building',
    sortKey: 'building',
    value: (machine) => machine.building ?? '',
    cell: (machine) => value(machine.building),
  },
  {
    header: 'QR Code',
    sortKey: 'qrCode',
    value: (machine) => machine.qrCode,
    cell: (machine) => (
      <QrCodeImage value={machine.qrCode} label={`QR Code mesin ${machine.serialNumber}`} />
    ),
  },
];

const blankMachine = {
  serialNumber: '',
  qrCode: '',
  typeMesin: '',
  areaCalibration: '',
  fileCertification: '',
  factory: '',
  cell: '',
  building: '',
};

function machineForm(machine: MdMachineDto) {
  return {
    serialNumber: machine.serialNumber,
    qrCode: machine.qrCode,
    typeMesin: machine.typeMesin ?? '',
    areaCalibration: machine.areaCalibration ?? '',
    fileCertification: machine.fileCertification ?? '',
    factory: machine.factory ?? '',
    cell: machine.cell ?? '',
    building: machine.building ?? '',
  };
}

function QrCodeImage({ value, label }: { value: string | null; label: string }) {
  const [result, setResult] = useState<{
    value: string;
    image?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!value?.trim()) return;

    QRCode.toDataURL(value, { errorCorrectionLevel: 'M', margin: 1, width: 96 })
      .then((dataUrl) => {
        if (!cancelled) setResult({ value, image: dataUrl });
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setResult({
            value,
            error: cause instanceof Error ? cause.message : 'QR code tidak dapat dibuat',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [value]);

  if (!value?.trim()) return <span className="text-muted">—</span>;
  if (result?.value === value && result.error) {
    return (
      <span role="alert" className="text-fail text-xs">
        QR gagal dibuat: {result.error}
      </span>
    );
  }
  if (result?.value !== value || !result.image) {
    return <span className="text-muted text-xs">Membuat QR…</span>;
  }

  return <img src={result.image} alt={label} width={72} height={72} className="size-[72px]" />;
}

export function MdMachineImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const queryClient = useQueryClient();
  const importMachines = useMutation({
    mutationFn: async (upload: File) => {
      const form = new FormData();
      form.set('file', upload);
      return (
        await apiRequest<ImportResult>('/admin/md-machines/import', {
          method: 'POST',
          body: form,
          timeoutMs: 180_000,
        })
      ).data;
    },
    onSuccess: async () => {
      setFile(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'md-machines'] });
    },
  });

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Mesin Metal Detector</h2>
        <p className="text-muted mt-1 text-sm">
          Data mesin dan informasi kalibrasi. Impor dapat menggunakan workbook database serial MD.
        </p>
      </div>

      <form
        className="border-line bg-surface flex flex-wrap items-end gap-3 rounded-xl border p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (file) importMachines.mutate(file);
        }}
      >
        <label className="min-w-60 flex-1 space-y-2 text-sm font-medium">
          File CSV / Excel (.csv, .xlsx)
          <input
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="border-line block w-full rounded-lg border p-2"
          />
        </label>
        <Button type="submit" disabled={!file || importMachines.isPending}>
          {importMachines.isPending ? 'Mengimpor…' : 'Import Mesin'}
        </Button>
        <Button asChild variant="outline">
          <a href={apiUrl('/admin/md-machines/template?format=xlsx')}>Template Excel</a>
        </Button>
        <Button asChild variant="outline">
          <a href={apiUrl('/admin/md-machines/template?format=csv')}>Template CSV</a>
        </Button>
        {importMachines.data && (
          <p role="status" className="basis-full text-sm text-green-700">
            Import selesai: {importMachines.data.added} mesin baru, {importMachines.data.updated}{' '}
            mesin diperbarui, {importMachines.data.skipped} baris tanpa serial dilewati.
          </p>
        )}
        {importMachines.error && (
          <p role="alert" className="text-fail basis-full text-sm">
            {errorMessage(importMachines.error)}
          </p>
        )}
      </form>

      <MasterManager<MdMachineDto>
        title="Mesin Metal Detector"
        path="md-machines"
        columns={machineColumns}
        fields={machineFields}
        blank={blankMachine}
        toForm={machineForm}
        describe={(machine) => machine.serialNumber}
      />
    </section>
  );
}

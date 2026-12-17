import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MdMachineDto, PaginationMeta } from '@rqc/shared';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { errorMessage, apiRequest } from '@/lib/api-client';

interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}

interface MachinePage {
  items: MdMachineDto[];
  meta: PaginationMeta;
}

const PAGE_SIZE = 25;

function machinePageUrl(page: number, search: string): string {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(PAGE_SIZE),
  });
  if (search.trim()) params.set('q', search.trim());
  return `/admin/md-machines?${params}`;
}

function value(value: string | null): string {
  return value?.trim() || '—';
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
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  const machines = useQuery({
    queryKey: ['admin', 'md-machines', page, search],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<MachinePage> => {
      const response = await apiRequest<MdMachineDto[]>(machinePageUrl(page, search), { signal });
      return { items: response.data, meta: response.meta! };
    },
  });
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
      setPage(1);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'md-machines'] });
    },
  });

  const totalPages = machines.data?.meta.totalPages ?? 0;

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
          File Excel (.xlsx)
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="border-line block w-full rounded-lg border p-2"
          />
        </label>
        <Button type="submit" disabled={!file || importMachines.isPending}>
          {importMachines.isPending ? 'Mengimpor…' : 'Import Mesin'}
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

      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="w-full max-w-sm space-y-1 text-sm font-medium">
          Cari mesin
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Serial, tipe, factory, cell…"
            className="border-line bg-surface block w-full rounded-lg border px-3 py-2"
          />
        </label>
        <p className="text-muted text-sm">
          {machines.data?.meta.total ?? 0} mesin
        </p>
      </div>

      {machines.error && (
        <p role="alert" className="text-fail text-sm">
          Gagal memuat data mesin: {errorMessage(machines.error)}
        </p>
      )}
      <div className="border-line bg-surface overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
          <thead className="bg-canvas text-muted">
            <tr>
              {[
                'Serial Number',
                'Type',
                'Area Calibration',
                'File Certification',
                'QR Code View',
                'Factory',
                'Cell',
                'Building',
                'QR Code',
              ].map((heading) => (
                <th key={heading} scope="col" className="border-line border-b px-3 py-3 font-semibold">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {machines.isPending && (
              <tr>
                <td colSpan={9} className="text-muted px-3 py-8 text-center">
                  Memuat data mesin…
                </td>
              </tr>
            )}
            {!machines.isPending && machines.data?.items.length === 0 && (
              <tr>
                <td colSpan={9} className="text-muted px-3 py-8 text-center">
                  Tidak ada data mesin.
                </td>
              </tr>
            )}
            {machines.data?.items.map((machine) => (
              <tr key={machine.id} className="border-line border-b last:border-0">
                <td className="px-3 py-3 font-medium">{machine.serialNumber}</td>
                <td className="px-3 py-3">{value(machine.typeMesin)}</td>
                <td className="px-3 py-3">{value(machine.areaCalibration)}</td>
                <td className="max-w-48 truncate px-3 py-3" title={machine.fileCertification ?? ''}>
                  {value(machine.fileCertification)}
                </td>
                <td className="px-3 py-3">
                  <QrCodeImage
                    value={machine.barcodeViewReport || machine.qrCode}
                    label={`QR Code View untuk ${machine.serialNumber}`}
                  />
                </td>
                <td className="px-3 py-3">{value(machine.factory)}</td>
                <td className="px-3 py-3">{value(machine.cell)}</td>
                <td className="px-3 py-3">{value(machine.building)}</td>
                <td className="px-3 py-3">
                  <QrCodeImage
                    value={machine.qrCode}
                    label={`QR Code mesin ${machine.serialNumber}`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="text-muted">
          Halaman {machines.data?.meta.page ?? page} dari {Math.max(totalPages, 1)}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={page <= 1 || machines.isFetching}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Sebelumnya
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={page >= totalPages || machines.isFetching}
            onClick={() => setPage((current) => current + 1)}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </section>
  );
}

import type { DefectMasterDto, PoMasterDto, PointMasterDto, UserMasterDto } from '@rqc/shared';

import { Badge } from '@/components/ui/badge';

import { MasterManager } from './master-manager';

export function PoMasterPage() {
  return (
    <MasterManager<PoMasterDto>
      title="Master PO"
      path="po-masters"
      exportPath="po-masters-export"
      importable
      note="Kolom CSV: PO, ARTIKEL, MODEL, DESTINATION, CELL, FACTORY. Satu PO bisa punya beberapa Article."
      blank={{
        poNumber: '',
        article: '',
        model: '',
        destination: '',
        cellCode: '',
        factoryCode: '',
      }}
      toForm={(row) => ({
        poNumber: row.poNumber,
        article: row.article,
        model: row.model,
        destination: row.destination,
        cellCode: row.cellCode,
        factoryCode: row.factoryCode,
      })}
      describe={(row) => `PO ${row.poNumber} · ${row.article} · ${row.model}`}
      fields={[
        { name: 'poNumber', label: 'PO', required: true, maxLength: 30 },
        { name: 'article', label: 'Article', required: true, maxLength: 30 },
        { name: 'model', label: 'Model', required: true, maxLength: 100, wide: true },
        { name: 'destination', label: 'Destination', maxLength: 100 },
        { name: 'cellCode', label: 'Cell (mis. F2-14)', maxLength: 20 },
        { name: 'factoryCode', label: 'Factory (mis. F2)', maxLength: 10 },
      ]}
      columns={[
        { header: 'PO', cell: (row) => row.poNumber },
        { header: 'Article', cell: (row) => row.article },
        { header: 'Model', cell: (row) => row.model },
        { header: 'Destination', cell: (row) => row.destination },
        { header: 'Cell', cell: (row) => row.cellCode },
        { header: 'Factory', cell: (row) => row.factoryCode },
      ]}
    />
  );
}

const DEFECT_AREAS = ['Cutting', 'Sewing', 'Assembly'];

export function DefectMasterPage() {
  return (
    <MasterManager<DefectMasterDto>
      title="Master Defect"
      path="defect-masters"
      exportPath="defect-masters-export"
      importable
      note="Kolom CSV: AREA, DEFECT NAME, DESKRIPSI. Area Cutting, Sewing, atau Assembly menentukan point yang memakainya."
      blank={{ area: 'Cutting', name: '', description: '' }}
      toForm={(row) => ({ area: row.area, name: row.name, description: row.description })}
      describe={(row) => `${row.area} · ${row.name}`}
      fields={[
        { name: 'area', label: 'Area', required: true, maxLength: 50, suggestions: DEFECT_AREAS },
        { name: 'name', label: 'Defect Name', required: true, maxLength: 100 },
        { name: 'description', label: 'Deskripsi', type: 'textarea', maxLength: 1000, wide: true },
      ]}
      columns={[
        { header: 'Area', cell: (row) => row.area },
        { header: 'Defect Name', cell: (row) => row.name },
        {
          header: 'Deskripsi',
          cell: (row) => <span className="text-muted">{row.description}</span>,
        },
      ]}
    />
  );
}

export function PointMasterPage() {
  return (
    <MasterManager<PointMasterDto>
      title="Master Point SOP"
      path="points"
      exportPath="points-export"
      paged={false}
      note="Perubahan langsung berlaku di checklist yang belum dikirim. Point yang sudah terisi atau ada di riwayat tidak dihapus, hanya dinonaktifkan. Menjalankan pnpm db:seed mengembalikan daftar ke template Excel."
      blank={{
        area: '',
        process: '',
        title: '',
        type: 'STANDARD',
        startTime: '08:00',
        endTime: '09:00',
        number: '1',
        isActive: true,
      }}
      toForm={(row) => ({
        area: row.area,
        process: row.process,
        title: row.title,
        type: row.type,
        startTime: row.startTime,
        endTime: row.endTime,
        number: String(row.number),
        isActive: row.isActive,
      })}
      describe={(row) => `${row.startTime} · ${row.area} · ${row.title}`}
      fields={[
        {
          name: 'area',
          label: 'Area',
          required: true,
          maxLength: 100,
          suggestions: ['Area Assembling', 'Proses Cutting', 'Proses Sewing'],
        },
        { name: 'process', label: 'Proses (kelompok point)', maxLength: 100 },
        { name: 'title', label: 'Point SOP', type: 'textarea', required: true, wide: true },
        {
          name: 'type',
          label: 'Tipe',
          type: 'select',
          options: [
            { value: 'STANDARD', label: 'Standar (Follow SOP)' },
            { value: 'VALIDATION', label: 'Validasi (dengan Defect Finding)' },
          ],
        },
        { name: 'number', label: 'Nomor urut', type: 'number', required: true },
        { name: 'startTime', label: 'Jam mulai', type: 'time', required: true },
        { name: 'endTime', label: 'Jam selesai', type: 'time', required: true },
        { name: 'isActive', label: 'Aktif (dipakai di checklist baru)', type: 'checkbox' },
      ]}
      columns={[
        { header: 'Jam', cell: (row) => `${row.startTime}–${row.endTime}` },
        { header: 'No', cell: (row) => row.number },
        { header: 'Area', cell: (row) => row.area },
        { header: 'Proses', cell: (row) => row.process || '–' },
        { header: 'Point SOP', cell: (row) => <span className="block min-w-64">{row.title}</span> },
        {
          header: 'Tipe',
          cell: (row) => (
            <Badge tone={row.type === 'VALIDATION' ? 'info' : 'neutral'}>
              {row.type === 'VALIDATION' ? 'Validasi' : 'Standar'}
            </Badge>
          ),
        },
        {
          header: 'Status',
          cell: (row) => (
            <Badge tone={row.isActive ? 'ok' : 'neutral'}>
              {row.isActive ? 'Aktif' : 'Nonaktif'}
            </Badge>
          ),
        },
      ]}
    />
  );
}

export function UserMasterPage() {
  return (
    <MasterManager<UserMasterDto>
      title="Master User"
      path="users"
      note="Password wajib diisi saat membuat akun. Saat mengubah akun, isi Password baru hanya jika ingin meresetnya. Akun yang dinonaktifkan tidak dapat masuk."
      blank={{
        nik: '',
        name: '',
        role: 'RQC',
        isActive: true,
        password: '',
      }}
      toForm={(row) => ({
        nik: row.nik,
        name: row.name,
        role: row.role,
        isActive: row.isActive,
        password: '',
      })}
      describe={(row) => `${row.nik} · ${row.name}`}
      deletable={false}
      fields={[
        { name: 'nik', label: 'NIK', required: true, maxLength: 20 },
        { name: 'name', label: 'Nama', required: true, maxLength: 200 },
        {
          name: 'role',
          label: 'Peran',
          type: 'select',
          options: [
            { value: 'RQC', label: 'RQC' },
            { value: 'SPV', label: 'SPV' },
            { value: 'ADMIN', label: 'Admin' },
          ],
        },
        { name: 'isActive', label: 'Aktif (dapat masuk)', type: 'checkbox' },
        {
          name: 'password',
          label: 'Password awal / baru',
          type: 'password',
          requiredOnCreate: true,
          omitIfEmpty: true,
          maxLength: 200,
          wide: true,
        },
      ]}
      columns={[
        { header: 'NIK', cell: (row) => row.nik },
        { header: 'Nama', cell: (row) => row.name },
        { header: 'Peran', cell: (row) => row.role },
        {
          header: 'Status',
          cell: (row) => (
            <Badge tone={row.isActive ? 'ok' : 'neutral'}>
              {row.isActive ? 'Aktif' : 'Nonaktif'}
            </Badge>
          ),
        },
      ]}
    />
  );
}

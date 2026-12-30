import type { DefectMasterDto, PoMasterDto, PointMasterDto, UserMasterDto } from '@rqc/shared';

import { Badge } from '@/components/ui/badge';

import { MasterManager } from './master-manager';

export function PoMasterPage() {
  return (
    <MasterManager<PoMasterDto>
      title="Master PO"
      path="po-masters"
      exportPath="po-masters-export"
      serverPaged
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
      describe={(row) =>
        `PO ${row.poNumber} · ${row.article} · ${row.model} · ${row.destination} · ${row.cellCode} · ${row.factoryCode}`
      }
      fields={[
        { name: 'poNumber', label: 'PO', required: true, maxLength: 30 },
        { name: 'article', label: 'Article', required: true, maxLength: 30 },
        { name: 'model', label: 'Model', required: true, maxLength: 100, wide: true },
        { name: 'destination', label: 'Destination', maxLength: 100 },
        { name: 'cellCode', label: 'Cell (mis. F2-14)', maxLength: 20 },
        { name: 'factoryCode', label: 'Factory (mis. F2)', maxLength: 10 },
      ]}
      columns={[
        {
          header: 'PO',
          sortKey: 'poNumber',
          filterParam: 'filterPo',
          value: (row) => row.poNumber,
          cell: (row) => row.poNumber,
        },
        {
          header: 'Article',
          sortKey: 'article',
          filterParam: 'filterArticle',
          value: (row) => row.article,
          cell: (row) => row.article,
        },
        {
          header: 'Model',
          sortKey: 'model',
          filterParam: 'filterModel',
          value: (row) => row.model,
          cell: (row) => row.model,
        },
        {
          header: 'Destination',
          sortKey: 'destination',
          filterParam: 'filterDestination',
          value: (row) => row.destination,
          cell: (row) => row.destination,
        },
        {
          header: 'Cell',
          sortKey: 'cellCode',
          filterParam: 'filterCell',
          value: (row) => row.cellCode,
          cell: (row) => row.cellCode,
        },
        {
          header: 'Factory',
          sortKey: 'factoryCode',
          filterParam: 'filterFactory',
          value: (row) => row.factoryCode,
          cell: (row) => row.factoryCode,
        },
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
        { header: 'Area', sortKey: 'area', value: (row) => row.area, cell: (row) => row.area },
        { header: 'Defect Name', sortKey: 'name', value: (row) => row.name, cell: (row) => row.name },
        {
          header: 'Deskripsi',
          sortKey: 'description',
          value: (row) => row.description,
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
      describe={(row) =>
        `${row.startTime} · ${row.endTime} · ${row.number} · ${row.area} · ${row.process} · ${row.title} · ${row.type} · ${row.isActive ? 'aktif' : 'nonaktif'}`
      }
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
        {
          header: 'Jam',
          sortKey: 'startTime',
          value: (row) => row.startTime,
          cell: (row) => `${row.startTime}–${row.endTime}`,
        },
        { header: 'No', sortKey: 'number', value: (row) => row.number, cell: (row) => row.number },
        { header: 'Area', sortKey: 'area', value: (row) => row.area, cell: (row) => row.area },
        {
          header: 'Proses',
          sortKey: 'process',
          value: (row) => row.process,
          cell: (row) => row.process || '–',
        },
        {
          header: 'Point SOP',
          sortKey: 'title',
          value: (row) => row.title,
          cell: (row) => <span className="block min-w-64">{row.title}</span>,
        },
        {
          header: 'Tipe',
          sortKey: 'type',
          value: (row) => row.type,
          cell: (row) => (
            <Badge tone={row.type === 'VALIDATION' ? 'info' : 'neutral'}>
              {row.type === 'VALIDATION' ? 'Validasi' : 'Standar'}
            </Badge>
          ),
        },
        {
          header: 'Status',
          sortKey: 'isActive',
          value: (row) => (row.isActive ? 'Aktif' : 'Nonaktif'),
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
      note="Password wajib diisi saat membuat akun. Saat mengubah akun, isi Password baru hanya jika ingin meresetnya. User yang memiliki riwayat checklist akan dinonaktifkan, bukan dihapus."
      blank={{
        nik: '',
        name: '',
        role: 'RQC',
        building: '',
        area: '',
        isActive: true,
        password: '',
      }}
      toForm={(row) => ({
        nik: row.nik,
        name: row.name,
        role: row.role,
        building: row.building,
        area: row.area,
        isActive: row.isActive,
        password: '',
      })}
      describe={(row) =>
        `${row.nik} · ${row.name} · ${row.role}${row.building ? ` · ${row.building}` : ''}${row.area ? ` · ${row.area}` : ''} · ${row.isActive ? 'Aktif' : 'Nonaktif'}`
      }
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
        { name: 'building', label: 'Building', maxLength: 100 },
        { name: 'area', label: 'Area', maxLength: 100 },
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
        { header: 'NIK', sortKey: 'nik', value: (row) => row.nik, cell: (row) => row.nik },
        { header: 'Nama', sortKey: 'name', value: (row) => row.name, cell: (row) => row.name },
        { header: 'Peran', sortKey: 'role', value: (row) => row.role, cell: (row) => row.role },
        {
          header: 'Building',
          sortKey: 'building',
          value: (row) => row.building,
          cell: (row) => row.building || '–',
        },
        {
          header: 'Area',
          sortKey: 'area',
          value: (row) => row.area,
          cell: (row) => row.area || '–',
        },
        {
          header: 'Status',
          sortKey: 'isActive',
          value: (row) => (row.isActive ? 'Aktif' : 'Nonaktif'),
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

/** Persentase sudah dibulatkan 1 desimal. OK% = OK / (OK + Not OK), NA tidak dihitung. */
export interface DashboardCounts {
  ok: number;
  notOk: number;
  /** OK + Not OK, yaitu point yang dinilai. */
  total: number;
  okPct: number;
  notOkPct: number;
}

export interface DashboardPointDto extends DashboardCounts {
  title: string;
  type: 'STANDARD' | 'VALIDATION';
}

export interface DashboardProcessDto extends DashboardCounts {
  name: string;
  points: DashboardPointDto[];
}

export interface DashboardAreaDto extends DashboardCounts {
  name: string;
  processes: DashboardProcessDto[];
}

/** Satu baris peringkat. `name` adalah yang diperingkat, `detail` keterangan tambahan. */
export interface DashboardRankDto extends DashboardCounts {
  name: string;
  detail: string;
}

/** Peringkat dengan Not OK terbanyak (hanya yang punya Not OK), maksimal 5 baris. */
export interface DashboardTopDto {
  factories: DashboardRankDto[];
  cells: DashboardRankDto[];
  points: DashboardRankDto[];
  rqcs: DashboardRankDto[];
}

export interface DashboardDefectDto {
  name: string;
  qty: number;
  checklistCount: number;
  rate: number;
}

export interface DashboardOverviewDto {
  from: string;
  to: string;
  factory: string;
  /** Nomor Cell terpilih, kosong bila semua. */
  cell: string;
  /** NIK RQC terpilih, kosong bila semua. */
  rqc: string;
  factories: string[];
  cellOptions: number[];
  rqcOptions: { nik: string; name: string }[];
  top: DashboardTopDto;
  factoryStats: DashboardRankDto[];
  defects: DashboardDefectDto[];
  summary: DashboardCounts;
  areas: DashboardAreaDto[];
}

/** Satu baris Detail Checklist: tanggal, jam, factory, cell, NIK, RQC. */
export interface DashboardChecklistRowDto {
  itemId: string;
  date: string;
  time: string;
  factory: string;
  cell: string;
  nik: string;
  rqc: string;
  result: 'OK' | 'NOT_OK';
}

export interface DashboardFindingDto {
  itemId: string;
  area: string;
  process: string;
  title: string;
  result: 'OK' | 'NOT_OK' | 'NA' | null;
  remarks: string;
  findings: {
    id: string;
    defectName: string;
    qty: number | null;
    photos: { id: string }[];
  }[];
}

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

export interface DashboardContributionDto extends DashboardCounts {
  name: string;
  count: number;
  percentage: number;
}

export interface DashboardFactoryAreaDto {
  factory: string;
  areas: DashboardContributionDto[];
}

export interface DashboardProcessDefectDto {
  name: string;
  qty: number;
  checklistCount: number;
}

export interface DashboardProcessDetailDto extends DashboardCounts {
  area: string;
  process: string;
  checkingQty: number;
  defects: DashboardProcessDefectDto[];
}

export interface DashboardChecklistSummaryDto {
  area: string;
  process: string;
  title: string;
  ok: number;
  notOk: number;
  na: number;
  pending: number;
  total: number;
}

export interface DashboardChecklistOccurrenceDto {
  id: string;
  date: string;
  time: string;
  factory: string;
  cell: string;
  nik: string;
  rqc: string;
  result: 'OK' | 'NOT_OK' | 'NA' | null;
  remarks: string;
  supervisor?: string;
  improvementNotes?: string;
  photos: { id: string }[];
  improvementPhotos?: { id: string }[];
  defects: {
    id: string;
    name: string;
    qty: number | null;
    improvementNotes?: string;
    photos: { id: string }[];
    improvementPhotos?: { id: string }[];
  }[];
}

export interface DashboardOverviewDto {
  from: string;
  to: string;
  factory: string;
  area: string;
  /** Nomor Cell terpilih, kosong bila semua. */
  cell: string;
  /** NIK RQC terpilih, kosong bila semua. */
  rqc: string;
  /** Model terpilih, kosong bila semua. */
  model: string;
  result: '' | 'OK' | 'NOT_OK';
  factories: string[];
  cellOptions: number[];
  areaOptions: string[];
  modelOptions: string[];
  rqcOptions: { nik: string; name: string }[];
  factoryContributions: DashboardContributionDto[];
  areaContributions: DashboardContributionDto[];
  factoryAreas: DashboardFactoryAreaDto[];
  processDetails: DashboardProcessDetailDto[];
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
  supervisor?: string;
  improvementNotes?: string;
  photos: { id: string }[];
  improvementPhotos?: { id: string }[];
  findings: {
    id: string;
    defectName: string;
    qty: number | null;
    improvementNotes?: string;
    photos: { id: string }[];
    improvementPhotos?: { id: string }[];
  }[];
}

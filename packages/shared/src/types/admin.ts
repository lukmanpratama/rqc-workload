import type { UserRole } from '../enums/user-role.js';

export interface UserMasterDto {
  id: string;
  nik: string;
  name: string;
  role: UserRole;
  building: string;
  area: string;
  isActive: boolean;
}

export interface PoMasterDto {
  id: number;
  poNumber: string;
  article: string;
  model: string;
  destination: string;
  factoryCode: string;
  cellCode: string;
}

export interface DefectMasterDto {
  id: number;
  area: string;
  name: string;
  description: string;
}

export interface PointMasterDto {
  /** ID jadwal (activity_schedules). */
  id: string;
  code: string;
  area: string;
  process: string;
  title: string;
  type: 'STANDARD' | 'VALIDATION';
  startTime: string;
  endTime: string;
  number: number;
  isActive: boolean;
}

export interface ImportResultDto {
  added: number;
  updated: number;
  skipped: number;
}

export interface AdminCellRowDto {
  id: string;
  checklistId: string;
  date: string;
  factory: string;
  cell: string;
  nik: string;
  rqc: string;
  poNumber: string;
  model: string;
  sent: boolean;
  ok: number;
  notOk: number;
  na: number;
  pending: number;
}

export interface AdminFindingDto {
  id: string;
  defectName: string;
  qty: number | null;
  improvementNotes?: string;
  photos: string[];
  improvementPhotos?: string[];
}

export interface AdminItemDto {
  id: string;
  startTime: string;
  endTime: string;
  number: number;
  area: string;
  process: string;
  title: string;
  type: 'STANDARD' | 'VALIDATION';
  result: 'OK' | 'NOT_OK' | 'NA' | null;
  remarks: string;
  supervisor: string;
  improvementNotes?: string;
  findingCount: number;
  photos: string[];
  improvementPhotos?: string[];
  findings: AdminFindingDto[];
}

export interface AdminCellDetailDto extends AdminCellRowDto {
  cellNumber?: number;
  article: string;
  model: string;
  destination: string;
  items: AdminItemDto[];
}

export interface AdminFindingRowDto {
  id: string;
  date: string;
  factory: string;
  cell: string;
  nik: string;
  rqc: string;
  area: string;
  process: string;
  title: string;
  defectName: string;
  qty: number | null;
  improvementNotes?: string;
  photos: string[];
  improvementPhotos?: string[];
}

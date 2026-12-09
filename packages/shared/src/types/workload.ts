import type { ActivityResult, ActivityType } from '../enums/activity.js';
import type { ChecklistStatus } from '../enums/checklist.js';
import type { UserRole } from '../enums/user-role.js';

export interface AuthUser {
  id: string;
  nik: string;
  name: string;
  role: UserRole;
}

export interface FactoryOption {
  id: number;
  name: string;
}

export interface DefectPhotoDto {
  id: string;
}

export interface FindingDto {
  id: string;
  defectName: string;
  qty: number | null;
  description: string;
  photos: DefectPhotoDto[];
}

export interface ChecklistItemDto {
  id: string;
  number: number;
  title: string;
  details: string[];
  type: ActivityType;
  result: ActivityResult | null;
  remarks: string;
  findings: FindingDto[];
  /** Hal yang masih kurang menurut aturan server. Kosong berarti point lengkap. */
  issues: string[];
}

export interface TimeBlockDto {
  startTime: string;
  endTime: string;
  area: string;
  items: ChecklistItemDto[];
}

export interface CellCheckDto {
  id: string;
  factoryId: number;
  factoryName: string;
  cellNumber: number;
  poNumber: string;
  article: string;
  model: string;
  destination: string;
  blocks: TimeBlockDto[];
}

export interface ChecklistDto {
  id: string;
  /** Tanggal kerja, format YYYY-MM-DD. */
  date: string;
  status: ChecklistStatus;
  submittedAt: string | null;
  cells: CellCheckDto[];
}

export interface TodayDto {
  date: string;
  checklist: ChecklistDto | null;
  factories: FactoryOption[];
}

export interface ChecklistSummaryDto {
  id: string;
  date: string;
  status: ChecklistStatus;
  submittedAt: string | null;
  cells: { factoryName: string; cellNumber: number }[];
  totalPoints: number;
  completedPoints: number;
  notOkPoints: number;
}

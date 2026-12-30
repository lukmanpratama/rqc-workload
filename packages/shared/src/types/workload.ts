import type { ActivityResult, ActivityType } from '../enums/activity.js';
import type { ChecklistStatus } from '../enums/checklist.js';
import type { ChecklistType } from '../enums/checklist-type.js';
import type { UserRole } from '../enums/user-role.js';

export interface AuthUser {
  id: string;
  nik: string;
  name: string;
  role: UserRole;
  building: string;
  area: string;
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
  improvementNotes?: string;
  photos: DefectPhotoDto[];
  improvementPhotos?: DefectPhotoDto[];
}

export interface PoOptionDto {
  id: number;
  poNumber: string;
  article: string;
  model: string;
  destination: string;
  /** Contoh F2-14. */
  cellCode: string;
}

export interface ModelOptionDto {
  model: string;
}

export interface DefectOptionDto {
  area: string;
  name: string;
  description: string;
}

export interface ChecklistItemDto {
  id: string;
  number: number;
  title: string;
  details: string[];
  type: ActivityType;
  /** Hasil per sub-point, urutannya sama dengan `details`. Kosong bila point tanpa sub-point. */
  detailResults: (ActivityResult | null)[];
  /** Untuk point dengan sub-point, dihitung server dari `detailResults`. */
  result: ActivityResult | null;
  remarks: string;
  supervisor: string;
  improvementNotes?: string;
  photos: DefectPhotoDto[];
  improvementPhotos?: DefectPhotoDto[];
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
  areaModels: Record<string, string>;
  destination: string;
  /** Terisi setelah Cell dikirim; Cell terkirim tidak dapat diubah. */
  submittedAt: string | null;
  blocks: TimeBlockDto[];
}

export interface ChecklistDto {
  id: string;
  /** Tanggal kerja, format YYYY-MM-DD. */
  date: string;
  checklistType: ChecklistType;
  /** SUBMITTED bila semua Cell sudah dikirim. */
  status: ChecklistStatus;
  submittedAt: string | null;
  cells: CellCheckDto[];
}

export interface TodayDto {
  date: string;
  checklist: ChecklistDto | null;
  checklists?: ChecklistDto[];
  factories: FactoryOption[];
}

export interface ChecklistCellSummaryDto {
  id: string;
  factoryName: string;
  cellNumber: number;
  submittedAt: string | null;
  totalPoints: number;
  completedPoints: number;
  notOkPoints: number;
}

export interface ChecklistSummaryDto {
  id: string;
  date: string;
  checklistType: ChecklistType;
  status: ChecklistStatus;
  submittedAt: string | null;
  cells: ChecklistCellSummaryDto[];
  totalPoints: number;
  completedPoints: number;
  notOkPoints: number;
}

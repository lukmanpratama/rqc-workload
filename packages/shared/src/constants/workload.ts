/** Nilai header X-Requested-With yang wajib ada pada request pengubah data (anti-CSRF). */
export const CSRF_HEADER_VALUE = 'rqc-web';

export const MAX_CELL_NUMBER = 99;
export const MAX_FINDINGS_PER_ITEM = 20;
export const MAX_PHOTOS_PER_FINDING = 5;

export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function formatCell(cellNumber: number): string {
  return `Cell ${String(cellNumber).padStart(2, '0')}`;
}

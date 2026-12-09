/** Nilai header X-Requested-With yang wajib ada pada request pengubah data (anti-CSRF). */
export const CSRF_HEADER_VALUE = 'rqc-web';

export const MAX_CELL_NUMBER = 99;
export const MAX_FINDINGS_PER_ITEM = 20;
export const MAX_PHOTOS_PER_FINDING = 5;

export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function formatCell(cellNumber: number): string {
  return `Cell ${String(cellNumber).padStart(2, '0')}`;
}

/** Kode Cell di master PO, contoh "Factory 2" + 14 menjadi "F2-14". */
export function poCellCode(factoryName: string, cellNumber: number): string {
  const factory = factoryName.match(/\d+/)?.[0] ?? factoryName;
  return `F${factory}-${cellNumber}`;
}

// Area master defect mengikuti area di checklist: "Proses Cutting" memakai defect Cutting.
const DEFECT_AREAS = ['Cutting', 'Sewing', 'Assembly'] as const;
const AREA_ALIASES: Record<string, (typeof DEFECT_AREAS)[number]> = { assembling: 'Assembly' };

export function defectAreaOf(checklistArea: string): string | null {
  const words = checklistArea.toLowerCase().split(/\s+/);
  for (const word of words) {
    const alias = AREA_ALIASES[word];
    if (alias) return alias;
    const match = DEFECT_AREAS.find((area) => area.toLowerCase() === word);
    if (match) return match;
  }
  return null;
}

/**
 * Morning Briefing di checklist Excel tidak punya kolom Follow SOP. Ini catatan
 * pengingat, bukan point: tidak dinilai dan tidak dihitung.
 */
export const MORNING_BRIEFING = {
  startTime: '07:00',
  endTime: '08:00',
  text: 'Morning Briefing & Roving QC menyiapkan MCS, BSOM and Swatch book, color window',
} as const;

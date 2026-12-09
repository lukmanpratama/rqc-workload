// Satu-satunya aturan kelengkapan point. Web hanya menampilkan hasilnya.
import type { ActivityResult, ActivityType } from '@rqc/shared';

export interface IssueInput {
  type: ActivityType;
  detailResults?: (ActivityResult | null)[];
  result: ActivityResult | null;
  remarks: string;
  findings: {
    defectName: string;
    qty: number | null;
    photos: unknown[];
  }[];
}

/**
 * Hasil point dengan sub-point: kosong sampai semua sub-point dipilih,
 * NOT OK bila ada yang NOT OK, NA bila semuanya NA, selain itu OK.
 */
export function combineResults(results: (ActivityResult | null)[]): ActivityResult | null {
  if (results.length === 0 || results.some((result) => result === null)) return null;
  if (results.includes('NOT_OK')) return 'NOT_OK';
  if (results.every((result) => result === 'NA')) return 'NA';
  return 'OK';
}

export function requiresDefect(type: ActivityType, result: ActivityResult | null): boolean {
  return type === 'VALIDATION' && result === 'NOT_OK';
}

/**
 * Remarks hanya untuk NOT OK pada point standar. Point validasi mencatat temuannya
 * di Defect Finding. Pada hasil lain isinya dikosongkan server.
 */
export function remarksAllowed(type: ActivityType, result: ActivityResult | null): boolean {
  return remarksRequired(type, result);
}

/** Remarks wajib hanya untuk NOT OK pada point standar. */
export function remarksRequired(type: ActivityType, result: ActivityResult | null): boolean {
  return type !== 'VALIDATION' && result === 'NOT_OK';
}

export function itemIssues(item: IssueInput): string[] {
  const pending = (item.detailResults ?? []).filter((result) => result === null).length;
  if (pending > 0) return [`Pilih hasil untuk ${pending} sub-point`];
  if (!item.result) return ['Pilih hasil pemeriksaan'];

  const issues: string[] = [];

  if (remarksRequired(item.type, item.result) && !item.remarks.trim()) {
    issues.push('Remarks wajib diisi');
  }

  if (requiresDefect(item.type, item.result)) {
    if (item.findings.length === 0) issues.push('Tambahkan minimal satu Defect Finding');

    item.findings.forEach((finding, index) => {
      const missing = [
        !finding.defectName.trim() && 'Defect Name',
        !finding.qty && 'Qty',
        finding.photos.length === 0 && 'Foto',
      ].filter(Boolean);

      if (missing.length > 0) issues.push(`Defect ${index + 1}: lengkapi ${missing.join(', ')}`);
    });
  }

  return issues;
}

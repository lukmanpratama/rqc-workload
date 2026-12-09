// Satu-satunya aturan kelengkapan point. Web hanya menampilkan hasilnya.
import type { ActivityResult, ActivityType } from '@rqc/shared';

export interface IssueInput {
  type: ActivityType;
  result: ActivityResult | null;
  remarks: string;
  findings: {
    defectName: string;
    qty: number | null;
    description: string;
    photos: unknown[];
  }[];
}

export function requiresDefect(type: ActivityType, result: ActivityResult | null): boolean {
  return type === 'VALIDATION' && result === 'NOT_OK';
}

export function itemIssues(item: IssueInput): string[] {
  if (!item.result) return ['Pilih hasil pemeriksaan'];

  const issues: string[] = [];

  if (item.result !== 'OK' && !item.remarks.trim()) issues.push('Remarks wajib diisi');

  if (requiresDefect(item.type, item.result)) {
    if (item.findings.length === 0) issues.push('Tambahkan minimal satu Defect Finding');

    item.findings.forEach((finding, index) => {
      const missing = [
        !finding.defectName.trim() && 'Defect Name',
        !finding.qty && 'Qty',
        !finding.description.trim() && 'Description',
        finding.photos.length === 0 && 'Foto',
      ].filter(Boolean);

      if (missing.length > 0) issues.push(`Defect ${index + 1}: lengkapi ${missing.join(', ')}`);
    });
  }

  return issues;
}

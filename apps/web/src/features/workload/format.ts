import type { CellCheckDto, ChecklistItemDto } from '@rqc/shared';

export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function itemsOf(cell: CellCheckDto): ChecklistItemDto[] {
  return cell.blocks.flatMap((block) => block.items);
}

export function countComplete(items: ChecklistItemDto[]): number {
  return items.filter((item) => item.issues.length === 0).length;
}

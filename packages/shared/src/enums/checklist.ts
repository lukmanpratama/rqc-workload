export const CHECKLIST_STATUSES = ['DRAFT', 'SUBMITTED'] as const;

export type ChecklistStatus = (typeof CHECKLIST_STATUSES)[number];

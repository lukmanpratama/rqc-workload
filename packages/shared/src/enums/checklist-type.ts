export const CHECKLIST_TYPES = [
  'CUT_TO_BOX',
  'BOTTOM_HOTPRESS',
  'BOTTOM_STOCKFIT',
  'BOTTOM_ROLLING_COMPOUND',
  'INHOUSE_NOSEW',
  'INHOUSE_PRINTING',
  'INHOUSE_HF_WELDING',
] as const;

export type ChecklistType = (typeof CHECKLIST_TYPES)[number];

export interface AreaChecklistMenu {
  type: ChecklistType;
  label: string;
  description: string;
}

const MENU_BY_TYPE: Record<ChecklistType, AreaChecklistMenu> = {
  CUT_TO_BOX: {
    type: 'CUT_TO_BOX',
    label: 'RQC Cut to Box',
    description: 'Daily Checklist RQC Cut to Box',
  },
  BOTTOM_HOTPRESS: {
    type: 'BOTTOM_HOTPRESS',
    label: 'RQC Bottom – Hot Press',
    description: 'Daily Checklist RQC Bottom Hot Press',
  },
  BOTTOM_STOCKFIT: {
    type: 'BOTTOM_STOCKFIT',
    label: 'RQC Bottom – Stockfit',
    description: 'Daily Checklist RQC Bottom Stockfit',
  },
  BOTTOM_ROLLING_COMPOUND: {
    type: 'BOTTOM_ROLLING_COMPOUND',
    label: 'RQC Bottom – Rolling Compound',
    description: 'Daily Checklist RQC Bottom Rolling Compound',
  },
  INHOUSE_NOSEW: {
    type: 'INHOUSE_NOSEW',
    label: 'RQC Inhouse – Nosew',
    description: 'Daily Checklist RQC Inhouse Nosew',
  },
  INHOUSE_PRINTING: {
    type: 'INHOUSE_PRINTING',
    label: 'RQC Inhouse – Printing',
    description: 'Daily Checklist RQC Inhouse Printing',
  },
  INHOUSE_HF_WELDING: {
    type: 'INHOUSE_HF_WELDING',
    label: 'RQC Inhouse – HF Welding',
    description: 'Daily Checklist RQC Inhouse HF Welding / Emboss',
  },
};

export const ALL_CHECKLIST_MENUS: AreaChecklistMenu[] = [
  MENU_BY_TYPE.CUT_TO_BOX,
  MENU_BY_TYPE.BOTTOM_HOTPRESS,
  MENU_BY_TYPE.BOTTOM_STOCKFIT,
  MENU_BY_TYPE.BOTTOM_ROLLING_COMPOUND,
  MENU_BY_TYPE.INHOUSE_NOSEW,
  MENU_BY_TYPE.INHOUSE_PRINTING,
  MENU_BY_TYPE.INHOUSE_HF_WELDING,
];

export const BOTTOM_CHECKLIST_MENUS: AreaChecklistMenu[] = [
  MENU_BY_TYPE.BOTTOM_HOTPRESS,
  MENU_BY_TYPE.BOTTOM_STOCKFIT,
  MENU_BY_TYPE.BOTTOM_ROLLING_COMPOUND,
];

export const INHOUSE_CHECKLIST_MENUS: AreaChecklistMenu[] = [
  MENU_BY_TYPE.INHOUSE_NOSEW,
  MENU_BY_TYPE.INHOUSE_PRINTING,
  MENU_BY_TYPE.INHOUSE_HF_WELDING,
];

export function normalizeUserArea(area: string | null | undefined): string {
  const cleaned = (area ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const lower = cleaned.toLowerCase();
  if (lower === 'all') return 'All';
  if (lower === 'cell') return 'Cell';
  if (lower === 'hot press' || lower === 'hotpress') return 'Hot Press';
  if (lower === 'stockfit' || lower === 'stockfitt') return 'Stockfit';
  if (lower === 'rolling compound') return 'Rolling Compound';
  if (lower === 'no sew' || lower === 'nosew') return 'Nosew';
  if (lower === 'printing') return 'Printing';
  if (lower === 'hf welding' || lower === 'printing-emboss' || lower === 'emboss') {
    return 'HF Welding';
  }
  return cleaned;
}

export function isAllArea(area: string | null | undefined): boolean {
  return normalizeUserArea(area).toLowerCase() === 'all';
}

export function isBottomBuilding(building: string | null | undefined): boolean {
  return (building ?? '').trim().toLowerCase().startsWith('bottom');
}

export function isInhouseBuilding(building: string | null | undefined): boolean {
  return (building ?? '').trim().toLowerCase().startsWith('inhouse');
}

export function checklistMenuByType(type: string | null | undefined): AreaChecklistMenu | null {
  if (!type || !(type in MENU_BY_TYPE)) return null;
  return MENU_BY_TYPE[type as ChecklistType];
}

export function canAccessChecklistType(
  area: string | null | undefined,
  building: string | null | undefined,
  type: ChecklistType,
): boolean {
  if (isAllArea(area)) return true;
  if (isBottomBuilding(building)) {
    return (
      type === 'BOTTOM_HOTPRESS' ||
      type === 'BOTTOM_STOCKFIT' ||
      type === 'BOTTOM_ROLLING_COMPOUND'
    );
  }
  if (isInhouseBuilding(building)) {
    return (
      type === 'INHOUSE_NOSEW' ||
      type === 'INHOUSE_PRINTING' ||
      type === 'INHOUSE_HF_WELDING'
    );
  }
  return checklistMenuForArea(area)?.type === type;
}

/** Menentukan jenis checklist RQC berdasarkan Area kerja user. */
export function checklistMenuForArea(
  area: string | null | undefined,
  building?: string | null,
): AreaChecklistMenu | null {
  const normalized = normalizeUserArea(area).toLowerCase();
  if (normalized === 'all') return MENU_BY_TYPE.CUT_TO_BOX;
  if (normalized === 'hot press') return MENU_BY_TYPE.BOTTOM_HOTPRESS;
  if (normalized === 'stockfit') return MENU_BY_TYPE.BOTTOM_STOCKFIT;
  if (normalized === 'rolling compound') return MENU_BY_TYPE.BOTTOM_ROLLING_COMPOUND;
  if (normalized === 'nosew') return MENU_BY_TYPE.INHOUSE_NOSEW;
  if (normalized === 'printing') return MENU_BY_TYPE.INHOUSE_PRINTING;
  if (normalized === 'hf welding') return MENU_BY_TYPE.INHOUSE_HF_WELDING;
  if (normalized === 'cell') return MENU_BY_TYPE.CUT_TO_BOX;
  if (isBottomBuilding(building)) return MENU_BY_TYPE.BOTTOM_HOTPRESS;
  if (isInhouseBuilding(building)) return MENU_BY_TYPE.INHOUSE_NOSEW;
  if (!normalized) return MENU_BY_TYPE.CUT_TO_BOX;
  return null;
}

/** Daftar menu checklist RQC yang tampil untuk Area/Building kerja user. */
export function checklistMenusForArea(
  area: string | null | undefined,
  building?: string | null,
): AreaChecklistMenu[] {
  if (isAllArea(area)) return ALL_CHECKLIST_MENUS;
  if (isBottomBuilding(building)) return BOTTOM_CHECKLIST_MENUS;
  if (isInhouseBuilding(building)) return INHOUSE_CHECKLIST_MENUS;
  const single = checklistMenuForArea(area, building);
  return single ? [single] : [];
}

/** Menentukan apakah menu MD Calibration tampil untuk Area/Building kerja user. */
export function showsMdCalibrationForArea(
  area: string | null | undefined,
  building?: string | null,
): boolean {
  if (isBottomBuilding(building)) return true;
  const normalized = normalizeUserArea(area).toLowerCase();
  if (!normalized || normalized === 'all') return true;
  return (
    normalized === 'cell' ||
    normalized === 'hot press' ||
    normalized === 'stockfit' ||
    normalized.includes('metal detector')
  );
}

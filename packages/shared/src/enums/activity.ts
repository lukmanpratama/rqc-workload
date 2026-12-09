export const ACTIVITY_TYPES = ['STANDARD', 'VALIDATION'] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_RESULTS = ['OK', 'NOT_OK', 'NA'] as const;

export type ActivityResult = (typeof ACTIVITY_RESULTS)[number];

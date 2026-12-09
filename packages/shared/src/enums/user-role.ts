export const USER_ROLES = ['ADMIN', 'RQC', 'SPV'] as const;

export type UserRole = (typeof USER_ROLES)[number];

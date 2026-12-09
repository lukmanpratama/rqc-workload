import type { ErrorCode } from '../constants/error-codes.js';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  meta: PaginationMeta | null;
}

export interface ApiFailure {
  success: false;
  message: string;
  error: {
    code: ErrorCode;
    details: unknown[];
  };
}

import type { PaginationMeta } from '@rqc/shared';

/** Daftar berhalaman; interceptor memindahkan `meta` ke response. */
export class PaginatedResult<T> {
  readonly meta: PaginationMeta;

  constructor(
    readonly items: T[],
    page: number,
    limit: number,
    total: number,
  ) {
    this.meta = { page, limit, total, totalPages: Math.ceil(total / limit) };
  }
}

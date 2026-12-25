import type { Pagination } from '../validators/common.validator';

export interface PaginationMeta extends Pagination {
  total: number;
  totalPages: number;
}

/** `total` is the number of matching records after filters and before pagination. */
export function buildPaginationMeta({ page, limit }: Pagination, total: number): PaginationMeta {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

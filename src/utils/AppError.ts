export interface ErrorDetail {
  field: string;
  message: string;
}

/** An expected failure that is safe to show to the client. */
export class AppError extends Error {
  override readonly name = 'AppError';

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
  }
}

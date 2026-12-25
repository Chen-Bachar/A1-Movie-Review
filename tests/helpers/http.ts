import type { Request, Response } from 'express';

export function mockRequest(parts: Partial<Request> = {}): Request {
  return { params: {}, query: {}, body: undefined, ...parts } as Request;
}

export function mockResponse(headersSent = false) {
  const res = {
    headersSent,
    locals: {} as Record<string, unknown>,
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  return res as typeof res & Omit<Response, keyof typeof res>;
}

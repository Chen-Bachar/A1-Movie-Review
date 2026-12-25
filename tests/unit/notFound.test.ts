import { notFound } from '../../src/middleware/notFound';
import { mockRequest, mockResponse } from '../helpers/http';

describe('notFound', () => {
  it('passes a 404 ROUTE_NOT_FOUND error on', () => {
    const next = jest.fn();

    notFound(mockRequest(), mockResponse(), next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ status: 404, code: 'ROUTE_NOT_FOUND' }),
    );
  });
});

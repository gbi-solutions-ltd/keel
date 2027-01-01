export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notFound = () => new ApiError(404, 'not_found', 'Not found');
export const invalid = (message) => new ApiError(422, 'invalid', message);
export const conflict = (code, message) => new ApiError(409, code, message);

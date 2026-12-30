export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}
export const notFound = () => new HttpError(404, "not_found", "Not found");
export const forbidden = () => new HttpError(403, "forbidden", "You do not have permission to do this");

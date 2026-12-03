import type { z } from 'zod';

/** A safe, user-readable error raised by a module (FR-016, FR-017). */
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, `${what} was not found.`);

/** Validates input with a Zod schema; throws a 400 with one message per invalid field. */
export function parseInput<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || 'form';
    fields[key] ??= issue.message;
  }
  throw new AppError(400, 'Please correct the highlighted fields.', fields);
}

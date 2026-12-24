/**
 * @fileoverview Reads the message out of a failed API response.
 */

/**
 * Error responses look like `{ error: { code, message } }`.
 * Returns the fallback when the body holds no readable message.
 */
export async function readApiError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: string | { message?: string };
    };
    const message =
      typeof body?.error === "string" ? body.error : body?.error?.message;
    return message?.trim() || fallback;
  } catch {
    return fallback;
  }
}

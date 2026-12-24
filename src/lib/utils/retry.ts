/**
 * @fileoverview Retry utility with exponential backoff.
 * Provides resilient error handling for database operations and API calls.
 *
 * @module lib/utils/retry
 */

import { logger } from "../logger";
import { TIME_MS } from "@/constants";

/**
 * Error types that should not be retried
 */
const NON_RETRYABLE_ERROR_CODES = [
  "400", // Bad Request
  "401", // Unauthorized
  "403", // Forbidden
  "404", // Not Found
  "422", // Unprocessable Entity
  "42501", // Postgres permission denied (e.g. missing GRANT/RLS) — retrying never helps
  "23503", // Postgres foreign key violation: the linked row does not exist
  "PGRST116", // No rows found (Supabase)
];

/**
 * Options for retry configuration
 */
export interface RetryOptions {
  /** Maximum number of retry attempts (default: 3) */
  maxRetries?: number;
  /** Initial delay in milliseconds (default: 1000) */
  initialDelay?: number;
  /** Maximum delay in milliseconds (default: 10000) */
  maxDelay?: number;
  /** Backoff multiplier factor (default: 2 for exponential backoff) */
  factor?: number;
  /** Whether to use exponential backoff (default: true) */
  exponentialBackoff?: boolean;
  /** Custom function to determine if error should be retried */
  shouldRetry?: (error: Error) => boolean;
  /** Callback called on each retry attempt */
  onRetry?: (attempt: number, error: Error, delay: number) => void;
}

const UNIQUE_VIOLATION = "23505";

interface SupabaseError {
  code?: string;
  message?: string;
}

/**
 * Reads the error of a Supabase `{ data, error }` response, if any.
 */
function getSupabaseError(result: unknown): SupabaseError | null {
  if (!result || typeof result !== "object" || !("error" in result)) return null;
  const { error } = result as { error: unknown };
  return error && typeof error === "object" ? (error as SupabaseError) : null;
}

/**
 * Network failures (status 0), rate limits and server errors go away by
 * themselves. Anything else (RLS, constraint, unknown column) does not.
 */
function isTemporarySupabaseError(
  result: unknown,
  error: SupabaseError,
): boolean {
  const { status } = result as { status?: number };
  if (status !== undefined) {
    return status === 0 || status === 429 || status >= 500;
  }
  return /failed to fetch|network|load failed/i.test(error.message || "");
}

/**
 * Checks if an error should not be retried
 *
 * @param error - The error to check
 * @returns true if the error should not be retried
 */
function isNonRetryableError(error: unknown): boolean {
  if (!error) return false;

  const normalizedError =
    typeof error === "object" && error !== null
      ? (error as {
          code?: string | number;
          status?: string | number;
          statusCode?: string | number;
          message?: string;
        })
      : {};

  // Check error code
  const code =
    normalizedError.code ||
    normalizedError.status ||
    normalizedError.statusCode;
  if (
    code &&
    NON_RETRYABLE_ERROR_CODES.some((c) => String(code).startsWith(c))
  ) {
    return true;
  }

  // Check error message for specific patterns
  const message = normalizedError.message || String(error);
  if (
    message.includes("validation") ||
    message.includes("invalid") ||
    message.includes("not found") ||
    message.includes("unauthorized")
  ) {
    return true;
  }

  return false;
}

/**
 * Executes a function with retry logic and exponential backoff.
 * Automatically retries on transient errors while respecting non-retryable errors.
 * Implements jitter to prevent thundering herd problem.
 *
 * @template T - The return type of the function
 * @param fn - The async function to execute with retry logic
 * @param options - Retry configuration options
 * @returns Promise resolving to the function's return value
 * @throws The last error encountered if all retries fail
 *
 * @example
 * // Basic usage
 * const data = await retryWithBackoff(async () => {
 *   const { data, error } = await supabase.from('tasks').select('*');
 *   if (error) throw error;
 *   return data;
 * });
 *
 * @example
 * // With custom options and exponential backoff
 * const data = await retryWithBackoff(
 *   async () => {
 *     const response = await fetch('/api/data');
 *     if (!response.ok) throw new Error('Fetch failed');
 *     return response.json();
 *   },
 *   {
 *     maxRetries: 5,
 *     initialDelay: 2000,
 *     maxDelay: 30000,
 *     factor: 2,
 *     onRetry: (attempt, error, delay) => {
 *       console.log(`Retry ${attempt} after ${delay}ms: ${error.message}`);
 *     }
 *   }
 * );
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = TIME_MS.SECOND,
    maxDelay = 10 * TIME_MS.SECOND,
    factor = 2,
    exponentialBackoff = true,
    shouldRetry: customShouldRetry,
    onRetry,
  } = options;

  let lastError: Error | null = null;
  let attempt = 0;

  while (attempt <= maxRetries) {
    try {
      // Execute the function
      const result = await fn();
      const responseError = getSupabaseError(result);

      // The first attempt reached the database but its answer was lost
      if (responseError?.code === UNIQUE_VIOLATION && attempt > 0) {
        return { ...result, error: null };
      }

      // Supabase returns its errors instead of throwing them: retry the
      // temporary ones, and hand every other one back to the caller.
      if (
        responseError &&
        isTemporarySupabaseError(result, responseError) &&
        attempt < maxRetries
      ) {
        throw new Error(responseError.message || "Temporary error");
      }

      return result;
    } catch (error) {
      lastError = error as Error;
      attempt++;

      // Check if we should retry
      const isLastAttempt = attempt > maxRetries;
      const shouldNotRetry = isNonRetryableError(error);
      const customDecision = customShouldRetry
        ? !customShouldRetry(lastError)
        : false;

      if (isLastAttempt || shouldNotRetry || customDecision) {
        // Log final failure
        logger.error("Operation failed after retries", lastError, {
          action: "retryWithBackoff",
          attempts: attempt,
          maxRetries,
          errorType: shouldNotRetry ? "non-retryable" : "max-attempts-reached",
        });
        throw lastError;
      }

      // Calculate delay with exponential backoff and jitter
      let delay: number;
      if (exponentialBackoff) {
        // Exponential backoff: initialDelay * (factor ^ attempt)
        delay = Math.min(
          initialDelay * Math.pow(factor, attempt - 1),
          maxDelay,
        );
      } else {
        // Linear backoff: initialDelay * attempt
        delay = Math.min(initialDelay * attempt, maxDelay);
      }

      // Add jitter (±25% randomization) to prevent thundering herd
      const jitter = delay * 0.25 * (Math.random() * 2 - 1);
      delay = Math.max(0, delay + jitter);

      // Log retry attempt
      logger.warn(`Retry attempt ${attempt}/${maxRetries}`, {
        action: "retryWithBackoff",
        attempt,
        maxRetries,
        delay: Math.round(delay),
        error: lastError.message,
      });

      // Call retry callback if provided
      if (onRetry) {
        onRetry(attempt, lastError, Math.round(delay));
      }

      // Wait before retrying
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  // This should never be reached, but TypeScript needs it
  throw lastError || new Error("Retry failed with unknown error");
}

/**
 * Wraps a function to automatically retry on failure.
 * Creates a reusable function with built-in retry logic.
 *
 * @template T - Function parameters type
 * @template R - Function return type
 * @param fn - The function to wrap
 * @param options - Retry configuration options
 * @returns A wrapped function with retry logic
 *
 * @example
 * const fetchUserData = withRetry(
 *   async (userId: string) => {
 *     const { data, error } = await supabase
 *       .from('users')
 *       .select('*')
 *       .eq('id', userId)
 *       .single();
 *     if (error) throw error;
 *     return data;
 *   },
 *   { maxRetries: 3 }
 * );
 *
 * // Use it multiple times
 * const user1 = await fetchUserData('user-1');
 * const user2 = await fetchUserData('user-2');
 */
export function withRetry<T extends unknown[], R>(
  fn: (...args: T) => Promise<R>,
  options: RetryOptions = {},
): (...args: T) => Promise<R> {
  return async (...args: T): Promise<R> => {
    return retryWithBackoff(() => fn(...args), options);
  };
}

/**
 * Retries a batch of operations with individual retry logic.
 * Each operation is retried independently.
 *
 * @template T - The return type of operations
 * @param operations - Array of async functions to execute
 * @param options - Retry configuration options
 * @returns Promise resolving to array of results (successful or null for failed)
 *
 * @example
 * const results = await retryBatch(
 *   [
 *     () => supabase.from('tasks').insert(task1),
 *     () => supabase.from('tasks').insert(task2),
 *     () => supabase.from('tasks').insert(task3),
 *   ],
 *   { maxRetries: 2 }
 * );
 */
export async function retryBatch<T>(
  operations: Array<() => Promise<T>>,
  options: RetryOptions = {},
): Promise<Array<T | null>> {
  const results = await Promise.allSettled(
    operations.map((op) => retryWithBackoff(op, options)),
  );

  return results.map((result, index) => {
    if (result.status === "fulfilled") {
      return result.value;
    } else {
      logger.error(`Batch operation ${index} failed`, result.reason, {
        action: "retryBatch",
        operationIndex: index,
      });
      return null;
    }
  });
}

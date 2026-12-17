import { unstable_rethrow } from 'next/navigation';

/**
 * For `someAction(…).catch(actionFailed)`: the request itself failed (no internet, server
 * not reachable), so forms can show it instead of staying on "Saving…". The entry may have
 * reached the server before the connection dropped, so the message says to check first.
 */
export function actionFailed(error: unknown): { success: false; error: string } {
  unstable_rethrow(error);
  return {
    success: false,
    error:
      typeof navigator !== 'undefined' && !navigator.onLine
        ? 'No internet connection. Connect and try again; nothing you typed is lost.'
        : 'The connection dropped. Check whether the change was saved before trying again.',
  };
}

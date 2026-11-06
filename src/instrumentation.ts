/**
 * Logs the real reason for a failed server render. Production hides the message from visitors and
 * shows only a digest, so without this the server log says nothing useful. Error reporting with
 * Sentry (PRD section 14) plugs in here when the account exists.
 */
export function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routePath: string; routeType: string },
): void {
  const message = error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error);
  console.error(`[request error] ${request.method} ${request.path} (${context.routeType} ${context.routePath})\n${message}`);
}

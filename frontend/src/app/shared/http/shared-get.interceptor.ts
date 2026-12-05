import type { HttpEvent, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { type Observable, finalize, share } from 'rxjs';

/** The GET requests on their way, by URL and token. One per app, so tests never share them. */
@Injectable({ providedIn: 'root' })
export class InFlightGets {
  readonly byKey = new Map<string, Observable<HttpEvent<unknown>>>();
}

/**
 * When the same GET is asked for again while the first is still on its way (say, the
 * Dashboard and the sidebar calendar both loading every task as a page opens), the second
 * shares the first's response instead of sending its own. Only requests in flight are shared:
 * once a response arrives, the next identical GET goes to the server again, so nothing goes
 * stale. Writes (POST, PATCH, DELETE…) always go through on their own.
 */
export const sharedGetInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'GET' || req.reportProgress) return next(req);
  const inFlight = inject(InFlightGets).byKey;
  const key = `${req.responseType} ${req.urlWithParams} ${req.headers.get('Authorization') ?? ''}`;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const shared = next(req).pipe(
    finalize(() => {
      if (inFlight.get(key) === shared) inFlight.delete(key);
    }),
    // Cancelled only when every caller has unsubscribed.
    share(),
  );
  inFlight.set(key, shared);
  return shared;
};

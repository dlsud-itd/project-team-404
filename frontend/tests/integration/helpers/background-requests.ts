import type { HttpTestingController } from '@angular/common/http/testing';

/**
 * The top bar asks for the daily streak on every signed-in page. Specs that aren't about it
 * answer it with no streak, so http.verify() only reports requests the spec cares about.
 */
export function answerDailyStreak(http: HttpTestingController): void {
  http
    .match((request) => request.url.endsWith('/api/dashboard/daily-streak'))
    .forEach((request) => {
      if (request.cancelled) return;
      request.flush({
        currentStreak: 0,
        longestStreak: 0,
        doneToday: false,
        days: [],
        timezone: 'UTC',
      });
    });
}

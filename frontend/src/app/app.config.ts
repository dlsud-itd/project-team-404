import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { routes } from './app.routes';
import { provideSessionRestore } from './features/auth/session/auth.guards';
import { authInterceptor } from './features/auth/session/auth.interceptor';
import { sharedGetInterceptor } from './shared/http/shared-get.interceptor';
import { providePriorityLevels } from './features/settings/state/priorities.store';
import { provideUserSettings } from './features/settings/state/settings.store';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withInMemoryScrolling({ anchorScrolling: 'enabled' }),
      withViewTransitions(),
    ),
    // The auth interceptor runs first, so shared GETs are keyed by the token they carry.
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, sharedGetInterceptor])),
    provideSessionRestore(),
    providePriorityLevels(),
    provideUserSettings(),
  ],
};

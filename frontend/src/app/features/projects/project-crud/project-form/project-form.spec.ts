import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../../../environments/environment';
import { ToastService } from '../../../../shared/services/toast.service';
import {
  DEFAULT_PROJECT_ICON,
  PROJECT_COLORS,
  PROJECT_ICONS,
} from '../../shared/project-appearance';
import type { Project } from '../../shared/types/project.types';
import { ProjectForm } from './project-form';
import { apiProject } from '../../testing/helpers/api-project';

@Component({ template: '' })
class Blank {}

let timesClosed = 0;

/** Create mode only runs inside the popup, so this hosts the form the way the popup does. */
@Component({
  imports: [ProjectForm],
  template: `<app-project-form [dialog]="true" (closed)="onClosed()" />`,
})
class CreateHost {
  protected onClosed(): void {
    timesClosed++;
  }
}

/** The popup editing a project, the way the Edit project button opens it. */
@Component({
  imports: [ProjectForm],
  template: `<app-project-form [dialog]="true" [editProjectId]="10" (closed)="onClosed()" />`,
})
class EditHost {
  protected onClosed(): void {
    timesClosed++;
  }
}

const URL = `${environment.apiBaseUrl}/api/projects`;
const CAPSTONE: Project = {
  projectId: 10,
  name: 'Capstone',
  description: 'Final requirements',
  color: '#2563EB',
  isInbox: false,
  isFavorite: false,
  isArchived: false,
  sortOrder: 0,
};

describe('ProjectForm', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const page = () => harness.routeNativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) => page().querySelector(selector) as T;
  const text = (selector: string) => el(selector)?.textContent?.trim() ?? '';
  const messageFor = (id: string) => text(`#${id}-status`);
  const saveButton = () => el<HTMLButtonElement>('button[type="submit"]');
  const toastList = () =>
    TestBed.inject(ToastService)
      .toasts()
      .map((t) => [t.kind, t.message]);

  function type(id: string, value: string): void {
    const input = el<HTMLInputElement | HTMLTextAreaElement>(`#${id}`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    harness.detectChanges();
  }

  function submit(): void {
    el<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    harness.detectChanges();
  }

  /** Opens the icon and color picker beside the name, if it is closed. */
  function openPicker(): void {
    const trigger = el<HTMLButtonElement>('app-project-appearance-picker .trigger');
    if (trigger.getAttribute('aria-expanded') !== 'true') trigger.click();
    harness.detectChanges();
  }

  function pickColor(value: string): void {
    openPicker();
    el<HTMLButtonElement>(`button[data-color="${value}"]`).click();
    harness.detectChanges();
  }

  function fail(url: string, status: number, error: string | null = null): void {
    http.expectOne(url).flush(error ? { error } : null, { status, statusText: 'Error' });
    harness.detectChanges();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'home', component: Blank },
          { path: 'projects', component: Blank },
          // A new project's page, where creating one goes.
          { path: 'projects/:projectId/tasks', component: Blank },
          { path: 'create-host', component: CreateHost },
          { path: 'edit-host', component: EditHost },
          { path: 'projects/:projectId/edit', component: ProjectForm, data: { mode: 'edit' } },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  describe('create mode', () => {
    beforeEach(async () => {
      timesClosed = 0;
      await harness.navigateByUrl('/create-host');
    });

    it('shows labelled name and description fields, an icon and color picker and a submit button', () => {
      expect(text('h2')).toBe('New project');
      for (const id of ['project-name', 'project-description']) {
        expect(el(`#${id}`)).toBeTruthy();
        expect(el(`label[for="${id}"]`)).toBeTruthy();
      }
      expect(saveButton().textContent).toContain('Create project');

      openPicker();
      expect(page().querySelectorAll('.icon-option')).toHaveLength(PROJECT_ICONS.length);
      expect(page().querySelectorAll('.color-option')).toHaveLength(PROJECT_COLORS.length);
    });

    it('requires a name and makes no request when submitted empty', () => {
      submit();

      expect(messageFor('project-name')).toBe('Project name is required.');
      http.expectNone(URL);
    });

    it('shows length errors while typing and blocks the submit', () => {
      type('project-name', 'a'.repeat(151));
      type('project-description', 'b'.repeat(101));

      expect(messageFor('project-name')).toBe('Use 150 characters or fewer.');
      expect(messageFor('project-description')).toBe('Use 100 characters or fewer.');
      expect(text('.count')).toBe('101/100');

      submit();
      http.expectNone(URL);
    });

    it('sends a trimmed name with empty optional fields as null', () => {
      type('project-name', '  Capstone  ');
      submit();

      const req = http.expectOne(URL);
      expect(req.request.method).toBe('POST');
      // A new project starts with the default icon.
      expect(req.request.body).toEqual({
        name: 'Capstone',
        description: null,
        color: null,
        icon: DEFAULT_PROJECT_ICON,
      });
      req.flush(apiProject(CAPSTONE));
    });

    it('sends the chosen description and color', () => {
      type('project-name', 'Capstone');
      type('project-description', 'Final requirements');
      pickColor('#4073FF');
      submit();

      expect(http.expectOne(URL).request.body).toEqual({
        name: 'Capstone',
        description: 'Final requirements',
        color: '#4073FF',
        icon: DEFAULT_PROJECT_ICON,
      });
    });

    it('disables the button while saving and ignores a second submit', () => {
      type('project-name', 'Capstone');
      submit();
      submit();

      expect(saveButton().disabled).toBe(true);
      expect(saveButton().textContent).toContain('Creating…');
      http.expectOne(URL).flush(apiProject(CAPSTONE));
    });

    it('reports that it closed after creating, then opens the new project', async () => {
      type('project-name', 'Capstone');
      submit();
      http.expectOne(URL).flush(apiProject(CAPSTONE));
      await harness.fixture.whenStable();

      expect(timesClosed).toBe(1);
      expect(router.url).toBe(`/home?tab=tasks&project=${CAPSTONE.projectId}`);
      expect(toastList()).toEqual([['info', 'Project “Capstone” created']]);
    });

    it('shows a 400 on the field it names and keeps the input', () => {
      type('project-name', 'Capstone');
      submit();
      fail(URL, 400, 'Project name is required');

      expect(messageFor('project-name')).toBe('Project name is required');
      expect(el<HTMLInputElement>('#project-name').value).toBe('Capstone');
      expect(saveButton().disabled).toBe(false);

      type('project-name', 'Capstone 2');
      expect(messageFor('project-name')).toBe('');
    });

    it('shows a generic error on a server failure so the user can retry', () => {
      type('project-name', 'Capstone');
      submit();
      fail(URL, 500);

      expect(text('.form-error')).toBe('Something went wrong. Please try again.');
      expect(el<HTMLInputElement>('#project-name').value).toBe('Capstone');

      submit();
      http.expectOne(URL).flush(apiProject(CAPSTONE));
    });

    it('closes with Escape without saving, and only once', async () => {
      type('project-name', 'Capstone');
      el('form').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await harness.fixture.whenStable();

      expect(timesClosed).toBe(1);
      expect(router.url).toBe('/create-host');
      http.expectNone(URL);
    });
  });

  describe('edit mode', () => {
    async function open(project: Project = CAPSTONE): Promise<void> {
      await harness.navigateByUrl(`/projects/${project.projectId}/edit`);
      expect(text('[role="status"]')).toBe('Loading project…');
      http.expectOne(`${URL}/${project.projectId}`).flush(apiProject(project));
      harness.detectChanges();
    }

    it('fills the form with the current values', async () => {
      await open();

      expect(text('h1')).toBe('Edit project');
      expect(el<HTMLInputElement>('#project-name').value).toBe('Capstone');
      expect(el<HTMLTextAreaElement>('#project-description').value).toBe('Final requirements');
      // #2563EB is not in the palette, so the picker offers it last as the current color.
      openPicker();
      expect(el('button[data-color="#2563EB"]').getAttribute('aria-pressed')).toBe('true');
    });

    it('keeps Save off until something changes', async () => {
      await open();
      expect(saveButton().disabled).toBe(true);

      type('project-name', 'Capstone 2');
      expect(saveButton().disabled).toBe(false);

      type('project-name', 'Capstone');
      expect(saveButton().disabled).toBe(true);
    });

    it('sends only the changed fields and confirms the save', async () => {
      await open();
      type('project-name', 'Capstone 2');
      submit();

      const req = http.expectOne(`${URL}/10`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ name: 'Capstone 2' });
      req.flush(apiProject({ ...CAPSTONE, name: 'Capstone 2' }));
      harness.detectChanges();

      expect(text('.form-notice')).toBe('Changes saved.');
      expect(saveButton().disabled).toBe(true);
      expect(toastList()).toEqual([['neutral', 'Changes to “Capstone 2” saved']]);
    });

    it('sends null to clear the description', async () => {
      await open();
      type('project-description', '');
      submit();

      expect(http.expectOne(`${URL}/10`).request.body).toEqual({ description: null });
    });

    it('sends only the color when another one is picked', async () => {
      await open();
      pickColor('#299438');
      submit();

      expect(http.expectOne(`${URL}/10`).request.body).toEqual({ color: '#299438' });
    });

    it('shows a 400 on the description field', async () => {
      await open();
      type('project-description', 'New text');
      submit();
      fail(`${URL}/10`, 400, 'Description must be at most 500 characters');

      expect(messageFor('project-description')).toBe('Description must be at most 500 characters');
      expect(el<HTMLTextAreaElement>('#project-description').value).toBe('New text');
    });

    it('goes back to the project list when the save returns 404', async () => {
      await open();
      type('project-name', 'Capstone 2');
      submit();
      fail(`${URL}/10`, 404, 'Project not found');
      await harness.fixture.whenStable();

      // The list page reloads itself and shows "Project not found." (integration spec).
      expect(router.url).toBe('/projects');
    });

    it('shows "Project not found" when the project cannot be loaded', async () => {
      await harness.navigateByUrl('/projects/99/edit');
      fail(`${URL}/99`, 404, 'Project not found');

      expect(text('.message p')).toBe('Project not found.');
      expect(el('form')).toBeNull();
    });

    it('treats a non-numeric id as not found without a request', async () => {
      await harness.navigateByUrl('/projects/abc/edit');

      expect(text('.message p')).toBe('Project not found.');
    });

    it('offers a retry when loading fails', async () => {
      await harness.navigateByUrl('/projects/10/edit');
      fail(`${URL}/10`, 500);

      el<HTMLButtonElement>('.message button').click();
      http.expectOne(`${URL}/10`).flush(apiProject(CAPSTONE));
      harness.detectChanges();

      expect(el<HTMLInputElement>('#project-name').value).toBe('Capstone');
    });

    it('does not let the Inbox be edited', async () => {
      await open({ ...CAPSTONE, projectId: 1, name: 'Inbox', isInbox: true });

      expect(text('.message p')).toContain('Inbox is read-only');
      expect(el('form')).toBeNull();
    });
  });

  describe('edit popup', () => {
    beforeEach(async () => {
      timesClosed = 0;
      await harness.navigateByUrl('/edit-host');
      http.expectOne(`${URL}/10`).flush(apiProject(CAPSTONE));
      harness.detectChanges();
    });

    it('edits the name, description, icon and color, titled Edit project', () => {
      expect(text('h2')).toBe('Edit project');
      expect(el('h1')).toBeNull();
      expect(el<HTMLInputElement>('#project-name').value).toBe('Capstone');
      expect(el<HTMLTextAreaElement>('#project-description').value).toBe('Final requirements');
      expect(el('app-project-appearance-picker')).toBeTruthy();
      expect(text('button[type="submit"]')).toBe('Save changes');
    });

    it('saves the changes and closes', () => {
      type('project-name', 'Capstone 2');
      type('project-description', 'Final work');
      submit();

      const req = http.expectOne(`${URL}/10`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ name: 'Capstone 2', description: 'Final work' });
      req.flush(apiProject({ ...CAPSTONE, name: 'Capstone 2', description: 'Final work' }));
      harness.detectChanges();

      expect(timesClosed).toBe(1);
      expect(toastList()).toEqual([['neutral', 'Changes to “Capstone 2” saved']]);
    });

    it('closes from the close button without saving', () => {
      el<HTMLButtonElement>('button.close').click();

      expect(timesClosed).toBe(1);
    });
  });
});

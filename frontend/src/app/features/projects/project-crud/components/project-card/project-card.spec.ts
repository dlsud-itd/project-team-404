import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../../../environments/environment';
import { SessionService } from '../../../../auth/session/session.service';
import { DEFAULT_SETTINGS } from '../../../../settings/types/user-settings.types';
import { ProjectsStore } from '../../../shared/state/projects.store';
import type { Project } from '../../../shared/types/project.types';
import { ProjectCard } from './project-card';

const API = `${environment.apiBaseUrl}/api`;

const CAPSTONE: Project = {
  projectId: 10,
  createdAt: '2026-10-02T18:00:00.000Z',
  updatedAt: '2026-10-02T19:45:00.000Z',
  name: 'Capstone',
  description: 'Final requirements',
  color: '#2563EB',
  isInbox: false,
  isFavorite: false,
  isArchived: false,
  sortOrder: 0,
};
const INBOX: Project = {
  ...CAPSTONE,
  projectId: 1,
  name: 'Inbox',
  description: null,
  color: null,
  isInbox: true,
};

describe('ProjectCard', () => {
  let fixture: ComponentFixture<ProjectCard>;
  let page: HTMLElement;
  let http: HttpTestingController;
  let store: ProjectsStore;

  const el = <T extends HTMLElement>(selector: string) => page.querySelector(selector) as T | null;
  /** CDK menus render in an overlay outside the component. */
  const menuItem = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('.cdk-overlay-container .item')].find((b) =>
      b.textContent?.includes(label),
    );

  function render(project: Project): void {
    store.setProjects(
      [INBOX, CAPSTONE].map((p) => (p.projectId === project.projectId ? project : p)),
    );
    fixture.componentRef.setInput('project', project);
    fixture.detectChanges();
  }

  function openMenu(): void {
    el<HTMLButtonElement>('button.more')!.click();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    localStorage.removeItem('habittracker.settings');
    await TestBed.configureTestingModule({
      imports: [ProjectCard],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { currentUser: () => ({ timezone: 'Asia/Manila' }) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ProjectsStore);
    fixture = TestBed.createComponent(ProjectCard);
    page = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  it('shows the name, description and its icon in its color', () => {
    render(CAPSTONE);

    expect(el('.name')?.textContent).toContain('Capstone');
    expect(el('.description')?.textContent).toContain('Final requirements');
    expect(el<HTMLElement>('app-project-icon')?.style.color).toBe('rgb(37, 99, 235)');
  });

  it('shows when it was last updated, in the user timezone', () => {
    render(CAPSTONE);

    expect(
      el('.timestamps')
        ?.textContent?.replace(/\u00a0/g, ' ')
        .trim(),
    ).toBe('Updated: Oct 3, 2026, 3:45 AM');
  });

  it('does not show timestamps for the system Inbox project', () => {
    render(INBOX);

    expect(el('app-created-updated-timestamps')).toBeNull();
  });

  it('opens the project in the Tasks tab, not a separate task page', () => {
    render(CAPSTONE);
    const link = el<HTMLAnchorElement>('a.open-link')!;
    expect(link.textContent?.trim()).toBe('Capstone');
    expect(link.getAttribute('href')).toBe('/home?tab=tasks&project=10');

    render(INBOX);
    expect(el<HTMLAnchorElement>('a.open-link')!.getAttribute('href')).toBe(
      '/home?tab=tasks&project=1',
    );
  });

  it('offers Edit, Set as default and Archive in its menu, and never Delete', () => {
    render(CAPSTONE);
    openMenu();

    expect(menuItem('Edit')).toBeTruthy();
    expect(menuItem('Set as default project')).toBeTruthy();
    expect(menuItem('Archive')).toBeTruthy();
    expect(menuItem('Delete')).toBeUndefined();
    expect(page.textContent).not.toContain('Delete');
  });

  it('opens the same menu on a right-click anywhere on the card, and Edit opens the popup', () => {
    render(CAPSTONE);
    el('.description')!.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }),
    );
    fixture.detectChanges();

    expect(menuItem('Set as default project')).toBeTruthy();
    menuItem('Edit')!.click();
    expect(store.editing()).toBe(CAPSTONE.projectId);
  });

  it('marks the Inbox read-only: no star, edit or archive', () => {
    render(INBOX);

    expect(page.textContent).not.toContain('Read-only');
    expect(el('button.star')).toBeNull();
    openMenu();
    expect(menuItem('Edit')).toBeUndefined();
    expect(menuItem('Archive')).toBeUndefined();
  });

  it('does not render a Default badge on the Inbox or a project', () => {
    render(INBOX);
    expect(el('.badge')).toBeNull();

    render(CAPSTONE);
    expect(el('.badge')).toBeNull();
  });

  it('saves the project as the default for new tasks', () => {
    render(CAPSTONE);
    openMenu();
    menuItem('Set as default project')!.click();

    const req = http.expectOne(`${API}/settings`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ defaultProjectId: 10 });
    req.flush({ ...DEFAULT_SETTINGS, defaultProjectId: 10 });
    fixture.detectChanges();

    expect(store.defaultProject()?.projectId).toBe(10);
    expect(el('.badge')).toBeNull();
  });

  it('stars the project, which pins it to the dashboard', () => {
    render(CAPSTONE);
    el<HTMLButtonElement>('button.star')!.click();

    const req = http.expectOne(`${API}/projects/10/favorite`);
    expect(req.request.body).toEqual({ isFavorite: true });
    expect(store.byId(10)?.isFavorite).toBe(true);
    req.flush({ projectId: 10, isFavorite: true, message: 'ok' });
  });

  it('archives the project at once when it has no unfinished tasks', () => {
    render(CAPSTONE);
    openMenu();
    menuItem('Archive')!.click();

    http.expectOne(`${API}/tasks?projectId=10&status=active&pageSize=100`).flush([]);
    const req = http.expectOne(`${API}/projects/10/archive`);
    expect(req.request.body).toEqual({ isArchived: true });
    expect(store.byId(10)?.isArchived).toBe(true);
    req.flush({ projectId: 10, isArchived: true, message: 'ok' });
  });

  it('asks for confirmation before archiving a project with unfinished tasks', () => {
    render(CAPSTONE);
    openMenu();
    menuItem('Archive')!.click();

    http.expectOne(`${API}/tasks?projectId=10&status=active&pageSize=100`).flush([
      {
        id: 101,
        projectId: 10,
        title: 'Finish report',
        description: null,
        priority: 'medium',
        scheduledDate: null,
        dueDate: null,
        recurrence: 'none',
        isDone: false,
        doneAt: null,
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z',
        labels: [],
      },
    ]);
    fixture.detectChanges();

    const dialog = page.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain(
      'Are you sure? There is 1 unfinished task in this project.',
    );
    http.expectNone(`${API}/projects/10/archive`);

    // Cancelling closes the dialog without archiving.
    dialog!.querySelector<HTMLButtonElement>('button.cancel')!.click();
    fixture.detectChanges();
    expect(page.querySelector('[role="alertdialog"]')).toBeNull();
    expect(store.byId(10)?.isArchived).toBe(false);

    // Re-trigger and confirm archives the project.
    openMenu();
    menuItem('Archive')!.click();
    http.expectOne(`${API}/tasks?projectId=10&status=active&pageSize=100`).flush([
      {
        id: 101,
        projectId: 10,
        title: 'Finish report',
        description: null,
        priority: 'medium',
        scheduledDate: null,
        dueDate: null,
        recurrence: 'none',
        isDone: false,
        doneAt: null,
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z',
        labels: [],
      },
    ]);
    fixture.detectChanges();

    page.querySelector<HTMLButtonElement>('[role="alertdialog"] button.confirm')!.click();
    const req = http.expectOne(`${API}/projects/10/archive`);
    expect(req.request.body).toEqual({ isArchived: true });
    expect(store.byId(10)?.isArchived).toBe(true);
    req.flush({ projectId: 10, isArchived: true, message: 'ok' });
  });

  it('leaves out an empty description', () => {
    render({ ...CAPSTONE, description: null });

    expect(el('.description')).toBeNull();
  });

  it('shows a starred project as pressed', () => {
    render({ ...CAPSTONE, isFavorite: true });

    expect(el('button.star')?.getAttribute('aria-pressed')).toBe('true');
    expect(el('button.star')?.getAttribute('aria-label')).toBe('Unstar Capstone');
  });
});

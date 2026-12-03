import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { SettingsStore } from '../../../settings/state/settings.store';
import { clearSettingsCache } from '../../../settings/testing/settings-cache';
import { DEFAULT_SETTINGS } from '../../../settings/types/user-settings.types';
import { ProjectsStore } from '../../shared/state/projects.store';
import type { Project } from '../../shared/types/project.types';
import { ProjectList } from './project-list';
import { apiProject } from '../../testing/helpers/api-project';

const URL = `${environment.apiBaseUrl}/api/projects`;
const SETTINGS_URL = `${environment.apiBaseUrl}/api/settings`;
const base: Project = {
  projectId: 1,
  name: 'Inbox',
  description: null,
  color: null,
  isInbox: true,
  isFavorite: false,
  isArchived: false,
  sortOrder: 0,
};
const INBOX = base;
const CAPSTONE: Project = {
  ...base,
  projectId: 10,
  name: 'Capstone',
  isInbox: false,
  sortOrder: 1,
};
const GYM: Project = { ...base, projectId: 11, name: 'Gym', isInbox: false, isFavorite: true };
const OLD: Project = {
  ...base,
  projectId: 12,
  name: 'Old class',
  isInbox: false,
  isArchived: true,
};

describe('ProjectList', () => {
  let fixture: ComponentFixture<ProjectList>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const el = <T extends HTMLElement>(selector: string) => page.querySelector(selector) as T | null;
  const text = (selector: string) => el(selector)?.textContent?.trim() ?? '';
  const cardNames = (scope = '') =>
    [...page.querySelectorAll(`${scope} app-project-card .name`)].map((n) =>
      n.childNodes[0].textContent?.trim(),
    );
  const render = () => fixture.detectChanges();
  /** The name on each card that carries the "Default" tag. */
  const defaultNames = () =>
    [...page.querySelectorAll('app-project-card')]
      .filter((card) => card.querySelector('.tag')?.textContent?.trim() === 'Default')
      .map((card) => card.querySelector('.name-text')?.textContent?.trim());

  function loadWith(projects: Project[]): void {
    http
      .expectOne(`${URL}?isArchived=false`)
      .flush(projects.filter((project) => !project.isArchived).map(apiProject));
    http
      .expectOne(`${URL}?isArchived=true`)
      .flush(projects.filter((project) => project.isArchived).map(apiProject));
    render();
  }

  function setDefaultProject(projectId: number): void {
    TestBed.inject(SettingsStore).save({ defaultProjectId: projectId }).subscribe();
    http.expectOne(SETTINGS_URL).flush({ ...DEFAULT_SETTINGS, defaultProjectId: projectId });
    render();
  }

  beforeEach(async () => {
    clearSettingsCache();
    await TestBed.configureTestingModule({
      imports: [ProjectList],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectList);
    page = fixture.nativeElement;
    render();
  });

  afterEach(() => {
    http.verify();
    clearSettingsCache();
  });

  it('shows a loading state until the list arrives', () => {
    expect(text('[role="status"]')).toBe('Loading projects…');

    loadWith([INBOX]);

    expect(el('[role="status"]')).toBeNull();
    expect(text('.description')).toContain('Organize related tasks into projects');
  });

  it('shows Favorites, then My projects led by the Inbox, tagged as the fallback default', () => {
    loadWith([CAPSTONE, OLD, GYM, INBOX]);

    expect(cardNames()).toEqual(['Gym', 'Inbox', 'Capstone']);
    expect(text('#favorites-heading')).toBe('Favorites');
    expect(cardNames('section[aria-labelledby="favorites-heading"]')).toEqual(['Gym']);
    expect(text('#projects-heading')).toBe('My projects');
    expect(cardNames('section[aria-labelledby="projects-heading"]')).toEqual(['Inbox', 'Capstone']);
    expect(el('.inbox-item app-project-card article.inbox')).not.toBeNull();
    expect(defaultNames()).toEqual(['Inbox']);
    expect(page.textContent).not.toContain('Old class');
  });

  it('moves the Default tag to the project chosen as default, keeping the Inbox first', () => {
    loadWith([CAPSTONE, OLD, GYM, INBOX]);
    setDefaultProject(CAPSTONE.projectId);

    expect(defaultNames()).toEqual(['Capstone']);
    expect(cardNames('section[aria-labelledby="projects-heading"]')).toEqual(['Inbox', 'Capstone']);
    expect(page.querySelectorAll('app-project-card article.inbox')).toHaveLength(1);
  });

  it('leaves out the Favorites section when there are no favorites', () => {
    loadWith([CAPSTONE, INBOX]);

    expect(el('#favorites-heading')).toBeNull();
    expect(cardNames('section[aria-labelledby="projects-heading"]')).toEqual(['Inbox', 'Capstone']);
  });

  it('opens the new-project popup from the header', () => {
    loadWith([INBOX, CAPSTONE]);
    const store = TestBed.inject(ProjectsStore);
    expect(store.creating()).toBe(false);

    el<HTMLButtonElement>('.title-row button.new')!.click();
    render();

    // The sidebar shows the popup; the header only asks for it.
    expect(store.creating()).toBe(true);
  });

  it('invites the user to create a project when only the Inbox exists', () => {
    loadWith([INBOX]);

    expect(cardNames()).toEqual(['Inbox']);
  });

  it('shows an error with a retry action when the list fails', () => {
    http
      .expectOne(`${URL}?isArchived=false`)
      .flush(null, { status: 500, statusText: 'Server Error' });
    expect(http.expectOne(`${URL}?isArchived=true`).cancelled).toBe(true);
    render();

    expect(text('.load-error p')).toContain('Something went wrong. Please try again.');

    el<HTMLButtonElement>('button.retry')!.click();
    loadWith([INBOX, CAPSTONE]);

    expect(el('.load-error')).toBeNull();
    expect(cardNames()).toEqual(['Inbox', 'Capstone']);
  });

  describe('toolbar and sorting', () => {
    const BLUE: Project = { ...CAPSTONE, projectId: 13, name: 'Blue notes', color: '#2563EB' };

    async function goTo(url: string): Promise<void> {
      await TestBed.inject(Router).navigateByUrl(url);
      await fixture.whenStable();
      render();
    }

    it('offers only the Sort menu: no Favorites, Archived or Color filters', () => {
      loadWith([CAPSTONE, GYM, INBOX]);

      expect(el('app-project-filter-bar')).toBeNull();
      expect(el('app-sort-menu')).toBeTruthy();
      expect([...page.querySelectorAll('.toolbar .chip')]).toHaveLength(0);
    });

    it('ignores old ?favorites, ?archived and ?color links', async () => {
      loadWith([CAPSTONE, OLD, GYM, BLUE, INBOX]);

      await goTo('/?favorites=true&archived=true&color=%232563eb');

      expect(cardNames()).toEqual(['Gym', 'Inbox', 'Capstone', 'Blue notes']);
      expect(text('#projects-heading')).toBe('My projects');
    });

    it('sorts by name within each section, with no drag handles', async () => {
      const ZEBRA: Project = { ...GYM, projectId: 15, name: 'Zebra' };
      loadWith([CAPSTONE, GYM, ZEBRA, BLUE, INBOX]);

      await goTo('/?sort=name&dir=desc');

      expect(cardNames()).toEqual(['Zebra', 'Gym', 'Inbox', 'Capstone', 'Blue notes']);
      expect(cardNames('section[aria-labelledby="favorites-heading"]')).toEqual(['Zebra', 'Gym']);
      expect(page.querySelectorAll('.item.draggable')).toHaveLength(0);
      expect(el('.hint')).toBeNull();
      expect(el('app-sort-menu .icon-trigger')?.getAttribute('aria-label')).toContain('Name');
    });
  });

  describe('custom order', () => {
    const NOTES: Project = { ...CAPSTONE, projectId: 14, name: 'Notes', sortOrder: 2 };

    it('has no subtabs and no delete buttons', () => {
      loadWith([INBOX, CAPSTONE, NOTES]);

      expect(el('nav.tabs')).toBeNull();
      expect(el('button[aria-label^="Delete"]')).toBeNull();
    });

    it('makes each project but the Inbox draggable', () => {
      loadWith([INBOX, CAPSTONE, NOTES, GYM]);

      expect(page.querySelectorAll('.item.draggable').length).toBe(3);
      expect(el('.inbox-item.draggable')).toBeNull();
      expect(page.querySelectorAll('app-project-card article.inbox').length).toBe(1);
    });

    it('moves a project with Alt+Down and saves the whole order', () => {
      loadWith([INBOX, CAPSTONE, NOTES]);

      const first = page.querySelectorAll<HTMLElement>('ul.list .item.draggable')[0];
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true }));
      render();

      const req = http.expectOne(`${URL}/reorder`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ projectIds: [14, 10] });
      expect(cardNames('ul.list')).toEqual(['Inbox', 'Notes', 'Capstone']);
      req.flush({
        projects: [
          { projectId: 14, sortOrder: 0 },
          { projectId: 10, sortOrder: 1 },
        ],
        message: 'ok',
      });
    });

    it('puts the order back and says so when saving fails', () => {
      loadWith([INBOX, CAPSTONE, NOTES]);

      const first = page.querySelectorAll<HTMLElement>('ul.list .item.draggable')[0];
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true }));
      http
        .expectOne(`${URL}/reorder`)
        .flush({ error: 'boom' }, { status: 500, statusText: 'Server Error' });
      render();

      expect(cardNames('ul.list')).toEqual(['Inbox', 'Capstone', 'Notes']);
      expect(text('.banner-error')).toContain("Your new order wasn't saved.");
    });
  });
});

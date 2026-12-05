import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DEFAULT_PROJECT_QUERY, type ProjectQuery } from '../../utils/project-query-params.util';
import { ProjectFilterBar } from './project-filter-bar';

describe('ProjectFilterBar', () => {
  let fixture: ComponentFixture<ProjectFilterBar>;
  let host: HTMLElement;
  let changes: Partial<ProjectQuery>[];
  let cleared: number;

  const el = <T extends HTMLElement>(selector: string) => host.querySelector(selector) as T | null;
  const clean = (value: string | null | undefined) => value?.trim().replace(/\s+/g, ' ') ?? '';
  const chip = (name: string) =>
    [...host.querySelectorAll<HTMLButtonElement>('.chip')].find((c) =>
      clean(c.textContent).startsWith(name),
    )!;

  function render(query: Partial<ProjectQuery> = {}): void {
    fixture.componentRef.setInput('query', { ...DEFAULT_PROJECT_QUERY, ...query });
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(ProjectFilterBar);
    host = fixture.nativeElement;
    changes = [];
    cleared = 0;
    fixture.componentInstance.changed.subscribe((change) => changes.push(change));
    fixture.componentInstance.cleared.subscribe(() => cleared++);
    render();
  });

  it('toggles Favorites as a pressed button and links Archived to the Archive page', () => {
    expect(chip('Favorites').getAttribute('aria-pressed')).toBe('false');

    chip('Favorites').click();
    expect(changes).toEqual([{ favorites: true }]);
    // Archived projects aren't a filter here; they live on the Archive page.
    expect(chip('Archived').tagName).toBe('A');
    expect(chip('Archived').getAttribute('href')).toBe('/archive?tab=projects');

    render({ favorites: true });
    expect(chip('Favorites').getAttribute('aria-pressed')).toBe('true');
    chip('Favorites').click();
    expect(changes.at(-1)).toEqual({ favorites: false });
  });

  it('does not offer project color filtering', () => {
    expect(
      [...host.querySelectorAll('.chip')].some((control) =>
        clean(control.textContent).startsWith('Color'),
      ),
    ).toBe(false);
  });

  it('counts the active filters, announces them and clears them', () => {
    expect(el('.clear')).toBeNull();
    expect(el('[aria-live="polite"]')?.textContent).toBe('No filters applied');

    render({ favorites: true });
    expect(clean(el('.count')?.textContent)).toBe('1 filter');
    expect(el('[aria-live="polite"]')?.textContent).toBe('1 filter applied');

    el<HTMLButtonElement>('.clear')!.click();
    expect(cleared).toBe(1);
  });
});

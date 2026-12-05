import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAX_ACTIVE_PROJECTS } from '../../project-limit';
import { ProjectsStore } from '../../state/projects.store';

/** Title and new-project popup of the Projects page. */
@Component({
  selector: 'app-projects-header',
  imports: [],
  template: `
    <header>
      <div class="title-row">
        <div class="page-copy">
          <h1>Projects</h1>
          <p class="description">
            Organize related tasks into projects and pin favorites for quick access.
          </p>
        </div>
        <div class="actions">
          @if (store.loaded()) {
            <p id="project-limit-hint" class="limit" [class.full]="store.atProjectLimit()">
              {{ store.activeCount() }} of {{ max }} projects
              @if (store.atProjectLimit()) {
                <span>· archive one to add another</span>
              }
            </p>
          }
          <ng-content />
          <button
            type="button"
            class="new"
            [disabled]="store.atProjectLimit()"
            [attr.aria-describedby]="store.loaded() ? 'project-limit-hint' : null"
            (click)="store.creating.set(true)"
          >
            + New project
          </button>
        </div>
      </div>
    </header>
  `,
  styles: `
    :host {
      display: block;
    }
    .title-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin: 0 0 1.5rem;
    }
    h1 {
      margin: 0;
      font-size: var(--text-title);
      font-weight: 600;
    }
    .description {
      margin: 0.25rem 0 0;
      color: var(--ink-muted);
      font-size: var(--text-sm);
    }
    .new {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: var(--btn-height);
      padding: 0 var(--btn-padding-x);
      border: 0;
      border-radius: var(--btn-radius);
      background: var(--theme-primary);
      color: var(--on-primary);
      font: inherit;
      font-size: var(--btn-font-size);
      font-weight: var(--btn-weight);
      cursor: pointer;
      transition: filter var(--duration-fast) var(--ease-out);
      &:hover:not(:disabled) {
        filter: brightness(1.08);
      }
      &:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .limit {
      margin: 0;
      color: var(--ink-muted);
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
      &.full {
        color: var(--ink);
      }
    }
    @media (max-width: 640px) {
      .title-row {
        align-items: stretch;
        gap: 0.75rem;
        margin-bottom: 1rem;
      }
      .actions {
        width: 100%;
        justify-content: space-between;
      }
    }
    .new {
      &:focus-visible {
        outline: 2px solid var(--ink);
        outline-offset: 2px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectsHeader {
  protected readonly store = inject(ProjectsStore);
  protected readonly max = MAX_ACTIVE_PROJECTS;
}

import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { ProjectsStore } from '../../../../../projects/shared/state/projects.store';
import {
  ChoiceMenu,
  type ChoiceOption,
} from '../../../../task-organization/components/choice-menu/choice-menu';
import {
  BOARD_GROUP_BY_OPTIONS,
  BoardControlsState,
  isBoardGroupBy,
} from '../../board-controls.state';

/**
 * The board's Project and Group by dropdowns, in the page's toolbar beside view and filter. Their
 * labels are left to screen readers; the dropdowns name what they show.
 */
@Component({
  selector: 'app-board-controls',
  imports: [ChoiceMenu],
  template: `
    @if (showProjectSelector()) {
      <app-choice-menu
        fieldId="board-project"
        label="Project"
        [hideLabel]="true"
        [options]="projectChoices()"
        [value]="projectId()?.toString() ?? ''"
        (changed)="chooseProject($event)"
      />
    }
    <app-choice-menu
      fieldId="board-group-by"
      label="Group by"
      [hideLabel]="true"
      [options]="groupByChoices()"
      [value]="state.groupBy()"
      (changed)="chooseGroup($event)"
    />
  `,
  styles: `
    :host {
      display: contents;
    }
    app-choice-menu {
      flex: 0 1 12rem;
      min-width: 9rem;
    }
    /* On a phone both dropdowns share a row under view and filter, each half of it. */
    @media (max-width: 640px) {
      app-choice-menu {
        flex: 1 1 9rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardControls {
  /** Null shows every active project. */
  readonly projectId = input.required<number | null>();
  readonly showProjectSelector = input(false);
  readonly projectSelected = output<number | null>();

  protected readonly state = inject(BoardControlsState);
  private readonly projectsStore = inject(ProjectsStore);

  /** Grouping by project only makes sense on the all-projects board. */
  protected readonly groupByChoices = computed<ChoiceOption[]>(() =>
    BOARD_GROUP_BY_OPTIONS.filter(
      (option) => option.value !== 'project' || this.projectId() === null,
    ).map((option) => ({ value: option.value, label: option.label })),
  );
  protected readonly projectChoices = computed<ChoiceOption[]>(() => [
    { value: '', label: 'All Projects' },
    ...this.projectsStore.active().map((project) => ({
      value: String(project.projectId),
      label: project.name,
    })),
  ]);

  protected chooseGroup(value: string): void {
    if (isBoardGroupBy(value) && (value !== 'project' || this.projectId() === null)) {
      this.state.groupBy.set(value);
    }
  }

  protected chooseProject(value: string): void {
    if (value === '') {
      this.projectSelected.emit(null);
      return;
    }
    const projectId = Number(value);
    if (
      Number.isInteger(projectId) &&
      this.projectsStore.active().some((project) => project.projectId === projectId)
    ) {
      this.projectSelected.emit(projectId);
    }
  }
}

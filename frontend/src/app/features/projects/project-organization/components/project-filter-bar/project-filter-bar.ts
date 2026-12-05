import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { activeProjectFilterCount, type ProjectQuery } from '../../utils/project-query-params.util';

/**
 * A Favorites toggle chip and a link to archived projects on the Archive page.
 * The bar only reports changes; the project list writes them to the URL.
 */
@Component({
  selector: 'app-project-filter-bar',
  imports: [RouterLink],
  templateUrl: './project-filter-bar.html',
  styleUrl: './project-filter-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectFilterBar {
  readonly query = input.required<ProjectQuery>();
  readonly changed = output<Partial<ProjectQuery>>();
  readonly cleared = output<void>();
  protected readonly count = computed(() => activeProjectFilterCount(this.query()));
  protected readonly announcement = computed(() => {
    const count = this.count();
    if (count === 0) return 'No filters applied';
    return `${count} ${count === 1 ? 'filter' : 'filters'} applied`;
  });

  protected toggleFavorites(): void {
    this.changed.emit({ favorites: !this.query().favorites });
  }

  protected clear(): void {
    this.cleared.emit();
  }
}

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TopBar } from '../../shared/components/top-bar/top-bar';
import { NavigationSidebar } from '../../shared/components/navigation-sidebar/navigation-sidebar';
import { NavigationSidebarState } from '../../shared/components/navigation-sidebar/navigation-sidebar-state';
import { ProjectList as ProjectsPage } from '../projects/project-crud/project-list/project-list';
import { TasksPage } from './board/tasks-page';

export type HomeSection =
  'inbox' | 'today' | 'upcoming' | 'overdue' | 'completed' | 'tasks' | 'projects';

const HOME_SECTIONS: readonly HomeSection[] = [
  'inbox',
  'today',
  'upcoming',
  'overdue',
  'completed',
  'tasks',
  'projects',
];

@Component({
  selector: 'app-home',
  imports: [TopBar, NavigationSidebar, TasksPage, ProjectsPage],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  private readonly route = inject(ActivatedRoute);
  protected readonly sidebarState = inject(NavigationSidebarState);

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const requested = params.get('tab');
      this.section.set(HOME_SECTIONS.find((section) => section === requested) ?? 'inbox');
    });
  }

  protected readonly section = signal<HomeSection>('inbox');
}

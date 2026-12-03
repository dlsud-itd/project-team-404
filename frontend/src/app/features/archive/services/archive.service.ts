import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject, map, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ProjectOrganizationService } from '../../projects/project-organization/services/project-organization.service';
import { ProjectsStore } from '../../projects/shared/state/projects.store';
import { PrioritiesStore } from '../../settings/state/priorities.store';
import { TasksStore } from '../../tasks/shared/state/tasks.store';
import type {
  ApiArchiveResponse,
  ArchiveItem,
  ArchiveKind,
  ArchivePage,
  ArchiveTab,
} from '../types/archive.types';

/** A label was archived, restored or deleted somewhere; open label lists can catch up. */
export interface LabelArchiveChange {
  labelId: number;
  isArchived: boolean;
  deleted?: boolean;
}

export const ARCHIVE_PAGE_SIZE = 20;

const PATH: Record<ArchiveKind, string> = {
  task: 'tasks',
  project: 'projects',
  label: 'labels',
  priority: 'priorities',
  status: 'statuses',
};

/**
 * Order inside one archivedAt instant, the same as the server's: tasks, projects, labels,
 * priorities and statuses.
 */
const KIND_RANK: Record<ArchiveKind, number> = {
  task: 0,
  project: 1,
  label: 2,
  priority: 3,
  status: 4,
};

/**
 * GET /api/archive, plus archive, restore and permanent delete for tasks, projects, labels,
 * priorities and statuses.
 * Successful calls also update the shared task and project stores, so an archived item drops
 * out of every active list without a reload.
 */
@Injectable({ providedIn: 'root' })
export class ArchiveService {
  private readonly http = inject(HttpClient);
  private readonly tasks = inject(TasksStore);
  private readonly projects = inject(ProjectsStore);
  private readonly projectOrganization = inject(ProjectOrganizationService);
  private readonly priorities = inject(PrioritiesStore);
  private readonly api = `${environment.apiBaseUrl}/api`;

  private readonly labelChanges = new Subject<LabelArchiveChange>();
  /** Emits after a label is archived, restored or deleted through this service. */
  readonly labelArchiveChanges = this.labelChanges.asObservable();

  /** One page of archived items for a tab, newest first. */
  list(
    tab: ArchiveTab,
    cursor?: string | null,
    limit = ARCHIVE_PAGE_SIZE,
  ): Observable<ArchivePage> {
    let params = new HttpParams().set('type', tab).set('limit', String(limit));
    if (cursor) params = params.set('cursor', cursor);
    return this.http
      .get<ApiArchiveResponse>(`${this.api}/archive`, { params })
      .pipe(map((body) => this.toPage(body)));
  }

  /** PUT /api/{kind}/:id/archive: true archives the item, false restores it. */
  setArchived(kind: ArchiveKind, id: number, isArchived: boolean): Observable<void> {
    const project = kind === 'project' ? this.projects.byId(id) : undefined;
    // Projects the store knows go through ProjectOrganizationService, which updates the
    // store straight away and puts it back if the request fails.
    const request: Observable<unknown> = project
      ? this.projectOrganization.setArchived(project, isArchived)
      : this.http.put(`${this.api}/${PATH[kind]}/${id}/archive`, { isArchived });

    return request.pipe(
      tap(() => this.synced(kind, id, isArchived)),
      map(() => undefined),
    );
  }

  archive(kind: ArchiveKind, id: number): Observable<void> {
    return this.setArchived(kind, id, true);
  }

  restore(kind: ArchiveKind, id: number): Observable<void> {
    return this.setArchived(kind, id, false);
  }

  /**
   * DELETE /api/{kind}/:id. Tasks and projects are soft-deleted (a project's tasks move to the
   * Inbox); labels are removed for good. A priority's tasks move to `reassignTo`, which the
   * server requires when tasks still use it.
   */
  deletePermanently(
    kind: ArchiveKind,
    id: number,
    reassignTo: number | null = null,
  ): Observable<void> {
    if (kind === 'priority') {
      return this.priorities.remove(id, reassignTo).pipe(map(() => undefined));
    }
    return this.http.delete(`${this.api}/${PATH[kind]}/${id}`).pipe(
      tap(() => {
        if (kind === 'task') this.tasks.remove(id);
        else if (kind === 'project') this.projects.remove(id);
        else if (kind === 'label') {
          this.labelChanges.next({ labelId: id, isArchived: true, deleted: true });
        }
      }),
      map(() => undefined),
    );
  }

  private synced(kind: ArchiveKind, id: number, isArchived: boolean): void {
    if (kind === 'task') {
      const existing = this.tasks.byId(id);
      const inbox = this.projects.projects().find((p) => p.isInbox);
      const projectArchived =
        existing !== undefined && this.projects.byId(existing.projectId)?.isArchived === true;
      this.tasks.patch(id, {
        isArchived,
        archivedAt: isArchived ? new Date().toISOString() : null,
        ...(!isArchived && projectArchived && inbox ? { projectId: inbox.projectId } : {}),
      });
    } else if (kind === 'project') {
      this.projects.patch(id, { isArchived });
      if (isArchived) {
        this.tasks.archiveByProject(id, new Date().toISOString());
      }
    } else if (kind === 'priority') {
      if (isArchived) {
        const fallback = this.priorities.defaultLevel();
        if (fallback.id !== id) {
          this.tasks.reassignPriority(id, fallback.id, fallback.sortOrder);
        }
      }
      this.priorities.setArchivedLocal(id, isArchived);
    } else if (kind === 'label') {
      if (isArchived) {
        this.tasks.removeLabelFromAll(id);
      }
      this.labelChanges.next({ labelId: id, isArchived });
    }
  }

  private toPage(body: ApiArchiveResponse): ArchivePage {
    const items: ArchiveItem[] = [
      ...body.tasks.items.map((task): ArchiveItem => {
        const project = task.projectId === null ? undefined : this.projects.byId(task.projectId);
        return {
          kind: 'task',
          id: task.id,
          name: task.title,
          archivedAt: task.archivedAt ?? '',
          projectId: task.projectId,
          projectName: project?.name ?? null,
          color: project?.color ?? null,
          icon: project?.icon ?? null,
        };
      }),
      ...body.projects.items.map((project): ArchiveItem => ({
        kind: 'project',
        id: project.id,
        name: project.name,
        archivedAt: project.archivedAt ?? '',
        color: project.color,
        icon: project.icon ?? null,
      })),
      ...body.labels.items.map((label): ArchiveItem => ({
        kind: 'label',
        id: label.id,
        name: label.name,
        archivedAt: label.archivedAt ?? '',
        color: label.color,
        taskCount: label.taskCount ?? null,
      })),
      ...(body.priorities?.items ?? []).map((level): ArchiveItem => ({
        kind: 'priority',
        id: level.id,
        name: level.name,
        archivedAt: level.archivedAt ?? '',
        color: level.color,
        taskCount: level.taskCount ?? null,
      })),
      ...(body.statuses?.items ?? []).map((status): ArchiveItem => ({
        kind: 'status',
        id: status.id,
        name: status.name,
        archivedAt: status.archivedAt ?? '',
        color: status.color,
        category: status.category,
      })),
    ].sort(newestFirst);

    const counts = {
      tasks: body.tasks.total,
      projects: body.projects.total,
      labels: body.labels.total,
      priorities: body.priorities?.total ?? 0,
      statuses: body.statuses?.total ?? 0,
    };
    return {
      items,
      counts: {
        ...counts,
        all: counts.tasks + counts.projects + counts.labels + counts.priorities + counts.statuses,
      },
      nextCursor: body.nextCursor,
    };
  }
}

function newestFirst(a: ArchiveItem, b: ArchiveItem): number {
  return (
    b.archivedAt.localeCompare(a.archivedAt) || KIND_RANK[a.kind] - KIND_RANK[b.kind] || b.id - a.id
  );
}

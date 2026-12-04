import { toLabelModel } from '../labels/shared/models/label.model';
import { toProjectModel } from '../projects/shared/models/project.model';
import { toTaskModel } from '../tasks/shared/models/task.model';
import { listArchivedLabels } from './db/queries/list-archived-labels.query';
import { listArchivedPriorities } from './db/queries/list-archived-priorities.query';
import { listArchivedStatuses } from './db/queries/list-archived-statuses.query';
import {
  toPriorityModel,
  type PriorityRecord,
} from '../priorities/priority-crud/models/priority.model';
import { listArchivedProjects } from './db/queries/list-archived-projects.query';
import { listArchivedTasks } from './db/queries/list-archived-tasks.query';
import type {
  ArchiveCursor,
  ArchivePage,
  ArchiveQuery,
  ArchiveResponse,
  ArchivedStatus,
} from './types/archive.types';
import type { LabelListRecord } from '../labels/shared/models/label.model';
import type { ProjectRecord } from '../projects/shared/models/project.model';
import type { TaskRecord } from '../tasks/shared/models/task.model';
import {
  compareArchiveEntries,
  encodeArchiveCursor,
} from './utils/archive-cursor';

export type ArchiveDependencies = {
  listArchivedTasks(
    userId: string,
    limit: number,
    cursor?: ArchiveCursor
  ): Promise<ArchivePage<TaskRecord>>;
  listArchivedProjects(
    userId: string,
    limit: number,
    cursor?: ArchiveCursor
  ): Promise<ArchivePage<ProjectRecord>>;
  listArchivedLabels(
    userId: string,
    limit: number,
    cursor?: ArchiveCursor
  ): Promise<ArchivePage<LabelListRecord>>;
  listArchivedPriorities(
    userId: string,
    limit: number,
    cursor?: ArchiveCursor
  ): Promise<ArchivePage<PriorityRecord>>;
  listArchivedStatuses(
    userId: string,
    limit: number,
    cursor?: ArchiveCursor
  ): Promise<ArchivePage<ArchivedStatus>>;
};

const emptyTasks: ArchivePage<TaskRecord> = { items: [], total: 0 };
const emptyProjects: ArchivePage<ProjectRecord> = { items: [], total: 0 };
const emptyLabels: ArchivePage<LabelListRecord> = { items: [], total: 0 };
const emptyPriorities: ArchivePage<PriorityRecord> = { items: [], total: 0 };
const emptyStatuses: ArchivePage<ArchivedStatus> = { items: [], total: 0 };

export class ArchiveService {
  constructor(
    private readonly dependencies: ArchiveDependencies = {
      listArchivedTasks,
      listArchivedProjects,
      listArchivedLabels,
      listArchivedPriorities,
      listArchivedStatuses,
    }
  ) {}

  async list(userId: string, query: ArchiveQuery): Promise<ArchiveResponse> {
    const includes = (
      type: 'tasks' | 'projects' | 'labels' | 'priorities' | 'statuses'
    ) =>
      query.type === type ||
      (query.type === 'all' && (type === 'tasks' || type === 'projects'));
    const [tasks, projects, labels, priorities, statuses] = await Promise.all([
      includes('tasks')
        ? this.dependencies.listArchivedTasks(userId, query.limit, query.cursor)
        : Promise.resolve(emptyTasks),
      includes('projects')
        ? this.dependencies.listArchivedProjects(
            userId,
            query.limit,
            query.cursor
          )
        : Promise.resolve(emptyProjects),
      includes('labels')
        ? this.dependencies.listArchivedLabels(
            userId,
            query.limit,
            query.cursor
          )
        : Promise.resolve(emptyLabels),
      includes('priorities')
        ? this.dependencies.listArchivedPriorities(
            userId,
            query.limit,
            query.cursor
          )
        : Promise.resolve(emptyPriorities),
      includes('statuses')
        ? this.dependencies.listArchivedStatuses(
            userId,
            query.limit,
            query.cursor
          )
        : Promise.resolve(emptyStatuses),
    ]);

    const entries = [
      ...tasks.items.map((record) => ({
        type: 'tasks' as const,
        id: record.id,
        archivedAt: requireArchivedAt(record.archivedAt),
        record,
      })),
      ...projects.items.map((record) => ({
        type: 'projects' as const,
        id: record.id,
        archivedAt: requireArchivedAt(record.archivedAt),
        record,
      })),
      ...labels.items.map((record) => ({
        type: 'labels' as const,
        id: record.id,
        archivedAt: requireArchivedAt(record.archivedAt),
        record,
      })),
      ...priorities.items.map((record) => ({
        type: 'priorities' as const,
        id: record.id,
        archivedAt: requireArchivedAt(record.archivedAt),
        record,
      })),
      ...statuses.items.map((record) => ({
        type: 'statuses' as const,
        id: record.id,
        archivedAt: requireArchivedAt(record.archivedAt),
        record,
      })),
    ].sort(compareArchiveEntries);
    const page = entries.slice(0, query.limit);
    const hasMore = entries.length > query.limit;
    const last = page.at(-1);
    const nextCursor =
      hasMore && last
        ? encodeArchiveCursor({
            type: last.type,
            id: last.id,
            archivedAt: last.archivedAt.toISOString(),
          })
        : null;

    return {
      tasks: {
        items: page
          .filter((entry) => entry.type === 'tasks')
          .map((entry) => toTaskModel(entry.record)),
        total: tasks.total,
      },
      projects: {
        items: page
          .filter((entry) => entry.type === 'projects')
          .map((entry) => toProjectModel(entry.record)),
        total: projects.total,
      },
      labels: {
        items: page
          .filter((entry) => entry.type === 'labels')
          .map((entry) =>
            toLabelModel(entry.record, entry.record._count.taskLabels)
          ),
        total: labels.total,
      },
      priorities: {
        items: page
          .filter((entry) => entry.type === 'priorities')
          .map((entry) => toPriorityModel(entry.record)),
        total: priorities.total,
      },
      statuses: {
        items: page
          .filter((entry) => entry.type === 'statuses')
          .map(({ record }) => record),
        total: statuses.total,
      },
      nextCursor,
    };
  }
}

function requireArchivedAt(archivedAt: Date | null) {
  if (archivedAt === null) {
    throw new Error('Archived query returned a record without archivedAt');
  }
  return archivedAt;
}

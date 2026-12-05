import type { Project } from '../../projects/shared/types/project.types';
import type { DashboardProjectSort } from '../../settings/types/user-settings.types';

const byCustomOrder = (a: Project, b: Project) =>
  a.sortOrder - b.sortOrder || a.projectId - b.projectId;

const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) : Number.NaN);

/**
 * The dashboard's favorite projects in the chosen order. "Custom" is the drag order from the
 * Projects page. Projects never opened sort after the ones that were, under "Recently accessed".
 */
export function sortDashboardProjects(
  projects: readonly Project[],
  sort: DashboardProjectSort,
): Project[] {
  const list = [...projects];
  switch (sort) {
    case 'name-asc':
      return list.sort(
        (a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || byCustomOrder(a, b),
      );
    case 'name-desc':
      return list.sort(
        (a, b) =>
          b.name.localeCompare(a.name, undefined, { sensitivity: 'base' }) || byCustomOrder(a, b),
      );
    case 'recent':
      return list.sort((a, b) => byRecentAccess(a, b, 'desc'));
    case 'recent-asc':
      return list.sort((a, b) => byRecentAccess(a, b, 'asc'));
    case 'created-desc':
      return list.sort(
        (a, b) => (time(b.createdAt) || 0) - (time(a.createdAt) || 0) || b.projectId - a.projectId,
      );
    case 'created-asc':
      return list.sort(
        (a, b) => (time(a.createdAt) || 0) - (time(b.createdAt) || 0) || a.projectId - b.projectId,
      );
    default:
      return list.sort(byCustomOrder);
  }
}

function byRecentAccess(a: Project, b: Project, direction: 'asc' | 'desc'): number {
  const aTime = time(a.lastAccessedAt);
  const bTime = time(b.lastAccessedAt);
  if (Number.isNaN(aTime) !== Number.isNaN(bTime)) return Number.isNaN(aTime) ? 1 : -1;
  return Number.isNaN(aTime)
    ? byCustomOrder(a, b)
    : (direction === 'desc' ? -1 : 1) * (aTime - bTime) || byCustomOrder(a, b);
}

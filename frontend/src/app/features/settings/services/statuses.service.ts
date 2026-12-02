import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { NameAndColor, StatusCategory, StatusSetting } from '../types/settings.types';

@Injectable({ providedIn: 'root' })
export class StatusesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/api/statuses`;

  list(archived = false): Observable<StatusSetting[]> {
    const params = new HttpParams().set('isArchived', String(archived));
    return this.http.get<StatusSetting[]>(this.baseUrl, { params }).pipe(
      map((statuses) =>
        statuses
          .map((status, index) => ({
            ...status,
            category: status.category ?? 'todo',
            isDefault: status.isDefault ?? false,
            taskCount: status.taskCount ?? null,
            sortOrder: status.sortOrder ?? index,
            isArchived: status.isArchived ?? archived,
            archivedAt: status.archivedAt ?? null,
          }))
          .sort((a, b) => a.sortOrder - b.sortOrder),
      ),
    );
  }

  create(input: NameAndColor & { category: StatusCategory }): Observable<StatusSetting> {
    return this.http.post<StatusSetting>(this.baseUrl, input);
  }

  update(statusId: number, input: Partial<NameAndColor>): Observable<StatusSetting> {
    return this.http.put<StatusSetting>(`${this.baseUrl}/${statusId}`, input);
  }

  setArchived(statusId: number, isArchived: boolean): Observable<StatusSetting> {
    return this.http.put<StatusSetting>(`${this.baseUrl}/${statusId}/archive`, { isArchived });
  }

  setDefault(statusId: number): Observable<StatusSetting> {
    return this.http.put<StatusSetting>(`${this.baseUrl}/${statusId}/default`, {});
  }

  reorder(statusIds: number[]): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/reorder`, { statusIds });
  }

  delete(statusId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${statusId}`);
  }
}

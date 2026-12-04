import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { sharedGetInterceptor } from './shared-get.interceptor';

describe('sharedGetInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([sharedGetInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('sends one request for the same GET asked twice at once, and answers both', () => {
    const answers: unknown[] = [];
    http.get('/api/tasks?status=all').subscribe((body) => answers.push(body));
    http.get('/api/tasks?status=all').subscribe((body) => answers.push(body));

    backend.expectOne('/api/tasks?status=all').flush([{ id: 1 }]);

    expect(answers).toEqual([[{ id: 1 }], [{ id: 1 }]]);
  });

  it('asks the server again once the first answer has arrived', () => {
    http.get('/api/tasks').subscribe();
    backend.expectOne('/api/tasks').flush([]);

    http.get('/api/tasks').subscribe();
    backend.expectOne('/api/tasks').flush([]);
  });

  it('keeps different URLs and writes separate', () => {
    http.get('/api/tasks?page=1').subscribe();
    http.get('/api/tasks?page=2').subscribe();
    http.post('/api/tasks', {}).subscribe();
    http.post('/api/tasks', {}).subscribe();

    backend.expectOne('/api/tasks?page=1').flush([]);
    backend.expectOne('/api/tasks?page=2').flush([]);
    const posts = backend.match((req) => req.method === 'POST');
    expect(posts).toHaveLength(2);
    posts.forEach((req) => req.flush({}));
  });

  it('shares an error with every caller', () => {
    const errors: number[] = [];
    const fail = { error: (error: { status: number }) => errors.push(error.status) };
    http.get('/api/labels').subscribe(fail);
    http.get('/api/labels').subscribe(fail);

    backend.expectOne('/api/labels').flush(null, { status: 500, statusText: 'Server Error' });

    expect(errors).toEqual([500, 500]);
  });

  it('keeps the request going while another caller still waits for it', () => {
    let answered = false;
    const first = http.get('/api/projects').subscribe();
    http.get('/api/projects').subscribe(() => (answered = true));
    first.unsubscribe();

    const req = backend.expectOne('/api/projects');
    expect(req.cancelled).toBe(false);
    req.flush([]);
    expect(answered).toBe(true);
  });
});

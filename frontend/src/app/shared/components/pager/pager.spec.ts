import { TestBed } from '@angular/core/testing';
import { Pager } from './pager';

describe('Pager', () => {
  function render(page = 0, total = 24) {
    const fixture = TestBed.createComponent(Pager);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('pageSize', 5);
    fixture.componentRef.setInput('total', total);
    fixture.detectChanges();
    const pages: number[] = [];
    fixture.componentInstance.pageChange.subscribe((next) => pages.push(next));
    const host = fixture.nativeElement as HTMLElement;
    return { fixture, host, pages };
  }

  function typePage(fixture: ReturnType<typeof render>['fixture'], value: string, key = 'Enter') {
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('.current')!.click();
    fixture.detectChanges();
    const input = host.querySelector<HTMLInputElement>('.page-input')!;
    input.value = value;
    input.dispatchEvent(new KeyboardEvent('keydown', { key }));
    fixture.detectChanges();
  }

  it('shows the page as "1 / 5" between the arrows', () => {
    const { host } = render();

    expect(host.querySelector('.current')?.textContent?.trim()).toBe('1');
    expect(host.querySelector('.of')?.textContent?.trim()).toBe('/ 5');
    expect(host.querySelector<HTMLButtonElement>('[aria-label="Previous tasks"]')!.disabled).toBe(
      true,
    );
  });

  it('turns the page number into a box and goes to the page typed', () => {
    const { fixture, host, pages } = render();

    typePage(fixture, '4');

    expect(pages).toEqual([3]);
    expect(host.querySelector('.page-input')).toBeNull();
  });

  it('keeps a typed page between the first and the last', () => {
    const { fixture, pages } = render(2);

    typePage(fixture, '99');
    typePage(fixture, '0');

    expect(pages).toEqual([4, 0]);
  });

  it('leaves the page as it was on Escape or an empty box', () => {
    const { fixture, host, pages } = render(1);

    typePage(fixture, '3', 'Escape');
    typePage(fixture, '');

    expect(pages).toEqual([]);
    expect(host.querySelector('.current')?.textContent?.trim()).toBe('2');
  });
});

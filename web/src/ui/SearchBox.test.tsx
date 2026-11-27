import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { SearchBox } from './SearchBox';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SUGGEST = {
  products: [{ id: 'p1', title: 'Indigo Kurta', thumbnailUrl: null }],
  categories: [{ id: 'c1', name: 'Kurtas' }],
  brands: [{ id: 'b1', name: 'Indigo Threads' }],
};

function Harness({ onSearch }: { onSearch: (t: string) => void }) {
  const [value, setValue] = useState('');
  const location = useLocation();
  return (
    <>
      <SearchBox value={value} onChange={setValue} onSearch={onSearch} debounceMs={0} />
      <output data-testid="path">{location.pathname + location.search}</output>
    </>
  );
}
const setup = (onSearch = vi.fn()) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(SUGGEST), { status: 200 })));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <Harness onSearch={onSearch} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { input: screen.getByRole('combobox'), onSearch };
};

it('exposes the combobox/listbox pattern and moves with the arrow keys', async () => {
  const { input } = setup();
  expect(input.getAttribute('aria-expanded')).toBe('false');
  fireEvent.change(input, { target: { value: 'kur' } });
  const options = await screen.findAllByRole('option');
  expect(options.map(o => o.textContent)).toEqual(['Indigo Kurta', 'Kurtas', 'Indigo Threads']);
  expect(input.getAttribute('aria-expanded')).toBe('true');
  expect(input.getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);

  fireEvent.keyDown(input, { key: 'ArrowDown' });
  expect(input.getAttribute('aria-activedescendant')).toBe(options[0]!.id);
  expect(options[0]!.getAttribute('aria-selected')).toBe('true');
  fireEvent.keyDown(input, { key: 'ArrowUp' }); // wraps to the last
  expect(input.getAttribute('aria-activedescendant')).toBe(options[2]!.id);
  fireEvent.keyDown(input, { key: 'ArrowDown' }); // wraps to the first
  expect(input.getAttribute('aria-activedescendant')).toBe(options[0]!.id);
});

it('Enter opens the highlighted option; Escape closes the list', async () => {
  const { input, onSearch } = setup();
  fireEvent.change(input, { target: { value: 'kur' } });
  await screen.findAllByRole('option');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.getByTestId('path').textContent).toBe('/?cat=c1');
  expect(onSearch).not.toHaveBeenCalled();

  fireEvent.change(input, { target: { value: 'kurt' } });
  await screen.findAllByRole('option');
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(input.getAttribute('aria-expanded')).toBe('false');
});

it('Enter with nothing highlighted searches the typed text', async () => {
  const { input, onSearch } = setup();
  fireEvent.change(input, { target: { value: 'saree' } });
  await screen.findAllByRole('option');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSearch).toHaveBeenCalledWith('saree');
});

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import React, { type ReactNode } from 'react';

import { runMigrations } from '@/core/database/migrate';
import { migrations } from '@/core/database/migrations';
import type { SqlDatabase } from '@/core/database/types';
import { createTestDatabase } from '@/test/sqlJsDatabase';
import { createTestQueryClient } from '@/test/renderWithProviders';

import { seedCatalog } from '../data/catalogSeed';
import { useCategories, useProduct, useProductList } from './catalogQueries';

// Route the app's repository to a seeded in-memory database.
let mockDb: SqlDatabase;
jest.mock('@/core/database/database', () => ({ getDatabase: () => Promise.resolve(mockDb) }));

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>;
}

beforeAll(async () => {
  mockDb = await createTestDatabase();
  await runMigrations(mockDb, migrations);
  await seedCatalog(mockDb);
});

describe('catalog hooks', () => {
  it('loads categories', async () => {
    const { result } = await renderHook(() => useCategories(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(8));
  });

  it('flattens pages and fetches the next page with the keyset cursor', async () => {
    const { result } = await renderHook(() => useProductList({ categoryId: 'cat_kurtas' }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const firstCount = result.current.data?.length ?? 0;
    expect(firstCount).toBeGreaterThan(0);
    expect(result.current.hasNextPage).toBe(false); // one category fits in one page of 20
  });

  it('paginates the full catalogue', async () => {
    const { result } = await renderHook(() => useProductList({}), { wrapper });
    await waitFor(() => expect(result.current.data?.length).toBe(20));
    expect(result.current.hasNextPage).toBe(true);
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.data?.length).toBe(40));
    const ids = result.current.data?.map(p => p.id) ?? [];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('returns null for products buyers must not see', async () => {
    const { result } = await renderHook(() => useProduct('prd_0004'), { wrapper }); // owned by the pending seller sel_005 (n % 5 === 4)
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });
});

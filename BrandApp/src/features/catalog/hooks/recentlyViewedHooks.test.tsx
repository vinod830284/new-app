import { act, renderHook } from '@testing-library/react-native';

import type { User } from '@/features/auth';
import { useSessionStore } from '../../auth/model/sessionStore';

import { recentlyViewedRepository } from '../data';
import { useRecentlyViewedStore } from '../model/recentlyViewed';
import {
  useRecentlyViewedIds,
  useRecentlyViewedSync,
  useRecordRecentlyViewed,
} from './recentlyViewedHooks';

jest.mock('../data', () => ({
  recentlyViewedRepository: { list: jest.fn(), record: jest.fn() },
}));
const mockRepo = recentlyViewedRepository as jest.Mocked<typeof recentlyViewedRepository>;

const buyer = (id: string) => ({ id, permissions: ['wishlist:use'] } as unknown as User);
const signIn = (id: string) => act(() => useSessionStore.getState().setAuthenticated(buyer(id)));
const signOut = () => act(() => useSessionStore.getState().setUnauthenticated());
const flush = () => act(async () => undefined);

beforeEach(() => {
  mockRepo.list.mockReset().mockResolvedValue([]);
  mockRepo.record.mockReset().mockResolvedValue(undefined);
  useRecentlyViewedStore.getState().replace([], null);
  signOut();
});

describe('recently viewed hooks', () => {
  it('records on the device only while signed out', async () => {
    const { result } = renderHook(() => {
      useRecordRecentlyViewed('prd_1');
      return useRecentlyViewedIds();
    });
    await flush();
    expect(result.current).toEqual(['prd_1']);
    expect(mockRepo.record).not.toHaveBeenCalled();
  });

  it('also posts the view when signed in', async () => {
    signIn('usr_1');
    renderHook(() => useRecordRecentlyViewed('prd_9'));
    await flush();
    expect(useRecentlyViewedStore.getState().ids).toEqual(['prd_9']);
    expect(mockRepo.record).toHaveBeenCalledWith(['prd_9']);
  });

  it('on sign-in uploads views made signed out, then merges the server list', async () => {
    useRecentlyViewedStore.getState().replace(['local_2', 'local_1'], null);
    mockRepo.list.mockResolvedValue(['server_1', 'local_1']);
    renderHook(() => useRecentlyViewedSync());
    await flush();
    expect(mockRepo.record).not.toHaveBeenCalled(); // not signed in yet

    signIn('usr_1');
    await flush();
    expect(mockRepo.record).toHaveBeenCalledWith(['local_2', 'local_1']);
    expect(useRecentlyViewedStore.getState().ids).toEqual(['local_2', 'local_1', 'server_1']);
    expect(useRecentlyViewedStore.getState().owner).toBe('usr_1');
  });

  it("never uploads another account's list to this account", async () => {
    useRecentlyViewedStore.getState().replace(['theirs'], 'usr_other');
    mockRepo.list.mockResolvedValue(['mine']);
    signIn('usr_1');
    renderHook(() => useRecentlyViewedSync());
    await flush();
    expect(mockRepo.record).not.toHaveBeenCalled();
    expect(useRecentlyViewedStore.getState().ids).toEqual(['mine']);
  });

  it('keeps the device list when the server cannot be reached', async () => {
    useRecentlyViewedStore.getState().replace(['local_1'], 'usr_1');
    mockRepo.list.mockRejectedValue(new Error('offline'));
    signIn('usr_1');
    renderHook(() => useRecentlyViewedSync());
    await flush();
    expect(useRecentlyViewedStore.getState().ids).toEqual(['local_1']);
  });
});

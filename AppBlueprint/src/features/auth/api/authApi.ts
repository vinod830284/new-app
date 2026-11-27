import { z } from 'zod';

import { apiClient } from '@/core/network/clients';

import type { User } from '../model/types';

/**
 * Auth endpoints (demo backend: dummyjson.com). DTO schemas live here and never
 * leak past this file — callers receive domain types (`User`), so a backend
 * contract change is absorbed in one mapper.
 */
const userDtoSchema = z.object({
  id: z.number(),
  username: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  image: z.url().optional(),
});

const tokensDtoSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

const loginResponseSchema = userDtoSchema.extend(tokensDtoSchema.shape);

type UserDto = z.infer<typeof userDtoSchema>;

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface Credentials {
  username: string;
  password: string;
}

const TOKEN_TTL_MINUTES = 30;

function toUser(dto: UserDto): User {
  return {
    id: String(dto.id),
    username: dto.username,
    displayName: `${dto.firstName} ${dto.lastName}`.trim(),
    avatarUrl: dto.image,
  };
}

export const authApi = {
  async login(credentials: Credentials): Promise<{ user: User; tokens: Tokens }> {
    const response = await apiClient.request('/auth/login', {
      method: 'POST',
      body: { ...credentials, expiresInMins: TOKEN_TTL_MINUTES },
      schema: loginResponseSchema,
      // A 401 here means bad credentials, not an expired session.
      authenticated: false,
    });
    return {
      user: toUser(response),
      tokens: { accessToken: response.accessToken, refreshToken: response.refreshToken },
    };
  },

  refresh(refreshToken: string): Promise<Tokens> {
    return apiClient.request('/auth/refresh', {
      method: 'POST',
      body: { refreshToken, expiresInMins: TOKEN_TTL_MINUTES },
      schema: tokensDtoSchema,
      authenticated: false,
    });
  },

  async me(signal?: AbortSignal): Promise<User> {
    return toUser(await apiClient.request('/auth/me', { schema: userDtoSchema, signal }));
  },
};

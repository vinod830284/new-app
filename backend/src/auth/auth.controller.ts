import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';

import { ApiError } from '../common/api-error';
import { validate } from '../common/validate';
import { env } from '../config/env';
import { AuthService } from './auth.service';
import { CurrentUser, Public, type RequestUser } from './auth.decorators';

const verifyBody = z.object({ challengeId: z.string().min(1).max(100), code: z.string().regex(/^\d{4,8}$/) });
const registerBody = z.object({ registrationToken: z.string().min(1).max(200), displayName: z.string() });
const refreshBody = z.object({ refreshToken: z.string().min(1).max(200) });

/**
 * Browsers (`X-Client: web`) never see the refresh token: it lives in an httpOnly, SameSite=Strict cookie
 * scoped to /v1/auth, so page scripts (XSS) can't read it. The app keeps sending it in the body (Keychain).
 */
const REFRESH_COOKIE = 'brandapp_rt';
const isWeb = (req: Request) => req.headers['x-client'] === 'web';

function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

function deliver<T extends { tokens: { accessToken: string; refreshToken: string } }>(req: Request, res: Response, result: T) {
  if (!isWeb(req)) return result;
  res.cookie(REFRESH_COOKIE, result.tokens.refreshToken, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env().NODE_ENV === 'production',
    path: '/v1/auth',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  return { ...result, tokens: { accessToken: result.tokens.accessToken } };
}

function presentedRefreshToken(req: Request, body: unknown): string | undefined {
  const parsed = refreshBody.safeParse(body);
  if (parsed.success) return parsed.data.refreshToken;
  return isWeb(req) ? readCookie(req, REFRESH_COOKIE) : undefined;
}

@Controller('v1')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Per-IP throttle on top of the per-phone limits (device attestation comes with the SMS provider). */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('auth/otp')
  @HttpCode(200)
  requestOtp(@Body() body: unknown) {
    const phone = typeof body === 'object' && body !== null ? (body as { phone?: unknown }).phone : undefined;
    return this.auth.requestOtp(phone);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('auth/otp/verify')
  @HttpCode(200)
  async verify(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { challengeId, code } = validate(verifyBody, body, 'otp_invalid');
    const result = await this.auth.verifyOtp(challengeId, code);
    return result.status === 'signed_in' ? deliver(req, res, result) : result;
  }

  @Public()
  @Post('auth/register')
  @HttpCode(200)
  async register(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { registrationToken, displayName } = validate(registerBody, body, 'invalid_name');
    return deliver(req, res, await this.auth.completeRegistration(registrationToken, displayName));
  }

  @Public()
  @Post('auth/refresh')
  @HttpCode(200)
  async refresh(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = presentedRefreshToken(req, body);
    if (!token) throw new ApiError('session_invalid');
    return deliver(req, res, await this.auth.refresh(token));
  }

  @Public()
  @Post('auth/logout')
  @HttpCode(204)
  async logout(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = presentedRefreshToken(req, body);
    if (token) await this.auth.signOut(token);
    if (isWeb(req)) res.clearCookie(REFRESH_COOKIE, { path: '/v1/auth' });
  }

  @Get('me')
  me(@CurrentUser() user: RequestUser) {
    return this.auth.getUser(user.id);
  }

  @Post('seller/application')
  @HttpCode(200)
  apply(@CurrentUser() user: RequestUser, @Body() body: unknown) {
    const storeName = typeof body === 'object' && body !== null ? (body as { storeName?: unknown }).storeName : undefined;
    return this.auth.applyForSeller(user.id, storeName);
  }
}

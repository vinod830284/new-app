import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ApiError } from '../common/api-error';
import { PrismaService } from '../prisma.service';
import { IS_ADMIN, IS_PUBLIC } from './auth.decorators';
import { TokensService } from './tokens.service';

/**
 * Global guard: every route needs a valid access token unless marked @Public().
 * User tokens must belong to a live (not revoked/expired) session, so sign-out and
 * refresh-token reuse take effect immediately, not after the 15-minute token expiry.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokensService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const adminOnly = this.reflector.getAllAndOverride<boolean>(IS_ADMIN, targets) ?? false;

    const request = context.switchToHttp().getRequest();
    const header: unknown = request.headers.authorization;
    const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new ApiError('session_invalid');

    let claims;
    try {
      claims = this.tokens.verify(token);
    } catch {
      throw new ApiError('session_invalid');
    }

    if (adminOnly) {
      if (claims.typ !== 'admin') throw new ApiError('forbidden');
      request.admin = { email: claims.sub };
      return true;
    }
    if (claims.typ !== 'user') throw new ApiError('session_invalid');

    const session = await this.prisma.session.findUnique({ where: { id: claims.sid } });
    if (!session || session.userId !== claims.sub || session.revokedAt || session.expiresAt <= new Date()) {
      throw new ApiError('session_invalid');
    }
    request.user = { id: claims.sub, sessionId: claims.sid };
    return true;
  }
}

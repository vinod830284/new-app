import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { env } from '../config/env';

export const ACCESS_TTL_SECONDS = 15 * 60;

interface AccessClaims {
  sub: string;
  sid: string;
  typ: 'user' | 'admin';
}

@Injectable()
export class TokensService {
  constructor(private readonly jwt: JwtService) {}

  signAccess(userId: string, sessionId: string): string {
    return this.jwt.sign({ sub: userId, sid: sessionId, typ: 'user' } satisfies AccessClaims, {
      secret: env().JWT_ACCESS_SECRET,
      expiresIn: ACCESS_TTL_SECONDS,
      algorithm: 'HS256',
    });
  }

  signAdmin(email: string): string {
    return this.jwt.sign({ sub: email, sid: 'admin', typ: 'admin' } satisfies AccessClaims, {
      secret: env().JWT_ACCESS_SECRET,
      expiresIn: 60 * 60,
      algorithm: 'HS256',
    });
  }

  /** Throws on a bad signature, wrong algorithm or expiry. */
  verify(token: string): AccessClaims {
    return this.jwt.verify<AccessClaims>(token, {
      secret: env().JWT_ACCESS_SECRET,
      algorithms: ['HS256'],
    });
  }
}

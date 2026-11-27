import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
/** No access token needed (catalog, sign-in, config). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const IS_ADMIN = 'isAdmin';
/** Admin web only (admin token, never a user token). */
export const AdminOnly = () => SetMetadata(IS_ADMIN, true);

export interface RequestUser {
  id: string;
  sessionId: string;
}

/** The caller, from the verified access token. The ONLY source of identity. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): RequestUser => ctx.switchToHttp().getRequest().user,
);

import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  /**
   * The global DefaultAccessGuard runs this same strategy first, so on a route
   * that also lists JwtAuthGuard (directly, or through @RequireAdmin) the token
   * was verified and the user re-read from the database two or three times per
   * request. Passport only sets request.user after JwtStrategy.validate has
   * passed, so an existing user means this request is already authenticated.
   */
  canActivate(context: ExecutionContext) {
    if (context.switchToHttp().getRequest().user) {
      return true;
    }
    return super.canActivate(context);
  }
}

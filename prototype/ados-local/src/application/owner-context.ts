import { userInfo } from 'node:os';

export interface TrustedOwnerContext { readonly actorId: string; readonly authentication: 'os_user_presence' | 'synthetic' }
const contexts = new WeakSet<object>();
function issue(synthetic: boolean): TrustedOwnerContext {
  const context = Object.freeze({ actorId: synthetic ? 'synthetic-owner' : `local-owner:${userInfo().username}`,
    authentication: synthetic ? 'synthetic' as const : 'os_user_presence' as const });
  contexts.add(context); return context;
}
/** Trusted local entrance only. No role/approved field supplied by a caller is an identity. */
export function authenticateLocalOwner(): TrustedOwnerContext {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('OWNER_CHANNEL_REQUIRED:local interactive terminal required');
  return issue(false);
}
/** Test-host dependency injection, never exposed by production argv or environment. */
export function authenticateSyntheticController(host: { readonly synthetic: true }): TrustedOwnerContext {
  if (host.synthetic !== true) throw new Error('OWNER_CHANNEL_REQUIRED');
  return issue(true);
}
export function assertTrustedOwner(context: TrustedOwnerContext, synthetic: boolean, actorId: string): void {
  if (context === null || typeof context !== 'object' || !contexts.has(context) ||
      context.actorId !== actorId || (context.authentication === 'synthetic') !== synthetic) throw new Error('OWNER_CHANNEL_REQUIRED:untrusted context');
  if (!synthetic && (!process.stdin.isTTY || !process.stdout.isTTY || actorId !== `local-owner:${userInfo().username}`)) throw new Error('OWNER_CHANNEL_REQUIRED');
}

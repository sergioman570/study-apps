// Pure save-sync rules, shared by the store and its tests.
export type SyncMeta = { revision: number; dirty: boolean };
export type Remote<T> = { revision: number; data: T | null };

/** Local storage slot for one account. Guests get their own slot, never merged into an account. */
export const slotKey = (accountId: string | null) => (accountId ? `acelab.v1.${accountId}` : 'acelab.v1');

/**
 * After a pull: a newer server save always wins (this is what keeps an old
 * install or an app rollback from wiping newer work). Otherwise keep local and
 * push it if it has unsynced changes.
 */
export function afterPull<T>(local: { data: T; sync: SyncMeta }, remote: Remote<T>): { take: 'remote' | 'local'; push: boolean } {
  if (remote.data !== null && remote.revision > local.sync.revision) return { take: 'remote', push: false };
  return { take: 'local', push: local.sync.dirty };
}

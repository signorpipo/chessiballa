// Where the shared weekly cache lives. `RunStore` is the small interface the server uses;
// there is a Blob version for production, previews and local dev (one store for all
// three, see docs/decisions.md 2026-12-09) and an in-memory one for tests.

import * as vercelBlob from "@vercel/blob";
import {
  lockKey,
  runKey,
  type CachedRun,
  type RunLock,
} from "../shared/cached-run.js";

export interface RunStore {
  /** The saved run for this version and cycle, or null. */
  getRun(version: number, cycleId: string): Promise<CachedRun | null>;
  /**
   * Saves a run under its own version and cycle, replacing any earlier one (a forced run
   * replaces the cycle's run). The version comes from the run, so the two cannot disagree.
   */
  putRun(run: CachedRun): Promise<void>;
  /** The lock for this version and cycle, or null. It may be stale: see `isLockStale`. */
  getLock(version: number, cycleId: string): Promise<RunLock | null>;
  /** Writes the lock; called again to update the progress the waiting visitors see. */
  putLock(version: number, cycleId: string, lock: RunLock): Promise<void>;
  clearLock(version: number, cycleId: string): Promise<void>;
}

/** The three SDK calls the Blob store uses, so tests can pass a fake. */
export type BlobSdk = Pick<typeof vercelBlob, "put" | "get" | "del">;

/**
 * The shortest max-age Blob allows is 60 s. Reads below skip the CDN anyway
 * (`useCache: false`): the default is 30 days, and a lock that is rewritten while a run
 * goes on would otherwise be read stale.
 */
const CACHE_MAX_AGE_SECONDS = 60;

export function createBlobStore(sdk: BlobSdk = vercelBlob): RunStore {
  // The store is public (Blob files here are public data); the token comes from
  // BLOB_READ_WRITE_TOKEN, which the SDK reads by itself.
  async function read<T>(key: string): Promise<T | null> {
    const found = await sdk.get(key, { access: "public", useCache: false });
    if (!found || found.statusCode !== 200) return null;
    return (await new Response(found.stream).json()) as T;
  }

  async function write(key: string, value: unknown): Promise<void> {
    await sdk.put(key, JSON.stringify(value), {
      access: "public",
      contentType: "application/json",
      allowOverwrite: true,
      addRandomSuffix: false,
      cacheControlMaxAge: CACHE_MAX_AGE_SECONDS,
    });
  }

  return {
    getRun: (version, cycleId) => read(runKey(version, cycleId)),
    putRun: (run) => write(runKey(run.run.version, run.cycleId), run),
    getLock: (version, cycleId) => read(lockKey(version, cycleId)),
    putLock: (version, cycleId, lock) => write(lockKey(version, cycleId), lock),
    clearLock: (version, cycleId) => sdk.del(lockKey(version, cycleId)),
  };
}

/** For tests: the same behaviour with no network. */
export function createMemoryStore(): RunStore {
  const files = new Map<string, string>();
  const read = <T>(key: string): T | null => {
    const text = files.get(key);
    return text === undefined ? null : (JSON.parse(text) as T);
  };
  return {
    getRun: async (version, cycleId) => read(runKey(version, cycleId)),
    putRun: async (run) => {
      files.set(runKey(run.run.version, run.cycleId), JSON.stringify(run));
    },
    getLock: async (version, cycleId) => read(lockKey(version, cycleId)),
    putLock: async (version, cycleId, lock) => {
      files.set(lockKey(version, cycleId), JSON.stringify(lock));
    },
    clearLock: async (version, cycleId) => {
      files.delete(lockKey(version, cycleId));
    },
  };
}

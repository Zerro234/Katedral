import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type SqlClient = ReturnType<typeof postgres>;

const PLACEHOLDER_URL = "postgres://placeholder:placeholder@127.0.0.1:5432/placeholder";

// Lazy non-connecting instance strictly for synchronous metadata (options, helpers)
// No TCP socket is ever opened on this instance.
let metadataClient: SqlClient | null = null;

function getMetadataClient(): SqlClient {
  if (!metadataClient) {
    metadataClient = postgres(PLACEHOLDER_URL, {
      prepare: false,
      max: 1,
      fetch_types: false,
    });
  }
  return metadataClient;
}

function getConnectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  return url;
}

function createRequestClient(): SqlClient {
  // Fresh single-connection client so no TCP socket or promise ever crosses
  // Cloudflare Workers request boundaries.
  return postgres(getConnectionString(), {
    prepare: false,
    max: 1,
    fetch_types: false,
    idle_timeout: 5,
    connect_timeout: 10,
    max_lifetime: 30,
  });
}

function wrapQueryWithCleanup<T>(sql: SqlClient, query: T): T {
  let cleaned = false;
  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    try {
      await sql.end({ timeout: 0 });
    } catch {
      // Ignore socket close errors after query completion
    }
  };

  const attach = (target: any) => {
    if (!target || (typeof target !== "object" && typeof target !== "function")) {
      return target;
    }

    if (typeof target.then === "function") {
      const origThen = target.then.bind(target);
      target.then = (onFulfilled?: any, onRejected?: any) =>
        origThen(
          async (val: any) => {
            await cleanup();
            return onFulfilled ? onFulfilled(val) : val;
          },
          async (err: any) => {
            await cleanup();
            if (onRejected) return onRejected(err);
            throw err;
          }
        );
    }

    for (const method of ["values", "raw", "execute"] as const) {
      if (typeof target[method] === "function") {
        const orig = target[method].bind(target);
        target[method] = (...args: any[]) => {
          const res = orig(...args);
          if (res && res !== target && typeof res.then === "function") {
            return attach(res);
          }
          return res;
        };
      }
    }

    return target;
  };

  return attach(query);
}

// Proxy matching postgres.Sql API without keeping any global TCP pool alive.
const perRequestClient = new Proxy((() => {}) as unknown as SqlClient, {
  apply(_target, _thisArg, argArray) {
    const sql = createRequestClient();
    try {
      const query = (sql as (...args: any[]) => any)(...argArray);
      return wrapQueryWithCleanup(sql, query);
    } catch (err) {
      void sql.end({ timeout: 0 }).catch(() => {});
      throw err;
    }
  },
  get(_target, prop) {
    if (prop === "unsafe") {
      return (...args: any[]) => {
        const sql = createRequestClient();
        try {
          const query = (sql.unsafe as (...a: any[]) => any)(...args);
          return wrapQueryWithCleanup(sql, query);
        } catch (err) {
          void sql.end({ timeout: 0 }).catch(() => {});
          throw err;
        }
      };
    }

    if (prop === "begin") {
      return (...args: any[]) => {
        const sql = createRequestClient();
        return (sql.begin as (...a: any[]) => Promise<any>)(...args).finally(
          async () => {
            try {
              await sql.end({ timeout: 0 });
            } catch {
              // Ignore socket close errors
            }
          }
        );
      };
    }

    if (prop === "end") {
      return async () => {};
    }

    if (prop === "reserve") {
      return async () => {
        const sql = createRequestClient();
        const reserved = await sql.reserve();
        const origRelease = reserved.release.bind(reserved);
        return new Proxy(reserved, {
          get(rTarget, rProp) {
            if (rProp === "release") {
              return async () => {
                try {
                  origRelease();
                } finally {
                  try {
                    await sql.end({ timeout: 0 });
                  } catch {
                    // Ignore socket close errors
                  }
                }
              };
            }
            const val = Reflect.get(rTarget, rProp, rTarget);
            return typeof val === "function" ? val.bind(rTarget) : val;
          },
        });
      };
    }

    const meta = getMetadataClient();
    const value = Reflect.get(meta, prop, meta);
    return typeof value === "function" ? value.bind(meta) : value;
  },
});

export const client: SqlClient = perRequestClient;
export const db = drizzle(client, { schema });
export type AppDatabase = typeof db;

// Run multiple Drizzle queries on a single request-scoped TCP/TLS connection,
// closing it cleanly in finally so nothing ever crosses Workers request boundaries.
export async function withScopedDb<T>(
  fn: (scopedDb: AppDatabase) => Promise<T>
): Promise<T> {
  const sql = createRequestClient();
  const scopedDb = drizzle(sql, { schema });
  try {
    return await fn(scopedDb);
  } finally {
    try {
      await sql.end({ timeout: 0 });
    } catch {
      // Ignore socket close errors
    }
  }
}

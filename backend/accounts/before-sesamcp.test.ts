// An accounts.sqlite from before Sesamcp (ADR 0067; generated data, accounts-before-sesamcp.sql): nobody loses their account, session,
// passkey, account token or connected client.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, expect, test, vi } from "vitest";
import { connections } from "sesamcp/mcp";
import { resetFeedsForTests } from "../feeds";
import { accountsAuth, authRoute, migrateAccounts, signedInSession } from "./auth";
import { BASE } from "./mcp.testkit";
import { tokenAccount } from "./tokens";

const sql = readFileSync(join(import.meta.dirname, "accounts-before-sesamcp.sql"), "utf8");
const account = JSON.parse(/^-- account (.*)$/m.exec(sql)![1]) as Record<
  "number" | "recoveryKey" | "userId" | "cookie" | "clientId" | "refreshToken" | "token",
  string
>;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test("account, session, passkey, account token and connected client survive the move to Sesamcp", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-30T12:00:00Z") });
  vi.stubEnv("NOTEFEED_SECRET", "test-secret-".padEnd(32, "x"));
  vi.stubEnv("NOTEFEED_PASSWORD", "");
  vi.stubEnv("PUBLIC_URL", BASE);
  vi.stubEnv("NOTEFEED_ACCOUNTS", "open");
  resetFeedsForTests();
  const db = new Database(join(process.env.DATA_DIR!, "accounts.sqlite"));
  db.exec(sql);
  db.close();
  await migrateAccounts();
  const auth = accountsAuth()!;

  expect(await signedInSession(new Headers({ cookie: account.cookie }))).toMatchObject({ userId: account.userId });
  // The number and the recovery key still sign in.
  const signed = await auth.api.signInUsername({ body: { username: account.number, password: account.recoveryKey } });
  expect(signed?.user.id).toBe(account.userId);
  expect((await auth.api.listPasskeys({ headers: new Headers({ cookie: account.cookie }) })).map((p) => p.name)).toEqual(["Laptop"]);
  expect(await tokenAccount(account.token)).toEqual({ userId: account.userId, write: false });
  expect((await connections(auth, account.userId)).map((c) => c.client_id)).toEqual([account.clientId]);

  // The connected client refreshes its token as before.
  const res = await authRoute(
    new Request(`${BASE}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: account.refreshToken, client_id: account.clientId, resource: `${BASE}/mcp` }),
    }),
  );
  expect(res.status).toBe(200);
  expect(((await res.json()) as { access_token: string }).access_token).toMatch(/^ey/);
});

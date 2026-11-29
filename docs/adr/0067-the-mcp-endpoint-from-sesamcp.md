---
status: proposed
date: 2026-11-29
decision-makers: Marcel Bruckner
---

# The MCP endpoint comes from Sesamcp

## Context and Problem Statement

Every app of the maintainer carried its own copy of the MCP endpoint and of Better Auth's OAuth server setup. [Sesamcp](https://github.com/Marceltov/sesamcp) holds them once, with tests that its TypeScript and Python versions share.

## Decision Outcome

Accounts stay notefeed's own (ADR 0056, 0057, 0062): numbers, providers, passkeys, the instance password, the authorize page and which routes of Better Auth are open. The OAuth server in Better Auth (`oauthPlugins`), the tools' frame (`defineTool`, `refuse`), the token check on `/mcp` (`authenticate`) and the answer (`mcpAs`) are Sesamcp's. What may reach the tools without a token (an open instance, the instance password) is still `gate()` in `backend/mcp.ts`.

### Consequences

* Good, because accounts, sessions, passkeys, account tokens and connected clients survive: the tables stay as they are, and a connected client refreshes as before (`backend/accounts/before-sesamcp.test.ts`).
* Good, because withdrawing a client's consent ends its tokens at the next call. Access tokens live 10 minutes instead of an hour, and the client refreshes them.
* Neutral, because the client-credentials grant, whose tokens name no account and were refused on `/mcp` anyway, is no longer offered.
* Bad, because `package-lock.json` follows only once Sesamcp 0.2.0 is released; until then CI is red.

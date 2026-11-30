# Minimum age and external-event merge verification

## Minimum-age refusal

LT-CORE-11 passed four focused signed and verified signup checks at `267ededcdd1a5f5b1e94eaa6cf5fb4f7582ed3e4`, which includes [merged #992](https://github.com/eliza-research/thenetwork/pull/992). The signed line used the exact minimum-age refusal. At age 11 it deleted both signup drafts and kept the numeric floor. Signed and verified retries claiming to be older stayed refused. A verified underage birth date removed the draft and kept only its numeric age floor. The line also purged an existing member's profile and messages when the member gave their own underage age. An established adult quoting a third person's underage statement retained their age and profile.

```bash
node node_modules/vitest/vitest.mjs run --project integration --project e2e --maxWorkers=1 \
  packages/network/test/service-apps.test.ts packages/network/test/shared-agent.integration.test.ts \
  tests/e2e/connector-signup.e2e.test.ts \
  --testNamePattern 'under-13 age at Finish signup|signed under-13 answer|text joins: an open app asks|signed quoted youth cue'
```

The test used Node 26.13.0, a disposable PostgreSQL cluster and synthetic people. It used no real carrier messages or model calls. The normal service handles these admission decisions deterministically even when configured for model-backed matching. The recorded tests verify the four paths directly. The generic journey selector still has no dedicated receipt for this case. The unchanged source of the three test files carried into the Luma merge.

## Luma event bridge

Merged commit `1b16c904ae10b1b0b367647c09a8b53a5e363fb6` passed all 90 tests across six integration files. Network and Marketing used the same v1 create payload, including timezone, guest privacy, admission approval and capacity. The local service exercised signed RSVP intake, named staff reservation, current provider status before quorum, competing last-seat attempts, withdrawal and re-registration, delayed delivery, and cancellation. The Luma responses came from an injected local transport. A Luma Plus private-event create and cleanup, Luma-originated staged callbacks and Marketing's live provider trial remain open.

```bash
REQUIRE_PG=1 node node_modules/vitest/vitest.mjs run --project integration --maxWorkers=1 \
  packages/core/test/external-events-dispatch.test.ts apps/marketing/test/issue-854-guards.test.ts \
  packages/network/test/meetup-external-matchmaking.integration.test.ts \
  apps/observatory/test/staff-steps.integration.test.ts packages/platform/test/db.test.ts \
  deploy/backend/backend.test.ts
node scripts/quint-check.ts external_event_bridge --jobs 1
node scripts/spec-snapshots.ts --check
```

The external event bridge model passed its safety check and all five reachability targets. All 284 generated artifacts matched. These commands used a disposable PostgreSQL cluster on an unused loopback port. The case inputs and service adapters are hand-written. Generated rules and snapshot hashes were checked on the merge commit.

## Linked venues and sourcing

The same 15 selected checks passed on `267ededc` and `1b16c904a` with disposable PostgreSQL and no live provider requests. The signed concierge refused a closed linked venue and chose the open first-party alternative. A replay made no further provider requests, and an accessibility change invalidated the old result. Live discovery, provider-only venue display and matched booking still need evidence.

The sourcing checks exercised durable competing owner claims, retention and tombstones, expiry and purge retries, the refusal of an unqualified invite and protection of terminal tickets. Local capacity arithmetic passed. Persisted serving chat-outcome transitions, positive controlled reuse and a positive quality-gated invite need further work. The sourcing test data was synthetic. These checks describe fixed fixtures and do not estimate population rates.

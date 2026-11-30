# Booked venue swaps respect catalog quarantine

The signed Friends booking flow saved a ranked fallback for a later venue
objection. It could reuse that fallback after the catalog quarantined it.
The swap now checks each stored candidate against the current venue authority
before it ranks the replacements. The check uses the same catalog and local
records as the day-of backup path. An explicit unusable catalog entry
disqualifies the candidate. An unlisted venue can still use its active
fallback record.

## Signed regression

The fixture used two synthetic members, a fixed clock, seed 1, signed
loopback HTTP, and disposable PostgreSQL. It used a scripted review verdict
and a simulated delivery adapter. It made zero model or venue-provider
requests.

| Revision | Result after the same second objection |
| --- | --- |
| `129b47b5` with the new test fixture | The first objection booked Garden Cafe. PostgreSQL then marked the next candidate, Next Cafe, `suspect_closed`. The second objection offered Next Cafe. |
| `7b73dab8` | The second objection chose Spare Cafe. Both stored venue IDs moved to Spare Cafe. The meeting time stayed fixed. The peer received one neutral update with the new place and time. The objection stayed private. |

All 51 cases passed across the six venue, dispatch, and coordination test
files below, with zero skips. A fresh snapshot check matched all 284 generated
TypeScript and VibeLang artifacts.

## Recheck

```sh
node node_modules/vitest/vitest.mjs run --configLoader runner --no-cache --project integration --maxWorkers=1 \
  packages/network/test/venue-swap-notice-claim.integration.test.ts \
  packages/network/test/venue-swap-deferred.test.ts \
  packages/network/test/meetup-pivot-notice-claim.integration.test.ts \
  packages/network/test/meetup-disruption-pivot-claim.integration.test.ts \
  packages/network/test/pass3-journeys-coordination.test.ts \
  packages/core/test/meetup-hardening.test.ts
node scripts/spec-snapshots.ts --check
```

The [venue lifecycle model](../../spec/models/venue_lifecycle.md) sends the
member to the pause step when the third rejection uses the last pivot slot.
This patch applies that existing limit. LT-CORE-06 still needs a decision
about the manifest's three replacement examples and a separate live serving
receipt for the optional Top-5 rerank.

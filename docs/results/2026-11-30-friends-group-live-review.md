# Friends group-plan live review

LT-CORE-17 remains open. The signed group-plan fixture at develop commit `d62e51e4e1b93afc7e428bad4675e199938b5df1` passed its three offline cases on disposable PostgreSQL. A one-slot plan accepted a bare reply. Reducing a group plan to two people required fresh review and consent. An open table offered four eligible adults three seats and kept the overflow anonymous.

A separate live replay used the same signed fixture and replaced the forced hold and staff approval with the service's `modelReviewJudge(judgeLLM(...))` path. It used the shipped adult v7 rubric, Surplus Intelligence `gpt-6-luna`, zero retries, no fallback and one allowed HTTP attempt per packet. The run allowed up to four attempts with a USD 0.01 stop. It stopped after one attempt.

The only live packet was a synthetic one-slot day hike with two verified 30-year-old Friends members. Before calling the judge, the fixture found one adult review packet and no stored probe or reveal. Surplus returned HTTP 200 at a cost of USD 0.000115. The service recorded `flag/unsafe_text` with one claim. The test stopped at the first failed approval assertion. The discarded database and run log provide no measured post-hold message count or judge explanation. The normal worker requires approval before outreach. No staff override was used. The pivot and open-table cases did not reach the live judge.

```bash
node node_modules/vitest/vitest.mjs run --project integration --maxWorkers=1 --bail=1 \
  packages/network/test/booked-group-replacement.integration.test.ts \
  --testNamePattern 'single offered slot|group to pair opt-in|open table seat cap'
```

For the live replay, replace the default review fixture in the three named cases with the normal model reviewer. Check the review packet and absence of sends before calling `reviewJudgeTick`. Require a persisted `approve/none` before delivering and running the same signed reply assertions. Keep the recording carrier and a temporary local database. This replay used hand-written fixture wiring and the existing generated decisions. One model judgment provides no estimate of the rejection rate.

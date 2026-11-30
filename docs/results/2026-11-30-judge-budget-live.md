# Judge budget and UTC reset

LT-CORE-03 passed on develop commit `962dad47ce67ede606efc89339caf6309275263b`. The local test used signed Friends turns, the serving review worker, disposable PostgreSQL and the dry-run adapter. All six adults and their profiles were synthetic. The test created three adult Friends climbing requests using fixture seed 1.

| Review request | Clock day (UTC) | Provider HTTP calls | Stored result |
| --- | --- | ---: | --- |
| First | 2026-10-09 | 1 | `approve` |
| Second | 2026-10-09 | 0 | `cannot_run/request_limit_reached` |
| Third | 2026-10-10 | 1 | `approve` |

The staff queue returned the second item with the cap reason. The item had zero claims and zero outbound messages. The daily request counter and cost ledger each stored one request per day. Both provider requests returned HTTP 200 from Surplus Intelligence with `gpt-6-luna`. Reported costs were 108 and 97 micro-USD. The client had a two-request limit, a 10,000 micro-USD stop, a 55-second request timeout, a 60-second deadline, zero retries and fallback disabled. The review worker had a one-request daily cap and a five-dollar daily spend cap. The test stopped and removed the temporary database after readback.

The review and engine suites passed nine focused local cases, including the spend and request caps, deterministic engine selection at the cap, UTC reset, same-item exclusion across two services, and a distinct packet held while a peer's charge waited for ledger storage. Those controls used the local providers supplied by the existing tests.

```bash
node node_modules/vitest/vitest.mjs run --project integration --maxWorkers=1 \
  packages/network/test/review-judge.integration.test.ts packages/network/test/service.test.ts \
  --testNamePattern 'budget|request_limit_reached|daily review|NETWORK_REVIEW_JUDGE_MAX_REQUESTS|two services on one database|engine.*limit'
```

The one-case live replay used the same signed climbing fixture and settlement steps as the [stock rollover test](https://github.com/eliza-research/thenetwork/blob/962dad47ce67ede606efc89339caf6309275263b/packages/network/test/review-judge.integration.test.ts#L180). It replaced the loopback client with `judgeLLM` and recorded the response status, model, provider hostname and cost through the existing ledger hook. It ran under the integration project with `--maxWorkers=1`. Both commands used Node 26.13.0 and an isolated loopback Postgres port. The commands covered one live sequence and deterministic controls, so there is no estimated population rate or confidence interval.

The fixture, evidence capture and budget wiring are hand-written. The serving worker used the checked-in generated decisions for caps and leases.

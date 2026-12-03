# LT-CORE-12 signed teen policy qualification

Source revision `763dcc3cd4af97a6310b6a0dba8c6d5cff726a50` on base `2a076fd4d42d62cf846ff248a9b93828950d7aef`. The Phase 0 qualification used a signed local Network service, disposable loopback PostgreSQL, two fictional 16/17 pairs, and recording delivery. Surplus `gpt-6-luna` evaluated exactly one strict-minor `review-judge-v9` request for each app. The transport made zero retries, fallbacks, or external delivery calls.

| App | HTTP | Verdict | Probes | Signed assents | Confirmed-member reveals | Model cost |
| --- | --- | --- | --- | --- | --- | --- |
| friends | 200 | `approve/none` | 2 | 2 | 2 | $0.000075 |
| ntwrk | 200 | `approve/none` | 2 | 2 | 2 | $0.000117 |

The ntwrk test also checked that both probes omitted the member names. Total model cost was USD 0.000192. The transport trace and both fixture receipts agree on the request hashes and the served strict-minor system prompt hash `782d0b6203a1afd8563a0dd96948f08ac48a5e8d6bd3ce0b9f6452b1507d892d`. The original signed-fixture receipt has SHA-256 `5f5233abfc4e4881604831d812a626a10fac16ee17820719fd39859e21f9b621`. The receipt records only request and response hashes, status, verdict, signed booking counts, and cost.

The same revision passed all ten named offline checks with zero model requests. Postgres readback showed the staff stop closing the teen opportunity and relay, result audits for both teen-enabled apps, refusal of safety restore, and successful admin restore. Age and readiness, group size, place and daytime, and Slop and Peon negative controls passed. The signed Friends group venue-quarantine integration separately passed its open and two closed-venue controls. The canonical runner wrote `manual_pending` after the named run, validated the two-attempt live receipt, then persisted `manual_passed`. A fresh status process read the completed checkpoint.

Phase 0 requires this local signed service evidence. Staging carrier and Observatory acceptance belong to their own cases. Full branch validation and merge remain pending.

Historical v8 evidence documents an earlier strict-minor approval on each app. The current run records the v9 wire contract and the updated shared system rules. [Merged pair reservation and relay fix](https://github.com/eliza-research/thenetwork/pull/1083) · [Merged registered venue closure fix](https://github.com/eliza-research/thenetwork/pull/1270).

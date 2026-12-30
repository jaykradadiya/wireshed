# Benchmarks

How fast WireShed accepts webhooks, and how to measure it again.

## Storing a webhook: 7 statements to 2

For an endpoint that only stores webhooks (no `forward_to`), each one used to take seven database statements: endpoint, IP rules, default event limit, event, two timeline entries and a status update. It now takes two: one read with everything needed to accept or reject the webhook, and one write that saves the event with its first timeline entries. The event is still committed before WireShed replies. Nothing is cached, so pausing an endpoint or blocking an address still applies to the next webhook.

Statements per webhook now, checked by `TestIngestQueryBudget`:

| Case | Statements |
| --- | --- |
| Stored for inspection | 2 |
| Stored, with a rate limit | 3 |
| Forwarded to a connected browser | 3 |
| Forwarding set, no browser connected | 4 |

These counts leave out the background clean-up of old events, which runs after the reply and did not change.

## Speed

Measured for endpoints that only store webhooks. Forwarding speed was not measured. Median of three 5-second runs per version:

| Senders at once | Version | Webhooks per second | p50 | p95 |
| --- | --- | --- | --- | --- |
| 10 | before | 2,046 | 4.18 ms | 9.65 ms |
| 10 | after | 4,387 | 1.65 ms | 5.65 ms |
| 50 | before | 2,147 | 22.81 ms | 32.53 ms |
| 50 | after | 4,757 | 9.63 ms | 17.39 ms |

Every request returned 202, and the number of stored rows matched the number of accepted webhooks in every run.

With one sender the difference is small: about 830 before and 930 after per second (one run each).

### Conditions

- Apple M5 laptop, 16 GB. PostgreSQL 16 in a container with 2 CPUs and 5 GB, default settings.
- Sender, server and database on the same machine, so there is no network delay. Treat these as a before/after comparison, not as production capacity.
- 1 KiB JSON body, one endpoint with no `forward_to`, no IP rules and no rate limit, event limit raised so nothing was pruned.

## Run it yourself

```bash
go run ./cmd/loadtest -url http://localhost:8080/h/<slug> -c 10 -d 10s
```

Only point it at a server you run yourself.

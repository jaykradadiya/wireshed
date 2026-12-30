# WireShed

WireShed catches webhooks at a public URL, shows you exactly what arrived, and forwards them to the API running on your own machine.

**[Try it live](https://wireshed.jayradadiya.workers.dev)** (no account needed) · [Chrome extension](https://chromewebstore.google.com/detail/wireshed-interceptor/ihhganipdaackglgkaginoefenfllome) · [Architecture](docs/architecture.md)

![WireShed dashboard: three received webhooks on the left, and the JSON body of the selected one on the right](docs/images/dashboard.webp)

## What it does

- **Stores first, then replies.** Every webhook is written to PostgreSQL before the sender gets its `202`, so an event isn't lost because your laptop was asleep.
- **Forwards to localhost from your browser.** The open dashboard tab receives each event over a WebSocket and calls your local API with the original body. There is no command-line tool to install.
- **Retries, then sets aside.** Network errors, `429`s and `5xx` responses are retried once by default, and each endpoint can set its own number of attempts and backoff. Events that still fail go to a dead-letter list, where you can requeue or discard them.
- **Replays any stored event.** Fix your handler and send the same webhook again, without asking the provider to resend it.
- **Gives each endpoint its own rules.** Rate limit, body size, allowed IPs, retry settings, retention and custom response.

It runs as one Go server and one PostgreSQL database, with no Redis or message broker. The [decision records](docs/adr/) explain why.

## Chrome extension

Browsers can block a web page from calling `localhost`. The [WireShed Interceptor](https://chromewebstore.google.com/detail/wireshed-interceptor/ihhganipdaackglgkaginoefenfllome) extension makes those calls for the dashboard, so you don't have to change CORS settings on your local API. It works with the live site and with a dashboard running on `localhost`.

## Quickstart

You need Docker, Go 1.26 and Node.js 22.

```bash
git clone https://github.com/jaykradadiya/wireshed.git
cd wireshed
cp .env.example .env
docker compose up -d postgres
make run-server
```

In another terminal:

```bash
cd web && npm install && npm run dev
```

1. Open the dashboard at `http://localhost:5173`.
2. Create an endpoint (name required; `forward_to` optional for inspect-only).
3. Turn on local forwarding. Install the extension above, or allow the dashboard in your local API's CORS settings.
4. Send a webhook: `curl -X POST http://localhost:8080/h/<slug> -H 'content-type: application/json' -d '{"hello":1}'`

Before you put it on a public server, replace the sample `JWT_SECRET` with your own (`openssl rand -hex 32`). It signs login tokens. `docker-compose.yml` sets its own copy, so change it there too.

## Docs

See [docs/README.md](docs/README.md) for architecture, protocols, and deploy.

Dashboard (core + advanced org / DLQ / admin): [docs/dashboard.md](docs/dashboard.md).

Production self-host: [docs/deploy.md](docs/deploy.md).

## Stack

- Go server (`cmd/server`) + PostgreSQL 16
- React 19 dashboard (`web/`)
- Browser WebSocket bridge (CLI tunnel is Phase 2)

## License

[MIT](LICENSE)

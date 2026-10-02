# Dashboard guide

Core loop: create an endpoint → enable local forwarding → inspect events → Replay if needed.

When signed in, the top-bar shows an **Organization** menu (for org settings / multi-org). Workspace is assigned on the server (personal Default) and is not shown in the UI.

## Core

### Identity

| Mode | How | What you get |
| --- | --- | --- |
| Anonymous | Automatic `X-Device-ID` in the browser | Create public endpoints on this device |
| Signed in | Account button → Login / Sign Up | Private endpoints; personal Default workspace; claim device endpoints |

After signup/login, if this device still has anonymous endpoints, a **claim** nudge offers to attach them to your account (and Default workspace).

### Webhook URL

With an endpoint selected, the top bar shows a copyable public URL.

Bridge status (connected / disconnected / forwarding) sits near the same chrome. CORS / Private Network Access tips appear when forwarding is enabled and the bridge is not healthy.

### Endpoint edit panel

**Edit** opens: name, forward URL, bridge secret, visibility. Pause, limits, retries, and IP rules live under **Advanced** (closed by default).

New endpoints created while signed in are stamped with the personal Default workspace on the server. Single-event **Replay to localhost** is on the event inspector.

## Organization (signed in)

Top-bar **Organization** dropdown only. Workspace stays internal (auto Default on create/claim) — not shown unless you add more later.

Organization settings open from **Organization settings…** in that menu.

### Accept an invitation

Invites are bound to an email. Creating one yields a one-time link (`/#/invite/<token>`, 7-day expiry).

1. Copy the invite link from Organization settings → Invitations and send it to the invitee.
2. Invitee opens the link, then signs in / registers with that email.
3. WireShed accepts the invite automatically after auth.

API (same token as in the link):

```bash
curl -X POST "$API/v1/invitations/accept" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"token":"<invite_token>"}'
```

### Organization settings (advanced)

| Tab | Actions |
| --- | --- |
| Members | Change other members’ roles (`admin` / `developer` / `viewer`); cannot change your own or the owner’s (use Transfer) |
| Invitations | Create email-bound invite link; copy and send |
| Audit Log | Org-scoped activity |
| Danger Zone | Disable / restore org; transfer ownership |

### Dead letters (advanced)

Collapsed by default under endpoint controls. Expand to list `DEAD_LETTERED` events → Requeue / Discard / bulk Replay. For most solo use, single-event Replay is enough.

Status meanings: [system-design.md](./system-design.md#queue--retry).

### Super Admin console

Visible when `user.role === 'super_admin'`. Scripts may use `X-Admin-Key` / `ADMIN_API_KEY` against `/v1/admin/*`.

| Tab | Purpose |
| --- | --- |
| Metrics | DB size, counts, heap, WS |
| Users | List + impersonate |
| Retention | `retention_hours` / `max_db_size_mb` |
| Endpoints | All platform endpoints |
| Orgs | List / disable / restore |
| Audit | Org-scoped audit |

## Related docs

- REST routes: [protocols.md](./protocols.md)
- Tables: [data-model.md](./data-model.md)
- Packages: [architecture.md](./architecture.md)
- Flows + capacity: [system-design.md](./system-design.md)

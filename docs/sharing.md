# Private library and shared designs

Run the personal server from the repository root with Python 3.10 or newer.

```sh
python3 server/app.py
```

Open **http://127.0.0.1:8787**. The editor stores working projects in the browser. Open the **Private library** through the account button when you want a copy on disk, a history of revisions, or a shareable snapshot. Create a local account with a name, email and password. The email is a local sign-in identifier.

## Save and restore

1. Open a project and select **Save to private library**. Later saves create numbered revisions. Save a separate copy to branch a design.
2. Select **Open** to retrieve the latest version. **History** opens an older version in the editor. Save again to record the restored design as a new revision.
3. Two devices can open the same project. If one saves first, the second receives a conflict and can reopen the latest version or save a separate copy.
4. Delete a private copy to remove its stored history. Existing published snapshots have their own **Revoke** action.

## Publish a snapshot

**Create design link** shares the current room and modules. The link freezes that revision. **Copy link** copies its address. Proposals use the same publication mechanism in the costing workspace. Anyone with a valid link can view its snapshot. **Revoke** disables future requests for it. A localhost link opens only on the computer running the server.

For a remotely reachable personal instance, put the server behind an HTTPS reverse proxy and set the canonical origin. Have the proxy forward the public Host header.

```sh
python3 server/app.py --host 127.0.0.1 --port 8787 --public-origin https://studio.example.com
```

Create your account locally before switching to the public origin. Additional remote registrations require a server-owner invitation code set in `CUBBIE3D_INVITE`. A remotely reachable AI endpoint requires an authenticated local account. Multidevice clients must use the same server and database. Use each device’s browser export to migrate projects held only on that device.

## Storage and backups

SQLite stores password hashes, session digests, projects, revision history, and snapshot payloads. The default database is `~/.local/share/cubbie3d/projects.sqlite3`. Override it with `--db` or `CUBBIE3D_DB`. To make a consistent backup, stop the server before copying the database or use the SQLite backup API. The editing workspace and stock data kept in the browser have a separate browser storage lifecycle. The web interface has no password recovery by email.

## HTTP API

JSON write requests use `Content-Type: application/json`. Sessions use HttpOnly cookies. Errors return an HTTP status and an `error` string. Payload limit is 8 MiB.

| Method and path | Payload or result |
| --- | --- |
| POST /api/auth/register | Name, email and password. Include invite for remote signup. Returns user and sets session cookie. |
| POST /api/auth/login, POST /api/auth/logout | Sign in with email and password or clear the current session. |
| GET /api/me | Current user or null and whether remote invites are required. |
| GET /api/projects, POST /api/projects | List owned project metadata or create the first revision with `{"project":{...}}`. |
| GET, PUT, DELETE /api/projects/:id | Retrieve, append a revision with `{"version":N,"project":{...}}`, or remove a private project and its history. Stale writes return 409. |
| GET /api/projects/:id/history | List revisions from newest to oldest. |
| GET /api/projects/:id/history/:version | Read a historical project. |
| GET, POST /api/shares | List owned links or publish `{"kind":"design","project":{...}}`. Use kind `proposal` for customer-facing offers. |
| GET, DELETE /api/shares/:token | View an immutable snapshot or revoke an owned link. |
| GET /api/assistant, POST /api/assistant/plan | Read provider status or request a proposed edit plan. |

The account and revision tests exercise real HTTP requests against temporary SQLite databases.

```sh
python3 tests/server_test.py
```

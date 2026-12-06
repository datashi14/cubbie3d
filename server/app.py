"""Personal Cubbie3D server. Static editor, opt-in project history, and snapshot links."""
from __future__ import annotations

import argparse
import hashlib
import hmac
import importlib
import ipaddress
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

if __package__:
    from .object_scan import ScanError, ScanStore
    from .scan_colmap import ColmapAdapter
else:
    from object_scan import ScanError, ScanStore
    from scan_colmap import ColmapAdapter

ROOT = Path(__file__).resolve().parents[1]
MAX_BODY = 8 * 1024 * 1024
SESSION_AGE = 14 * 24 * 3600
SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  salt BLOB NOT NULL, password_hash BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  name TEXT NOT NULL, version INTEGER NOT NULL, modified INTEGER NOT NULL, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS history (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, version INTEGER NOT NULL,
  created INTEGER NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY(project_id,version)
);
CREATE TABLE IF NOT EXISTS shares (
  token TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS projects_owner ON projects(owner,modified);
CREATE INDEX IF NOT EXISTS shares_owner ON shares(owner,created);
CREATE TABLE IF NOT EXISTS login_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, since INTEGER NOT NULL);
"""


class ApiError(Exception):
    def __init__(self, status, text):
        self.status = status
        super().__init__(text)


def check(condition, status, message):
    if not condition:
        raise ApiError(status, message)


def required_text(obj, key, limit):
    val = obj.get(key)
    check(isinstance(val, str) and 0 < len(val.strip()) <= limit, 400, f"Enter a valid {key} (up to {limit} characters).")
    return val.strip()


def project_document(body):
    project = body.get("project")
    check(isinstance(project, dict), 400, "A project object is required.")
    required_text(project, "name", 180)
    for field in ("modules", "parts"):
        if field in project:
            check(isinstance(project[field], list), 400, f"{field} must be a list.")
    return project


def finite_json(value):
    try:
        return json.dumps(value, separators=(",", ":"), allow_nan=False)
    except (ValueError, RecursionError):
        raise ApiError(400, "Use finite numbers and a valid JSON document.")


def public_user(row):
    return {key: row[key] for key in ("id", "name", "email")}


def secret_hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def hash_password(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=64*1024*1024, dklen=32)


def connect(database):
    connection = sqlite3.connect(database, timeout=8)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    return connection


def init_db(database):
    with closing_db(database) as db:
        db.executescript(SCHEMA)


@contextmanager
def closing_db(database):
    db = connect(database)
    try:
        with db:
            yield db
    finally:
        db.close()


def share_info(row):
    return {"token": row["token"], "kind": row["kind"], "name": row["name"],
            "createdAt": row["created"], "url": "/?share=" + row["token"]}


def is_loopback(address):
    try:
        return ipaddress.ip_address(address).is_loopback
    except ValueError:
        return address == "localhost"


class Handler(BaseHTTPRequestHandler):
    server_version = "Cubbie3D"
    sys_version = ""

    def do_GET(self):
        self.dispatch()

    def do_HEAD(self):
        self.dispatch()

    def do_POST(self):
        self.dispatch()

    def do_PUT(self):
        self.dispatch()

    def do_DELETE(self):
        self.dispatch()

    def log_message(self, fmt, *args):
        # Keep private snapshot tokens and query parameters out of access logs.
        pass

    def respond(self, status, data, content_type, headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def json(self, status, result):
        self.respond(status, finite_json(result).encode(), "application/json; charset=utf-8", self.response_headers)

    @property
    def secure(self):
        return bool(self.server.public_origin and self.server.public_origin.startswith("https://"))

    @property
    def local_access(self):
        return self.server.personal and (not self.server.public_origin or is_loopback(urlsplit(self.server.public_origin).hostname or ""))

    def validate_host(self):
        host = self.headers.get("Host", "")
        check(host and not re.search(r"[\s/@?#,\\]", host), 400, "Invalid Host header.")
        try:
            parsed = urlsplit("http://" + host)
            _ = parsed.port
        except ValueError:
            raise ApiError(400, "Invalid Host header.")
        origin = self.server.public_origin
        if origin:
            check(parsed.netloc.lower() == urlsplit(origin).netloc.lower(), 403, "Use the configured public origin.")
        elif self.server.personal:
            check(is_loopback(parsed.hostname or ""), 403, "Use the local server address.")
        # Browsers send Origin (or Sec-Fetch-Site) on foreign writes. Validate
        # the full scheme and host. JSON-only writes also preclude HTML forms.
        if self.command not in ("GET", "HEAD"):
            expected = origin or "http://" + host
            check(self.headers.get("Origin", expected) == expected, 403, "Cross-origin operation denied.")
            check(self.headers.get("Sec-Fetch-Site") != "cross-site", 403, "Cross-site operation denied.")
            check(self.headers.get_content_type() == "application/json", 415, "Send a JSON request.")

    def dispatch(self):
        self.response_headers = {}
        try:
            self.validate_host()
            path = urlsplit(self.path).path
            if not path.startswith("/api/"):
                check(self.command in ("GET", "HEAD"), 405, "Method unavailable.")
                return self.static(path)
            body = self.body() if self.command in ("PUT", "POST") else {}
            with closing_db(self.server.database) as db:
                if path == "/api/object-scans" or path.startswith("/api/object-scans/"):
                    return self.object_scan(db, path, body)
                result, status = self.api(db, self.command if self.command != "HEAD" else "GET", path.rstrip("/"), body)
            self.json(status, result)
        except (ApiError, ScanError) as error:
            self.json(error.status, {"error": str(error)})
        except sqlite3.OperationalError:
            self.json(503, {"error": "The local database is temporarily unavailable."})
        except Exception:
            self.json(500, {"error": "The server could not complete this operation."})

    def object_scan(self, db, path, body):
        user = self.user(db, required=not self.local_access)
        owner = user["id"] if user else "local"
        method = "GET" if self.command == "HEAD" else self.command
        status, result = self.server.scan_store.dispatch(owner, method, path.rstrip("/"), body)
        if isinstance(result, bytes):
            return self.respond(status, result, "model/stl", {
                "Content-Disposition": 'attachment; filename="objectscan-mm.stl"',
            })
        self.json(status, result)

    def body(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ApiError(400, "Invalid body length.")
        check(0 <= length <= MAX_BODY, 413, "Request exceeds 8 MiB.")
        try:
            payload = json.loads(self.rfile.read(length) or b"{}")
            finite_json(payload)
        except (UnicodeError, ValueError, RecursionError):
            raise ApiError(400, "Invalid JSON document.")
        check(isinstance(payload, dict), 400, "A JSON object is required.")
        return payload

    def static(self, path):
        root = self.server.static_dir
        file = (root / unquote(path).lstrip("/")).resolve()
        if file.is_dir():
            file = (file / "index.html").resolve()
        check(file.is_relative_to(root) and file.is_file(), 404, "File unavailable.")
        mime = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        self.respond(200, file.read_bytes(), mime)

    def session_token(self):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except ValueError:
            return ""
        item = cookie.get("cubbie3d_session")
        return item.value if item else ""

    def user(self, db, required=True):
        row = db.execute("""
            SELECT p.id,p.name,p.email FROM people p JOIN sessions s ON p.id=s.owner
            WHERE s.digest=? AND s.expires>?""", (secret_hash(self.session_token()), int(time.time()))).fetchone()
        if required:
            check(row is not None, 401, "Sign in to your local Cubbie3D server first.")
        return public_user(row) if row else None

    def cookie(self, token, seconds):
        self.response_headers["Set-Cookie"] = (f"cubbie3d_session={token}; Path=/; HttpOnly; SameSite=Strict; "
                                              f"Max-Age={seconds}" + ("; Secure" if self.secure else ""))

    def auth(self, db, path, body):
        now = int(time.time())
        if path == "/api/auth/logout":
            db.execute("DELETE FROM sessions WHERE digest=?", (secret_hash(self.session_token()),))
            self.cookie("", 0)
            return {"ok": True}, 200
        login = path == "/api/auth/login"
        if not login and not self.local_access:
            invitation = os.getenv("CUBBIE3D_INVITE", "")
            check(bool(invitation), 403, "Create the account on localhost or ask the server owner to enable invitations.")
            supplied = body.get("invite", "")
            check(isinstance(supplied, str) and hmac.compare_digest(invitation.encode(), supplied.encode()), 403, "A valid server invitation code is required.")
        email = required_text(body, "email", 254).casefold()
        check(re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email), 400, "Enter a valid email address.")
        password = body.get("password")
        check(isinstance(password, str) and 0 < len(password) <= 256, 400, "Enter a valid password.")
        addr = self.client_address[0]
        bucket = secret_hash(f"{'login' if login else 'register'}:{addr}")
        # Commit failures as well as successes so failed authentication counts.
        db.execute("DELETE FROM login_limits WHERE since < ?", (now - 900,))
        db.execute("""INSERT INTO login_limits VALUES(?,1,?)
                      ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1""", (bucket, now))
        tries = db.execute("SELECT attempts FROM login_limits WHERE bucket=?", (bucket,)).fetchone()[0]
        db.commit()
        check(tries <= (40 if login else 10), 429, "Too many attempts. Try again in 15 minutes.")
        if login:
            person = db.execute("SELECT * FROM people WHERE email=?", (email,)).fetchone()
            hashed = hash_password(password, person["salt"] if person else bytes(16))
            check(person and hmac.compare_digest(person["password_hash"], hashed), 401, "Email or password is incorrect.")
        else:
            check(len(password) >= 12, 400, "Use a password at least 12 characters long.")
            name = required_text(body, "name", 100)
            ident, salt = secrets.token_hex(12), secrets.token_bytes(16)
            try:
                db.execute("INSERT INTO people VALUES(?,?,?,?,?)",
                           (ident, name, email, salt, hash_password(password, salt)))
            except sqlite3.IntegrityError:
                raise ApiError(409, "An account already uses this email address.")
            person = db.execute("SELECT * FROM people WHERE id=?", (ident,)).fetchone()
        token = secrets.token_urlsafe(32)
        db.execute("DELETE FROM sessions WHERE expires <= ? OR digest=?", (now, secret_hash(self.session_token())))
        db.execute("INSERT INTO sessions VALUES(?,?,?)", (secret_hash(token), person["id"], now+SESSION_AGE))
        self.cookie(token, SESSION_AGE)
        return {"user": public_user(person)}, 200 if login else 201

    def api(self, db, method, path, body):
        if path == "/api/me" and method == "GET":
            return {"user": self.user(db, False), "inviteRequired": not self.local_access}, 200
        if path in ("/api/auth/register", "/api/auth/login", "/api/auth/logout") and method == "POST":
            return self.auth(db, path, body)
        if path in ("/api/assistant", "/api/assistant/plan"):
            if not self.local_access:
                self.user(db)
            module = importlib.import_module(f"{__package__}.assistant" if __package__ else "assistant")
            if path == "/api/assistant" and method == "GET":
                return module.status(), 200
            if path == "/api/assistant/plan" and method == "POST":
                try:
                    return module.plan(body), 200
                except ValueError as error:
                    raise ApiError(400, str(error))
            raise ApiError(405, "Method unavailable.")
        match = re.fullmatch(r"/api/shares/([\w-]{32,64})", path)
        if match and method == "GET":
            row = db.execute("SELECT * FROM shares WHERE token=?", (match[1],)).fetchone()
            check(row, 404, "This link is unavailable or has been revoked.")
            return {**share_info(row), "project": json.loads(row["data"])}, 200
        if not (path.startswith("/api/projects") or path.startswith("/api/shares")):
            raise ApiError(404, "Endpoint unavailable.")
        owner = self.user(db)["id"]
        now = int(time.time() * 1000)
        if path == "/api/projects":
            if method == "GET":
                rows = db.execute("SELECT id,name,version,modified FROM projects WHERE owner=? ORDER BY modified DESC", (owner,))
                return {"projects": [dict(r) for r in rows]}, 200
            if method == "POST":
                project = project_document(body)
                ident = secrets.token_hex(12)
                data = finite_json(project)
                db.execute("INSERT INTO projects VALUES(?,?,?,?,?,?)", (ident, owner, project["name"], 1, now, data))
                db.execute("INSERT INTO history VALUES(?,?,?,?,?)", (ident, 1, now, project["name"], data))
                return {"id": ident, "version": 1}, 201
        project_path = re.fullmatch(r"/api/projects/([a-f0-9]{24})(?:/history(?:/([0-9]+))?)?", path)
        if project_path:
            ident, revision = project_path.groups()
            row = db.execute("SELECT * FROM projects WHERE id=? AND owner=?", (ident, owner)).fetchone()
            check(row, 404, "Project unavailable.")
            if "/history" in path and method == "GET":
                if revision:
                    check(len(revision) < 16, 404, "Revision unavailable.")
                    past = db.execute("SELECT * FROM history WHERE project_id=? AND version=?", (ident, int(revision))).fetchone()
                    check(past, 404, "Revision unavailable.")
                    return {"id": ident, "version": past["version"], "project": json.loads(past["data"])}, 200
                rows = db.execute("SELECT version,created,name FROM history WHERE project_id=? ORDER BY version DESC", (ident,))
                return {"history": [dict(r) for r in rows]}, 200
            if "/history" not in path:
                if method == "GET":
                    return {"id": ident, "version": row["version"], "project": json.loads(row["data"])}, 200
                if method == "PUT":
                    project = project_document(body)
                    version = body.get("version")
                    check(type(version) is int and 0 < version <= 2**53, 400, "Provide the current project version.")
                    data = finite_json(project)
                    updated = db.execute("""UPDATE projects SET name=?,version=version+1,modified=?,data=?
                                             WHERE id=? AND owner=? AND version=?""",
                                         (project["name"], now, data, ident, owner, version))
                    check(updated.rowcount, 409, "A newer revision exists. Open it or save a separate copy.")
                    db.execute("INSERT INTO history VALUES(?,?,?,?,?)", (ident, version+1, now, project["name"], data))
                    return {"id": ident, "version": version+1}, 200
                if method == "DELETE":
                    db.execute("DELETE FROM projects WHERE id=? AND owner=?", (ident, owner))
                    return {"ok": True}, 200
        if path == "/api/shares":
            if method == "GET":
                rows = db.execute("SELECT token,kind,name,created FROM shares WHERE owner=? ORDER BY created DESC", (owner,))
                return {"shares": [share_info(r) for r in rows]}, 200
            if method == "POST":
                source = project_document(body)
                kind = body.get("kind", "design")
                check(kind in ("design", "proposal"), 400, "Unknown snapshot type.")
                fields = ("name", "modules", "room", "proposal") if kind == "proposal" else ("name", "modules", "room")
                project = {key: source[key] for key in fields if key in source}
                if kind == "proposal":
                    check(isinstance(project.get("proposal"), dict), 400, "A customer proposal is required.")
                    check(project["proposal"].get("currency") == "USD", 400,
                          "Convert this proposal to US dollars (USD) before sharing it.")
                token = secrets.token_urlsafe(32)
                db.execute("INSERT INTO shares VALUES(?,?,?,?,?,?)", (token, owner, kind, project["name"], now, finite_json(project)))
                return share_info({"token": token, "kind": kind, "name": project["name"], "created": now}), 201
        if match and method == "DELETE":
            removed = db.execute("DELETE FROM shares WHERE token=? AND owner=?", (match[1], owner))
            check(removed.rowcount, 404, "Link unavailable.")
            return {"ok": True}, 200
        raise ApiError(405, "Method unavailable.")


def create_server(host, port, database, static_dir=None, public_origin=None):
    if public_origin:
        parsed = urlsplit(public_origin)
        if parsed.scheme not in ("http", "https") or not parsed.netloc or parsed.path not in ("", "/") or parsed.query or parsed.fragment or parsed.username:
            raise ValueError("Public origin must be an http or https origin without a path.")
        public_origin = public_origin.rstrip("/")
    db_path = Path(database).expanduser().resolve()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    # Database holds private project history and customer snapshots.
    fd = os.open(db_path, os.O_CREAT | os.O_WRONLY, 0o600)
    os.close(fd)
    init_db(db_path)
    server = ThreadingHTTPServer((host, port), Handler)
    server.database = db_path
    server.personal = is_loopback(host)
    server.static_dir = Path(static_dir or ROOT / "public").resolve()
    server.public_origin = public_origin
    server.scan_store = ScanStore(db_path.with_name(db_path.name + ".object-scans"),
                                  ColmapAdapter(os.getenv("CUBBIE3D_COLMAP"), os.getenv("CUBBIE3D_SCAN_MODE", "sparse")))
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", default=8787, type=int)
    parser.add_argument("--db", default=os.getenv("CUBBIE3D_DB", str(Path.home()/".local/share/cubbie3d/projects.sqlite3")))
    parser.add_argument("--public-origin", default=os.getenv("CUBBIE3D_ORIGIN"), help="Canonical origin when running behind an HTTPS proxy")
    args = parser.parse_args()
    server = create_server(args.host, args.port, args.db, public_origin=args.public_origin)
    print(f"Cubbie3D running at {server.public_origin or f'http://{args.host}:{server.server_port}'}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

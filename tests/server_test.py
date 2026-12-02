"""Exercise the actual HTTP handler without opening a listening socket."""
import concurrent.futures
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import app


class MemorySocket:
    def __init__(self, raw):
        self.raw = raw
        self.written = bytearray()

    def makefile(self, *_):
        return io.BytesIO(self.raw)

    def sendall(self, data):
        self.written.extend(data)


class TestPrivateServer(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.root = Path(self.folder.name)
        self.public = self.root / "public"
        self.public.mkdir()
        (self.public / "index.html").write_text("editor")
        self.db = self.root / "private.sqlite"
        app.init_db(self.db)
        self.server = SimpleNamespace(database=self.db, static_dir=self.public, public_origin=None, personal=True)

    def request(self, path, method="GET", body=None, cookie="", headers=None):
        data = json.dumps(body).encode() if body is not None else b""
        hdr = {"Host":"localhost:8787", "Content-Length":str(len(data)), "Content-Type":"application/json", "Cookie":cookie}
        hdr.update(headers or {})
        lines = [f"{method} {path} HTTP/1.0"] + [f"{k}: {v}" for k, v in hdr.items()] + ["", ""]
        sock = MemorySocket("\r\n".join(lines).encode() + data)
        app.Handler(sock, ("127.0.0.1", 4321), self.server)
        head, body = sock.written.decode().split("\r\n\r\n", 1)
        rows = head.split("\r\n")
        headers = {k: v.strip() for k, v in (s.split(":", 1) for s in rows[1:])}
        return int(rows[0].split()[1]), json.loads(body) if "application/json" in headers["Content-Type"] else body, headers

    def account(self, name):
        status, person, headers = self.request("/api/auth/register", "POST",
            {"name":name, "email":f"{name}@work.example", "password":"correct horse battery"})
        self.assertEqual(status, 201, person)
        return headers["Set-Cookie"].split(";")[0]

    def test_library_history_conflict_read_and_revoke(self):
        alice, bob = self.account("alice"), self.account("bob")
        project = {"id":"demo", "name":"Desk", "modules":[{"type":"base"}], "stock":[{"price":12}]}
        _, created, _ = self.request("/api/projects","POST",{"project":project},alice)
        url = "/api/projects/"+created["id"]
        self.assertEqual(self.request(url,cookie=bob)[0],404)
        self.assertEqual(self.request(url,cookie="")[0],401)
        new = {**project,"name":"New desk"}
        def save(_):
            return self.request(url, "PUT", {"version":1, "project":new}, alice)[0]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(save,range(2))),[200,409])
        self.assertEqual(self.request(url+"/history",cookie=alice)[1]["history"][0]["version"],2)
        self.assertEqual(self.request(url+"/history/1",cookie=alice)[1]["project"],project)
        self.assertEqual(self.request(url+"/history/1",cookie=bob)[0],404)
        status, snapshot, _=self.request("/api/shares","POST",{"project":project},alice)
        self.assertEqual(status,201)
        link="/api/shares/"+snapshot["token"]
        public=self.request(link)[1]["project"]
        self.assertEqual(public,{"name":"Desk","modules":[{"type":"base"}]})
        self.assertEqual(self.request(link, "DELETE", cookie=bob)[0],404)
        self.assertEqual(self.request(url, "DELETE", cookie=alice)[0],200)
        self.assertEqual(self.request(link)[0],200)
        self.assertEqual(self.request(link, "DELETE", cookie=alice)[0],200)
        self.assertEqual(self.request(link)[0],404)
        self.assertEqual(self.request(url+"/history",cookie=alice)[0],404)

    def test_auth_checks_static_and_logout(self):
        cookie=self.account("owner")
        self.assertIn("owner",self.request("/api/me",cookie=cookie)[1]["user"]["email"])
        self.assertEqual(self.request("/api/auth/logout","POST",{},cookie,{"Origin":"https://other.example"})[0],403)
        self.assertEqual(self.request("/api/auth/logout","POST",{},cookie,{"Content-Type":"text/plain"})[0],415)
        self.assertEqual(self.request("/api/auth/logout","POST",{},cookie,{"Sec-Fetch-Site":"cross-site"})[0],403)
        self.assertEqual(self.request("/api/auth/logout","POST",{},cookie)[0],200)
        self.assertIsNone(self.request("/api/me",cookie=cookie)[1]["user"])
        self.assertEqual(self.request("/api/auth/login","POST",{"email":"owner@work.example","password":"bad"})[0],401)
        self.assertEqual(self.request("/api/auth/login","POST",{"email":"owner@work.example","password":"correct horse battery"})[0],200)
        self.assertEqual(self.request("/")[1],"editor")
        self.assertEqual(self.request("/",headers={"Host":"untrusted.example"})[0],403)
        self.assertEqual(self.request("/%2e%2e/private.sqlite")[0],404)

    def test_remote_ai_requires_session_and_origin(self):
        fake=SimpleNamespace(status=lambda:{"enabled":False},plan=lambda body:{"accepted":body["text"]})
        self.server.public_origin="https://atelier.example"
        self.server.personal=False
        host={"Host":"atelier.example"}
        self.assertEqual(self.request("/api/assistant/plan","POST",{"text":"cabinet"},headers=host)[0],401)
        signup={"name":"maker","email":"maker@work.example","password":"correct horse battery"}
        self.assertEqual(self.request("/api/auth/register","POST",signup,headers=host)[0],403)
        with patch.dict(os.environ,{"CUBBIE3D_INVITE":"workshop-invite"}):
            self.assertEqual(self.request("/api/auth/register","POST",signup,headers=host)[0],403)
            status,_,headers=self.request("/api/auth/register","POST",{**signup,"invite":"workshop-invite"},headers=host)
        self.assertEqual(status,201)
        self.assertIn("Secure",headers["Set-Cookie"])
        cookie=headers["Set-Cookie"].split(";")[0]
        with patch.dict(sys.modules,{"assistant":fake}):
            self.assertEqual(self.request("/api/assistant/plan","POST",{"text":"cabinet"},cookie,host)[1],{"accepted":"cabinet"})
            self.assertEqual(self.request("/api/assistant",cookie=cookie,headers=host)[1],{"enabled":False})
            self.server.personal=True
            self.assertEqual(self.request("/api/assistant",headers=host)[0],401)
            self.server.public_origin=None
            self.assertEqual(self.request("/api/assistant")[0],200)

    def test_roundtrip_and_input_limits(self):
        cookie=self.account("maker")
        self.assertEqual(self.request("/api/projects","POST",{"project":{"name":"   "}},cookie)[0],400)
        self.assertEqual(self.request("/api/projects","POST",{"project":{"name":"X","parts":42}},cookie)[0],400)
        self.assertEqual(self.request("/api/projects","POST",{},cookie,{"Content-Length":str(9*1024**2)})[0],413)
        proposal={"name":"Storage","proposal":{"currency":"USD","client":"Ada","options":[{"name":"Plywood","total":42}]}}
        for currency in ("EUR", None):
            previous={**proposal, "proposal":{**proposal["proposal"], "currency":currency}}
            self.assertEqual(self.request("/api/shares","POST",{"kind":"proposal","project":previous},cookie)[0],400)
        status,snap,_=self.request("/api/shares","POST",{"kind":"proposal","project":proposal},cookie)
        self.assertEqual(status,201)
        self.assertEqual(self.request("/api/shares/"+snap["token"])[1]["project"],proposal)
        self.assertEqual(self.request("/api/shares",cookie=cookie)[1]["shares"][0]["url"],snap["url"])


if __name__ == "__main__":
    unittest.main()

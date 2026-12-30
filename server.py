import gzip
import json
import mimetypes
import os
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import workbook


cache = Path("/data/movies.json")
posters = json.loads(Path("posters.json").read_text())
assets = {"/" + p.relative_to("web").as_posix(): p for p in Path("web").rglob("*") if p.is_file()}
assets["/"] = assets["/index.html"]


def encode(data):
    for movie in data["movies"]:
        movie["poster"] = posters.get(f"{movie['title']}|{movie['year']}")
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    return raw, gzip.compress(raw)


payload = encode(json.loads((cache if cache.exists() else Path("snapshot.json")).read_text()))


def refresh():
    global payload
    while True:
        try:
            data = workbook.download()
            data["synced"] = datetime.now(timezone.utc).isoformat()
            temp = cache.with_suffix(".tmp")
            temp.write_text(json.dumps(data))
            temp.replace(cache)
            payload = encode(data)
            print(f"Updated {len(data['movies'])} movies")
        except Exception as exc:
            # OneDrive redirects can contain access tokens. Log only the error type.
            print(f"Keeping last good rankings: {type(exc).__name__}")
        time.sleep(3600)


class Handler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/movies":
            self.send_response(308)
            self.send_header("Location", "/movies/")
            self.end_headers()
            return
        path = path.removeprefix("/movies")
        compressed = False
        ttl = "no-cache"
        if path == "/data.json":
            compressed = "gzip" in self.headers.get("Accept-Encoding", "")
            body, mime = payload[int(compressed)], "application/json"
        elif path == "/health":
            body, mime = b"ok\n", "text/plain"
        elif path in assets:
            asset = assets[path]
            mime = mimetypes.guess_type(asset)[0] or "application/octet-stream"
            body = asset.read_bytes()
            if asset.suffix in {".webp", ".woff2", ".svg"}:
                ttl = "public, max-age=604800"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", ttl)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'")
        if path == "/data.json":
            self.send_header("Vary", "Accept-Encoding")
        if compressed:
            self.send_header("Content-Encoding", "gzip")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    if os.getenv("WORKBOOK_URL"):
        threading.Thread(target=refresh, daemon=True).start()
    ThreadingHTTPServer(("0.0.0.0", 8095), Handler).serve_forever()

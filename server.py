import gzip
import json
import mimetypes
import os
import re
import threading
import time
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from difflib import SequenceMatcher
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import workbook


cache = Path("/data/movies.json")
posters = json.loads(Path("posters.json").read_text())
assets = {"/" + p.relative_to("web").as_posix(): p for p in Path("web").rglob("*") if p.is_file()}
assets["/"] = assets["/index.html"]


def simplify(title):
    title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower().replace("&", "and")
    words = re.sub(r"\(.*?\)|[^a-z0-9 ]", "", title).split()
    return " ".join(words[1:] if words[:1] in (["the"], ["a"], ["an"]) else words)


by_year = defaultdict(list)
for key, number in posters.items():
    title, year = key.rsplit("|", 1)
    by_year[int(year)].append((simplify(title), number))


def closest(title, candidates, shortened=True):
    # Tolerates punctuation, small typos and (when `shortened`) a title cut short ("Birds of
    # Prey" for the full subtitle). Only the start counts, so "Home" never matches "Daddy's
    # Home". Candidates are (simplified title, value).
    name, best = simplify(title), (0.0, None)
    for other, value in candidates:
        short, long = sorted((name, other), key=len)
        score = 1.0 if short == long or (shortened and len(short) >= 4 and long.startswith(short + " ")) \
            else SequenceMatcher(None, name, other).ratio()
        best = max(best, (score, value), key=lambda pair: pair[0])
    return best[1] if best[0] >= 0.88 else None


def match(title, year, index):
    # A close title from the same year, else the full title one year either side (release vs.
    # premiere year). Shortened titles only count within the same year, so a sheet's
    # "Scooby-Doo" (2002) never claims "Scooby-Doo! and the Monster of Mexico" (2003).
    found = closest(title, index.get(year, []))
    if found is None:
        found = closest(title, index.get(year - 1, []) + index.get(year + 1, []), shortened=False)
    return found


def poster_for(movie):
    # Exact sheet title first; otherwise a close title, so pre-fetched posters appear when a
    # film is added.
    exact = posters.get(f"{movie['title']}|{movie['year']}")
    return exact if exact is not None else match(movie["title"], movie["year"], by_year)


# Films I'm likely to watch next. Each drops out as soon as the sheet has it, so the site
# never shows a film as both seen and unseen.
unseen = json.loads(Path("unseen.json").read_text(encoding="utf-8")) if Path("unseen.json").exists() else []


def still_unseen(data):
    watched = defaultdict(list)
    for movie in data["movies"]:
        watched[movie["year"]].append((simplify(movie["title"]), True))
    return [{**film, "poster": poster_for(film)} for film in unseen if not match(film["title"], film["year"], watched)]


def encode(data):
    for movie in data["movies"]:
        movie["poster"] = poster_for(movie)
    data = {**data, "unseen": still_unseen(data)}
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

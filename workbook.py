"""Read the public movie fields from Justin's Excel table (no Office runtime)."""
import http.cookiejar
import io
import json
import math
import os
from pathlib import Path
import urllib.request
from xml.etree import ElementTree as ET
from zipfile import ZipFile


def rows(book, sheet, strings):
    document = ET.fromstring(book.read("xl/worksheets/" + sheet))
    for row in document.findall(".//{*}sheetData/{*}row"):
        values = {}
        for cell in row.findall("{*}c"):
            value = cell.findtext("{*}v")
            if cell.get("t") == "inlineStr":
                value = "".join(cell.itertext())
            if value and cell.get("t") == "s":
                value = strings[int(value)]
            if value:
                values[cell.get("r").rstrip("0123456789")] = value.strip()
        yield values


def parse(data):
    with ZipFile(io.BytesIO(data)) as book:
        if sum(i.file_size for i in book.infolist()) > 32_000_000:
            raise ValueError("Workbook too large")
        strings = ["".join(t.text or "" for t in s.findall(".//{*}t"))
                   for s in ET.fromstring(book.read("xl/sharedStrings.xml"))]
        sheets = ET.fromstring(book.read("xl/workbook.xml")).find("{*}sheets")
        targets = {r.get("Id"): r.get("Target").split("/")[-1] for r in
                   ET.fromstring(book.read("xl/_rels/workbook.xml.rels"))}
        names = {s.get("name"): targets[next(v for k, v in s.items() if k.endswith("}id"))]
                 for s in sheets}
        settings = rows(book, names["Lists"], strings)
        next(settings)
        minimum = float(next(settings)["B"])
        if not 0 < minimum <= 10:
            raise ValueError("Invalid five-star minimum")
        table = rows(book, names["Movie Rankings"], strings)
        columns = {v: k for k, v in next(table).items()}
        movies = []
        for row in table:
            rating = row.get(columns["Rating"])
            if not rating:
                continue
            # Studio is optional; the other text columns are required.
            movie = {key.lower(): row.get(columns[key], "") if key in columns or key != "Studio" else ""
                     for key in ("Title", "Director", "Lead", "Studio", "Genre")}
            # Collection holds comma-separated names; a film can belong to several.
            # A piece that is only a company suffix ("Monsters, Inc.") rejoins the name before it.
            names = []
            for piece in (p.strip() for p in row.get(columns["Collection"], "").split(",")):
                if names and piece.rstrip(".").lower() in {"inc", "jr", "ltd", "co"}:
                    names[-1] += ", " + piece
                elif piece:
                    names.append(piece)
            movie["collections"] = list(dict.fromkeys(names))
            score = float(rating)
            year = int(row[columns["Year"]])
            if not movie["title"] or not 0 <= score <= 10 or not 1880 <= year <= 2100:
                raise ValueError("Invalid movie row")
            movie.update(year=year, rating=score,
                         stars=5 if score >= minimum else max(.5, math.floor(score) / 2),
                         animated=row.get(columns["Animated"]) == "Animated",
                         # Optional column: "Y" or "Yes" marks a favorite; "N", "No" or blank does not.
                         favorite="Favorite" in columns and
                                  row.get(columns["Favorite"], "").strip().lower() in {"y", "yes", "true"})
            movies.append(movie)
        if not movies:
            raise ValueError("Empty rankings")
        return {"minimum": minimum, "movies": movies}


def download():
    jar = http.cookiejar.CookieJar()
    client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    with client.open(os.environ["WORKBOOK_URL"], timeout=25) as response:
        return parse(response.read(8_000_000))


if __name__ == "__main__":
    import sys
    result = parse(Path(sys.argv[1]).read_bytes()) if len(sys.argv) > 1 else download()
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))

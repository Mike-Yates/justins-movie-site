# Justin’s Movies

Public URL: https://pc.chicken-alhena.ts.net:8443/movies/

Tailscale Funnel routes `/movies` directly to `http://127.0.0.1:8095/movies`.
The target includes `/movies` to preserve the prefix and the redirect from
`/movies` to `/movies/`. The public directory links to the site, but the
dashboard runs independently in its own Docker Compose project.

## Deployment

Set `WORKBOOK_URL` in a private `.env` to the OneDrive Excel download URL
(the share link with `?download=1`). Then run:

```sh
docker compose up -d --build --wait
docker compose logs --tail 10 movies
curl -fsS http://127.0.0.1:8095/movies/health
```

The existing route persists across updates. On a fresh deployment, check
`tailscale serve status` first. If 8443 is the public listener and `/movies`
is free, add only this route:

```sh
sudo tailscale funnel --bg --https=8443 --set-path=/movies http://127.0.0.1:8095/movies
curl -fsS https://pc.chicken-alhena.ts.net:8443/movies/health
```

To retire this route, use `sudo tailscale funnel --https=8443 --set-path=/movies off`.
Keep the `rankings` volume when replacing or stopping the container.

## Data and artwork

`workbook.py` reads the Movie Rankings sheet by header and the five-star
cutoff from Lists!B2. The service refreshes on startup and hourly. A valid
update atomically replaces the last successful import in the `rankings`
volume. The browser reads the public movie fields on page load. The source
URL, raw workbook and sync cache are outside the web directory.

`snapshot.json` is the initial offline dataset. To refresh it manually, run
`python3 workbook.py /path/to/workbook.xlsx > snapshot.new` and replace
`snapshot.json` only if the command succeeded. Rebuild the image afterward.

The Collections page uses the workbook's Collection column. A movie can be in
several, separated by commas, so collection names cannot contain commas.
Collections with a single film stay hidden until a second film joins them.

`unseen.json` lists films not watched yet (title, year, director, lead, genre,
collections, animated). They never count toward ratings, ranks or stats. They
appear in Rankings with **Show unseen** on (off by default), in search, and in
their collections, including the "Unfinished collections" row: 3+ films with
1–2 seen. When a film with a matching title and year (±1) appears in the sheet,
the server drops it from the unseen list on the next refresh, so it becomes a
normal movie automatically. To add more, append entries using the sheet's
genre and collection names, plus a poster in `posters.json`.

Poster mappings use `Title|Year` keys in `posters.json` with numeric asset IDs
under `web/posters/<id>.webp`. An exact title match wins; otherwise a film
matches a poster from the same year whose title is close (ignoring punctuation,
case, a leading "The", small typos, or a shortened title). About 460 likely
future watches already have posters, so they show up as soon as they're added
to the sheet. Other new films appear with a title placeholder until artwork is
added. Reordering rows does not change posters.
Film artwork comes from TMDB and Cinemeta/MetaHub. The typeface is DM Sans;
icon and font licenses are in `web/`.

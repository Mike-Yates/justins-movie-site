# Justin’s Movies

Public URL: https://pc.chicken-alhena.ts.net:8443/movies/

The public directory container in `../tailscale` routes `/movies/` to `movies:8095`
over the `movie-public` Docker network. It uses the existing Tailscale Funnel
root on port 8443. For local access use `http://127.0.0.1:8095/movies/`.

## Deployment

On a new host, create the shared network with `docker network create movie-public`.
Set `WORKBOOK_URL` in a private `.env` to the OneDrive Excel download URL
(the share link with `?download=1`). Then run:

```sh
docker compose up -d --build --wait
docker compose logs --tail 10 movies
curl -fsS http://127.0.0.1:8095/movies/health
```

For a fresh install also build and start the landing project as described in
`../tailscale/README.md`. The public health check is `/movies/health`.

## Data and artwork

`workbook.py` reads the Movie Rankings sheet by header and the five-star
cutoff from Lists!B2. The service refreshes on startup and hourly. A valid
update atomically replaces the last successful import in the `rankings`
volume. The browser reads the public movie fields on page load. The source
URL, raw workbook and sync cache are outside the web directory.

`snapshot.json` is the initial offline dataset. To refresh it manually, run
`python3 workbook.py /path/to/workbook.xlsx > snapshot.new` and replace
`snapshot.json` only if the command succeeded. Rebuild the image afterward.

Poster mappings use `Title|Year` keys in `posters.json` with numeric asset IDs
under `web/posters/<id>.webp`. New films appear automatically with a title
placeholder until artwork is added. Reordering rows does not change posters.
Film artwork comes from TMDB and Cinemeta/MetaHub. The typefaces are DM Sans
and Newsreader; icon and font licenses are in `web/`.

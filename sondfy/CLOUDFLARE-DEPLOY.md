# Sondfy — Cloudflare deployment

This version adds a Cloudflare Workers API adapter. The React/Vite frontend is served as Workers static assets; account data is stored in D1; uploaded profile images, posts and audio files are stored in R2.

## 1. Create Cloudflare resources

In Cloudflare Dashboard:

1. Workers & Pages → D1 SQL Database → Create database → name it `sondfy-db`.
2. Open the database and copy its Database ID.
3. Workers & Pages → R2 Object Storage → Create bucket → name it `sondfy-files`.
4. Open `wrangler.toml` in this repository and replace `REPLACE_WITH_D1_DATABASE_ID` with the Database ID. Keep the bucket name exactly `sondfy-files`.
5. Commit and push this change to GitHub.

## 2. Initialize D1

From the project root, with Wrangler authenticated to the correct Cloudflare account, run:

```bash
npx wrangler d1 migrations apply sondfy-db --remote
```

This creates the initial application-state row. Do not run this against a database containing data you need to keep unless you have a backup.

## 3. Add Worker secrets

Workers & Pages → `sondfy-pre` → Settings → Variables and Secrets. Add these as **Secret** values (not plain text):

- `JWT_SECRET` — generate a new random value of at least 32 bytes. Never reuse the example value.
- `AUDIUS_API_KEY` — optional Audius key.
- `SOUNDCLOUD_CLIENT_ID` — optional SoundCloud client ID.
- `SOUNDCLOUD_CLIENT_SECRET` — keep private; this adapter currently uses the client ID for track search, not the secret.
- `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` — optional Spotify credentials.

Never put private keys in `client/.env`, `VITE_*` variables, source files, or GitHub commits. If a real `.env` was ever committed or shared, rotate those credentials.

## 4. Connect GitHub deployment

For the GitHub-connected Worker build settings use:

- Root directory: `/` (repository root)
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Path: `/`

The `wrangler.toml` file configures the Worker, static assets, D1 binding and R2 binding. Deploy only after the D1 ID is filled in and the D1 migration and Worker secrets are configured.

## 5. Verify

After deployment, open:

`https://YOUR-WORKER-DOMAIN/api/health`

Expected response contains `ok: true` and `service: "sondfy"`. Then test the homepage, registration/login, favorites, playlists, profile uploads and social page.

## Notes / current limits

- This is a first Cloudflare migration of the existing application. The D1 adapter stores the app's collections as one JSON state row to preserve the existing data model with minimal frontend changes. This is suitable for initial testing/small use, not high traffic or concurrent heavy writes; a later migration should normalize the collections into separate D1 tables.
- Existing `data/db.json` and `uploads/` contents are deliberately not included in the deployment archive. The new D1 database starts empty and uploaded files go to R2.
- Spotify search returns metadata/previews only where provided; it does not make Spotify tracks playable in Sondfy. Audius is the primary playable stream source. SoundCloud availability depends on the credentials and API permissions granted to the app.
- The original Express server files remain for local development. Cloudflare uses `worker/index.js`, not `server/index.js`.

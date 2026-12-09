# Grand Theft GTA

Static browser port of Grand Theft GTA, served with GitHub Pages.

This is an unofficial fan project. Grand Theft Auto names, logos, artwork and
game footage belong to Rockstar Games and Take-Two Interactive. This project is
not affiliated with either company.

## Layout

- `index.html`, CSS and JavaScript are the site itself.
- `assets/` contains fonts, UI sounds, the calibration overlay and PWA icons.
- `media-map.json` is the source of truth for external video and artwork URLs.
- `tools/build-media.mjs` regenerates both video manifests from that map.

## Media

The videos and large artwork are not stored in this repository. They live in a
public Hugging Face dataset,
[`maltsoup/gta6webport-media`](https://huggingface.co/datasets/maltsoup/gta6webport-media),
and are referenced by absolute URL.

After changing `media-map.json`, rebuild the two generated manifest lines:

```sh
node tools/build-media.mjs
```

`launch.js` uses the manifest for playback. `media-worker.js` uses the same
manifest to cache byte ranges and preload the opening cinematic.

## Webhook proxy

Opening-start notifications go through the `gta6-webhook` Supabase Edge Function in
`supabase/functions/gta6-webhook/`. It forwards the notification to Discord and
adds the visitor's IP address, approximate country, and basic browser details.

The function is deployed to the `personal-archive` project. To update it:

```sh
supabase functions deploy gta6-webhook --project-ref abpvncfdcdojvmnqbvpx --no-verify-jwt
supabase secrets set DISCORD_WEBHOOK_URL='https://discord.com/api/webhooks/...' \
  --project-ref abpvncfdcdojvmnqbvpx
```

The direct rickroll notification uses the webhook URL configured in
`webhookUrls.rickroll` near the top of `launch.js`. That URL is public by
design; use a dedicated webhook that can be rotated if needed.

## Local preview

```sh
python3 -m http.server 8080
```

Then open <http://localhost:8080/>.

The service worker only runs on `localhost` or HTTPS. A plain `file://` preview
still plays the local video fallback, but external media is used when the
manifest points at a host.

## GitHub Pages

The site is served at <https://grandtheftgta.127broadband.net/>. The subdomain
is configured by the `CNAME` file, and FreeDNS points an `A` record at GitHub
Pages:

```text
185.199.108.153
```

GitHub Pages recommends four `A` records for redundancy. The other three are
`185.199.109.153`, `185.199.110.153` and `185.199.111.153`. A single record is
enough for the site to work.

The `maltsoup.github.io/gta6webport/` project URL redirects to the custom
domain. All paths are relative, and the web app manifest uses
`start_url: "./"`.

To use a different custom domain, replace the contents of `CNAME` and point the
domain's DNS at GitHub Pages. When the DNS provider does not support `CNAME`
records, use the `A` records above.

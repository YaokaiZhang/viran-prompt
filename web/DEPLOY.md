# Deploy to Modal

The site runs on [Modal](https://modal.com) from `web/modal_app.py`. Modal builds the image (`npm ci` and `next build`) in the cloud, so you need no Node.js on your machine to deploy.

## Once: install and log in

```bash
pip install modal
modal setup          # opens a browser to log in
```

## Deploy (permanent URL)

From the repo root:

```bash
modal deploy web/modal_app.py
```

Modal prints the URL, for example `https://<workspace>--drawdown-web-web.modal.run`. The URL stays the same across deploys. From `web/` you can also run `npm run deploy:modal`.

## Temporary dev URL

```bash
modal serve web/modal_app.py
```

You get a `-dev` URL that works only while the command runs, and it redeploys when files change. Press Ctrl+C to stop it.

## Redeploy after changes

Run `modal deploy web/modal_app.py` again. Only the changed layers are rebuilt. A code-only change skips `npm ci` and reruns `next build`, which takes about 1 to 2 minutes.

## Stop

```bash
modal app stop drawdown-web
```

This takes the URL offline. Run `modal deploy` to bring it back.

## Cost

`min_containers=0` means the app scales to zero, so it costs nothing while idle. A container starts when a request comes in. It stays warm for 15 minutes after the last request, and Modal bills it for that time only. The first visit after an idle period has a cold start of a few seconds.

Before a live demo, set `min_containers=1` in `modal_app.py` and redeploy so the site has no cold start. That keeps one container running and billed all the time, so set it back to `0` afterwards.

## What is uploaded

The upload contains only the app source and `src/data/*.json`. The `ignore` list in `modal_app.py` leaves out `node_modules`, `.next`, `pipeline/`, all `*.parquet` files, `.env*` and `.git`.

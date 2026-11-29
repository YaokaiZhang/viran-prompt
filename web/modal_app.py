"""Deploy the DRAWDOWN website (Next.js) to Modal.

    pip install modal && modal setup     # once
    modal deploy web/modal_app.py        # from the repo root -> prints a public URL
    modal serve web/modal_app.py         # temporary dev URL, live while the command runs

See web/DEPLOY.md for details.
"""

from pathlib import Path

import modal

WEB_DIR = Path(__file__).parent
APP_DIR = "/app"
PORT = 8000

# Never upload these. Patterns are dockerignore-style, relative to web/.
# pipeline/ holds the data scripts and their caches (and possibly licensed parquet data);
# the site only needs the exported JSON under src/data/.
IGNORE = [
    "**/node_modules",
    "**/.next",
    "pipeline",
    "**/*.parquet",
    "**/.env*",
    "**/.git",
    "**/__pycache__",
    "**/*.pyc",
    "**/*.tsbuildinfo",
    "**/.vercel",
    "**/.DS_Store",
    "modal_app.py",
    "DEPLOY.md",
]

image = (
    modal.Image.from_registry("node:22-slim", add_python="3.12")
    .env({"NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production"})
    # Copy the manifests first so `npm ci` is cached across code-only changes.
    .add_local_file(WEB_DIR / "package.json", f"{APP_DIR}/package.json", copy=True)
    .add_local_file(WEB_DIR / "package-lock.json", f"{APP_DIR}/package-lock.json", copy=True)
    # --include=dev: the build needs typescript, tailwind and postcss.
    .run_commands(f"cd {APP_DIR} && npm ci --include=dev --no-audit --no-fund")
    .add_local_dir(WEB_DIR, APP_DIR, copy=True, ignore=IGNORE)
    .run_commands(f"cd {APP_DIR} && npx next build")
)

app = modal.App("drawdown-web", image=image)


@app.function(
    # Scale to zero: costs nothing while idle, but the first visit after a pause
    # waits for a cold start (a few seconds). For a live demo, set min_containers=1
    # to keep one container warm (billed while it runs), then set it back to 0.
    min_containers=0,
    scaledown_window=15 * 60,  # keep a warm container for 15 min after the last request
    cpu=1.0,
    memory=1024,
    timeout=600,
)
@modal.concurrent(max_inputs=100)
@modal.web_server(PORT, startup_timeout=120)
def web():
    import subprocess

    subprocess.Popen(
        f"npx next start -p {PORT} -H 0.0.0.0",
        shell=True,
        cwd=APP_DIR,
    )

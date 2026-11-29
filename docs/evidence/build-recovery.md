# Local build-cache recovery

During the personal-cache correction on 2026-11-29, Docker BuildKit failed before application startup with `parent snapshot ... does not exist: not found`. No evaluation was accepted from that failed startup.

Recovery used `docker compose build --no-cache app`, followed by `docker compose up -d --wait`. This rebuilt only the challenge app image; it did not prune shared Docker caches, images or other projects' containers. The environment then reported every challenge service healthy, and the complete suite was restarted. Normal startup is verified again during the published fork's fresh-clone walkthrough.

#!/usr/bin/env bash
# Redeploy the live site (an EC2 instance running the same docker-compose.yml behind Caddy for HTTPS).
#   bash scripts/deploy_aws.sh                 (uses the defaults below)
#   HOST=1.2.3.4 KEY=~/.ssh/other.pem bash scripts/deploy_aws.sh
# The server was set up once with: Docker, Caddy (reverse proxy to 127.0.0.1:3000 with an automatic HTTPS
# certificate for the domain), 4 GB swap, and a clone of this repository in /opt/pehchaan.
set -euo pipefail
HOST=${HOST:-35.154.239.187}
KEY=${KEY:-$HOME/.ssh/pehchaan-deploy.pem}
URL=${URL:-https://pehchaan.prashantthakur.dev}
ssh -i "$KEY" -o ConnectTimeout=15 "ubuntu@$HOST" \
  'cd /opt/pehchaan && sudo git pull -q && V=$(sudo git rev-parse --short HEAD) && sudo APP_VERSION=$V docker compose up -d --build && sudo docker image prune -f >/dev/null'
for _ in $(seq 1 90); do
  curl -s -m 8 "$URL/api/health" | grep -q '"ready":true' && break
  sleep 4
done
curl -s "$URL/api/health"; echo

#!/usr/bin/env bash
set -euo pipefail

# Run on an Ubuntu 24.04 ARM64 EC2 instance from the repository checkout.
if [[ ${EUID} -ne 0 ]]; then
  echo 'Run this script with sudo.' >&2
  exit 1
fi
if [[ $(dpkg --print-architecture) != arm64 ]]; then
  echo 'This deployment is intended for an ARM64 EC2 instance such as t4g.small.' >&2
  exit 1
fi

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
SITE_HOST=${SITE_HOST:-}
if [[ -z "$SITE_HOST" && -f "$ROOT/.env.ec2" ]]; then
  SITE_HOST=$(sed -n 's/^SITE_HOST=//p' "$ROOT/.env.ec2" | head -1)
fi
if [[ ! "$SITE_HOST" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ || "$SITE_HOST" != *.* ]]; then
  echo 'Set SITE_HOST to a DNS name pointing at this instance (without https://).' >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends docker.io docker-compose-v2 git openssl ca-certificates curl
systemctl enable --now docker

# A small swap file gives the one-time frontend/Python image build room on 2 GiB RAM.
if ! swapon --show --noheadings | grep -q .; then
  if [[ ! -f /swapfile ]]; then
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
fi

ACCESS_FILE=/root/jalrakshak-access.txt
if [[ ! -s "$ACCESS_FILE" ]]; then
  umask 077
  openssl rand -hex 16 > "$ACCESS_FILE"
fi
PASSWORD=$(cat "$ACCESS_FILE")
HASH=$(docker run --rm caddy:2.10.2 caddy hash-password --plaintext "$PASSWORD")
printf '%s {\n  encode zstd gzip\n  basic_auth {\n    judge %s\n  }\n  reverse_proxy app:3000\n}\n' "$SITE_HOST" "$HASH" > "$ROOT/deploy/Caddyfile.runtime"
chmod 644 "$ROOT/deploy/Caddyfile.runtime"
docker run --rm -v "$ROOT/deploy/Caddyfile.runtime:/etc/caddy/Caddyfile:ro" caddy:2.10.2 caddy validate --config /etc/caddy/Caddyfile
printf 'SITE_HOST=%s\n' "$SITE_HOST" > "$ROOT/.env.ec2"

cd "$ROOT"
docker compose --env-file .env.ec2 -f deploy/compose.yaml up -d --build
docker compose --env-file .env.ec2 -f deploy/compose.yaml ps
echo "JalRakshak deployment started at https://$SITE_HOST"
echo "Basic Auth user: judge; password is in $ACCESS_FILE (root only)."

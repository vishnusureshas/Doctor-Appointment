#!/usr/bin/env sh
set -eu

: "${DOMAIN:?set DOMAIN to the public hostname, e.g. app.example.com}"
: "${EMAIL:?set EMAIL for Let's Encrypt expiry notices}"

cd "$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
mkdir -p nginx/certbot nginx/letsencrypt nginx/certs

# Bootstrap note: Nginx needs cert files to start, so generate self-signed
# certs first (scripts/generate-dev-certs.sh), start the stack, then run this
# script and reload Nginx. The HTTP-01 challenge uses the mounted webroot.
docker run --rm \
  -v "$PWD/nginx/letsencrypt:/etc/letsencrypt" \
  -v "$PWD/nginx/certbot:/var/www/certbot" \
  certbot/certbot certonly --webroot -w /var/www/certbot \
  -d "$DOMAIN" --email "$EMAIL" --agree-tos --no-eff-email --non-interactive

cp -L "nginx/letsencrypt/live/$DOMAIN/fullchain.pem" nginx/certs/fullchain.pem
cp -L "nginx/letsencrypt/live/$DOMAIN/privkey.pem" nginx/certs/privkey.pem

docker compose -f docker-compose.prod.yml exec -T nginx nginx -s reload

echo "Issued certificates for $DOMAIN and reloaded Nginx."

#!/usr/bin/env sh
set -eu

: "${DOMAIN:?set DOMAIN to the public hostname, e.g. app.example.com}"

cd "$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"

docker run --rm \
  -v "$PWD/nginx/letsencrypt:/etc/letsencrypt" \
  -v "$PWD/nginx/certbot:/var/www/certbot" \
  certbot/certbot renew --webroot -w /var/www/certbot --quiet

cp -L "nginx/letsencrypt/live/$DOMAIN/fullchain.pem" nginx/certs/fullchain.pem
cp -L "nginx/letsencrypt/live/$DOMAIN/privkey.pem" nginx/certs/privkey.pem

docker compose -f docker-compose.prod.yml exec -T nginx nginx -s reload

echo "Renewed certificates for $DOMAIN and reloaded Nginx."

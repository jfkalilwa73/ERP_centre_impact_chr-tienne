#!/bin/sh
set -e
cd /var/www/html

composer install --no-interaction --prefer-dist

if [ ! -f .env ]; then
    cp .env.example .env
fi
if ! grep -q '^APP_KEY=base64:' .env; then
    php artisan key:generate --force --no-interaction
fi

mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chmod -R ug+rwx storage bootstrap/cache || true

exec /usr/bin/supervisord -c /etc/supervisord.conf

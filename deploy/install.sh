#!/usr/bin/env bash
# «Бункер» ойынын Ubuntu/Debian VPS-ке орнату немесе жаңарту.
# Қолданылуы: sudo bash install.sh domen.kz
set -euo pipefail

DOMAIN="${1:-}"
APP=/opt/bunker
NODE=/opt/bunker-node
PORT=3100
SRC="$(cd "$(dirname "$0")/.." && pwd)"
SITE=/etc/nginx/conf.d/bunker.conf

die() { echo "ҚАТЕ: $*" >&2; exit 1; }
step() { echo; echo "== $*"; }

[ "$(id -u)" = 0 ] || die "root құқығы керек: sudo bash install.sh domen.kz"
[[ "$DOMAIN" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$ ]] || die "доменді кіші латын әріппен жазыңыз, мысалы: sudo bash install.sh bunker.kz"
command -v apt-get >/dev/null || die "бұл скрипт тек Ubuntu/Debian үшін"
[ -f "$SRC/server.js" ] || die "server.js табылмады, архивті толық ашыңыз"
[ "$SRC" != "$APP" ] || die "архивті $APP емес, басқа папкаға ашыңыз"

# Серверде басқа веб-сервер (Plesk, ispmanager, Apache) тұрса, оған тиіспейміз
if command -v ss >/dev/null; then
  BUSY="$(ss -ltnpH 'sport = :80' | grep -v nginx || true)"
  [ -z "$BUSY" ] || die "80-портты басқа бағдарлама алып тұр, ештеңе өзгертілген жоқ: $BUSY"
fi

step "Керекті бағдарламалар"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq nginx certbot python3-certbot-nginx curl ca-certificates xz-utils

step "Node.js"
if ! "$NODE/bin/node" -v >/dev/null 2>&1; then
  case "$(uname -m)" in x86_64) A=x64 ;; aarch64) A=arm64 ;; *) die "белгісіз процессор: $(uname -m)" ;; esac
  TMP="$(mktemp -d)"
  URL=https://nodejs.org/dist/latest-v22.x
  curl -fsSL "$URL/SHASUMS256.txt" -o "$TMP/sums"
  FILE="$(awk '{print $2}' "$TMP/sums" | grep -E "^node-v[0-9.]+-linux-$A\.tar\.xz$")"
  curl -fsSL "$URL/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" sums | sha256sum -c -)
  mkdir -p "$NODE" && tar -xJf "$TMP/$FILE" -C "$NODE" --strip-components=1
  rm -rf "$TMP"
fi
"$NODE/bin/node" -v

step "Ойын файлдары"
id bunker >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin bunker
rm -rf "$APP.new" && mkdir -p "$APP.new"
cp -r "$SRC"/{server.js,game.js,content.js,package.json,public,pana,party,node_modules} "$APP.new/"
chown -R root:root "$APP.new" && chmod -R a+rX "$APP.new"
rm -rf "$APP.old"; [ ! -d "$APP" ] || mv "$APP" "$APP.old"
mv "$APP.new" "$APP"

cat > /etc/systemd/system/bunker.service <<U
[Unit]
Description=Bunker game
After=network.target

[Service]
User=bunker
WorkingDirectory=$APP
Environment=NODE_ENV=production HOST=127.0.0.1 PORT=$PORT DATA_DIR=/var/lib/bunker
StateDirectory=bunker
ExecStart=$NODE/bin/node server.js
Restart=always
RestartSec=2
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
U
systemctl daemon-reload
systemctl enable bunker
systemctl restart bunker
for _ in $(seq 20); do curl -fs "http://127.0.0.1:$PORT/healthz" >/dev/null && break; sleep 0.5; done
curl -fs "http://127.0.0.1:$PORT/healthz" >/dev/null || die "ойын іске қосылмады, себебі: journalctl -u bunker -n 50"

step "nginx"
if [ -f "$SITE" ] && grep -q "server_name $DOMAIN;" "$SITE"; then
  echo "Баптау бұрыннан бар"
else
  cat > "$SITE" <<N
limit_req_zone \$binary_remote_addr zone=bunker_join:1m rate=30r/m;
server {
    listen 80;
    server_name $DOMAIN;
    client_max_body_size 16k;

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_buffering off;
        proxy_read_timeout 1h;
    }
    # «Пана» ойынының WebSocket қосылымы
    location /pana/socket.io/ {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_read_timeout 1h;
    }
    # Бір Wi-Fi-дан 16 адам қатар кіре алады, бірақ бөлмені жаппай ашуға болмайды
    location ~ ^/api/(create|join)\$ {
        limit_req zone=bunker_join burst=40 nodelay;
        proxy_pass http://127.0.0.1:$PORT;
        proxy_set_header Host \$host;
    }
}
N
fi
# IPv6 өшірулі серверде nginx-тің әдепкі сайты іске қосылмайды
[ -e /proc/net/if_inet6 ] || sed -i '/listen \[::\]/d' /etc/nginx/sites-available/default 2>/dev/null || true
nginx -t
systemctl enable nginx
systemctl reload-or-restart nginx
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 'Nginx Full'; fi

step "HTTPS"
if [ -d "/etc/letsencrypt/live/$DOMAIN" ] && grep -q ssl_certificate "$SITE"; then
  echo "Сертификат бар"
else
  MYIP="$(curl -4fs --max-time 10 https://api.ipify.org || true)"
  DNSIP="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)"
  if [ -z "$DNSIP" ] || { [ -n "$MYIP" ] && [ "$MYIP" != "$DNSIP" ]; }; then
    echo "Домен әлі осы серверге бағытталмаған."
    echo "  $DOMAIN қазір: ${DNSIP:-жоқ}; сервердің IP-і: ${MYIP:-белгісіз}"
    echo "DNS-те A жазбасын түзетіп, осы скриптті қайта іске қосыңыз."
    exit 2
  fi
  echo "Тегін сертификат Let's Encrypt арқылы алынады. certbot email мен шарттарға келісім сұрайды."
  certbot --nginx -d "$DOMAIN" --redirect
fi

echo
echo "ДАЙЫН: https://$DOMAIN"

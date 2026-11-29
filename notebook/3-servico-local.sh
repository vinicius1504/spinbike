#!/usr/bin/env bash
# SpinBike — sobe o app local (next start na porta 3000) junto com o login e reinicia se cair.
# Só é necessário enquanto o app não estiver na Vercel. Rode de dentro da pasta do projeto:
#   bash notebook/3-servico-local.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
NPM="$(command -v npm)" || { echo "npm não encontrado: instale o Node antes"; exit 1; }
cd "$DIR"
[ -d .next ] || { npm ci && npm run build; }
mkdir -p ~/.config/systemd/user
cat > ~/.config/systemd/user/spinbike.service <<UNIT
[Unit]
Description=SpinBike (app local na porta 3000)

[Service]
WorkingDirectory=$DIR
Environment=PATH=$(dirname "$NPM"):/usr/bin:/bin
ExecStart=$NPM run start -- -p 3000
Restart=always
RestartSec=3

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now spinbike.service
sleep 3
systemctl --user --no-pager status spinbike.service | head -5
echo "App em http://localhost:3000 — logs: journalctl --user -u spinbike -f"

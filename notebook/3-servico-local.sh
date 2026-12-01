#!/usr/bin/env bash
# SpinBike — instala o app local (next start na porta 3000) para usar SEM internet.
# O quiosque liga esse serviço sozinho só quando a Vercel não responde (economiza memória).
# Rode uma vez (precisa de internet para baixar as dependências):
#   bash notebook/3-servico-local.sh
#   SEMPRE=1 bash notebook/3-servico-local.sh   # deixa o app local sempre ligado ao entrar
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
if [ "${SEMPRE:-0}" = 1 ]; then
  systemctl --user enable --now spinbike.service
else
  systemctl --user disable spinbike.service 2>/dev/null || true
  systemctl --user start spinbike.service     # liga agora só para testar
fi
sleep 5
systemctl --user --no-pager status spinbike.service | head -5
curl -fs -o /dev/null http://localhost:3000 && echo "App local OK em http://localhost:3000" || echo "Ainda subindo; veja: journalctl --user -u spinbike -f"
[ "${SEMPRE:-0}" = 1 ] || echo "O quiosque liga o app local sozinho quando estiver sem internet."

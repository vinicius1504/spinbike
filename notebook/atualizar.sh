#!/usr/bin/env bash
# SpinBike — baixa a versão nova do GitHub, gera o build e reinicia o app local.
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
npm ci
npm run build
systemctl --user restart spinbike.service 2>/dev/null && echo "App reiniciado." || echo "Serviço local não instalado (ok se o app estiver na Vercel)."

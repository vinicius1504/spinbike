#!/usr/bin/env bash
# SpinBike — deixa o notebook como "aparelho": liga -> login automático -> Chrome em tela cheia no app.
# Uso (como seu usuário normal, NÃO com sudo):
#   APP_URL=https://seu-app.vercel.app bash notebook/2-configurar.sh
#   SESSAO=xfce APP_URL=... bash notebook/2-configurar.sh   # instala e usa o XFCE (mais leve)
#
# Ao ligar: se a internet (e o app na Vercel) responder, abre a Vercel; se não, sobe o app
# local (notebook/3-servico-local.sh precisa ter sido rodado uma vez) e abre o localhost.
# Sem APP_URL, usa só o app local. Dá para mudar depois em ~/.config/spinbike/quiosque.conf.
set -euo pipefail
APP_URL="${APP_URL:-}"
LOCAL_URL="${LOCAL_URL:-http://localhost:3000}"
SESSAO="${SESSAO:-cinnamon}"
ME="$(id -un)"
step(){ printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
case "$SESSAO" in
  cinnamon) SHOWIN="X-Cinnamon;" ;;
  xfce) SHOWIN="XFCE;" ;;
  *) echo "SESSAO deve ser cinnamon ou xfce"; exit 1 ;;
esac

step "1/8 Pacotes: Bluetooth, teclado virtual, zram e ferramentas"
sudo apt update
sudo apt install -y bluez onboard unclutter-xfixes mesa-utils x11-xserver-utils curl zram-tools
[ "$SESSAO" = xfce ] && sudo apt install -y mint-meta-xfce
sudo systemctl enable --now bluetooth

step "2/8 Google Chrome (tem Widevine para Netflix/Prime/Disney+)"
if ! command -v google-chrome >/dev/null; then
  tmp="$(mktemp -d)"
  wget -O "$tmp/chrome.deb" https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  sudo apt install -y "$tmp/chrome.deb"
fi

step "3/8 zram (memória comprimida — ajuda muito com 4 GB)"
echo -e "ALGO=zstd\nPERCENT=50" | sudo tee /etc/default/zramswap >/dev/null
sudo systemctl restart zramswap || true
echo 'vm.swappiness=100' | sudo tee /etc/sysctl.d/99-spinbike.conf >/dev/null
sudo sysctl -p /etc/sysctl.d/99-spinbike.conf

step "4/8 Login automático na sessão $SESSAO"
sudo mkdir -p /etc/lightdm/lightdm.conf.d
printf '[Seat:*]\nautologin-user=%s\nautologin-user-timeout=0\nautologin-session=%s\nuser-session=%s\n' "$ME" "$SESSAO" "$SESSAO" \
  | sudo tee /etc/lightdm/lightdm.conf.d/70-spinbike.conf >/dev/null
getent group autologin >/dev/null || sudo groupadd -r autologin
sudo gpasswd -a "$ME" autologin

step "5/8 Chrome em modo quiosque (online: ${APP_URL:-nenhum} · offline: $LOCAL_URL)"
mkdir -p ~/.local/bin ~/.config/autostart ~/.config/spinbike
cat > ~/.config/spinbike/quiosque.conf <<CONF
# Endereço do app na Vercel (usado quando há internet). Vazio = sempre o app local.
ONLINE_URL="$APP_URL"
# App local (notebook/3-servico-local.sh), usado quando a Vercel não responde.
LOCAL_URL="$LOCAL_URL"
# Quantos segundos esperar a internet aparecer depois de ligar (o Wi-Fi demora a conectar).
ESPERA_REDE=30
CONF
cat > ~/.local/bin/spinbike-kiosk <<'KIOSK'
#!/usr/bin/env bash
# SpinBike — abre o app em tela cheia: Vercel com internet, app local sem internet.
CONF=~/.config/spinbike/quiosque.conf
LOG=~/.cache/spinbike-quiosque.log
mkdir -p ~/.cache
ONLINE_URL=""; LOCAL_URL="http://localhost:3000"; ESPERA_REDE=30
[ -f "$CONF" ] && . "$CONF"
log(){ echo "$(date '+%F %T') $*" >> "$LOG"; }

xset s off; xset -dpms; xset s noblank            # tela nunca apaga
# tela sempre na horizontal (caso algo tenha girado)
OUT=$(xrandr | awk '/ connected/{print $1; exit}'); [ -n "$OUT" ] && xrandr --output "$OUT" --rotate normal
unclutter --timeout 3 &                           # esconde o cursor parado

online_ok(){ [ -n "$ONLINE_URL" ] && curl -fsS -o /dev/null --max-time 6 "$ONLINE_URL"; }
local_ok(){ curl -fs -o /dev/null --max-time 3 "$LOCAL_URL"; }

# decide qual endereço abrir; chamado de novo toda vez que o Chrome reabre
escolher(){
  local fim=$((SECONDS + ESPERA_REDE))
  if [ -n "$ONLINE_URL" ]; then
    while :; do
      if online_ok; then
        systemctl --user stop spinbike.service 2>/dev/null   # libera memória do app local
        log "online: $ONLINE_URL"; URL="$ONLINE_URL"; return
      fi
      [ $SECONDS -ge $fim ] && break
      sleep 3
    done
  fi
  # sem internet (ou sem endereço online): sobe o app local e espera responder (até 90 s)
  systemctl --user start spinbike.service 2>/dev/null || log "serviço local não instalado (rode notebook/3-servico-local.sh)"
  for _ in $(seq 90); do
    if local_ok; then log "offline: $LOCAL_URL"; URL="$LOCAL_URL"; return; fi
    sleep 1
  done
  # nada respondeu: abre o online mesmo assim (ou o local), o Chrome mostra o erro
  URL="${ONLINE_URL:-$LOCAL_URL}"; log "nada respondeu, abrindo $URL"
}

P=~/.config/google-chrome/Default/Preferences
while true; do                                    # se o Chrome fechar, abre de novo
  [ -f ~/.spinbike-manutencao ] && exit 0         # touch ~/.spinbike-manutencao para não reabrir
  escolher
  # limpa aviso de "o Chrome não foi fechado corretamente"
  [ -f "$P" ] && sed -i 's/"exit_type":"Crashed"/"exit_type":"Normal"/' "$P"
  google-chrome --kiosk "$URL" \
    --enable-experimental-web-platform-features \
    --enable-features=WebBluetoothNewPermissionsBackend \
    --disable-popup-blocking \
    --ignore-gpu-blocklist --enable-gpu-rasterization \
    --noerrdialogs --disable-session-crashed-bubble --disable-infobars \
    --no-first-run --password-store=basic --check-for-update-interval=31536000
  ESPERA_REDE=5                                   # nas reaberturas não precisa esperar tanto
  sleep 2
done
KIOSK
chmod +x ~/.local/bin/spinbike-kiosk
cat > ~/.config/autostart/spinbike-kiosk.desktop <<DESK
[Desktop Entry]
Type=Application
Name=SpinBike (quiosque)
Exec=$HOME/.local/bin/spinbike-kiosk
OnlyShowIn=$SHOWIN
X-GNOME-Autostart-enabled=true
X-GNOME-Autostart-Delay=3
DESK

step "6/8 Desligando suspensão, protetor e bloqueio de tela ($SESSAO)"
if [ "$SESSAO" = cinnamon ]; then
  g(){ gsettings set "$@" 2>/dev/null || echo "  (não aplicou: $*)"; }
  g org.cinnamon.desktop.session idle-delay 0
  g org.cinnamon.desktop.screensaver lock-enabled false
  g org.cinnamon.desktop.screensaver idle-activation-enabled false
  g org.cinnamon.settings-daemon.plugins.power sleep-display-ac 0
  g org.cinnamon.settings-daemon.plugins.power sleep-display-battery 0
  g org.cinnamon.settings-daemon.plugins.power sleep-inactive-ac-timeout 0
  g org.cinnamon.settings-daemon.plugins.power sleep-inactive-battery-timeout 0
  g org.cinnamon.settings-daemon.plugins.power lid-close-ac-action "'nothing'"
  g org.cinnamon.settings-daemon.plugins.power lid-close-battery-action "'nothing'"
  g org.cinnamon.desktop.notifications display-notifications false
  # tela sempre na horizontal: não gira com o sensor (notebook que vira tablet)
  g org.cinnamon.settings-daemon.peripherals.touchscreen orientation-lock true
else
  cat > ~/.local/bin/spinbike-xfce-energia <<'ENERGIA'
#!/usr/bin/env bash
q(){ xfconf-query -c "$1" -p "$2" -n -t "$3" -s "$4" 2>/dev/null || xfconf-query -c "$1" -p "$2" -s "$4"; }
q xfce4-power-manager /xfce4-power-manager/dpms-enabled bool false
q xfce4-power-manager /xfce4-power-manager/blank-on-ac int 0
q xfce4-power-manager /xfce4-power-manager/inactivity-on-ac int 0
q xfce4-power-manager /xfce4-power-manager/lock-screen-suspend-hibernate bool false
q xfce4-power-manager /xfce4-power-manager/lid-action-on-ac uint 0
q xfce4-screensaver /saver/enabled bool false
q xfce4-screensaver /lock/enabled bool false
ENERGIA
  # tela sempre na horizontal: o XFCE não gira sozinho; se o notebook tiver o iio-sensor-proxy, desliga
  systemctl list-unit-files iio-sensor-proxy.service >/dev/null 2>&1 && sudo systemctl mask iio-sensor-proxy.service || true
  chmod +x ~/.local/bin/spinbike-xfce-energia
  printf '[Desktop Entry]\nType=Application\nName=SpinBike energia\nExec=%s/.local/bin/spinbike-xfce-energia\nOnlyShowIn=XFCE;\n' "$HOME" \
    > ~/.config/autostart/spinbike-energia.desktop
fi

step "7/8 Script do toque: garantir que inicia na sessão $SESSAO"
for f in ~/.config/autostart/*.desktop; do
  case "$f" in *spinbike-*) continue;; esac
  if grep -q '^OnlyShowIn=' "$f" && ! grep -q "^OnlyShowIn=.*${SHOWIN%;}" "$f"; then
    sed -i "s/^OnlyShowIn=\(.*[^;]\);*\$/OnlyShowIn=\1;${SHOWIN}/" "$f"
    echo "  ajustado: $f"
  fi
done
echo "  Confira se o script do toque está nesta lista:"; ls ~/.config/autostart/

step "8/8 Pronto"
echo "Reinicie: o notebook deve entrar direto no $SESSAO e abrir o app em tela cheia."
[ -n "$APP_URL" ] && echo "Com internet abre $APP_URL; sem internet abre $LOCAL_URL (precisa do notebook/3-servico-local.sh uma vez)."
echo "Qual foi usado: cat ~/.cache/spinbike-quiosque.log · trocar endereços: ~/.config/spinbike/quiosque.conf"
echo "Manutenção: touch ~/.spinbike-manutencao e Alt+F4 (o Chrome não reabre). Para voltar: rm ~/.spinbike-manutencao e reinicie."
echo "Desfazer: rm ~/.config/autostart/spinbike-*.desktop ~/.local/bin/spinbike-* e sudo rm /etc/lightdm/lightdm.conf.d/70-spinbike.conf"

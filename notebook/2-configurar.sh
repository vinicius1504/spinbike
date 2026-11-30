#!/usr/bin/env bash
# SpinBike — deixa o notebook como "aparelho": liga -> login automático -> Chrome em tela cheia no app.
# Uso (como seu usuário normal, NÃO com sudo):
#   bash notebook/2-configurar.sh                       # Cinnamon (padrão)
#   SESSAO=xfce bash notebook/2-configurar.sh           # instala e usa o XFCE (mais leve)
#   APP_URL=https://seu-app.vercel.app bash notebook/2-configurar.sh
set -euo pipefail
APP_URL="${APP_URL:-http://localhost:3000}"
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

step "5/8 Chrome em modo quiosque abrindo $APP_URL"
mkdir -p ~/.local/bin ~/.config/autostart
cat > ~/.local/bin/spinbike-kiosk <<KIOSK
#!/usr/bin/env bash
xset s off; xset -dpms; xset s noblank            # tela nunca apaga
# tela sempre na horizontal (caso algo tenha girado)
OUT=\$(xrandr | awk '/ connected/{print \$1; exit}'); [ -n "\$OUT" ] && xrandr --output "\$OUT" --rotate normal
unclutter --timeout 3 &                           # esconde o cursor parado
# espera o app responder (até 90 s): o servidor local pode demorar a subir
for i in \$(seq 90); do curl -fs -o /dev/null "$APP_URL" && break; sleep 1; done
# limpa aviso de "o Chrome não foi fechado corretamente"
P=~/.config/google-chrome/Default/Preferences
[ -f "\$P" ] && sed -i 's/"exit_type":"Crashed"/"exit_type":"Normal"/' "\$P"
while true; do                                    # se o Chrome fechar, abre de novo
  [ -f ~/.spinbike-manutencao ] && exit 0         # touch ~/.spinbike-manutencao para não reabrir
  google-chrome --kiosk "$APP_URL" \\
    --enable-experimental-web-platform-features \\
    --enable-features=WebBluetoothNewPermissionsBackend \\
    --disable-popup-blocking \\
    --noerrdialogs --disable-session-crashed-bubble --disable-infobars \\
    --no-first-run --password-store=basic --check-for-update-interval=31536000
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
echo "Manutenção: touch ~/.spinbike-manutencao e Alt+F4 (o Chrome não reabre). Para voltar: rm ~/.spinbike-manutencao e reinicie."
echo "Desfazer: rm ~/.config/autostart/spinbike-*.desktop ~/.local/bin/spinbike-* e sudo rm /etc/lightdm/lightdm.conf.d/70-spinbike.conf"

#!/usr/bin/env bash
# SpinBike — deixa o notebook como "aparelho": liga -> XFCE -> Chrome em tela cheia no app.
# Uso (como seu usuário normal, NÃO com sudo):  bash 2-configurar.sh
# Mude APP_URL se o app rodar em outro endereço.
set -euo pipefail
APP_URL="${APP_URL:-http://localhost:3000}"
ME="$(id -un)"
step(){ printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }

step "1/8 Instalando XFCE (o Cinnamon continua disponível no login)"
sudo apt update
sudo apt install -y mint-meta-xfce

step "2/8 Google Chrome (tem Widevine para Netflix/Prime/Disney+)"
if ! command -v google-chrome >/dev/null; then
  tmp="$(mktemp -d)"
  wget -O "$tmp/chrome.deb" https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  sudo apt install -y "$tmp/chrome.deb"
fi

step "3/8 Bluetooth, teclado virtual e ferramentas"
sudo apt install -y bluez onboard unclutter-xfixes mesa-utils x11-xserver-utils
sudo systemctl enable --now bluetooth

step "4/8 zram (memória comprimida — ajuda muito com 4 GB)"
sudo apt install -y zram-tools
echo -e "ALGO=zstd\nPERCENT=50" | sudo tee /etc/default/zramswap >/dev/null
sudo systemctl restart zramswap || true
echo 'vm.swappiness=100' | sudo tee /etc/sysctl.d/99-spinbike.conf >/dev/null
sudo sysctl -p /etc/sysctl.d/99-spinbike.conf

step "5/8 Login automático direto no XFCE"
sudo mkdir -p /etc/lightdm/lightdm.conf.d
printf '[Seat:*]\nautologin-user=%s\nautologin-user-timeout=0\nautologin-session=xfce\nuser-session=xfce\n' "$ME" \
  | sudo tee /etc/lightdm/lightdm.conf.d/70-spinbike.conf >/dev/null
getent group autologin >/dev/null || sudo groupadd -r autologin
sudo gpasswd -a "$ME" autologin

step "6/8 Script do Chrome em modo quiosque"
mkdir -p ~/.local/bin ~/.config/autostart
cat > ~/.local/bin/spinbike-kiosk <<KIOSK
#!/usr/bin/env bash
xset s off; xset -dpms; xset s noblank            # tela nunca apaga
unclutter --timeout 3 &                           # esconde o cursor parado
# espera o app responder (até 60 s) se for local
for i in \$(seq 60); do curl -fs -o /dev/null "$APP_URL" && break; sleep 1; done
# limpa aviso de "o Chrome não foi fechado corretamente"
P=~/.config/google-chrome/Default/Preferences
[ -f "\$P" ] && sed -i 's/"exit_type":"Crashed"/"exit_type":"Normal"/' "\$P"
while true; do                                    # se o Chrome fechar, abre de novo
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
OnlyShowIn=XFCE;
X-GNOME-Autostart-enabled=true
DESK

step "7/8 Desligando suspensão, protetor e bloqueio de tela no XFCE"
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
chmod +x ~/.local/bin/spinbike-xfce-energia
printf '[Desktop Entry]\nType=Application\nName=SpinBike energia\nExec=%s/.local/bin/spinbike-xfce-energia\nOnlyShowIn=XFCE;\n' "$HOME" \
  > ~/.config/autostart/spinbike-energia.desktop

step "8/8 Script do toque: garantir que também inicia no XFCE"
for f in ~/.config/autostart/*.desktop; do
  case "$f" in *spinbike-*) continue;; esac
  if grep -qE '^OnlyShowIn=.*X-Cinnamon' "$f" && ! grep -q 'XFCE' "$f"; then
    sed -i 's/^OnlyShowIn=\(.*[^;]\);*$/OnlyShowIn=\1;XFCE;/' "$f"
    echo "  ajustado para XFCE: $f"
  fi
done
echo "  Confira se o script do toque está nesta lista:"; ls ~/.config/autostart/

step "Pronto. Reinicie: o notebook deve entrar direto no XFCE e abrir o app."
echo "Para sair do quiosque: Alt+F4 (o Chrome reabre em 2 s) — para parar de vez: pkill -f spinbike-kiosk"
echo "Para voltar ao normal: apague ~/.config/autostart/spinbike-*.desktop e /etc/lightdm/lightdm.conf.d/70-spinbike.conf"

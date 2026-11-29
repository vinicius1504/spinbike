#!/usr/bin/env bash
# SpinBike — diagnóstico do notebook (só lê, não muda nada)
# Uso: bash 1-diagnostico.sh > diagnostico.txt
echo "=== SISTEMA ==="
grep -E '^(PRETTY_NAME|VERSION)=' /etc/os-release
uname -r
echo "Área de trabalho atual: ${XDG_CURRENT_DESKTOP:-?}"
echo "Sessões instaladas:"; ls /usr/share/xsessions/ 2>/dev/null
echo "Servidor gráfico: ${XDG_SESSION_TYPE:-?}"

echo; echo "=== HARDWARE ==="
grep -m1 'model name' /proc/cpuinfo
nproc
free -h
echo "Swap/zram:"; swapon --show
lsblk -d -o NAME,SIZE,ROTA,MODEL   # ROTA=1 => HD mecânico
df -h / | tail -1
lspci 2>/dev/null | grep -iE 'vga|3d|display'
glxinfo -B 2>/dev/null | grep -E 'renderer|version' || echo "(glxinfo ausente: sudo apt install mesa-utils)"
xrandr 2>/dev/null | grep -E ' connected|\*'

echo; echo "=== TOQUE ==="
xinput list 2>/dev/null | grep -iE 'touch|finger|elan|wacom|goodix|ilitek' || echo "(nenhum dispositivo de toque reconhecido pelo nome)"

echo; echo "=== BLUETOOTH ==="
systemctl is-active bluetooth
bluetoothctl show 2>/dev/null | grep -E 'Controller|Powered|Name'
lsusb 2>/dev/null | grep -i blue
dmesg 2>/dev/null | grep -i 'bluetooth: hci' | tail -3
hciconfig -a 2>/dev/null | grep -E 'HCI Version|LMP Version'   # precisa de 4.0+ para BLE

echo; echo "=== NAVEGADORES ==="
for b in google-chrome google-chrome-stable chromium chromium-browser firefox; do
  command -v $b >/dev/null && echo "$b: $($b --version 2>/dev/null)"
done
ls /opt/google/chrome/WidevineCdm 2>/dev/null >/dev/null && echo "Widevine: presente no Chrome"

echo; echo "=== DESENVOLVIMENTO ==="
command -v node && node -v
command -v npm && npm -v
command -v git && git --version

echo; echo "=== INICIALIZAÇÃO AUTOMÁTICA (procure o script do toque aqui) ==="
for f in ~/.config/autostart/*.desktop /etc/xdg/autostart/*.desktop; do
  [ -f "$f" ] || continue
  printf '%s  ->  %s  %s\n' "$f" "$(grep -m1 '^Exec=' "$f")" "$(grep -m1 -E '^(OnlyShowIn|NotShowIn)=' "$f")"
done
echo "--- crontab @reboot:"; crontab -l 2>/dev/null | grep reboot
echo "--- serviços do usuário:"; systemctl --user list-unit-files --state=enabled 2>/dev/null | head -20

echo; echo "=== O QUE MAIS PESA NA MEMÓRIA AGORA ==="
ps -eo rss,comm --sort=-rss | head -15 | awk 'NR==1{print;next}{printf "%6d MB  %s\n",$1/1024,$2}'

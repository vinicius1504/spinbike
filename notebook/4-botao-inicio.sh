#!/usr/bin/env bash
# SpinBike — faz o botão "Início" da janelinha fechar a aba do streaming.
#
# Por quê: YouTube e outros sites cortam a ligação com o app que abriu a aba, e aí o navegador
# não deixa o app fechá-la. Quando isso acontece, a janelinha troca o título para
# "SpinBike|fechar" e este ajudante fecha a aba que está na frente (Ctrl+W no Chrome).
# Nunca fecha a aba do próprio app (título começando com "SpinBike").
#
# Também liga a aceleração da placa de vídeo no Chrome do quiosque (corrida 3D mais leve).
#
# Uso (como seu usuário normal, uma vez só):  bash notebook/4-botao-inicio.sh
set -euo pipefail
step(){ printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }

step "1/3 xdotool"
command -v xdotool >/dev/null || sudo apt install -y xdotool

step "2/3 Ajudante que fecha a aba do streaming"
mkdir -p ~/.local/bin ~/.config/autostart
cat > ~/.local/bin/spinbike-fechar-aba <<'AJUDANTE'
#!/usr/bin/env bash
# Espera o aviso da janelinha ("SpinBike|fechar") e fecha a aba do streaming.
LOG=~/.cache/spinbike-fechar-aba.log
mkdir -p ~/.cache
while sleep 0.3; do
  xdotool search --name '^SpinBike[|]fechar' >/dev/null 2>&1 || continue
  for w in $(xdotool search --onlyvisible --class google-chrome 2>/dev/null); do
    t=$(xdotool getwindowname "$w" 2>/dev/null) || continue
    case "$t" in
      ""|SpinBike*) continue ;;                    # a janelinha e o próprio app ficam
      *"Google Chrome"*)
        echo "$(date '+%F %T') fechando: $t" >> "$LOG"
        xdotool windowactivate --sync "$w" key --clearmodifiers ctrl+w
        break ;;
    esac
  done
  sleep 2                                          # um aviso fecha uma aba só
done
AJUDANTE
chmod +x ~/.local/bin/spinbike-fechar-aba
cat > ~/.config/autostart/spinbike-fechar-aba.desktop <<DESK
[Desktop Entry]
Type=Application
Name=SpinBike (botão Início)
Exec=$HOME/.local/bin/spinbike-fechar-aba
X-GNOME-Autostart-enabled=true
X-GNOME-Autostart-Delay=5
DESK

step "3/3 Aceleração de vídeo no Chrome do quiosque"
K=~/.local/bin/spinbike-kiosk
if [ -f "$K" ] && ! grep -q -- '--ignore-gpu-blocklist' "$K"; then
  sed -i 's|    --disable-popup-blocking \\|    --disable-popup-blocking \\\n    --ignore-gpu-blocklist --enable-gpu-rasterization \\|' "$K"
  echo "  ligada em $K"
else
  echo "  já estava ligada (ou o quiosque ainda não foi configurado: rode notebook/2-configurar.sh)"
fi

echo
echo "Pronto. Reinicie o notebook para valer."
echo "Conferir a placa de vídeo: abra chrome://gpu e veja se WebGL aparece como 'Hardware accelerated'."
echo "Registro do que foi fechado: cat ~/.cache/spinbike-fechar-aba.log"
echo "Desfazer: rm ~/.config/autostart/spinbike-fechar-aba.desktop ~/.local/bin/spinbike-fechar-aba"

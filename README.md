# SpinBike

Painel da bike de spinning (Winnek Enduro, BLE "WINNEK BT-712") para ver na TV.
Lê os dados por Bluetooth direto do navegador (Web Bluetooth), **somente leitura**.

## Rodar

```powershell
npm install
npm run dev
```

Abra http://localhost:3000 no **Chrome ou Edge** (outros navegadores não têm Web Bluetooth).
Antes de conectar: bike ligada e app FitShow fechado (a bike aceita uma conexão por vez).
Quando o app conecta, o painel da bike apaga: é o "modo app" do FitShow, normal.

Sem a bike por perto, use **Testar sem a bike (demonstração)** no menu.

## Telas

- **Painel**: números grandes. O botão de janela abre uma janelinha flutuante (Chrome/Edge 116+) que fica por cima de outros apps.
- **Cenário**: vídeo em primeira pessoa que anda na velocidade da pedalada e pausa quando você para.
  - **YouTube**: cole o link de um vídeo (ex.: "cycling POV 4K") e ele toca direto pelo player oficial,
    com a velocidade acompanhando a pedalada (0,25× a 2×). Precisa de internet; nada é baixado.
    Com `NEXT_PUBLIC_YOUTUBE_API_KEY` (YouTube Data API v3) aparece também uma busca dentro do app.
    Alguns vídeos não deixam tocar fora do YouTube; o app avisa para escolher outro.
  - **Offline**: coloque vídeos em `public/videos/` (.mp4 H.264 ou .webm) ou abra um arquivo do computador.
    Vídeos gratuitos de pedal em primeira pessoa: Pexels e Pixabay (licença permite baixar).
- **Histórico**: resumo de cada treino, salvo no `localStorage` do navegador.
- **Corrida 3D**: em breve.

## Dados da bike (validados na Fase 1)

- `0x2AD2` Indoor Bike Data: velocidade, cadência, distância, potência (estimada pela bike), calorias, pulso, tempo.
- A bike só manda valores depois que um treino começa no painel; parada, manda zeros.
- Velocidade e potência são calculadas pela bike a partir da cadência. A resistência é mecânica e não é informada.
- `0x2AD3`/`0x2ADA` avisam início e fim de treino.

Parser e testes: `src/lib/ftms.ts`, `src/lib/ftms.test.ts` (payloads reais em `src/lib/__fixtures__`).
Scripts de diagnóstico em Python: `fase1/`.

```powershell
npm test
```

## Deploy (Vercel)

Importe o repositório na Vercel; não precisa de configuração. Web Bluetooth exige HTTPS, que a Vercel já fornece.
Vídeos grandes em `public/videos` entram no deploy: prefira arquivos leves ou abra o vídeo do computador.

## Modo TV

- **Abertura**: ao abrir o app (uma vez por sessão) mostra se a internet e a bike estão ok e entra sozinha
  quando a bike conecta. Dá para entrar sem a bike.
- **Reconexão automática**: enquanto não houver conexão, o app tenta a bike já autorizada a cada 8 s
  (ligou o notebook antes da bike, a bike desligou etc.). Para se você desconectar pelo botão.
  No Linux o Chrome só lembra a bike com a flag `--enable-features=WebBluetoothNewPermissionsBackend`
  (o script do quiosque já liga). Na primeira vez é preciso tocar em "Conectar bike" e escolher a WINNEK.
- **Início**: Treinar (Painel, Cenário, Corrida 3D, Histórico) + Assistir enquanto pedala, com relógio.

## Assistir enquanto pedala

No Início, a seção **Assistir enquanto pedala** abre YouTube, Netflix, Prime Video etc. numa aba por cima do app
e põe o painel numa janelinha flutuante. Na janelinha:

- **Início** fecha o streaming e volta para o Início do app;
- o botão de formato troca entre **caixa** (480×270) e **barra comprida** (960×120);
- o botão de tela cheia fecha o streaming e traz o app de volta.

Netflix, Prime, Disney+ e Max precisam do **Google Chrome** (o Chromium não traz o Widevine).
Fora do modo quiosque o Chrome pode bloquear a aba nova; nesse caso a janelinha mostra um botão "Abrir …".
Dá para adicionar outros serviços pelo bloco **Adicionar** (ficam salvos neste aparelho).

O bloco **Spotify** (aparece quando `NEXT_PUBLIC_SPOTIFY_CLIENT_ID` está configurado) abre um modal com busca de
músicas, artistas, playlists e álbuns e a lista das suas playlists. Tocar numa música toca na hora; escolher uma
playlist/álbum deixa pronta para começar na primeira pedalada (ou "Tocar agora"). Precisa de Spotify Premium, e o
endereço `https://<seu-domínio>/spotify/callback` precisa estar nos Redirect URIs do app no painel do Spotify.

## Notebook como "TV" (Linux Mint)

Scripts em `notebook/` (rode como seu usuário; eles pedem `sudo` quando precisam):

1. `1-diagnostico.sh`: só lê e mostra o que o notebook tem (memória, Bluetooth, toque, navegadores, inicialização).
2. `2-configurar.sh`: Google Chrome, Bluetooth, zram, Onboard, login automático e o app em tela cheia ao ligar
   (Chrome `--kiosk` com Web Bluetooth, lembrando a bike e sem bloqueio de abas), sem suspensão, protetor,
   bloqueio de tela nem suspensão ao fechar a tampa, e tela travada na horizontal.
   Usa o **Cinnamon** por padrão; `SESSAO=xfce` instala e usa o XFCE.
   `APP_URL=https://<app>.vercel.app bash notebook/2-configurar.sh`
3. `3-servico-local.sh`: instala o app local (porta 3000) para usar **sem internet**. Rode uma vez com internet.
   Ele não fica ligado à toa: o quiosque liga quando precisa (`SEMPRE=1` deixa sempre ligado).
4. `atualizar.sh`: `git pull`, build e reinício do app local.

**Online ou local, automático:** ao ligar, o quiosque espera até 30 s a Vercel responder. Respondeu → abre a Vercel
(e desliga o app local para poupar memória). Não respondeu → liga o app local e abre `http://localhost:3000`.
A decisão é refeita sempre que o Chrome reabre. O que foi usado fica em `~/.cache/spinbike-quiosque.log`;
os endereços ficam em `~/.config/spinbike/quiosque.conf`.

Atenção: para o navegador, Vercel e localhost são "sites" diferentes. Histórico de treinos, bike lembrada,
login do Spotify e preferências ficam separados em cada um (na primeira vez offline é preciso conectar a bike de novo).
Se a Vercel estiver com proteção de acesso (pede login), o quiosque entende como "sem resposta" e usa o local.

Manutenção: `touch ~/.spinbike-manutencao` e Alt+F4 fecha o Chrome sem ele reabrir.

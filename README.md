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
  Coloque os vídeos em `public/videos/` (.mp4 H.264 ou .webm) ou abra um arquivo do computador na própria tela.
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

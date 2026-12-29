# WordlePvP

Valós idejű, többjátékos böngészős Wordle játék lobbikezeléssel, állítható köridővel és körszámmal. A projekt egy 2 fős csapatmunka részeként készült: a kliensoldali felületért én feleltem, a valós idejű szerveroldalt a csapattársam fejlesztette.

## Technológiák
- **Frontend:** React 19, Bootstrap 5.3, Animate.css, Socket.IO Client 4.8
- **Backend (`server/`):** Node.js, Express 5.1, Socket.IO 4.8

## Fő funkciók
- **Lobbi rendszer:** lobbi létrehozása és csatlakozás azonosítóval (`lobbyId`), automatikus host-átadás kilépéskor.
- **Beállítások:** köridő (`5–300` mp, alap: `30` mp) és körök száma (`1–10` kör, alap: `5` kör).
- **Valós idejű játékmenet:** 2 315 szavas angol szólista (`server/wordList.json`), azonnali pontozás (zöld: 5 pont, sárga: 2 pont, szürke: 0 pont).

## Telepítés és futtatás

```bash
git clone https://github.com/Fear2352/WordlePVP.git
cd WordlePVP
npm install
npm start
```

Az `npm start` egyszerre indítja a React klienst (`http://localhost:3000`) és a Socket.IO szervert (`http://localhost:3001`).

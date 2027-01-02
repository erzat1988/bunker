# Бункер

«Бункер» ойынының қазақша онлайн нұсқасы, 3–16 адамға. Әркім өз телефонынан кіреді, сайт адам санын санап, карталарды өзі таратады.

```bash
npm install
npm start      # http://localhost:3000
npm test
```

- `content.js`: барлық карта, апат, бункер дерегі. Жаңа карта қосу үшін тізімге жол қосыңыз.
- `game.js`: ойын ережесі. `server.js`: HTTP және SSE сервері. `public/table.js`: ойын үстелі, `public/app.js`: қалған беттер мен дыбыс.
- `public/intro.js`: ойын алдындағы ереже көрсетілімі, дауысы `public/audio/` ішінде.
- `public/games.html`: басты бет, ойын таңдау. `/bunker` — «Бункер», `/pana` — «Пана». Ескі `/?room=1234` сілтемелері бірден «Бункерді» ашады.
- `party/` және `public/party/`: он үш шағын ойын. Сөздер `party/words.js`, ережелер мен баптаулар `public/party/meta.js`, ортақ бөлме `party/room.js`, әр ойынның барысы `party/games/`, беттері `public/party/games.js` және `public/party/ui/` ішінде.
- «Күннің сөзі»: жауаптар `party/dict/kun-sozi.txt`, қабылданатын сөздер `party/dict/bes-arip.txt` (hunspell-kk, MPL/LGPL/GPL).
- «Картадан тап»: орындар `party/places.js`, карта `public/party/map.json` (Natural Earth, қоғамдық игілік). Қазақстандағы 17 облыс пен 3 қаланың атаусыз шекарасы: [geokz](https://github.com/arodionoff/geokz), A. Rodionov, CC BY 4.0 (жеңілдетілген), `tools/kz-regions.js` арқылы қосылады. Фото қосу үшін `public/party/places/<id>.jpg` салып, авторын `party/photos.json` ішіне жазыңыз: `{"k01":{"by":"…","lic":"…"}}`.
- «Глобус»: елдер тізімі мен деңгейі `party/countries.js`, ережесі мен рейтингі `party/globus.js`, беті `public/party/ui/globus.js`. Карта (`public/party/globus.json`, Natural Earth) `tools/globus-map.js` арқылы жасалады. Жердің шынайы беті WebGL2 арқылы салынады, суреттері `public/party/earth/` ішінде (NASA Blue Marble, қоғамдық игілік; three-globe жинағынан алынды). WebGL2 жоқ құрылғыда боялған глобус көрінеді. Рейтинг `DATA_DIR/globus.json` файлында тұрады: `DATA_DIR` берілмесе, `/data` (Render дискі), ол да болмаса, `data/` бумасы. Дискісі жоқ хостингте сервер қайта қосылғанда рейтинг жоғалады.
- `pana/`: «Пана» ойынының дайын жинағы. Оны қолмен өзгертпеңіз: бастапқы коды `erzat1988/claude-code-project` репозиторийінде, сол жерде `npm run build:embed` арқылы жиналады.
- Бөлмелер сервер жадында сақталады, сервер қайта қосылса, жүріп жатқан ойындар жойылады. Сондықтан тек бір дана (instance) іске қосыңыз.
- Қаріптер: Golos Text және Oswald (SIL Open Font License).

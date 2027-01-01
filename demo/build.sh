#!/bin/sh
# Сынақ нұсқасын demo/dist ішіне жинайды
cd "$(dirname "$0")/.." && rm -rf demo/dist && mkdir -p demo/dist/fonts demo/dist/audio && cp public/audio/* demo/dist/audio/
cp public/app.js public/table.js public/intro.js public/icon.svg demo/demo.js demo/dist/ && cp public/fonts/* demo/dist/fonts/
sed 's#url(/fonts/#url(fonts/#g' public/style.css > demo/dist/style.css
cat >> demo/dist/style.css <<'C'
.games,.ticket,.join,[data-do=share]{display:none!important}
.demo{font-size:14px;color:var(--dim);text-align:center;padding:8px 16px;background:#0c0a0a}
C
{ echo '{ const module = {};'; cat content.js; echo 'window.BunkerContent = module.exports; }'
  echo 'const introExports = { INTRO_TOTAL };'
  echo '{ const module = {}; const require = (n) => n === "./public/intro" ? introExports : n === "crypto" ? { randomInt: (a, b) => b === undefined ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a)), randomBytes: (n) => ({ toString: () => Array.from({ length: n }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, "0")).join("") }) } : window.BunkerContent;'
  cat game.js; echo 'window.BunkerGame = module.exports; }'; } > demo/dist/game.js
cat > demo/dist/index.html <<'H'
<!DOCTYPE html>
<html lang="kk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Бункер ойыны: сынақ</title>
<meta name="claude:search" content="Playable Kazakh-language demo of the party game Bunker (Бункер). The visitor plays one full game against five bots: cards are dealt with animation and sound, players reveal cards, discuss and vote. Dark cinematic bunker look: players sit round a leather card table, the visitor holds a fan of paper cards and drags them onto the table, and votes by placing a chip.">
<link rel="stylesheet" href="style.css"></head><body>
<p class="demo">Сынақ нұсқасы: қалған 5 ойыншы — бот. Дыбысты қосып қойыңыз.</p>
<div id="app"></div><div id="modal"></div><div id="toast" role="status" aria-live="polite"></div>
<script src="intro.js"></script><script src="game.js"></script><script src="demo.js"></script><script src="table.js"></script><script src="app.js"></script></body></html>
H

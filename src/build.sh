#!/bin/bash
# joins the source parts into the single self-contained game file
cd "$(dirname "$0")" && { cat shell.html 1data.js 2map.js 3sim.js 4ai.js 5models.js 6gfx.js 7hud.js 8audio.js 9main.js 9ui.js; printf '</script>\n</body>\n</html>\n'; } > ../FrozenPhone.html && wc -c ../FrozenPhone.html

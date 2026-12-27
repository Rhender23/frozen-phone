#!/bin/bash
# joins the source parts into the single self-contained game file,
# and keeps a copy of it under versions/ named by VERSION in 1data.js
cd "$(dirname "$0")" && { cat shell.html 1data.js 2map.js 3sim.js 4ai.js 5models.js 6gfx.js 7hud.js 8audio.js 9main.js 9ui.js; printf '</script>\n</body>\n</html>\n'; } > ../FrozenPhone.html && wc -c ../FrozenPhone.html
v=$(sed -n "s/^const VERSION = '\([^']*\)'.*/\1/p" 1data.js)
# a version that is already tagged is final: raise VERSION instead of changing it
if git rev-parse -q --verify "refs/tags/v$v" >/dev/null 2>&1; then
  cmp -s ../FrozenPhone.html "../versions/$v.html" || { echo "v$v is already released. Raise VERSION in 1data.js." >&2; exit 1; }
else cp ../FrozenPhone.html "../versions/$v.html"; fi
echo "version $v"

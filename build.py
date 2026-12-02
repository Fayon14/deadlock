#!/usr/bin/env python3
import base64, pathlib
d = pathlib.Path(__file__).parent
html = (d/"index.tmpl.html").read_text()
html = html.replace("{{CSS}}", (d/"style.css").read_text())
html = html.replace("{{JS}}", (d/"game.js").read_text())
(d/"index.html").write_text(html)
worker = (d/"worker.js").read_text().replace("__GAME_B64__", base64.b64encode(html.encode()).decode())
(d/"worker.built.js").write_text(worker)
print("index.html", len(html), "bytes; worker.built.js", len(worker), "bytes")

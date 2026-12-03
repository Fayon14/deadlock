#!/usr/bin/env python3
import base64, pathlib
d = pathlib.Path(__file__).parent
engine = (d/"engine.js").read_text()
shop = (d/"shop.js").read_text()
fight = (d/"fighter.js").read_text()
game = (d/"game.js").read_text().replace("/*__ENGINE__*/", engine).replace("/*__SHOP__*/", shop).replace("/*__FIGHT__*/", fight)
html = (d/"index.tmpl.html").read_text()
html = html.replace("{{CSS}}", (d/"style.css").read_text())
html = html.replace("{{JS}}", game)
(d/"index.html").write_text(html)
worker = (d/"worker.js").read_text().replace("__GAME_B64__", base64.b64encode(html.encode()).decode()).replace("__ENGINE__", engine)
(d/"worker.built.js").write_text(worker)
print("index.html", len(html), "bytes; worker.built.js", len(worker), "bytes")

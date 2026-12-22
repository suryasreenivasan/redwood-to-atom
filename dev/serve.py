#!/usr/bin/env python3
"""python dev/serve.py [port]  ->  http://127.0.0.1:8851/   (POST /shot?name=x saves a picture to dev/shots/)"""
import functools, http.server, re, sys
from pathlib import Path
from urllib.parse import urlparse, parse_qs
ROOT = Path(__file__).resolve().parent.parent
class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}
    def log_message(self, *a): pass
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()
    def do_POST(self):
        name = parse_qs(urlparse(self.path).query).get("name", ["shot"])[0]
        data = self.rfile.read(int(self.headers["Content-Length"]))
        if urlparse(self.path).path != "/shot" or not re.fullmatch(r"[\w-]+\.(jpg|png|txt)", name): self.send_error(400); return
        (ROOT / "dev/shots").mkdir(exist_ok=True); (ROOT / "dev/shots" / name).write_bytes(data)
        self.send_response(204); self.send_header("Content-Length", "0"); self.end_headers()
if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8851
    http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=str(ROOT))).serve_forever()

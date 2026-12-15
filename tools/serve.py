"""Serve a folder for trying the game out: python3 tools/serve.py <folder> <port>

Like `python3 -m http.server`, but it tells the browser to ask again for every
file. Without that a browser may keep a script for days and mix it with newer
ones, and the game stops on its loading screen.
"""
import functools
import http.server
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    folder, port = sys.argv[1], int(sys.argv[2])
    with http.server.ThreadingHTTPServer(('', port), functools.partial(Handler, directory=folder)) as server:
        print('serving %s on http://localhost:%d' % (folder, port), flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

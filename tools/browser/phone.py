"""Shared helpers: a phone-sized Chromium that plays the built single-file game.

Every request that is not to this machine is blocked, so a test never writes to the
real playtest database. Keep it that way.
"""
import json, math, os, re, socket, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DIST = os.path.join(ROOT, 'dist-playtest')
GAME = 'mold-city-playtest.html'
SHOTS = os.environ.get('SHOTS') or tempfile.mkdtemp(prefix='moldx-shots-')


def free_port():
    """A fixed port would let two checkouts tested side by side serve each other's build."""
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); return s.getsockname()[1]


class Phone:
    def __init__(self, port=None, init_script=None):
        port = port or free_port()
        if not os.path.exists(os.path.join(DIST, GAME)):
            sys.exit('Build first: npx vite build --config vite.playtest.config.ts && node inline.mjs')
        os.makedirs(SHOTS, exist_ok=True)
        self.web = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1', '-d', DIST],
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1)
        self.pw = sync_playwright().start()
        self.browser = self.pw.chromium.launch()
        self.ctx = self.browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                            has_touch=True, is_mobile=True)
        self.ctx.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
        if init_script:
            self.ctx.add_init_script(init_script)
        self.page = self.ctx.new_page()
        self.errors = []
        self.page.on('pageerror', lambda e: self.errors.append(str(e)[:300]))
        self.page.goto(f'http://127.0.0.1:{port}/{GAME}')
        self.page.wait_for_timeout(1200)

    def close(self):
        self.browser.close(); self.pw.stop(); self.web.terminate()

    def wait(self, ms): self.page.wait_for_timeout(ms)
    def text(self): return self.page.inner_text('body').replace('\n', ' | ')
    def shot(self, name): self.page.screenshot(path=os.path.join(SHOTS, name + '.png'))
    def tap(self, x, y, wait=400): self.page.touchscreen.tap(x, y); self.wait(wait)

    def consent(self):
        self.page.locator('input[type=checkbox]').check()
        self.page.get_by_role('button', name='Start', exact=True).click()
        self.wait(2500)

    def button(self, pattern, wait=700):
        b = self.page.get_by_role('button', name=re.compile(pattern))
        if not b.count():
            raise AssertionError(f'no button matching {pattern!r}. On screen: {self.text()[:300]}')
        b.first.click(timeout=4000); self.wait(wait)

    def primary(self, want):
        """Presses the hex card's big button if it offers `want` (CLAIM, CONQUER, ATTACK)."""
        b = self.page.locator('[data-action=primary]')
        if b.count() and want in b.first.inner_text() and b.first.is_enabled():
            # The game ignores a second tap for 650 ms so a double tap cannot buy a building.
            b.first.click(); self.wait(500); return True
        return False

    def end_turn(self, wait=3500): self.button('^END TURN', wait)

    def state(self):
        raw = self.page.evaluate("localStorage.getItem('mold-city-saves-v1')")
        return json.loads(raw)['autosave']['state']


def hex_xy(q, r, cx=195, cy=422, dq=0, dr=0):
    """Screen position of a hex when hex (dq, dr) sits at the centre of the phone."""
    q, r = q - dq, r - dr
    return cx + math.sqrt(3) * 25 * (q + r / 2), cy + 37.5 * r


def neighbours(k):
    q, r = map(int, k.split(','))
    return [f'{q+a},{r+b}' for a, b in ((1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1))]

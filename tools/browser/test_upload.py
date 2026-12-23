"""Do a tester's game and survey reach the database, and can the owner get them out?

Plays against a Firestore emulator on this machine, loaded with the real firestore.rules. Needs Java 21+.
The emulator (about 120 MB) is downloaded once to ~/.cache/moldx, or set FIRESTORE_EMULATOR_JAR.

Never point this at the real project. The build below throws without an emulator port, and guard() aborts
every request that is not to 127.0.0.1. Keep both: browser flags such as --host-resolver-rules do nothing
when the machine has a proxy.
"""
import base64, csv, hashlib, io, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright
from phone import ROOT, free_port

JAR_URL = 'https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.20.2.jar'
JAR_SHA = '4a117fc297b1441eac1b7756e80442e86ef88865b9e3caf6f59eabf83da574f8'
OUT = tempfile.mkdtemp(prefix='moldx-upload-')
RULES = os.path.join(ROOT, 'firestore.rules')
CFG = json.load(open(os.path.join(ROOT, 'firebase-applet-config.json')))
DOCS = f"/v1/projects/{CFG['projectId']}/databases/{CFG['firestoreDatabaseId']}/documents"
OWNER = re.search(r"token\.email == '([^']+)'", open(RULES).read()).group(1)
LOCAL = re.compile(r'http://127\.0\.0\.1:\d+/|data:|blob:')
STUCK = '=SUM(A1), "quotes", עברית 🍞\nnew line'
# Shorter waits between the rival's moves, a tester past the tutorial, and the "Next turn x10" button
SETUP = """const st = window.setTimeout; window.setTimeout = (f, d, ...a) => st(f, d > 0 && d <= 6000 ? d / 6 : d, ...a);
localStorage.setItem('mold_city_tutorial_completed_v1', '1'); localStorage.setItem('mold_city_dev_mode_v1', '1');"""


def emulator_jar():
    jar = os.environ.get('FIRESTORE_EMULATOR_JAR') or os.path.expanduser('~/.cache/moldx/' + JAR_URL.split('/')[-1])
    if not os.path.exists(jar):
        os.makedirs(os.path.dirname(jar), exist_ok=True)
        print('Downloading the Firestore emulator...', flush=True)
        urllib.request.urlretrieve(JAR_URL, jar + '.part')
        if hashlib.sha256(open(jar + '.part', 'rb').read()).hexdigest() != JAR_SHA:
            sys.exit('NOT RUN: the emulator download does not match its checksum')
        os.rename(jar + '.part', jar)
    return jar


def rest(path, token=None):
    req = urllib.request.Request(f'http://127.0.0.1:{EMU}{path}', headers={'Authorization': f'Bearer {token}'} if token else {})
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        return e.code


def database():
    """Every record as the database holds it, oldest first. 'owner' is the emulator's skip-the-rules token."""
    docs = rest(DOCS + '/games?pageSize=300', 'owner').get('documents', [])
    recs = [json.loads(d['fields']['json']['stringValue']) for d in docs]
    return sorted(recs, key=lambda r: r['startedAt'])


def guard(ctx):
    ctx.route('**/*', lambda r: r.continue_() if LOCAL.match(r.request.url) else r.abort())
    return ctx


class Tester:
    def __init__(self, browser, setup=SETUP, hash=''):
        self.ctx = guard(browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True,
                                             accept_downloads=True, service_workers='block'))
        self.ctx.add_init_script(setup)
        self.url = f'http://127.0.0.1:{WEB}/index.html?emu={EMU}{hash}'
        self.open()

    def open(self):
        self.page = self.ctx.new_page()
        self.page.on('pageerror', lambda e: errors.append(str(e)[:300]))
        self.page.goto(self.url); self.wait(1000)

    def wait(self, ms): self.page.wait_for_timeout(ms)
    def press(self, name, wait=500): self.page.get_by_role('button', name=name, exact=True).first.click(timeout=5000); self.wait(wait)
    def until(self, check, seconds=15):
        # Never time.sleep here: uploads pass through guard(), which only works while Playwright is waiting
        for _ in range(seconds * 5):
            if check(): return True
            self.wait(200)
        return False

    def toast(self): t = self.page.locator('[role=status]'); return t.first.inner_text() if t.count() else ''
    def question(self): t = self.page.locator('[aria-labelledby=survey-v2-title]'); return t.inner_text().split('\n')[0] if t.count() else ''

    def start(self, turns=2):
        self.page.locator('input[type=checkbox]').check(); self.press('Start'); self.press('START', 1200)
        for _ in range(turns): self.page.get_by_role('button', name=re.compile('^END TURN')).first.click(); self.wait(900)

    def finish_game(self):
        for _ in range(7):
            b = self.page.get_by_role('button', name='Next turn x10')
            if not b.count() or b.first.is_disabled(): break
            b.first.click(); self.wait(400)
        self.wait(400); self.press('Next')

    def answer(self, first=1, last=13):
        survey = self.page.locator('[aria-labelledby=survey-v2-title]')  # the result screen behind it has a Next too
        for q in range(first, last + 1):
            if q == 1: survey.get_by_role('button', name='6', exact=True).click()
            if q == 5: self.page.locator('#survey-stuck').fill(STUCK)
            if q == 13: self.page.locator('#survey-else').fill('+done')
            survey.get_by_role('button', name='Done' if q == 13 else 'Next', exact=True).click(timeout=5000); self.wait(80)


def owner_login():
    """A signed-in owner for the admin page. The emulator accepts unsigned tokens; the real database does not."""
    part = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    now = int(time.time())
    claims = {'iss': f"https://securetoken.google.com/{CFG['projectId']}", 'aud': CFG['projectId'], 'sub': 'owner', 'user_id': 'owner',
              'iat': now, 'exp': now + 3600, 'email': OWNER, 'email_verified': True, 'firebase': {'sign_in_provider': 'google.com'}}
    user = {'uid': 'owner', 'email': OWNER, 'emailVerified': True, 'isAnonymous': False, 'providerData': [], 'apiKey': CFG['apiKey'], 'appName': '[DEFAULT]',
            'stsTokenManager': {'refreshToken': 'x', 'accessToken': f"{part({'alg': 'none', 'typ': 'JWT'})}.{part(claims)}.", 'expirationTime': (now + 3600) * 1000}}
    return f"localStorage.setItem('firebase:authUser:{CFG['apiKey']}:[DEFAULT]', {json.dumps(json.dumps(user))});"


if not shutil.which('java'): sys.exit('NOT RUN: Java is missing, the Firestore emulator needs it')
jar, EMU, WEB, res, errors = emulator_jar(), free_port(), free_port(), {}, []
subprocess.run(['npx', 'vite', 'build', '--config', 'tools/browser/vite.emulator.config.ts', '--outDir', OUT, '--emptyOutDir', '--logLevel', 'error'], cwd=ROOT, check=True)
log = open(os.path.join(OUT, 'emulator.log'), 'w')
emu = subprocess.Popen(['java', '-jar', jar, '--host', '127.0.0.1', '--port', str(EMU), '--rules', RULES], stdout=log, stderr=log)
web = subprocess.Popen([sys.executable, '-m', 'http.server', str(WEB), '--bind', '127.0.0.1', '-d', OUT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    def up():
        try: urllib.request.urlopen(f'http://127.0.0.1:{EMU}/', timeout=1); return True
        except OSError: return False
    for _ in range(80):
        if up(): break
        time.sleep(.5)
    else: sys.exit('NOT RUN: the emulator did not start\n' + open(log.name).read()[-1500:])
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        # 1. A whole game and survey, online. It is known from the first moment and complete at the end.
        t = Tester(b); t.start(turns=0)
        res['uploaded_from_the_start'] = t.until(lambda: len(database()) == 1)
        t.finish_game(); t.answer(); res['says_saved'] = t.until(lambda: 'saved' in t.toast())
        r = database()[0]; res['online'] = [r['status'], r['survey']['answeredCount'], r['survey']['stuckMoment'] == STUCK]
        # 2. The connection drops before the end; the message must not claim success; the data follows later.
        t = Tester(b); t.start(); t.ctx.set_offline(True); t.finish_game(); t.answer(); t.wait(2500)
        res['offline_message'] = t.toast()
        t.ctx.set_offline(False); t.until(lambda: 'saved' in t.toast(), 20)
        res['back_online'] = [t.toast(), database()[1]['survey']['answeredCount']]
        # 3. Offline and the tab closed: it goes up on the next visit.
        t = Tester(b); t.start(); t.ctx.set_offline(True); t.finish_game(); t.answer(); t.page.close()
        t.ctx.set_offline(False); t.open(); res['next_visit'] = t.until(lambda: 'survey' in database()[2])
        # 4. The tab reloads in the middle of the survey: answers so far are safe, and it goes on from there.
        t = Tester(b); t.start(turns=1); t.finish_game(); t.answer(last=6)
        res['half_a_survey'] = t.until(lambda: database()[3].get('survey', {}).get('unfinishedAt') == 7)
        t.page.reload(); t.wait(1200); res['asked_again_at'] = t.question()
        if t.question(): t.answer(first=7)
        res['then_finished'] = t.until(lambda: (lambda sv: sv.get('answeredCount') == 3 and 'unfinishedAt' not in sv)(database()[3].get('survey', {})))
        t.page.reload(); t.wait(1200); res['asked_once_more'] = t.question()
        # 5. Someone who just closes the tab, and the owner's export of all five.
        t = Tester(b); t.start(); t.page.close()
        res['strangers_can_read'] = rest(DOCS + '/games') != 403
        t = Tester(b, setup=owner_login(), hash='#admin')
        with t.page.expect_download(timeout=15000) as d: t.page.get_by_role('button', name=re.compile('CSV')).click()
        rows = list(csv.DictReader(io.StringIO(open(d.value.path(), encoding='utf-8-sig', newline='').read())))[::-1]
        res['csv'] = [[x.get('record'), x.get('survey'), x['status']] for x in sorted(rows, key=lambda x: x['gameId'])]
        res['csv_text'] = [rows[0]['stuckMoment'] == "'" + STUCK, rows[0]['anythingElse']]
        res['errors'] = errors
        b.close()
finally:
    web.terminate(); emu.terminate(); emu.wait(20)
print(json.dumps(res, indent=1, ensure_ascii=False))
done = ['game', 'done', 'finished']
want = {'uploaded_from_the_start': True, 'says_saved': True, 'online': ['finished', 3, True],
        'offline_message': 'Sending your answers. Keep this page open.', 'back_online': ['Thanks! Your game was saved.', 3], 'next_visit': True,
        'half_a_survey': True, 'asked_again_at': 'Question 7 of 13', 'then_finished': True, 'asked_once_more': '', 'strangers_can_read': False,
        'csv': [done, done, done, done, ['game', 'none', 'in_progress']], 'csv_text': [True, "'+done"], 'errors': []}
bad = {k: res.get(k) for k, v in want.items() if res.get(k) != v}
print('FAIL ' + json.dumps(bad, ensure_ascii=False) if bad else 'PASS')
sys.exit(1 if bad else 0)

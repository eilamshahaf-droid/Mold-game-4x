"""The tester's path: consent, End test + survey, a finished game, survey once only. Blocks every outside request."""
import json, sys, subprocess, time, os, tempfile
from playwright.sync_api import sync_playwright
from phone import free_port
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DIST = os.path.join(ROOT, 'dist-playtest')
OUT = os.environ.get('SHOTS') or tempfile.mkdtemp(prefix='moldx-shots-'); os.makedirs(OUT, exist_ok=True)
PORT = free_port()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '-d', DIST],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = {}
URL = f'http://127.0.0.1:{PORT}/mold-city-playtest.html'

def games(page):
    raw = page.evaluate("localStorage.getItem('mold_city_playtest_games_v1')")
    data = json.loads(raw) if raw else []
    return data if isinstance(data, list) else data.get('games', data)

def fill_survey(page, tag, shots):
    seen = []
    for i in range(13):
        title = page.locator('#survey-v2-title').inner_text()
        seen.append(title)
        if i in shots:
            page.screenshot(path=f'{OUT}/{tag}_q{i+1}.png')
        if i == 0: page.get_by_role('button', name='6', exact=True).click()
        if i == 1: page.get_by_role('button', name='3', exact=True).click()
        if i == 2:
            page.get_by_role('button', name='Partly', exact=True).click()
            page.locator('#survey-win').fill('Take more land than the rival')
        if i == 3:
            page.get_by_role('button', name='Buildings: 4 of 5').click()
            page.get_by_role('button', name="Didn't notice it").nth(5).click()
        if i == 4: page.locator('#survey-stuck').fill('=SUM(A1) tried to attack, "quotes", and a\nnew line')
        if i == 6: page.get_by_role('button', name='Too hard', exact=True).click()
        if i == 7:
            page.get_by_role('button', name='2', exact=True).click()
            page.locator('#survey-unfair').fill('It got more sugar than me')
        if i == 8: page.get_by_role('button', name='About right', exact=True).click()
        if i == 11: page.get_by_role('button', name='5', exact=True).click()
        if i in shots:
            page.screenshot(path=f'{OUT}/{tag}_q{i+1}b.png')
        page.locator('[aria-labelledby=survey-v2-title]').get_by_role('button', name='Done' if i == 12 else ('Skip' if i in (5, 9, 10, 12) else 'Next'), exact=True).click()
        page.wait_for_timeout(150)
    return seen

try:
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
        ctx.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
        ctx.add_init_script("try{localStorage.setItem('mold_city_tutorial_completed_v1','1');localStorage.setItem('mold_city_dev_mode_v1','1')}catch(e){}")
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)[:300]))
        page.goto(URL); page.wait_for_timeout(1200)
        page.locator('input[type=checkbox]').check()
        page.get_by_role('button', name='Start', exact=True).click()
        page.wait_for_timeout(800)
        res['lands_on_setup'] = 'CHOOSE YOUR MOLD' in page.inner_text('body')
        page.get_by_role('button', name='START', exact=True).click()
        page.wait_for_timeout(4500)
        sk = page.get_by_role('button', name='NOPE')
        res['skip_tutorial_available'] = sk.count()
        if sk.count(): sk.first.click(); page.wait_for_timeout(600)
        body = page.inner_text('body')
        res['tip_after_skip'] = 'Got it' in body
        # ---- A. End test from the menu
        page.screenshot(path=f'{OUT}/A_pre.png')
        page.get_by_role('button', name='Menu', exact=True).click(timeout=5000); page.wait_for_timeout(600)
        page.screenshot(path=f'{OUT}/A_menu.png')
        mb = page.inner_text('body')
        res['menu_has_field_guide'] = 'Field Guide' in mb
        res['menu_has_how_to_play'] = 'How to Play' in mb
        page.get_by_role('button', name='End test', exact=True).click(); page.wait_for_timeout(700)
        res['A_end_test_asks_first'] = page.locator('#survey-v2-title').count() == 0
        page.get_by_role('button', name='Sure? End it', exact=True).click(); page.wait_for_timeout(500)
        res['A_titles'] = fill_survey(page, 'A', {0, 2, 3, 7})
        page.wait_for_timeout(1200)
        res['A_back_on_setup'] = 'CHOOSE YOUR MOLD' in page.inner_text('body')
        g = games(page)
        rec = g[-1]['record']
        res['A_status'] = rec['status']
        res['A_survey'] = rec.get('survey')
        res['A_events_tail'] = [(e['type'], e.get('detail')) for e in rec['events'][-2:]]
        res['survey_done_flag'] = page.evaluate("localStorage.getItem('moldx_playtest_survey_done_v2')")
        # ---- B. survey already answered: a finished game must NOT reopen it
        page.get_by_role('button', name='START', exact=True).click(); page.wait_for_timeout(4500)
        sk = page.get_by_role('button', name='NOPE')
        if sk.count(): sk.first.click(); page.wait_for_timeout(500)
        for k in range(6):
            nb = page.get_by_role('button', name='Next turn x10')
            if nb.count() == 0 or nb.first.is_disabled(): break
            nb.first.click(); page.wait_for_timeout(700)
        page.wait_for_timeout(1500)
        body = page.inner_text('body')
        res['B_game_over'] = ('Victory' in body) or ('Defeat' in body)
        res['B_survey_reopened'] = page.locator('#survey-v2-title').count()
        # ---- C. fresh tester: finished game opens the survey by itself
        page.evaluate("localStorage.removeItem('moldx_playtest_survey_done_v2')")
        page.reload(); page.wait_for_timeout(1500)
        page.get_by_role('button', name='START', exact=True).click(); page.wait_for_timeout(4500)
        sk = page.get_by_role('button', name='NOPE')
        if sk.count(): sk.first.click(); page.wait_for_timeout(500)
        for k in range(6):
            nb = page.get_by_role('button', name='Next turn x10')
            if nb.count() == 0 or nb.first.is_disabled(): break
            nb.first.click(); page.wait_for_timeout(700)
        page.wait_for_timeout(1500)
        page.screenshot(path=f'{OUT}/C_over.png')
        res['C_survey_covers_result'] = page.locator('#survey-v2-title').count()
        page.locator('[aria-labelledby=game-over-title]').get_by_role('button', name='Next', exact=True).click(timeout=4000); page.wait_for_timeout(500)
        res['C_survey_auto_opened'] = page.locator('#survey-v2-title').count()
        if res['C_survey_auto_opened']:
            page.screenshot(path=f'{OUT}/C_q1.png')
            fill_survey(page, 'C', set())
            page.wait_for_timeout(800)
            body = page.inner_text('body')
            res['C_game_over_panel_after'] = ('Victory' in body) or ('Defeat' in body)
            page.screenshot(path=f'{OUT}/C_end.png')
            rec = games(page)[-1]['record']
            res['C_status'] = rec['status']; res['C_endedBy'] = rec['survey'].get('endedBy')
            res['C_meta'] = {k: rec.get(k) for k in ('playerMold','difficulty','map','endTurn','totalMinutes','winner','reason')}
            res['C_events_tail'] = [(e['type'], e.get('detail')) for e in rec['events'][-2:]]
        res['errors'] = errs
        b.close()
finally:
    srv.terminate()
print(json.dumps(res, indent=1, ensure_ascii=False))
want = {'A_back_on_setup': True, 'B_game_over': True, 'B_survey_reopened': 0,
        'C_survey_covers_result': 0, 'C_survey_auto_opened': 1, 'errors': []}
bad = {k: res.get(k) for k, v in want.items() if res.get(k) != v}
print('Screenshots:', OUT)
print('FAIL ' + json.dumps(bad) if bad else 'PASS')
sys.exit(1 if bad else 0)

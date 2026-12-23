"""A simple bot plays one full Easy game on the real board through taps.

It is a crash and flow test, not a balance test: the bot ignores the front.
Usage: python3 tools/browser/play_full_game.py [max seconds = 420]
"""
import sys, time
from phone import Phone, SHOTS, hex_xy, neighbours as nb

limit = float(sys.argv[1]) if len(sys.argv) > 1 else 420
p = Phone(port=8794, init_script="try{localStorage.setItem('mold_city_tutorial_completed_v1','1')}catch(e){}")
page, cam = p.page, [0, 0]
VALUE = {'seed_hills': 3, 'crumb': 2, 'marsh': 1.8, 'flour_dunes': .6, 'morsel': 9}

def hexes(): return {h['key']: h for h in p.state()['hexes']}

def drag(dx, dy):
    cdp = p.ctx.new_cdp_session(page); x, y = 195, 420
    send = lambda t, pts: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': pts})
    send('touchStart', [{'x': x, 'y': y}])
    for i in range(1, 9): send('touchMove', [{'x': x + dx * i / 8, 'y': y + dy * i / 8}]); p.wait(16)
    p.wait(120); send('touchEnd', []); p.wait(300)
    cam[0] += dx; cam[1] += dy

def tap(k):
    q, r = map(int, k.split(','))
    at = lambda: tuple(a + b for a, b in zip(hex_xy(q, r, dq=home[0], dr=home[1]), cam))
    x, y = at()
    for _ in range(8):
        if 30 < x < 360 and 200 < y < 520: break
        drag(max(-150, min(150, 195 - x)), max(-180, min(180, 360 - y))); x, y = at()
    p.tap(x, y, 380)

def turn():
    h, s, log = hexes(), p.state(), []
    own = [k for k in h if h[k]['owner'] == 'player']; mine = set(own)
    for w in s['swarms'] + s['nests']:
        if any(n in mine for n in nb(w['key'])) and p.state()['resources']['sugar'] > 8:
            tap(w['key'])
            for _ in range(4):
                if not p.primary('ATTACK'): break
                log.append('hit')
    free = [k for k in own if not h[k]['district'] and not h[k]['isCapital']]; built = len(own) - 1 - len(free)
    if free and built < len(own) // 5:
        want = 'Dew Tap' if s['resources']['moisture'] < 9 else ('Spore Head' if built % 3 == 1 else 'Pin Forest')
        tap(free[0]); b = page.locator('[data-build=grid] button', has_text=want)
        if b.count() and b.first.is_enabled(): b.first.click(); p.wait(400); log.append(want)
    for k in [k for k in h if h[k]['owner'] == 'rival' and sum(n in mine for n in nb(k)) >= 2][:6]:
        tap(k)
        if p.primary('CONQUER'): log.append('CONQUER')
    for _ in range(7):
        h = hexes(); mine = {k for k in h if h[k]['owner'] == 'player'}
        f = [k for k in h if h[k]['owner'] is None and h[k]['terrain'] in VALUE and any(n in mine for n in nb(k))]
        if not f: break
        tap(max(f, key=lambda k: VALUE[h[k]['terrain']] + .35 * sum(n in mine for n in nb(k))))
        if not p.primary('CLAIM'): break
        log.append('claim')
    ev = page.locator('button', has_text='EVOLVE').first
    if 'ready' in ev.inner_text():
        ev.click(); p.wait(500); node = page.locator('[data-node-state=can_buy]')
        if node.count():
            node.first.click(); p.wait(300); page.locator('[data-action=evolve]').first.click(); p.wait(400); log.append('EVOLVE')
        page.keyboard.press('Escape'); p.wait(200)
        c = page.get_by_role('button', name='Close Evolution')
        if c.count(): c.first.click(); p.wait(250)
    h, s = hexes(), p.state()
    print(f"turn {s['turn']:2}  me {sum(x['owner'] == 'player' for x in h.values()):3}  rival {sum(x['owner'] == 'rival' for x in h.values()):3}  {s['resources']}  {' '.join(log)}", flush=True)
    if s['turn'] % 10 == 0: p.shot(f"game_t{s['turn']}")
    p.end_turn(3300)

try:
    page.locator('input[type=checkbox]').check(); page.get_by_role('button', name='Start', exact=True).click(); p.wait(900)
    page.get_by_role('button', name='START', exact=True).click(); p.wait(4200)
    s = p.state(); home = (s['playerCapitalCoord']['q'], s['playerCapitalCoord']['r'])
    t0 = time.time()
    while time.time() - t0 < limit and not p.state()['isGameOver']: turn()
    s = p.state(); p.shot('game_end')
    print('game over:', s['isGameOver'], 'winner:', s.get('winner'), 'reason:', s.get('gameOverReason'), '| page errors:', p.errors)
    print('Screenshots:', SHOTS)
    sys.exit(1 if p.errors else 0)
finally:
    p.close()

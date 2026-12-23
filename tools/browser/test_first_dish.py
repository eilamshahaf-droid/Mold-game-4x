"""Plays the whole tutorial (First Dish) through the real UI, from consent to the win."""
from phone import Phone, SHOTS, hex_xy

p = Phone()
n = 0
seen = []

def step(name):
    global n
    n += 1
    p.shot(f'dish_{n:02d}_{name}')
    g = p.page.locator('[aria-label^="First Dish"] p')
    goal = g.inner_text() if g.count() else None
    seen.append(goal); print(f'{name:12} -> {goal}')

def tap(k, wait=600): p.tap(*hex_xy(*map(int, k.split(','))), wait)
def won(): return 'The dish is yours' in p.text()

try:
    p.consent(); step('start')
    before = seen[-1]; tap('3,3'); step('wrong_tap'); assert seen[-1] == before, 'a wrong tap moved the tutorial on'
    for k in ('-1,1', '0,1', '1,2'): tap(k); p.button('^CLAIM')
    step('grown'); p.end_turn(); step('income')
    tap('0,2'); p.button('Pin Forest', 1200); step('built')
    p.button('EVOLVE', 900); p.button('^Crumb')
    p.page.locator('[data-action=evolve]').first.click(timeout=3000); p.wait(1500); step('evolved')
    p.end_turn(); step('met')
    tap('1,1'); p.button('^CONQUER', 1500); step('conquered')
    yeast = lambda: (p.page.locator('button', has_text='YEAST').first.click(timeout=3000), p.wait(700))
    yeast(); tap('1,0', 1500); step('leech')
    yeast(); tap('1,1', 1500); step('shield')
    CQ = ['2,-3', '1,0', '1,-1', '2,-1', '1,-2', '2,-2', '1,-3', '3,-3']
    CL = ['-1,0', '0,0', '2,0', '0,-1', '-1,-1', '0,-2', '3,-2', '3,-1', '4,-3', '2,-4', '3,-4', '1,-4', '0,-3', '2,1']
    for turn in range(14):
        for k in CQ:
            tap(k, 380)
            if p.primary('CONQUER'): break
        if won(): break
        for k in CL: tap(k, 380); p.primary('CLAIM')
        if won(): break
        p.end_turn(1500)
    p.wait(600); step('won'); assert won(), 'the tutorial was not won in 14 turns'
    # Whoever reloads on this card instead of pressing its button must not get the tutorial again
    assert p.page.evaluate("localStorage.getItem('mold_city_tutorial_completed_v1')") == '1'
    p.button('Play a full game', 900); step('setup')
    assert not p.errors, p.errors
    print(f'PASS  won on free turn {turn + 1}. Screenshots: {SHOTS}')
finally:
    p.close()

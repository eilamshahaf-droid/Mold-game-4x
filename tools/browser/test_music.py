"""The music follows the settings and the match: starts after a tap, stops when hidden, off, or the game ends."""
import re
from phone import Phone, SHOTS

SPY = """
try{localStorage.setItem('mold_city_tutorial_completed_v1','1');localStorage.setItem('mold_city_dev_mode_v1','1')}catch(e){}
(() => { const A = window.AudioContext; window.notes = 0;
  window.AudioContext = class extends A { constructor(){ super(); window.ac = this; }
    createOscillator(){ window.notes++; return super.createOscillator(); } }; })();
"""
p = Phone(init_script=SPY)
page = p.page
notes = lambda: page.evaluate('window.notes')
state = lambda: page.evaluate('window.ac ? window.ac.state : null')

def grew(ms=4000):
    a = notes(); p.wait(ms); return notes() - a

def hide(on):
    page.evaluate("""h => { Object.defineProperty(document, 'hidden', {configurable: true, get: () => h});
        document.dispatchEvent(new Event('visibilitychange')); }""", on)
    p.wait(500)

try:
    assert state() is None, 'audio started before any tap'
    page.locator('input[type=checkbox]').check(); page.get_by_role('button', name='Start', exact=True).click(); p.wait(900)
    assert state() == 'running' and grew(9000) > 0, 'no music on the setup screen'
    page.get_by_role('button', name='START', exact=True).click(); p.wait(4500)
    assert grew(9000) > 0, 'no music in the match'
    hide(True); assert state() == 'suspended' and grew(3000) == 0, 'music went on in the background'
    # Stands in for a rival that finishes its turn while the phone is in a pocket. Not a tap: a tap may wake the audio
    a = notes(); page.get_by_role('button', name=re.compile('^END TURN')).first.evaluate('b => b.click()'); p.wait(2500)
    assert state() == 'suspended' and notes() == a, 'a move woke the audio in the background'
    hide(False); assert state() == 'running', 'audio did not come back'
    # A phone call: the audio stops and will not resume. Moves must not pile up and burst out together after it
    page.evaluate("() => { window.resume0 = ac.resume; ac.resume = () => Promise.resolve(); return ac.suspend(); }")
    a = notes(); p.end_turn(2500); p.end_turn(2500); assert notes() == a, 'moves piled up during a phone call'
    page.evaluate("() => { ac.resume = window.resume0; return ac.resume(); }"); assert grew(9000) > 0, 'no music after the call'
    page.get_by_role('button', name='Menu', exact=True).click(); p.wait(500); p.shot('music_menu')
    row = lambda n: page.get_by_role('switch', name=n)
    row('Music').click(); p.wait(600); assert grew() == 0, 'Music: off still plays'
    row('Music').click(); assert grew(9000) > 0, 'Music: on does not play'
    row('Sound').click(); p.wait(600); assert row('Music').count() == 0 and grew() == 0, 'Sound: off still plays music'
    row('Sound').click(); p.wait(300); assert row('Music').count() == 1
    page.get_by_role('button', name='Close menu').click(); p.wait(400)
    # Moves are played by the same instrument, also when the music is off
    page.evaluate("localStorage.setItem('moldx_music_v1', 'off')"); page.reload(); p.wait(1500)
    page.get_by_role('button', name=re.compile('^(CONTINUE|Continue|START)')).first.click(); p.wait(4500)
    assert grew(3000) == 0, 'music plays although it is off'
    a = notes(); p.end_turn(1500); assert notes() > a, 'END TURN is silent when the music is off'
    page.get_by_role('button', name='Menu', exact=True).click(); p.wait(500)
    row('Music').click(); page.get_by_role('button', name='Close menu').click(); p.wait(3000)
    for _ in range(6):
        nxt = page.get_by_role('button', name='Next turn x10')
        if not nxt.count() or nxt.first.is_disabled(): break
        nxt.first.click(); p.wait(900)
    assert p.state()['isGameOver']; p.wait(3500); assert grew() == 0, 'music plays over the end screen'
    assert not p.errors, p.errors
    print('PASS', notes(), 'oscillators. Screenshots:', SHOTS)
finally:
    p.close()

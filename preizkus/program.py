"""Pravi program Halo: hladen zagon s povezavo, klic z Chromom, zvonjenje pri zaprtem oknu, povezave halo://.
python3 preizkus/program.py <program> [naslov]     (SLIKE=mapa posnetkov zaslona, HALO_ARGS=dodatna stikala)"""
import asyncio, base64, json, os, random, shlex, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright
PROGRAM = shlex.split(sys.argv[1], posix=os.name != 'nt'); N = sys.argv[2] if len(sys.argv) > 2 else 'https://recihalo.web.app'
SLIKE = os.environ.get('SLIKE', '.'); V = 9377; izid = []
STIKALA = [f'--remote-debugging-port={V}', '--use-fake-device-for-media-stream', '--mute-audio'] + shlex.split(os.environ.get('HALO_ARGS', ''))
oznaka = lambda: ''.join(random.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(12))
lepo = lambda s: '-'.join((s[:4], s[4:8], s[8:]))
def preveri(kaj, ok, d=''): izid.append(bool(ok)); print('  OK  ' if ok else '  NE  ', kaj, d, flush=True)

GLASNOST = """async () => {
  const c = new AudioContext(); await c.resume(); let naj = 0;
  for (const a of document.querySelectorAll('audio')) {
    if (!a.srcObject || a.paused) continue;
    const n = c.createAnalyser(); n.fftSize = 2048; c.createMediaStreamSource(a.srcObject).connect(n);
    const p = new Float32Array(2048), od = performance.now();
    while (performance.now() - od < 2300) { n.getFloatTimeDomainData(p); for (const x of p) naj = Math.max(naj, Math.abs(x)); await new Promise(r => setTimeout(r, 30)); }
  }
  c.close(); return +naj.toFixed(3); }"""
ZVEZA = "() => document.querySelectorAll('.krog[data-id]').length === 1 && !document.querySelector('.krog.caka') && !!document.querySelector('#cas:not([hidden])')"

def povrsina(ime):
    """Koliko zaslona pokriva Halo (ozadje #f2f6fc), in posnetek zaslona."""
    from PIL import ImageGrab
    s = ImageGrab.grab().convert('RGB'); s.save(os.path.join(SLIKE, ime + '.png'))
    t = s.resize((320, 200), 0).tobytes(); return sum(abs(t[i] - 242) < 3 and abs(t[i + 1] - 246) < 3 and abs(t[i + 2] - 252) < 3 for i in range(0, len(t), 3)) / 64000
def zapri_okno(pid):
    """Isto kot klik na križec: okno dobi prošnjo, naj se zapre."""
    import ctypes as c
    if os.name == 'nt':
        u = c.windll.user32; P = c.WINFUNCTYPE(c.c_bool, c.c_void_p, c.c_void_p)
        def ena(h, _):
            n = c.c_ulong(); u.GetWindowThreadProcessId(c.c_void_p(h), c.byref(n))
            if n.value == pid and u.IsWindowVisible(c.c_void_p(h)): u.PostMessageW(c.c_void_p(h), 0x10, None, None)
            return True
        return u.EnumWindows(P(ena), None)
    from Xlib import X, display, protocol
    d = display.Display(); prosi, zapri = d.intern_atom('WM_PROTOCOLS'), d.intern_atom('WM_DELETE_WINDOW')
    def isci(w):
        for o in w.query_tree().children:
            if o.get_attributes().map_state == X.IsViewable and 'Halo' in str(o.get_wm_name()) + str(o.get_full_text_property(d.intern_atom('_NET_WM_NAME'))):
                o.send_event(protocol.event.ClientMessage(window=o, client_type=prosi, data=(32, [zapri, X.CurrentTime, 0, 0, 0])))
            isci(o)
    isci(d.screen().root); d.sync()
async def cakaj_povrsino(ime, da, rok=8):
    od = time.time()
    while True:
        d = povrsina(ime)
        if (d > .1) == da or time.time() - od > rok: return d
        await asyncio.sleep(.4)

async def main():
    proc = None
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome', args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
        a = await (await b.new_context(locale='sl-SI', permissions=['microphone', 'camera'])).new_page()
        try:
            # Ana čaka v sobi, ki jo pozna Mihov brskalnik; Miha odpre sveže nameščen program s povezavo za prenos oseb.
            soba, soba2, miha = oznaka(), oznaka(), oznaka(); print('SOBE', soba, soba2, flush=True)
            await a.goto(f'{N}/{lepo(soba)}'); await a.fill('#ime', 'Ana'); await a.click('[data-d=vstopi]'); await a.wait_for_selector('main.klic', timeout=20000)
            prenos = 'halo://prenos/' + base64.urlsafe_b64encode(json.dumps([miha, 'Miha', [[soba, 'Anica']], 'modra', 'light']).encode()).decode().rstrip('=')
            od = time.time(); proc = subprocess.Popen(PROGRAM + STIKALA + [prenos])
            for _ in range(120):
                try: urllib.request.urlopen(f'http://127.0.0.1:{V}/json/version', timeout=2); break
                except OSError: await asyncio.sleep(.5)
            e = await pw.chromium.connect_over_cdp(f'http://127.0.0.1:{V}')
            for _ in range(60):
                p = next((s for k in e.contexts for s in k.pages if s.url.startswith(N)), None)
                if p: break
                await asyncio.sleep(.5)
            p.on('pageerror', lambda x: preveri('napaka v programu', False, str(x)[:200]))
            await p.wait_for_selector('#dohodni:not([hidden])', timeout=40000)
            preveri('sveže nameščen program dobi osebe in takoj zazvoni', 'Anica' in await p.inner_text('#dohodni'), f'({time.time() - od:.1f} s)')
            preveri('stran ve, da teče v programu', await p.evaluate('!!window.haloProgram && !window.require && !window.process'), await p.evaluate('haloProgram.razlicica + " " + haloProgram.sistem'))
            preveri('v programu ni gumba za namestitev', not await p.is_visible('.prenesi') and not await p.is_visible('#namesti'))
            preveri('okno je na zaslonu', (d := await cakaj_povrsino('1-zvoni', True)) > .1, f'{d:.0%}')
            await p.click('#dohodni [data-d=odpri]'); await asyncio.gather(p.wait_for_function(ZVEZA, timeout=20000), a.wait_for_function(ZVEZA, timeout=20000))
            g = await asyncio.gather(a.evaluate(GLASNOST), p.evaluate(GLASNOST)); preveri('klic med programom in Chromom, slišita se oba', min(g) > .02, str(g)); povrsina('2-klic')
            await asyncio.gather(p.click('#kamera'), a.click('#kamera')); await asyncio.gather(p.wait_for_selector('.slika video', timeout=12000), a.wait_for_selector('.slika video', timeout=12000)); await asyncio.sleep(2)
            v = [await x.evaluate("document.querySelector('.slika video').videoWidth") for x in (a, p)]; preveri('video med programom in Chromom', min(v) > 100, str(v)); povrsina('2-video')
            # Zapiranje okna med klicem vpraša, ne skrije okna s prižganim mikrofonom.
            zapri_okno(proc.pid); await p.wait_for_selector('dialog[open]', timeout=5000); preveri('zapiranje okna med klicem vpraša', (await p.inner_text('dialog h2')).endswith('?'))
            await p.click('dialog [data-d=koncaj]'); await a.wait_for_selector('main.konec', timeout=8000); preveri('konec pri obeh', await p.is_visible('main.konec')); await asyncio.sleep(1.5)
            # Zaprto okno: program teče naprej in ob klicu pride na zaslon.
            zapri_okno(proc.pid); d = await cakaj_povrsino('3-zaprto', False); preveri('zaprto okno izgine', d < .1, f'{d:.0%}')
            preveri('program teče naprej', proc.poll() is None)
            await a.click('[data-d=vstopi]'); od = time.time(); await p.wait_for_selector('#dohodni:not([hidden])', timeout=15000)
            d = await cakaj_povrsino('4-zvoni-iz-ozadja', True); preveri('klic odpre zaprto okno', d > .1, f'({time.time() - od:.1f} s, {d:.0%})')
            await a.wait_for_function("() => ['Zvoni pri drugem', 'Zvoni'].includes(document.querySelector('#naslov').textContent)", timeout=8000); preveri('klicatelj vidi, da zvoni', True, await a.inner_text('#naslov'))
            await p.click('#dohodni [data-d=odpri]'); await asyncio.gather(p.wait_for_function(ZVEZA, timeout=20000), a.wait_for_function(ZVEZA, timeout=20000))
            g = await asyncio.gather(a.evaluate(GLASNOST), p.evaluate(GLASNOST)); preveri('po oglasitvi se spet slišita oba', min(g) > .02, str(g))
            await a.click('.gumbi [data-d=koncaj]'); await p.wait_for_selector('main.konec', timeout=8000)
            # Pripomoček na namizju: svoje okno z imenikom, klic z enim klikom.
            await p.evaluate("location.hash = '#nastavitve'"); await p.goto(N + '/#nastavitve'); await p.wait_for_selector('#n-pripomocek'); await p.click('label:has(#n-pripomocek)'); w = None
            for _ in range(30):
                w = next((x for k in e.contexts for x in k.pages if 'pripomocek' in x.url), None)
                if w and await w.locator('[data-p=klic]').count(): break
                await asyncio.sleep(.4)
            preveri('pripomoček pokaže imenik', 'Anica' in await w.inner_text('ul')); await asyncio.sleep(1); povrsina('5-pripomocek')
            await w.click('[data-p=klic]'); await p.wait_for_selector('main.klic', timeout=10000); preveri('klik v pripomočku pokliče', 'Anica' in await p.inner_text('#naslov'), await p.inner_text('#naslov')); await a.wait_for_selector('#dohodni:not([hidden])', timeout=10000); await p.click('.gumbi [data-d=koncaj]'); await p.wait_for_selector('main.klic', state='detached', timeout=8000)
            await p.wait_for_timeout(3500); d = json.loads(await p.evaluate('haloProgram.podatki()')); preveri('imenik je tudi v datoteki programa', 'Anica' in d['halo-nedavni'])
            # Zaprto okno: sporočilo da obvestilo, z izklopljenimi stikali pa je mir.
            await p.goto(N + '/#nastavitve'); await p.reload(); await p.wait_for_selector('#n-klici'); await p.evaluate("window.o = []; window.Notification = class { constructor(n, x) { window.o.push(n + ': ' + x.body); } close() {} }; Object.defineProperty(document, 'hasFocus', { value: () => false })")
            await a.click('[data-d=pogovor] >> visible=true') if not await a.is_visible('.pisi textarea') else None
            pisi = lambda b: a.evaluate("async (b) => { const t = document.querySelector('.pisi textarea'); t.value = b; t.form.requestSubmit(); }", b)
            zapri_okno(proc.pid); await asyncio.sleep(1.5); await p.evaluate('window.o.length = 0'); await pisi('Pridi na kosilo'); await asyncio.sleep(2.5); o = await p.evaluate('window.o'); preveri('sporočilo pri zaprtem oknu da obvestilo', o == ['Anica: Pridi na kosilo'], str(o))
            await p.evaluate("for (const i of ['n-klici', 'n-sporocila']) document.getElementById(i).click()"); await asyncio.sleep(2); await p.evaluate('window.o.length = 0'); await pisi('Tega ni slišati'); await a.click('.glava .slusalka.polna'); await a.wait_for_selector('main.klic'); await asyncio.sleep(4)
            o, d = await p.evaluate('window.o'), povrsina('5-mir'); n = await a.inner_text('#naslov'); preveri('izklopljena klici in sporočila: ne zazvoni, okno ostane zaprto', not o and d < .1 and n not in ('Zvoni', 'Ringing'), f'{o} {d:.0%} {n}')
            await a.click('.gumbi [data-d=koncaj]'); await p.evaluate("for (const i of ['n-klici', 'n-sporocila']) document.getElementById(i).click()"); await asyncio.sleep(1)
            # Povezava halo:// iz brskalnika odpre že zagnan program.
            if os.name == 'nt' and os.environ.get('NAMESCEN'): os.startfile('halo://soba/' + lepo(soba2))
            else: subprocess.run(PROGRAM + STIKALA[1:] + ['halo://soba/' + lepo(soba2)], timeout=30, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            await p.wait_for_selector('main.vabilo', timeout=15000); preveri('povezava halo:// odpre sobo v istem programu', lepo(soba2) in p.url, p.url); await asyncio.sleep(1); povrsina('6-povezava')
        except Exception as x: preveri('preizkus se je ustavil', False, str(x)[:600]); povrsina('napaka')
        finally:
            if proc: proc.kill()
            await b.close()
    print(f'{sum(izid)}/{len(izid)}'); sys.exit(0 if izid and all(izid) else 1)
asyncio.run(main())

"""Objavljena stran v pogonu Safarija (iPhone in Mac): naloži se brez napak, nastavitve, imenik, povezava za namestitev, klic do čakanja."""
import asyncio, random, sys
from playwright.async_api import async_playwright
N = 'https://recihalo.web.app'; izid = []
def preveri(kaj, ok, d=''): izid.append(bool(ok)); print('  OK  ' if ok else '  NE  ', kaj, d, flush=True)
soba = ''.join(random.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(12))
# V preizkusu ni mikrofona in kamere, zato zvok naredi oscilator, sliko pa platno.
MEDIJ = """MediaDevices.prototype.getUserMedia = async (z) => { if (z.video) { const k = document.createElement('canvas'); k.width = 640; k.height = 480; const c = k.getContext('2d'); let n = 0; setInterval(() => { c.fillStyle = `hsl(${n += 9} 80% 50%)`; c.fillRect(0, 0, 640, 480); }, 60); return k.captureStream(20); }
  const a = new AudioContext(); const o = a.createOscillator(); const d = a.createMediaStreamDestination(); o.connect(d); o.start(); return d.stream; };"""
async def main():
    async with async_playwright() as pw:
        b = await pw.webkit.launch(); napake = []
        async def stran(ime, **o):
            k = await b.new_context(locale='sl-SI', **o); p = await k.new_page(); await p.add_init_script(MEDIJ); p.on('pageerror', lambda e: None if 'Importing a module' in str(e) else napake.append(f'{ime}: {e}')); return p   # uvoz modula prekine naslednji naslov
        t = await stran('iPhone', **{k: v for k, v in pw.devices['iPhone 14'].items() if k != 'default_browser_type'}); m = await stran('Mac', viewport={'width': 1280, 'height': 800})
        await t.goto(N); await t.wait_for_selector('main.domov', timeout=20000); await t.screenshot(path='slike/tel-domov.png'); preveri('iPhone: začetek', await t.is_visible('.veliki'))
        await t.goto(N + '/prenesi'); await t.wait_for_selector('main.prenos'); preveri('iPhone: koraki za namestitev', 'začetni zaslon' in await t.inner_text('main')); await t.screenshot(path='slike/tel-prenos.png')
        await t.goto(N + '/#nastavitve'); await t.reload(); await t.wait_for_selector('.vrsta'); await t.click('[data-barva-izbira=zelena]'); preveri('iPhone: barva', await t.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--barva').trim()") == '#0a6d37'); preveri('iPhone: nič čez rob', await t.evaluate('document.documentElement.scrollWidth <= innerWidth')); await t.screenshot(path='slike/tel-nastavitve.png')
        pov = f'{N}/{soba[:4]}-{soba[4:8]}-{soba[8:]}'; print('SOBE', soba)
        print(await t.evaluate('({ rtc: !!window.RTCPeerConnection, medij: !!navigator.mediaDevices, opus: !!window.AudioEncoder, ws: !!window.WebSocket })'))
        for p, ime in ((t, 'Ana'), (m, 'Miha')):
            p.on('console', lambda x: print('   ', x.type, x.text[:200], flush=True) if x.type in ('error', 'warning') else None)
            await p.goto(pov); await p.fill('#ime', ime); await p.click('[data-d=vstopi]')
            try: await p.wait_for_selector('main.klic', timeout=20000)
            except Exception: await p.screenshot(path=f'slike/ni-klica-{ime}.png'); preveri(f'{ime}: vstop', False, (await p.inner_text('main')).replace('\n', ' ')[:300])
        try:
            await asyncio.gather(*[p.wait_for_selector('.krog[data-id]:not(.caka)', timeout=25000) for p in (t, m)]); preveri('klic Safari in Safari', True, await t.inner_text('#podnaslov'))
            await m.click('#kamera'); await t.wait_for_selector('.slika video', timeout=12000); await asyncio.sleep(2); preveri('video v Safariju', await t.evaluate("document.querySelector('.slika video').videoWidth") > 100)
        except Exception as e: preveri('klic ali video', False, str(e)[:200] + ' | ' + (await t.inner_text('main')).replace('\n', ' ')[:200])
        await t.screenshot(path='slike/tel-klic.png'); await m.screenshot(path='slike/mac-klic.png')
        await t.click('.gumbi [data-d=koncaj]'); await asyncio.sleep(1); await t.goto(N); await t.wait_for_selector('#osebe li', timeout=8000); await t.screenshot(path='slike/tel-osebe.png'); preveri('iPhone: oseba ostane shranjena', 'Miha' in await t.inner_text('#osebe'), await t.inner_text('#osebe'))
        preveri('brez napak v strani', not napake, ' | '.join(napake)[:500]); await b.close()
    print(f'{sum(izid)}/{len(izid)}'); sys.exit(0 if all(izid) else 1)
asyncio.run(main())

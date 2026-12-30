"""Stara različica (gradnja/staro.js) se na zahtevo strani posodobi v novo in znova zažene. python3 preizkus/posodobitev.py <program>"""
import asyncio, builtins, functools, http.server, json, os, shlex, subprocess, sys, threading, time, urllib.request
from playwright.async_api import async_playwright
print = functools.partial(builtins.print, flush=True)
PROGRAM = shlex.split(sys.argv[1], posix=os.name != 'nt'); V = 9378; N = 'https://recihalo.web.app'; NT = os.name == 'nt'
NOVA = json.load(open('package.json', encoding='utf8'))['version']
class Tiho(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): print('   strežnik', a[1] if len(a) > 1 else a, flush=True)
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(Tiho, directory='izdelek')).serve_forever, daemon=True).start()
def namescena():
    if NT: return subprocess.run(['powershell', '-c', f"(Get-Item '{PROGRAM[0]}').VersionInfo.ProductVersion"], capture_output=True, text=True).stdout.strip()
    return subprocess.run(['dpkg-query', '-W', '-f', '${Version}', 'recihalo'], capture_output=True, text=True).stdout.strip()
def tece():
    if NT: return 'Halo.exe' in subprocess.run(['tasklist', '/FI', 'IMAGENAME eq Halo.exe'], capture_output=True, text=True).stdout
    return subprocess.run(['pgrep', '-f', '/opt/Halo/recihalo'], capture_output=True).returncode == 0
def prepoved():
    p = subprocess.run(['pgrep', '-o', '-f', '^/opt/Halo/recihalo'], capture_output=True, text=True).stdout.split()
    return [open(f'/proc/{x}/status').read().split('NoNewPrivs:')[1].split()[0] for x in p]
async def main():
    print('pred:', namescena()); subprocess.Popen(PROGRAM + [f'--remote-debugging-port={V}', '--mute-audio'], env={**os.environ, **({} if NT else {'WAYLAND_DISPLAY': 'wayland-preizkus'})})   # Wayland: program se zažene znova prek X11
    for _ in range(120):
        try: urllib.request.urlopen(f'http://127.0.0.1:{V}/json/version', timeout=2); break
        except OSError: await asyncio.sleep(.5)
    async with async_playwright() as pw:
        e = await pw.chromium.connect_over_cdp(f'http://127.0.0.1:{V}'); p = None
        while not p: p = next((s for k in e.contexts for s in k.pages if s.url.startswith(N) and 'pripomocek' not in s.url), None); await asyncio.sleep(.5)
        await p.wait_for_function('() => !!window.haloProgram'); print('program pravi:', await p.evaluate('haloProgram.razlicica'))
        p.on('console', lambda m: print('   ', m.text, flush=True) if m.text.startswith('posodobitev') else None)
        await p.evaluate("haloProgram.obPosodobitvi((s) => console.log('posodobitev', JSON.stringify(s))); haloProgram.posodobi()")
        od = time.time()
        def odprt():
            try: urllib.request.urlopen(f'http://127.0.0.1:{V}/json/version', timeout=2); return True
            except OSError: return False
        if not NT: print('prepoved novih pravic pred posodobitvijo:', prepoved())
        while odprt() and time.time() - od < 120: await asyncio.sleep(.5)
        print(f'stari se je zaprl po {time.time() - od:.0f} s')
    zadnje = None
    while (not namescena().startswith(NOVA) or not tece()) and time.time() - od < 150:
        z = (namescena(), tece(), subprocess.run('tasklist' if NT else ['ps', '-e'], capture_output=True, text=True).stdout.lower().count('halo'))
        if z != zadnje: print('  ', round(time.time() - od), 's', z); zadnje = z
        await asyncio.sleep(1)
    await asyncio.sleep(3); ok = namescena().startswith(NOVA) and tece()
    if not NT: v = prepoved(); print('prepoved novih pravic po posodobitvi:', v); ok = ok and v == ['0']; print(open(os.path.expanduser('~/.config/Halo/posodobitev.log')).read()[-1500:])
    print('po:', namescena(), '| teče:', tece(), f'| {time.time() - od:.0f} s'); print('  OK   posodobitev' if ok else '  NE   posodobitev'); os._exit(0 if ok else 1)
asyncio.run(main())

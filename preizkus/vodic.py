"""Slike za navodila: kaj človek res vidi na Windowsu, ko odpre povezavo za namestitev."""
import ctypes, glob, os, subprocess, time
from PIL import ImageGrab
u = ctypes.windll.user32; u.SetProcessDPIAware()
J = os.environ.get('JEZIK', 'sl'); LJ = {'sl': 'sl', 'en': 'en-US'}[J]
D = os.path.expandvars(r'%USERPROFILE%\Downloads'); N = 'https://recihalo.web.app/' + ('prenesi' if os.environ.get('JEZIK', 'sl') == 'sl' else 'download')
def slika(ime): ImageGrab.grab().save(f'slike/{ime}.png'); print(ime, flush=True)
def pomanjsaj():
    # Črno okno gostitelja ni del slike.
    subprocess.run(['powershell', '-c', '(New-Object -ComObject Shell.Application).MinimizeAll()']); time.sleep(1.5)
def klik(x, y): u.SetCursorPos(x, y); time.sleep(.2); u.mouse_event(2, 0, 0, 0, 0); u.mouse_event(4, 0, 0, 0, 0); time.sleep(1.2)
def tipka(k): u.keybd_event(k, 0, 0, 0); u.keybd_event(k, 0, 2, 0); time.sleep(.5)
def okna():
    r = []
    @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def ena(h, _):
        if u.IsWindowVisible(ctypes.c_void_p(h)):
            b = ctypes.create_unicode_buffer(200); u.GetWindowTextW(ctypes.c_void_p(h), b, 200); c = ctypes.create_unicode_buffer(100); u.GetClassNameW(ctypes.c_void_p(h), c, 100); q = (ctypes.c_long * 4)(); u.GetWindowRect(ctypes.c_void_p(h), q)
            if b.value or 'Smart' in c.value: r.append((b.value, c.value, list(q)))
        return True
    u.EnumWindows(ena, None); return r
import uiautomation as ui
ui.SetGlobalSearchTimeout(6)
def najdi(imena, vrsta=None, rok=8, od_y=0):
    """Element po napisu, z njegovim mestom na zaslonu."""
    od = time.time()
    while time.time() - od < rok:
        for e, _ in ui.WalkControl(ui.GetRootControl(), maxDepth=28):
            try:
                if e.Name and any(e.Name.strip().lower() == i or (len(i) > 6 and e.Name.strip().lower().startswith(i)) for i in imena) and (not vrsta or e.ControlTypeName in vrsta):
                    r = e.BoundingRectangle
                    if r.width() > 4 and r.top >= od_y: print('našel:', e.Name, e.ControlTypeName, [r.left, r.top, r.right, r.bottom], flush=True); return r
            except Exception: pass
        time.sleep(.5)
    print('ni najti:', imena, flush=True); return None
def klikni(r):
    if r: klik((r.left + r.right) // 2, (r.top + r.bottom) // 2)
    return bool(r)
def premik(x, y): u.SetCursorPos(x - 3, y); time.sleep(.2); u.SetCursorPos(x, y); time.sleep(1.2)
import sys
if len(sys.argv) > 1 and sys.argv[1] == 'chrome':
    pomanjsaj(); chrome = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
    subprocess.Popen([chrome, f'--lang={LJ}', f'--accept-lang={LJ}', '--no-first-run', '--no-default-browser-check', f'--user-data-dir={os.environ["TEMP"]}\\chrome-vodic', '--start-maximized', N], env={**os.environ, 'LANGUAGE': LJ})
    for k in range(24):
        time.sleep(1)
        if glob.glob(D + r'\Halo*.exe'): break
    time.sleep(1.5); slika('c1-preneseno'); klik(1190, 62); time.sleep(1); slika('c2-prenosi')
    subprocess.run(['taskkill', '/F', '/IM', 'chrome.exe'], capture_output=True); time.sleep(1)
    subprocess.Popen(['explorer.exe', glob.glob(D + r'\Halo*.exe')[0]]); time.sleep(9); slika('w1-opozorilo')
    klik(468, 222); time.sleep(1.5); slika('w2-vec-informacij')
    for x, y in ((760, 550), (790, 550), (735, 550)):
        klik(x, y); time.sleep(7); slika(f'w3-{x}')
        if [1 for b, c, q in okna() if b == 'Halo']: break
    raise SystemExit
pomanjsaj()
edge = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
subprocess.Popen([edge, f'--lang={LJ}', f'--accept-lang={LJ}', '--force-renderer-accessibility', '--no-first-run', '--no-default-browser-check', '--disable-features=msEdgeFirstRunExperience', f'--user-data-dir={os.environ["TEMP"]}\\edge-vodic', '--start-maximized', N], env={**os.environ, 'LANGUAGE': LJ})
time.sleep(14); slika('e1-opozorilo')
u.SetCursorPos(1100, 215); time.sleep(.1); u.SetCursorPos(1103, 214); time.sleep(.3); slika('e2-kazalec')
for e, _ in ui.WalkControl(ui.GetRootControl(), maxDepth=28):
    try:
        r = e.BoundingRectangle
        if e.Name and r.left > 850 and r.top < 420 and r.width() > 4 and e.ControlTypeName in ('ButtonControl', 'MenuItemControl', 'HyperlinkControl'): print('  ', e.ControlTypeName, repr(e.Name[:70]), [r.left, r.top, r.right, r.bottom])
    except Exception: pass
klikni(najdi(['več dejanj', 'več možnosti za', 'dodatna dejanja', 'more actions'], ('ButtonControl', 'MenuItemControl'), 5)) or klik(1215, 150); slika('e3-meni')
klikni(najdi(['obdrži', 'ohrani', 'keep'], None, 6)); time.sleep(1.5); slika('e4-obdrzi')
g = najdi(['izbriši', 'delete'], ('ButtonControl', 'SplitButtonControl'), 5, 300)
for e, _ in ui.WalkControl(ui.GetRootControl(), maxDepth=28):
    try:
        r = e.BoundingRectangle
        if g and e.ControlTypeName in ('ButtonControl', 'SplitButtonControl', 'MenuItemControl') and r.top > 300 and r.left > 850 and r.width() > 4: print('   gumb:', repr(e.Name), [r.left, r.top, r.right, r.bottom])
    except Exception: pass
klik(1211 if J == 'en' else 1198, (g.top + g.bottom) // 2 if g else 482 if J == 'en' else 527); u.SetCursorPos(1000, 690); time.sleep(1.2); slika('e5-puscica')
for e, _ in ui.WalkControl(ui.GetRootControl(), maxDepth=28):
    try:
        r = e.BoundingRectangle
        if e.ControlTypeName == 'MenuItemControl' and e.Name and r.width() > 4: print('   meni:', repr(e.Name), [r.left, r.top, r.right, r.bottom])
    except Exception: pass
klikni(najdi(['vseeno obdrži', 'vseeno ohrani', 'obdrži vseeno', 'obdrži', 'keep anyway'], ('MenuItemControl', 'ButtonControl'), 6)); time.sleep(5); slika('e6-preneseno')
raise SystemExit
f = (glob.glob(D + r'\Halo*.exe') or [None])[0]; print(os.listdir(D))
if not f: raise SystemExit('ni datoteke')
if not najdi(['more info'], None, 3): subprocess.Popen(['explorer.exe', f]); time.sleep(9); slika('w1-opozorilo')
klikni(najdi(['more info'], None, 3)) or klik(469, 222); time.sleep(1.5); slika('w2-vec-informacij')
klikni(najdi(['run anyway'], None, 4)) or klik(790, 550)
for i in range(30):
    time.sleep(2)
    if [1 for b, c, q in okna() if b == 'Halo' or b.endswith('Halo')]: break
time.sleep(6); slika('h1-halo'); klikni(najdi(['slovenščina'], None, 6)); time.sleep(1.5); slika('h2-halo-sl'); print(okna())

"""Slike za navodila: kaj človek res vidi na Windowsu, ko odpre povezavo za namestitev."""
import ctypes, glob, os, subprocess, time
from PIL import ImageGrab
u = ctypes.windll.user32; u.SetProcessDPIAware()
D = os.path.expandvars(r'%USERPROFILE%\Downloads'); N = 'https://recihalo.web.app/prenesi'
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
pomanjsaj()
chrome = r'C:\Program Files\Google\Chrome\Application\chrome.exe'; edge = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
for ime, pot in (('chrome', chrome), ('edge', edge)):
    p = subprocess.Popen([pot, '--lang=sl', '--accept-lang=sl', '--no-first-run', '--no-default-browser-check', '--disable-features=msEdgeFirstRunExperience', f'--user-data-dir={os.environ["TEMP"]}\\{ime}-vodic', '--start-maximized', N], env={**os.environ, 'LANGUAGE': 'sl'})
    for i, s in enumerate((7, 9, 12)): time.sleep(s if not i else 6); slika(f'{ime}-{i + 1}')
    od = time.time()
    while not [f for f in glob.glob(D + r'\Halo*.exe')] and time.time() - od < 60: time.sleep(1)
    time.sleep(2); slika(f'{ime}-preneseno'); print(os.listdir(D))
    subprocess.run(['taskkill', '/F', '/IM', os.path.basename(pot)], capture_output=True); time.sleep(2)
    if ime == 'chrome': [os.replace(f, D + r'\prenos-chrome.tmp') for f in glob.glob(D + r'\Halo*.exe')]
f = (glob.glob(D + r'\Halo*.exe') or [None])[0]
if not f and os.path.exists(D + r'\prenos-chrome.tmp'): f = D + r'\Halo-Windows.exe'; os.replace(D + r'\prenos-chrome.tmp', f)
print('oznaka spleta:', subprocess.run(['powershell', '-c', f'Get-Content -Path "{f}" -Stream Zone.Identifier'], capture_output=True, text=True).stdout)
pomanjsaj(); subprocess.Popen(['explorer.exe', f])
for i in range(1, 6): time.sleep(4); slika(f'opozorilo-{i}'); print(okna(), flush=True)
s = next((q for b, c, q in okna() if 'smart' in (b + c).lower() or 'protect' in b.lower()), None); print('smartscreen:', s)
if s:
    # "More info" je pod prvim odstavkom.
    for dy in (.36, .33, .39, .30):
        klik(int(s[0] + (s[2] - s[0]) * .09), int(s[1] + (s[3] - s[1]) * dy)); slika(f'vec-info-{dy}')
else: time.sleep(10); slika('brez-opozorila')
print(okna())

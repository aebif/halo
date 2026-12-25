// Halo za Windows in Linux: okno s stranjo recihalo.web.app, ki teče tudi zaprto, da lahko zazvoni,
// in pripomoček z imenikom na namizju. Vse, kar se vidi, pride s strani; tu je samo, česar stran ne zmore.
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, powerMonitor, screen, session, shell } = require('electron');
const { spawn } = require('node:child_process');
const { join } = require('node:path');
const fs = require('node:fs');

// Drug naslov velja samo pri razvoju, nikoli v nameščenem programu.
const NASLOV = (!app.isPackaged && process.env.HALO_NASLOV) || 'https://recihalo.web.app';
const jeHalo = (url) => { try { return new URL(url).origin === NASLOV; } catch { return false; } };
const iskano = (args) => args.find((a) => /^halo:\/\//i.test(a)) || null;

/** app.relaunch na Linuxu procesu trajno odvzame možnost, da prosi za geslo (no_new_privs), zato posodobitev ne bi delala. Navaden spawn tega ne naredi. */
function zazeniZnova(args, poIzhodu = false) {
  const ukaz = poIzhodu ? ['/bin/sh', ['-c', `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.2; done; exec "$0" "$@"`, process.execPath, ...args]] : [process.execPath, args];
  spawn(ukaz[0], ukaz[1], { detached: true, stdio: 'ignore' }).unref();
}

// Pod Waylandom okno ne more priti nad druga in ne ve, kje stoji. Prek XWaylanda oboje dela, zato zvonjenje in pripomoček rabita to.
// Electron stikalo prebere pred to skripto, zato se program enkrat zažene znova.
if (process.platform === 'linux' && process.env.WAYLAND_DISPLAY && process.env.DISPLAY && !process.argv.some((a) => a.startsWith('--ozone-platform'))) {
  zazeniZnova([...process.argv.slice(1), '--ozone-platform=x11']);
  app.exit(0);
}

app.setName('Halo');
app.setAppUserModelId('app.web.recihalo');
if (!app.requestSingleInstanceLock()) app.exit(0);

let okno = null, pripomocek = null, pladenj = null, koncujem = false, cakaPovezava = iskano(process.argv);
let stanje = { zvoni: false, vKlicu: false, jezik: app.getPreferredSystemLanguages?.()[0]?.startsWith('sl') ? 'sl' : 'en' };
let skritoPredZvonjenjem = false;

const BESEDE = {
  sl: { odpri: 'Odpri Halo', pripomocek: 'Pripomoček na namizju', zagon: 'Zaženi ob prijavi v računalnik', koncaj: 'Zapri Halo (ne bo več zvonil)', izrezi: 'Izreži', kopiraj: 'Kopiraj', prilepi: 'Prilepi' },
  en: { odpri: 'Open Halo', pripomocek: 'Desktop widget', zagon: 'Start when I sign in', koncaj: 'Quit Halo (it won’t ring)', izrezi: 'Cut', kopiraj: 'Copy', prilepi: 'Paste' },
};
const b = () => BESEDE[stanje.jezik];

// ---- Nastavitve ----

const datoteka = () => join(app.getPath('userData'), 'nastavitve.json');
const beri = () => { try { return JSON.parse(fs.readFileSync(datoteka(), 'utf8')); } catch { return {}; } };
const pisi = (n) => { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(datoteka(), JSON.stringify({ ...beri(), ...n })); } catch (e) { console.warn(e); } };

/** Zagon ob prijavi: brez njega Halo po ponovnem zagonu računalnika ne bi zvonil. */
function nastaviZagon(da) {
  pisi({ zagon: da });
  if (!app.isPackaged) return;
  if (process.platform === 'linux') {
    const mapa = join(app.getPath('appData'), 'autostart'), d = join(mapa, 'recihalo.desktop');
    try {
      if (!da) return void fs.rmSync(d, { force: true });
      fs.mkdirSync(mapa, { recursive: true });
      fs.writeFileSync(d, `[Desktop Entry]\nType=Application\nName=Halo\nTryExec=${process.execPath}\nExec="${process.execPath}" --skrito\nIcon=recihalo\nX-GNOME-Autostart-enabled=true\n`);
    } catch (e) { console.warn(e); }
  } else app.setLoginItemSettings({ openAtLogin: da, name: 'Halo', path: process.execPath, args: ['--skrito'] });
}

// ---- Okno ----

function pokazi() {
  if (!okno) return;
  if (okno.isMinimized()) okno.restore();
  okno.show();
  okno.focus();
}

const naZaslonu = (m) => screen.getAllDisplays().some(({ workArea: d }) => m.x < d.x + d.width - 80 && m.x + m.width > d.x + 80 && m.y >= d.y - 10 && m.y < d.y + d.height - 80);
function mere() {
  const m = beri().okno, privzeto = { width: 1060, height: 760 };
  if (!m) return { ...privzeto, height: Math.min(privzeto.height, screen.getPrimaryDisplay().workAreaSize.height) };
  return naZaslonu(m) ? m : { width: m.width, height: m.height };
}

function ustvariOkno(skrito) {
  okno = new BrowserWindow({
    ...mere(), minWidth: 340, minHeight: 520, show: false, title: 'Halo', backgroundColor: '#f2f6fc', autoHideMenuBar: true,
    icon: join(__dirname, 'ikone', 'halo-256.png'),
    webPreferences: {
      preload: join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false,
      backgroundThrottling: false,                                // skrito okno mora zaznati klic takoj
      autoplayPolicy: 'no-user-gesture-required',                 // zvoni tudi, če se okna še nihče ni dotaknil
      additionalArguments: [`--halo-razlicica=${app.getVersion()}`],
    },
  });
  if (!skrito) okno.once('ready-to-show', () => okno.show());

  okno.on('close', (e) => {
    pisi({ okno: okno.getNormalBounds() });
    if (koncujem) return;
    e.preventDefault();
    // Med klicem ne sme izginiti, ker bi mikrofon ostal vklopljen: stran vpraša, ali naj konča.
    if (stanje.vKlicu) { pokazi(); okno.webContents.send('zapiranje'); return; }
    okno.hide();
    okno.webContents.send('skrito');
  });

  const w = okno.webContents;
  w.setWindowOpenHandler(({ url }) => {
    if (jeHalo(url)) okno.loadURL(url);
    else if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  w.on('will-navigate', (e, url) => { if (!jeHalo(url)) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); } });
  w.on('will-attach-webview', (e) => e.preventDefault());
  w.on('will-prevent-unload', (e) => { if (koncujem) e.preventDefault(); });
  let poskus;
  w.on('did-fail-load', (_, koda, __, ___, glavno) => {
    if (!glavno || koda === -3) return;
    clearTimeout(poskus);
    okno.loadFile(join(__dirname, 'brez-povezave.html'));
    poskus = setTimeout(nalozi, 5000);
  });
  w.on('render-process-gone', () => { stanje = { ...stanje, zvoni: false, vKlicu: false }; setTimeout(nalozi, 1000); });
  w.on('context-menu', (_, p) => {
    const v = [];
    if (p.isEditable) v.push({ role: 'cut', label: b().izrezi, enabled: p.editFlags.canCut });
    if (p.isEditable || p.selectionText) v.push({ role: 'copy', label: b().kopiraj, enabled: p.editFlags.canCopy });
    if (p.isEditable) v.push({ role: 'paste', label: b().prilepi, enabled: p.editFlags.canPaste });
    if (v.length) Menu.buildFromTemplate(v).popup({ window: okno });
  });
  nalozi();
}

// ---- Pripomoček ----

function ustvariPripomocek() {
  const m = beri().pripomocek || {}, d = screen.getPrimaryDisplay().workArea, mere = m.mere && naZaslonu(m.mere) ? m.mere : { x: d.x + d.width - 284, y: d.y + 24, width: 260, height: 380 };
  pripomocek = new BrowserWindow({
    ...mere, minWidth: 200, minHeight: 160, show: false, frame: false, skipTaskbar: true, maximizable: false, fullscreenable: false, title: 'Halo', alwaysOnTop: m.navzgor !== false,
    webPreferences: { preload: join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, additionalArguments: [`--halo-razlicica=${app.getVersion()}`] },
  });
  const p = pripomocek;
  p.once('ready-to-show', () => p.showInactive());
  const shrani = () => { if (!p.isDestroyed()) shraniPripomocek({ mere: p.getBounds() }); };
  p.on('moved', shrani);
  p.on('resized', shrani);
  p.on('closed', () => { if (pripomocek === p) pripomocek = null; });
  p.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  p.webContents.on('will-navigate', (e) => e.preventDefault());
  p.webContents.on('did-fail-load', (_, koda) => { if (koda !== -3) setTimeout(() => { if (!p.isDestroyed()) p.loadURL(`${NASLOV}/pripomocek.html`).catch(() => {}); }, 10000); });
  p.loadURL(`${NASLOV}/pripomocek.html`).catch(() => {});
}
const shraniPripomocek = (n) => pisi({ pripomocek: { ...(beri().pripomocek || {}), ...n } });
function nastaviPripomocek({ odprt, navzgor }) {
  if (typeof navzgor === 'boolean') { shraniPripomocek({ navzgor }); pripomocek?.setAlwaysOnTop(navzgor); }
  if (typeof odprt !== 'boolean') return;
  if (pripomocek && !odprt) shraniPripomocek({ mere: pripomocek.getBounds() });
  shraniPripomocek({ odprt });
  if (odprt && !pripomocek) ustvariPripomocek();
  if (!odprt) pripomocek?.destroy();
  osveziPladenj();
}

// ---- Posodobitev: datoteka z GitHub Releases, preverjena s kontrolno vsoto iz iste izdaje ----

const dnevnik = (...a) => {
  const v = `${new Date().toISOString()} ${a.map((x) => (x instanceof Error ? x.stack : String(x))).join(' ')}\n`;
  try { const d = join(app.getPath('userData'), 'posodobitev.log'); if (fs.existsSync(d) && fs.statSync(d).size > 2e5) fs.rmSync(d); fs.appendFileSync(d, v); } catch {}
  console.log('posodobitev', v.trim());
};
/** Okno za geslo ne sme ostati pod Halom: ta gre med nameščanjem v ozadje. */
function umakni(da) {
  okno?.setAlwaysOnTop(false);
  if (da) { pripomocek?.hide(); okno?.minimize(); } else { pripomocek?.showInactive(); pokazi(); }
}
let posodabljam = false;
async function posodobi() {
  if (posodabljam || !app.isPackaged) return;
  posodabljam = true;
  const javi = (s) => okno?.webContents.send('posodobitev', s);
  const { autoUpdater } = require('electron-updater');
  autoUpdater.removeAllListeners();
  autoUpdater.logger = { info: dnevnik, warn: dnevnik, error: dnevnik, debug() {} };
  Object.assign(autoUpdater, { autoDownload: false, autoInstallOnAppQuit: false, allowDowngrade: false });
  autoUpdater.on('download-progress', (p) => javi({ kaj: 'prenos', delez: p.percent }));
  const konec = (kaj, e) => { dnevnik(kaj, e); if (posodabljam) javi({ kaj }); posodabljam = false; koncujem = false; };
  autoUpdater.on('error', (e) => konec('napaka', e));
  let datoteka;
  try {
    const r = await autoUpdater.checkForUpdates();
    if (!r?.isUpdateAvailable) throw new Error('nove različice ni');
    [datoteka] = await autoUpdater.downloadUpdate();
  } catch (e) { return konec('napaka', e); }
  javi({ kaj: 'namescam' });
  await new Promise((da) => setTimeout(da, 1200));
  if (process.platform !== 'linux' || !datoteka.endsWith('.deb')) { koncujem = true; return autoUpdater.quitAndInstall(true, true); }
  umakni(true);
  const koda = await namestiPaket(datoteka);
  dnevnik('namestitev paketa, koda', koda);
  if (koda === 0) { koncujem = true; zazeniZnova([], true); return app.quit(); }
  umakni(false);
  konec(koda === 126 || koda === 127 ? 'brezGesla' : 'napakaNamestitve', `koda ${koda}`);
}

/** Sistem vpraša za geslo (pkexec). Program med tem teče naprej, zato okno ne zamrzne. */
function namestiPaket(datoteka) {
  const ukaz = ['pkexec', '--disable-internal-agent', '/usr/bin/apt-get', 'install', '-y', '--allow-downgrades', '-o', 'DPkg::Lock::Timeout=60', datoteka];
  // Kdor je bil zagnan s prepovedjo novih pravic, za geslo ne more prositi sam; zanj to naredi upravitelj seje.
  let prepoved = false;
  try { prepoved = /^NoNewPrivs:\s*1/m.test(fs.readFileSync('/proc/self/status', 'utf8')); } catch {}
  if (prepoved) ukaz.unshift('systemd-run', '--user', '--quiet', '--collect', '--wait', '--pipe');
  dnevnik('namescam:', ukaz.join(' '));
  return new Promise((da) => {
    const p = spawn(ukaz[0], ukaz.slice(1), { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, DEBIAN_FRONTEND: 'noninteractive' } });
    for (const t of [p.stdout, p.stderr]) t.on('data', (b) => dnevnik(String(b).trim()));
    p.on('error', (e) => { dnevnik(e); da(-1); });
    p.on('close', (koda) => da(koda));
  });
}

const nalozi = () => okno?.loadURL(`${NASLOV}/`).catch(() => {});

/** Program teče tedne; stran osveži, da dobi novo različico in svežo zvezo s strežnikom. */
function osvezi() {
  if (okno && !stanje.vKlicu && !stanje.zvoni && !okno.isFocused()) okno.webContents.reload();
}

// ---- Pladenj ----

function osveziPladenj() {
  pladenj?.setContextMenu(Menu.buildFromTemplate([
    { label: b().odpri, click: pokazi },
    { type: 'checkbox', label: b().pripomocek, checked: !!beri().pripomocek?.odprt, click: (m) => nastaviPripomocek({ odprt: m.checked }) },
    { type: 'checkbox', label: b().zagon, checked: beri().zagon !== false, click: (m) => nastaviZagon(m.checked) },
    { type: 'separator' },
    { label: b().koncaj, click: () => { koncujem = true; app.quit(); } },
  ]));
}
function ustvariPladenj() {
  try {
    pladenj = new Tray(nativeImage.createFromPath(join(__dirname, 'ikone', process.platform === 'win32' ? 'pladenj-32.png' : 'pladenj-44.png')));
    pladenj.setToolTip('Halo');
    pladenj.on('click', pokazi);
    osveziPladenj();
  } catch (e) { console.warn('pladenj', e); }
}

// ---- Kar sme stran ----

const jeStran = (e) => jeHalo(e.senderFrame?.url || '');
const izHala = (e) => jeStran(e) && e.sender === okno?.webContents;
const izPripomocka = (e) => jeStran(e) && e.sender === pripomocek?.webContents;

ipcMain.handle('povezava', (e) => { if (!izHala(e)) return null; const p = cakaPovezava; cakaPovezava = null; return p; });
ipcMain.handle('zagon', (e) => izHala(e) && beri().zagon !== false);
ipcMain.handle('nastaviZagon', (e, da) => { if (!izHala(e)) return false; nastaviZagon(da); osveziPladenj(); return da; });
ipcMain.on('posodobi', (e) => { if (izHala(e)) posodobi(); });
ipcMain.handle('pripomocek', (e) => (izHala(e) ? { odprt: !!pripomocek, navzgor: beri().pripomocek?.navzgor !== false } : null));
ipcMain.on('nastaviPripomocek', (e, n) => { if (izHala(e) || izPripomocka(e)) nastaviPripomocek(n || {}); });
// Klic z enim klikom velja samo iz pripomočka. Povezava halo:// od drugod klica nikoli ne začne sama.
ipcMain.on('ukaz', (e, u) => {
  if (!izPripomocka(e) || !/^[a-z2-9]{12}$/.test(u?.soba || '')) return;
  pokazi();
  okno?.webContents.send('ukaz', { kaj: u.kaj === 'klic' ? 'klic' : 'pogovor', soba: u.soba });
});
const PODATKI = () => join(app.getPath('userData'), 'podatki.json');
ipcMain.handle('podatki', (e) => { if (!jeStran(e)) return null; try { return fs.readFileSync(PODATKI(), 'utf8'); } catch { return null; } });
ipcMain.on('shraniPodatke', (e, vsebina) => {
  if (!izHala(e) || vsebina.length > 5e6) return;
  // Najprej v novo datoteko: ob izpadu elektrike ostane vsaj stara.
  try { fs.writeFileSync(`${PODATKI()}.nova`, vsebina); fs.renameSync(`${PODATKI()}.nova`, PODATKI()); } catch (x) { console.warn(x); }
});
ipcMain.on('ikona', (e, slika) => {
  if (!izHala(e) || !slika.startsWith('data:image/png;base64,') || slika.length > 5e5) return;
  const s = nativeImage.createFromDataURL(slika);
  if (s.isEmpty()) return;
  okno.setIcon(s);
  pladenj?.setImage(s.resize({ width: process.platform === 'win32' ? 32 : 44, quality: 'best' }));
});
ipcMain.on('pokazi', (e) => { if (izHala(e)) pokazi(); });
ipcMain.on('stanje', (e, s) => {
  if (!izHala(e)) return;
  const prej = stanje;
  stanje = s;
  if (s.jezik !== prej.jezik) osveziPladenj();
  if (s.zvoni === prej.zvoni) return;
  if (s.zvoni) {
    // Okno pride nad druga, tipkovnica pa ostane tam, kjer človek piše.
    skritoPredZvonjenjem = !okno.isVisible() || okno.isMinimized();
    if (okno.isMinimized()) okno.restore();
    okno.setAlwaysOnTop(true);
    okno.showInactive();
    okno.flashFrame(true);
  } else {
    okno.setAlwaysOnTop(false);
    okno.flashFrame(false);
    if (skritoPredZvonjenjem && !s.vKlicu && !okno.isFocused()) okno.hide();
  }
});

function odpriPovezavo(url) {
  if (url) {
    cakaPovezava = url;
    okno?.webContents.send('povezava', url);
  }
  pokazi();
}

app.on('second-instance', (_, args) => { if (!args.includes('--skrito')) odpriPovezavo(iskano(args)); });
app.on('open-url', (e, url) => { e.preventDefault(); odpriPovezavo(url); });
app.on('activate', pokazi);
app.on('before-quit', () => { koncujem = true; });
app.on('window-all-closed', () => { if (koncujem) app.quit(); });

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const DOVOLJENO = new Set(['media', 'fullscreen', 'notifications', 'clipboard-sanitized-write', 'speaker-selection', 'persistent-storage', 'screen-wake-lock']);
  const s = session.defaultSession;
  s.setPermissionRequestHandler((w, vrsta, odgovori, p) => odgovori(DOVOLJENO.has(vrsta) && jeHalo(p.requestingUrl || w.getURL())));
  s.setPermissionCheckHandler((_, vrsta, izvor, p) => DOVOLJENO.has(vrsta) && jeHalo(izvor || p.requestingUrl || ''));
  if (app.isPackaged && process.platform === 'win32') app.setAsDefaultProtocolClient('halo');
  if (beri().zagon === undefined) nastaviZagon(true);
  ustvariPladenj();
  // Edini prenos, ki ga stran sme začeti, je kopija imenika.
  s.on('will-download', (e, d) => {
    if (d.getURL().startsWith(`blob:${NASLOV}`)) d.setSaveDialogOptions({ defaultPath: join(app.getPath('documents'), d.getFilename()) });
    else e.preventDefault();
  });
  ustvariOkno(process.argv.includes('--skrito'));
  if (beri().pripomocek?.odprt) ustvariPripomocek();
  powerMonitor.on('resume', () => setTimeout(osvezi, 4000));
  setInterval(osvezi, 6 * 3600e3);
});

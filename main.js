// Halo za Windows in Linux: okno s stranjo recihalo.web.app, ki teče tudi zaprto, da lahko zazvoni.
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, powerMonitor, screen, session, shell } = require('electron');
const { join } = require('node:path');
const fs = require('node:fs');

// Drug naslov velja samo pri razvoju, nikoli v nameščenem programu.
const NASLOV = (!app.isPackaged && process.env.HALO_NASLOV) || 'https://recihalo.web.app';
const jeHalo = (url) => { try { return new URL(url).origin === NASLOV; } catch { return false; } };
const iskano = (args) => args.find((a) => /^halo:\/\//i.test(a)) || null;

app.setName('Halo');
app.setAppUserModelId('app.web.recihalo');
if (!app.requestSingleInstanceLock()) app.exit(0);

let okno = null, pladenj = null, koncujem = false, cakaPovezava = iskano(process.argv);
let stanje = { zvoni: false, vKlicu: false, jezik: app.getPreferredSystemLanguages?.()[0]?.startsWith('sl') ? 'sl' : 'en' };
let skritoPredZvonjenjem = false;

const BESEDE = {
  sl: { odpri: 'Odpri Halo', zagon: 'Zaženi ob prijavi v računalnik', koncaj: 'Zapri Halo (ne bo več zvonil)', izrezi: 'Izreži', kopiraj: 'Kopiraj', prilepi: 'Prilepi' },
  en: { odpri: 'Open Halo', zagon: 'Start when I sign in', koncaj: 'Quit Halo (it won’t ring)', izrezi: 'Cut', kopiraj: 'Copy', prilepi: 'Paste' },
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

function mere() {
  const m = beri().okno, privzeto = { width: 460, height: 820 };
  if (!m) return { ...privzeto, height: Math.min(privzeto.height, screen.getPrimaryDisplay().workAreaSize.height) };
  const vidno = screen.getAllDisplays().some(({ workArea: d }) => m.x < d.x + d.width - 80 && m.x + m.width > d.x + 80 && m.y >= d.y - 10 && m.y < d.y + d.height - 80);
  return vidno ? m : { width: m.width, height: m.height };
}

function ustvariOkno(skrito) {
  okno = new BrowserWindow({
    ...mere(), minWidth: 340, minHeight: 520, show: false, title: 'Halo', backgroundColor: '#ffc727', autoHideMenuBar: true,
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
const nalozi = () => okno?.loadURL(`${NASLOV}/`).catch(() => {});

/** Program teče tedne; stran osveži, da dobi novo različico in svežo zvezo s strežnikom. */
function osvezi() {
  if (okno && !stanje.vKlicu && !stanje.zvoni && !okno.isFocused()) okno.webContents.reload();
}

// ---- Pladenj ----

function osveziPladenj() {
  pladenj?.setContextMenu(Menu.buildFromTemplate([
    { label: b().odpri, click: pokazi },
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

const izHala = (e) => jeHalo(e.senderFrame?.url || '') && e.sender === okno?.webContents;

ipcMain.handle('povezava', (e) => { if (!izHala(e)) return null; const p = cakaPovezava; cakaPovezava = null; return p; });
ipcMain.handle('zagon', (e) => izHala(e) && beri().zagon !== false);
ipcMain.handle('nastaviZagon', (e, da) => { if (!izHala(e)) return false; nastaviZagon(da); osveziPladenj(); return da; });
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
app.on('window-all-closed', () => app.quit());

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const DOVOLJENO = new Set(['media', 'notifications', 'clipboard-sanitized-write', 'speaker-selection', 'persistent-storage', 'screen-wake-lock']);
  const s = session.defaultSession;
  s.setPermissionRequestHandler((w, vrsta, odgovori, p) => odgovori(DOVOLJENO.has(vrsta) && jeHalo(p.requestingUrl || w.getURL()) && !(p.mediaTypes || []).includes('video')));
  s.setPermissionCheckHandler((_, vrsta, izvor, p) => DOVOLJENO.has(vrsta) && jeHalo(izvor || p.requestingUrl || '') && p.mediaType !== 'video');
  if (app.isPackaged && process.platform === 'win32') app.setAsDefaultProtocolClient('halo');
  if (beri().zagon === undefined) nastaviZagon(true);
  ustvariPladenj();
  ustvariOkno(process.argv.includes('--skrito'));
  powerMonitor.on('resume', () => setTimeout(osvezi, 4000));
  setInterval(osvezi, 6 * 3600e3);
});

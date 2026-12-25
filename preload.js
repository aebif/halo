// Edino, kar stran sme od programa. Stran je vedno zadnja različica s spleta, program je samo okvir.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('haloProgram', {
  razlicica: process.argv.find((a) => a.startsWith('--halo-razlicica='))?.split('=')[1] || '',
  sistem: process.platform,
  /** Povezava halo://, s katero je bil program odprt, ali null. */
  povezava: () => ipcRenderer.invoke('povezava'),
  obPovezavi: (ob) => ipcRenderer.on('povezava', (_, p) => ob(p)),
  /** { zvoni, vKlicu, jezik } */
  stanje: (s) => ipcRenderer.send('stanje', { zvoni: !!s.zvoni, vKlicu: !!s.vKlicu, jezik: s.jezik === 'en' ? 'en' : 'sl' }),
  /** Uporabnik zapira okno med klicem. */
  obZapiranju: (ob) => ipcRenderer.on('zapiranje', () => ob()),
  /** Okno se je skrilo, program teče naprej. */
  obSkritju: (ob) => ipcRenderer.on('skrito', () => ob()),
  pokazi: () => ipcRenderer.send('pokazi'),
  /** Program 2: kamera, posodobitev, pripomoček na namizju, kopija podatkov v datoteki, ikona v izbrani barvi. */
  video: true,
  posodobi: () => ipcRenderer.send('posodobi'),
  obPosodobitvi: (ob) => ipcRenderer.on('posodobitev', (_, s) => ob(s)),
  pripomocek: () => ipcRenderer.invoke('pripomocek'),
  nastaviPripomocek: (n) => ipcRenderer.send('nastaviPripomocek', n),
  ukaz: (u) => ipcRenderer.send('ukaz', u),
  obUkazu: (ob) => ipcRenderer.on('ukaz', (_, u) => ob(u)),
  podatki: () => ipcRenderer.invoke('podatki'),
  shraniPodatke: (b) => ipcRenderer.send('shraniPodatke', String(b)),
  ikona: (slika) => ipcRenderer.send('ikona', String(slika)),
  zagon: () => ipcRenderer.invoke('zagon'),
  nastaviZagon: (da) => ipcRenderer.invoke('nastaviZagon', !!da),
});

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
  zagon: () => ipcRenderer.invoke('zagon'),
  nastaviZagon: (da) => ipcRenderer.invoke('nastaviZagon', !!da),
});

// Samo za preizkus posodobitve: ista koda z nižjo številko, ki novo različico išče na lokalnem strežniku (preizkus/posodobitev.py).
module.exports = {
  ...require('../package.json').build,
  extraMetadata: { version: '1.9.0' },
  publish: { provider: 'generic', url: 'http://127.0.0.1:8765' },
  directories: { output: 'staro', buildResources: 'gradnja' },
  compression: 'store',
};

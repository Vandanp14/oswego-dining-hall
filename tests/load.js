// Loads src/*.js into one shared vm context, mirroring Apps Script's global scope.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', 'src');

function loadGas(files) {
  const list = files || fs.readdirSync(SRC).filter(f => f.endsWith('.js')).sort();
  const ctx = vm.createContext({ console });
  for (const f of list) {
    vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}

function fixture(name) {
  return fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');
}

module.exports = { loadGas, fixture };

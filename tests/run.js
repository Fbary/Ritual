// Test di regressione: avvia un piccolo server locale, apre il gioco con ?test e verifica le meccaniche principali.
// Uso:  node tests/run.js            (tutti i test, tre alla volta)
//       node tests/run.js favor      (solo i test il cui nome, con davanti quello del file, contiene "favor": es. "weapons/")
//       JOBS=1 node tests/run.js     (quanti alla volta: con troppi il gioco rallenta e i test a tempo falliscono)
// I test stanno in tests/suites/, un file per argomento: {tests: {nome: async pg => ...}, opts: {nome: opzioni di open (lib.js)}}.
// Ogni processo ha il suo browser e prende il prossimo test libero. Serve Playwright con Chromium (già presente nell'ambiente cloud).
const fs = require('fs'), path = require('path'), {fork} = require('child_process');
const DIR = path.join(__dirname, 'suites'), all = new Map();   // 'file/nome' → {fn, opts}
for (const f of fs.readdirSync(DIR).sort()) {
  const {tests, opts = {}} = require(path.join(DIR, f)), suite = path.basename(f, '.js');
  for (const o in opts) if (!tests[o]) throw new Error(`${f}: opzioni per un test che non c'è: ${o}`);
  for (const [name, fn] of Object.entries(tests)) all.set(`${suite}/${name}`, {fn, opts: opts[name]});
}

// un test; restituisce le righe da scrivere
async function run(id) {
  const {open, assert} = require('./lib'), {fn, opts} = all.get(id), t0 = Date.now(); let pg, ok = true, text;
  try {
    pg = await open(opts);
    await fn(pg);
    assert(pg.errors.length === 0, 'errori in pagina: ' + pg.errors.join(' | '));
    text = `  ok    ${id}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`;
  } catch (e) {
    ok = false; text = `  FAIL  ${id}\n        ${e.message.split('\n')[0]}`;
    if (pg && pg.errors.length) text += '\n        errori: ' + pg.errors.join(' | ');
  }
  if (pg) await pg.context().close();
  return {ok, text};
}

if (process.send) {   // processo figlio: chiede un test per volta
  const {start, stop} = require('./lib');
  process.on('message', async ({id}) => {
    if (id) process.send(await run(id)); else { await stop(); process.exit(0); }
  });
  start().then(() => process.send({}));
} else {
  const ids = [...all.keys()].filter(id => id.includes(process.argv[2] || '')), queue = ids.slice();
  let done = 0, fail = 0;
  for (let i = Math.min(+process.env.JOBS || 3, ids.length); i > 0; i--) {
    const p = fork(__filename); let cur = null;
    p.on('message', m => {
      if (m.text) { console.log(m.text); done++; cur = null; if (!m.ok) fail++; }
      p.send({id: cur = queue.shift()});
    });
    p.on('exit', () => { if (cur) { console.log(`  FAIL  ${cur}\n        il processo del test si è chiuso`); done++; fail++; } });
  }
  process.on('exit', () => {
    const lost = ids.length - done;   // mai eseguiti (nessun processo rimasto)
    console.log(!ids.length ? '\nnessun test con questo nome' : fail || lost ? `\n${fail} test falliti` + (lost ? `, ${lost} non eseguiti` : '') : `\ntutti i test passati (${done})`);
    if (fail || lost || !ids.length) process.exitCode = 1;
  });
}

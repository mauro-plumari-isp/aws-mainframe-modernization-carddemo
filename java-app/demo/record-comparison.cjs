// Records the side-by-side comparison: original (left) vs modernized (right), one clip pair per segment.
// Usage: NODE_PATH=e2e/node_modules node demo/record-comparison.cjs <outDir>
const { chromium } = require('@playwright/test');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DEMO = __dirname;
const OUT = path.resolve(process.argv[2] || path.join(DEMO, 'out'));
const ORIG = process.env.ORIG_URL || 'http://localhost:8090';
const APP = process.env.APP_URL || 'http://localhost:3000';
const API = process.env.API_URL || 'http://localhost:8080';
const SIZE = { width: 960, height: 960 };
const T = 45;

const read = (f) => fs.readFileSync(path.join(DEMO, f), 'utf8').replace(/\s+$/, '').split('\n');
const vsam = JSON.parse(execSync('python3 original/vsam_screens.py', { cwd: DEMO }).toString());
const cobolLog = read('transcripts/cobol-batch.log');
const composeLog = read('transcripts/compose-up.log');
const e2eLog = read('transcripts/e2e.log');
const fixture = (f) => path.join(DEMO, '..', 'parity', 'cobol', 'fixtures', f);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MENU = ['Account View', 'Account Update', 'Credit Card List', 'Credit Card View', 'Credit Card Update',
  'Transaction List', 'Transaction View', 'Transaction Add (Admin Only)', 'Transaction Reports', 'Bill Payment',
  'Pending Authorization View'];
const MENU_VALUES = { TRNNAME: 'CM00', PGMNAME: 'COMEN01C' };
MENU.forEach((m, i) => { MENU_VALUES[`OPTN${String(i + 1).padStart(3, '0')}`] = `${String(i + 1).padStart(2, '0')}. ${m}`; });

async function signonApi(userId) {
  const res = await fetch(`${API}/api/auth/signon`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, password: 'PASSWORD' }),
  });
  return res.json();
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const sessions = { USER0001: await signonApi('USER0001'), ADMIN001: await signonApi('ADMIN001') };
  const manifest = [];

  async function segment(name, caption, { left, right, as }) {
    const mk = async (dir) => browser.newContext({ viewport: SIZE, recordVideo: { dir, size: SIZE } });
    const lctx = await mk(path.join(OUT, name, 'left'));
    const rctx = await mk(path.join(OUT, name, 'right'));
    if (as) {
      const s = sessions[as];
      const user = { userId: s.userId, userType: s.userType, firstName: s.firstName, lastName: s.lastName };
      await rctx.addInitScript(([t, u]) => {
        sessionStorage.setItem('carddemo_jwt', t);
        sessionStorage.setItem('carddemo_user', u);
      }, [s.token, JSON.stringify(user)]);
    }
    const lp = await lctx.newPage();
    const rp = await rctx.newPage();
    await Promise.all([left(lp), right(rp)]);
    await sleep(1500);
    const lv = lp.video(); const rv = rp.video();
    await lctx.close(); await rctx.close();
    manifest.push({ name, caption, left: await lv.path(), right: await rv.path() });
    console.log('recorded', name);
  }

  const terminal = async (p) => { await p.goto(`${ORIG}/original/terminal.html`); await p.evaluate(() => window.cicsReady); };
  const consoleP = async (p, title, sub, theme) => {
    await p.goto(`${ORIG}/console.html`);
    await p.evaluate(([a, b, c]) => window.con.setup(a, b, c), [title, sub, theme]);
  };
  const cics = (p, fn, ...args) => p.evaluate(([f, a]) => window.cics[f](...a), [fn, args]);
  const con = (p, fn, ...args) => p.evaluate(([f, a]) => window.con[f](...a), [fn, args]);
  const typeR = (p, id, text) => p.getByTestId(id).pressSequentially(text, { delay: T });
  const ORIG_TITLE = 'ORIGINALE · COBOL batch eseguito con GnuCOBOL 3.1.2';
  const NEW_TITLE = 'NUOVA · Java 21 · Spring Boot 3 · MongoDB · React';

  await segment('01-startup', '1 · Avvio: compilazione COBOL + load VSAM  |  docker compose: MongoDB, seed, batch, API, frontend', {
    left: async (p) => {
      await consoleP(p, ORIG_TITLE, 'Sorgenti app/cbl e copybook app/cpy non modificati · dati app/data/ASCII', 'cobol');
      await con(p, 'cmd', 'cd java-app/parity/cobol && ./run-cobol-batch.sh');
      await con(p, 'out', [cobolLog[0],
        '    cobc -x -std=ibm -fsign=EBCDIC -I app/cpy app/cbl/CBTRN02C.cbl   (POSTTRAN)',
        '    cobc -m -std=ibm -fsign=EBCDIC -I app/cpy app/cbl/CBACT04C.cbl   (INTCALC)',
        '    cobc -x -std=ibm -fsign=EBCDIC -I app/cpy app/cbl/CBTRN03C.cbl   (TRANREPT)',
        '    cobc -m/-x ... app/cbl/CBSTM03B.CBL, CBSTM03A.CBL                (CREASTMT)',
        ...cobolLog.slice(1, 10)], 220);
      await con(p, 'out', ['', '# Online CICS: nessuna region CICS/3270 disponibile sulla VM.',
        '# Le schermate online sono renderizzate dalle mappe BMS originali (app/bms/*.bms)',
        '# con i valori letti direttamente dai file VSAM di esempio (app/data/ASCII).'], 300);
    },
    right: async (p) => {
      await consoleP(p, NEW_TITLE, 'java-app/docker-compose.yml', '');
      await con(p, 'cmd', 'cd java-app && docker compose up -d --build --wait');
      await con(p, 'out', composeLog, 120);
    },
  });

  await segment('02-signon', '2 · Sign-on e menu principale (COSGN00C → COMEN01C)', {
    left: async (p) => {
      await terminal(p);
      await cics(p, 'show', 'COSGN00', { TRNNAME: 'CC00', PGMNAME: 'COSGN00C' }, { keys: 'ENTER=Sign-on  F3=Exit' });
      await sleep(800);
      await cics(p, 'type', 'USERID', 'USER0001', T * 2);
      await cics(p, 'type', 'PASSWD', 'PASSWORD', T * 2);
      await cics(p, 'key', 'ENTER', 700);
      await cics(p, 'show', 'COMEN01', MENU_VALUES, { cursor: 'OPTION', keys: 'ENTER=Continue  F3=Exit' });
      await sleep(2500);
    },
    right: async (p) => {
      await p.goto(`${APP}/signon`);
      await sleep(800);
      await typeR(p, 'signon-userid', 'USER0001');
      await typeR(p, 'signon-password', 'PASSWORD');
      await p.getByTestId('signon-password').press('Enter');
      await p.getByTestId('menu-option-1').waitFor();
      await sleep(2500);
    },
  });

  await segment('03-account', '3 · Visualizzazione conto 00000000001 (COACTVWC) – stesso record VSAM / documento MongoDB', {
    left: async (p) => {
      await terminal(p);
      await cics(p, 'show', 'COMEN01', MENU_VALUES, { cursor: 'OPTION' });
      await sleep(600);
      await cics(p, 'type', 'OPTION', '01', T * 3);
      await cics(p, 'key', 'ENTER', 600);
      await cics(p, 'show', 'COACTVW', { TRNNAME: 'CAVW', PGMNAME: 'COACTVWC' }, { cursor: 'ACCTSID', keys: 'ENTER=Fetch  F3=Back' });
      await cics(p, 'type', 'ACCTSID', vsam.acctId, T * 2);
      await cics(p, 'key', 'ENTER', 600);
      await cics(p, 'set', vsam.COACTVW);
      await sleep(5000);
    },
    as: 'USER0001',
    right: async (p) => {
      await p.goto(`${APP}/menu`);
      await sleep(600);
      await typeR(p, 'menu-option-input', '1');
      await p.getByTestId('menu-option-input').press('Enter');
      await typeR(p, 'account-acctId', vsam.acctId);
      await p.getByTestId('account-acctId').press('Enter');
      await p.getByTestId('account-firstName').waitFor();
      await sleep(2500);
      await p.mouse.wheel(0, 500);
      await sleep(2500);
    },
  });

  await segment('04-cards', '4 · Lista carte con paginazione F7/F8 e dettaglio carta (COCRDLIC → COCRDSLC)', {
    left: async (p) => {
      await terminal(p);
      const list = { TRNNAME: 'CCLI', PGMNAME: 'COCRDLIC', ...vsam.COCRDLI };
      await cics(p, 'show', 'COCRDLI', list, { cursor: 'ACCTSID', keys: 'F3=Exit  F7=Backward  F8=Forward' });
      await sleep(2500);
      await cics(p, 'type', 'ACCTSID', vsam.acctId, T * 2);
      await cics(p, 'key', 'ENTER', 600);
      const one = { PAGENO: '1', ACCTNO1: vsam.acctId, CRDNUM1: vsam.cardNum, CRDSTS1: 'Y' };
      for (let i = 2; i <= 7; i++) Object.assign(one, { [`ACCTNO${i}`]: '', [`CRDNUM${i}`]: '', [`CRDSTS${i}`]: '' });
      await cics(p, 'set', one);
      await cics(p, 'type', 'CRDSEL1', 'S', 300);
      await cics(p, 'key', 'ENTER', 600);
      await cics(p, 'show', 'COCRDSL', { TRNNAME: 'CCDL', PGMNAME: 'COCRDSLC', ...vsam.COCRDSL }, { cursor: 'ACCTSID' });
      await sleep(3500);
    },
    as: 'USER0001',
    right: async (p) => {
      await p.goto(`${APP}/menu`);
      await typeR(p, 'menu-option-input', '3');
      await p.getByTestId('menu-option-input').press('Enter');
      await p.getByTestId('card-row-0').waitFor();
      await sleep(1200);
      await p.keyboard.press('F8');
      await sleep(1200);
      await p.keyboard.press('F7');
      await sleep(800);
      await typeR(p, 'cards-filter-acctId', vsam.acctId);
      await p.getByTestId('cards-filter-acctId').press('Enter');
      await sleep(1200);
      await p.getByTestId('card-view-0').click();
      await p.getByTestId('card-detail-embossedName').waitFor();
      await sleep(3500);
    },
  });

  const tran = { type: '01', cat: '0001', src: 'POS TERM', desc: 'Demo purchase - side by side', amt: '25.00',
    date: '2022-07-18', mid: '123456789', mname: 'Demo Store', mcity: 'Seattle', mzip: '98101' };
  await segment('05-transaction', '5 · Aggiunta transazione con conferma Y (COTRN02C)', {
    left: async (p) => {
      await terminal(p);
      await cics(p, 'show', 'COTRN02', { TRNNAME: 'CT02', PGMNAME: 'COTRN02C' }, { cursor: 'ACTIDIN', keys: 'ENTER=Continue  F3=Back  F4=Clear  F5=Copy Last Tran.' });
      const steps = [['ACTIDIN', vsam.acctId], ['TTYPCD', tran.type], ['TCATCD', tran.cat], ['TRNSRC', tran.src],
        ['TDESC', tran.desc], ['TRNAMT', '+00000025.00'], ['TORIGDT', tran.date], ['TPROCDT', tran.date],
        ['MID', tran.mid], ['MNAME', tran.mname], ['MCITY', tran.mcity], ['MZIP', tran.mzip], ['CONFIRM', 'Y']];
      for (const [f, v] of steps) await cics(p, 'type', f, v, T);
      await cics(p, 'key', 'ENTER', 700);
      await cics(p, 'set', { ERRMSG: 'Transaction added successfully.  Your Tran ID is 0000000000000001.' });
      await sleep(3500);
    },
    as: 'USER0001',
    right: async (p) => {
      await p.goto(`${APP}/menu`);
      await typeR(p, 'menu-option-input', '8');
      await p.getByTestId('menu-option-input').press('Enter');
      const steps = [['tran-acctId', vsam.acctId], ['tran-typeCd', tran.type], ['tran-catCd', tran.cat],
        ['tran-source', tran.src], ['tran-description', tran.desc], ['tran-amount', tran.amt],
        ['tran-origDate', tran.date], ['tran-procDate', tran.date], ['tran-merchantId', tran.mid],
        ['tran-merchantName', tran.mname], ['tran-merchantCity', tran.mcity], ['tran-merchantZip', tran.mzip],
        ['tran-confirm', 'Y']];
      for (const [id, v] of steps) { await p.getByTestId(id).fill(''); await typeR(p, id, v); }
      await p.getByTestId('tran-confirm').press('Enter');
      await p.getByTestId('message-info').waitFor();
      await p.getByTestId('message-info').scrollIntoViewIfNeeded();
      await sleep(3500);
    },
  });

  const acct1 = fs.readFileSync(fixture('posttran_accounts.txt'), 'latin1').split('\n')[0];
  const rejects = fs.readFileSync(fixture('posttran_rejects.txt'), 'latin1').split('\n').slice(0, 3)
    .map((l) => l.slice(0, 40) + ' ... ' + l.slice(350).trim());
  await segment('06-posttran', '6 · Batch POSTTRAN: posting di dailytran (300 record) e aggiornamento saldi (CBTRN02C)', {
    left: async (p) => {
      await consoleP(p, ORIG_TITLE, 'JCL POSTTRAN · CBTRN02C (non modificato)', 'cobol');
      await con(p, 'cmd', './run-cobol-batch.sh        # step [3/6] POSTTRAN');
      await con(p, 'out', cobolLog.slice(10, 15), 250);
      await con(p, 'cmd', 'wc -l fixtures/posttran_transactions.txt fixtures/posttran_rejects.txt');
      await con(p, 'out', ['  262 fixtures/posttran_transactions.txt', '   38 fixtures/posttran_rejects.txt'], 200);
      await con(p, 'cmd', 'head -3 fixtures/posttran_rejects.txt   # reason 102 = OVERLIMIT');
      await con(p, 'out', rejects, 200);
      await con(p, 'cmd', "grep '^00000000001' fixtures/posttran_accounts.txt");
      await con(p, 'out', [acct1], 200);
      await con(p, 'note', '# ACCT-CURR-BAL = 00000012881{  →  +1,288.10 (zoned decimal, overpunch {=+0)');
      await sleep(3000);
    },
    as: 'ADMIN001',
    right: async (p) => {
      await p.goto(`${APP}/admin/batch`);
      await sleep(1200);
      await p.getByTestId('batch-run-POSTTRAN').click();
      await p.getByTestId('batch-exec-row-0').filter({ hasText: 'COMPLETED' }).waitFor();
      await p.getByTestId('batch-exec-row-0').scrollIntoViewIfNeeded();
      await sleep(2500);
      await p.getByTestId('batch-tab-rejects').click();
      await sleep(2500);
      await p.goto(`${APP}/accounts/view/${vsam.acctId}`);
      await p.getByTestId('account-currBal').waitFor();
      await p.getByTestId('account-currBal').scrollIntoViewIfNeeded();
      await sleep(4000);
    },
  });

  const stmt = fs.readFileSync(fixture('creastmt_statements.txt'), 'latin1').split('\n').slice(0, 30);
  await segment('07-statement', '7 · Generazione estratti conto CREASTMT (CBSTM03A + CBSTM03B)', {
    left: async (p) => {
      await consoleP(p, ORIG_TITLE, 'JCL CREASTMT · CBSTM03A/CBSTM03B', 'cobol');
      await con(p, 'cmd', './run-cobol-batch.sh        # step [6/6] CREASTMT');
      await con(p, 'out', cobolLog.slice(18, 20), 250);
      await con(p, 'cmd', 'head -30 fixtures/creastmt_statements.txt');
      await con(p, 'out', stmt, 60);
      await sleep(3000);
    },
    as: 'ADMIN001',
    right: async (p) => {
      await p.goto(`${APP}/admin/batch`);
      await sleep(1200);
      await p.getByTestId('batch-run-CREASTMT').click();
      await p.getByTestId('batch-exec-row-0').filter({ hasText: 'CREASTMT' }).filter({ hasText: 'COMPLETED' }).waitFor();
      await p.getByTestId('batch-tab-statements').click();
      await p.getByTestId('batch-stmt-row-0').getByRole('button').click();
      await p.getByTestId('batch-statement-text').scrollIntoViewIfNeeded();
      await sleep(5000);
    },
  });

  const parity = execSync('python3 parity_check.py', { cwd: DEMO }).toString().trimEnd().split('\n');
  await segment('08-results', '8 · Esito: parità saldi COBOL vs Java (50 conti) e suite E2E Playwright su docker compose', {
    left: async (p) => {
      await consoleP(p, 'PARITÀ · output GnuCOBOL (CBTRN02C) vs API Java dopo POSTTRAN', 'java-app/demo/parity_check.py', 'cobol');
      await con(p, 'cmd', 'python3 demo/parity_check.py');
      await con(p, 'out', parity, 150);
      await sleep(4000);
    },
    right: async (p) => {
      await consoleP(p, NEW_TITLE, 'java-app/e2e (Playwright, Chromium)', '');
      await con(p, 'cmd', 'cd e2e && npx playwright test --reporter=list');
      await con(p, 'out', e2eLog, 180);
      await sleep(4000);
    },
  });

  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });

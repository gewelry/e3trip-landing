const { chromium } = require('C:/Users/zhuba/.workbuddy/binaries/node/workspace/node_modules/playwright');
const fs = require('fs');
const exe = 'C:/Users/zhuba/AppData/Local/ms-playwright/chromium-1224/chrome-win64/chrome.exe';
const BASE = 'http://localhost:3001';
const SUB = 'C:/Users/zhuba/WorkBuddy/2026-08-15-10-03-30/landing_page/submissions/submissions.jsonl';

function countLines(){ try { return fs.readFileSync(SUB,'utf8').split('\n').filter(Boolean).length; } catch { return 0; } }

(async()=>{
  const browser = await chromium.launch({ executablePath: exe, headless: true, args:['--no-sandbox'] });
  let pass = true;

  // TEST A: successful submit writes to disk
  const before = countLines();
  const p1 = await browser.newPage();
  await p1.goto(BASE+'/', { waitUntil:'networkidle', timeout:30000 });
  await p1.fill('#applyForm input[name="name"]', 'Max Mustermann');
  await p1.fill('#applyForm input[name="email"]', 'max@uni.de');
  await p1.fill('#applyForm input[name="uni"]', 'TU Muenchen');
  await p1.fill('#applyForm input[name="major"]', 'BWL');
  await p1.selectOption('#applyForm select[name="program"]', 'university');
  await p1.fill('#applyForm textarea[name="msg"]', 'Hallo aus Deutschland');
  await p1.check('#dsgvo');
  await p1.click('#applyForm button[type="submit"]');
  try {
    await p1.waitForSelector('#formOk', { state:'visible', timeout:8000 });
    await p1.waitForTimeout(400);
    const after = countLines();
    const last = fs.readFileSync(SUB,'utf8').trim().split('\n').pop();
    const rec = JSON.parse(last);
    const ok = after === before+1 && rec.email === 'max@uni.de' && rec.consent === true && rec.program === 'university';
    console.log('TEST A (success submit):', ok ? 'PASS' : 'FAIL', '(before='+before+' after='+after+')');
    if(!ok) pass=false;
  } catch(e){ console.log('TEST A (success submit): FAIL', e.message); pass=false; }
  await p1.close();

  // TEST B: API unreachable -> mailto fallback, nothing written
  const before2 = countLines();
  const p2 = await browser.newPage();
  let alertMsg = '';
  p2.on('dialog', async d => { alertMsg = d.message(); await d.accept(); });
  await p2.route('**/api/apply', route => route.abort());
  await p2.goto(BASE+'/', { waitUntil:'networkidle', timeout:30000 });
  await p2.fill('#applyForm input[name="name"]', 'Fail User');
  await p2.fill('#applyForm input[name="email"]', 'fail@uni.de');
  await p2.selectOption('#applyForm select[name="program"]', 'summer');
  await p2.check('#dsgvo');
  await p2.click('#applyForm button[type="submit"]');
  await p2.waitForTimeout(2500);
  const after2 = countLines();
  const okB = alertMsg.length>0 && after2 === before2;
  console.log('TEST B (network fail fallback):', okB ? 'PASS' : 'FAIL', '(alert="'+(alertMsg||'').slice(0,45)+'" lines before/after='+before2+'/'+after2+')');
  if(!okB) pass=false;
  await p2.close();

  await browser.close();
  console.log('\nRESULT:', pass ? 'ALL PASS' : 'SOME FAILED');
  process.exit(pass?0:1);
})();

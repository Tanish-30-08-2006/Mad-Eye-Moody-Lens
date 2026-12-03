// Documentation capture harness: real local UI, synthetic fixtures, simulated unavailable API.
// Requires Playwright; see README.md. Never points at production by default.
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const out = process.env.MML_CAPTURE_DIR || path.join(__dirname, 'runs', new Date().toISOString().replace(/[:.]/g, '-'));
const baseUrl = process.env.MML_CAPTURE_URL || 'http://127.0.0.1:5178';
fs.mkdirSync(out, { recursive: true });
(async () => {
 const browser = await chromium.launch(process.env.MML_BROWSER_EXECUTABLE ? {executablePath:process.env.MML_BROWSER_EXECUTABLE} : {});
 const page = await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1,reducedMotion:'reduce'});
 const errors=[],requests=[],shots=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.method()!=='GET')requests.push({method:r.method(),url:r.url()});});
 await page.route(baseUrl+'/api/**',r=>r.abort('connectionfailed'));
 async function shot(name,fullPage){await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});await page.screenshot({path:path.join(out,name+'.png'),fullPage:!!fullPage});shots.push(name);}
 async function open(hash){await page.goto(baseUrl+'/'+hash);await page.locator('main').waitFor();}
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOwLcgAAAIDARYRQlnRAAAAAElFTkSuQmCC','base64');
 const file=(name,mimeType,buffer)=>({name,mimeType,buffer});
 await open('#file-signature-analyzer');
 await page.getByRole('heading',{name:'File Signature Analyzer.',exact:true}).waitFor();
 await shot('SIG-01-empty-desktop',true);
 await page.locator('#file-signature-analyzer input[type=file]').setInputFiles(file('sample.png','image/png',png));
 await page.locator('.sig-status-badge').filter({hasText:/^MATCH$/}).waitFor();
 await shot('SIG-02-match-desktop',true);
 await page.getByRole('button',{name:'Open in Hex Viewer',exact:true}).click();
 await page.getByRole('heading',{name:'Hexadecimal File Viewer.',exact:true}).waitFor();
 await page.locator('.hex-byte-cell[aria-selected=true]').first().waitFor();
 assert.equal(await page.locator('.hex-byte-cell[aria-selected=true]').count(),8);
 assert((await page.locator('.hex-sig-banner').innerText()).includes('length 8 byte(s)'));
 await shot('HEX-01-signature-handoff-desktop',true);
 await page.setViewportSize({width:390,height:844});
 await shot('HEX-02-signature-handoff-mobile',true);
 await page.setViewportSize({width:1440,height:1000});
 await open('#file-signature-analyzer');
 await page.locator('#file-signature-analyzer input[type=file]').setInputFiles(file('renamed.jpg','image/jpeg',png));
 await page.locator('.sig-status-badge').filter({hasText:'EXTENSION MISMATCH'}).waitFor();
 await shot('SIG-03-mismatch-desktop',true);
 await page.setViewportSize({width:390,height:844});
 await shot('SIG-04-mismatch-mobile',true);
 await page.setViewportSize({width:1440,height:1000});
 await page.locator('#file-signature-analyzer input[type=file]').setInputFiles(file('empty.bin','application/octet-stream',Buffer.alloc(0)));
 await page.locator('.sig-status-badge').filter({hasText:'INSUFFICIENT DATA'}).waitFor();
 await shot('SIG-05-insufficient-data-desktop',true);
 await open('#hex-viewer');
 await page.locator('#hex-viewer input[type=file]').setInputFiles(file('sample.txt','text/plain',Buffer.from('Moody Lens\nHELLO hello\n\x00\xff','latin1')));
 await page.getByText('Raw Binary Mode:',{exact:true}).waitFor();
 await shot('HEX-03-raw-bytes-desktop',true);
 await page.getByLabel('Jump to byte offset',{exact:true}).fill('xyz');
 await page.getByRole('button',{name:'Jump',exact:true}).click();
 await page.getByRole('alert').waitFor();
 await shot('HEX-04-invalid-offset-desktop',true);
 await page.getByLabel('Search mode',{exact:true}).selectOption('ascii');
 await page.getByLabel('Search query',{exact:true}).fill('hello');
 await page.getByRole('button',{name:'Search',exact:true}).click();
 await page.getByText('1 / 2',{exact:true}).waitFor();
 await shot('HEX-05-ascii-search-desktop',true);
 await page.locator('#hex-viewer input[type=file]').setInputFiles(file('empty.bin','application/octet-stream',Buffer.alloc(0)));
 await page.getByRole('heading',{name:'Empty File (0 Bytes)',exact:true}).waitFor();
 await shot('HEX-06-empty-file-desktop',true);
 for(const [hash,name] of [['','APP-01-home-desktop'],['#duplicate-detection','APP-02-duplicates-desktop'],['#sha256-generator','APP-03-sha256-desktop'],['#exif-viewer','APP-04-exif-desktop']]){await open(hash);await shot(name,true);}
 assert.equal(errors.length,0);assert.equal(requests.length,0);
 fs.writeFileSync(path.join(out,'capture-metadata.json'),JSON.stringify({commit:require('node:child_process').execFileSync('git',['rev-parse','HEAD'],{cwd:path.resolve(__dirname,'../../..'),encoding:'utf8'}).trim(),capturedAt:new Date().toISOString(),browser:browser.version(),platform:process.platform,desktop:[1440,1000],mobile:[390,844],deviceScaleFactor:1,reducedMotion:'reduce',apiMode:'All /api/ requests aborted by capture harness; no backend or provider used',pageErrors:errors,nonGetRequests:requests,shots},null,2)+'\n');
 const metadataPath = path.join(out, 'capture-metadata.json');
 const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
 const sha256 = data => require('node:crypto').createHash('sha256').update(data).digest('hex');
 metadata.playwright = require('playwright/package.json').version;
 metadata.fixtures = [
  ['sample.png', png, 'image/png'], ['renamed.jpg', png, 'image/jpeg'],
  ['empty.bin', Buffer.alloc(0), 'application/octet-stream'],
  ['sample.txt', Buffer.from('Moody Lens\nHELLO hello\n\x00\xff','latin1'), 'text/plain']
 ].map(([name, data, mime]) => ({name, bytes:data.length, sha256:sha256(data), mime}));
 metadata.images = shots.map(name => {
  const file = name+'.png', bytes = fs.readFileSync(path.join(out,file));
  return {file,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:sha256(bytes)};
 });
 fs.writeFileSync(metadataPath, JSON.stringify(metadata,null,2)+'\n');
 console.log('CAPTURED',shots.length,'screenshots',browser.version());
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

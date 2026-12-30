const {spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:8759',demo=path.join(root,'qa-preview/league-preview-laptop');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/current-rule-text.json'),'utf8'));
const server=spawn('python3',['-m','http.server','8759','--bind','127.0.0.1'],{cwd:demo,stdio:'ignore'});
(async()=>{for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
const b=await chromium.launch();
try{for(const width of [390,1440]){
const ctx=await b.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await ctx.newPage(),errors=[];
p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
await p.goto(origin+'/?demoRole=player&demoTeams=4&demoNormalized=0#rules/games');
await p.locator('#gameRules .rule-item').first().waitFor({state:'visible',timeout:30000});
await p.evaluate(()=>window.LeagueMotion?.setEnabled(false));
for(const [hash,id,expected] of [['rules/games','gameRules',fixture.game],['rules/transfers','transferRules',fixture.transfer]]){
await p.evaluate(h=>location.hash='#'+h,hash);
await p.locator('#'+id+' .rule-item').first().waitFor({state:'visible'});
for(const theme of ['dark','light']){
await p.evaluate(t=>window.LeagueTheme.set(t),theme);
await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
assert.deepEqual(await p.locator('#'+id+' .rule-item p').allTextContents(),expected);
assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+3),false);
}
}
await p.evaluate(()=>location.hash='#table/budgets');
await p.getByText('ریست ماهانه',{exact:true}).waitFor({state:'visible'});
assert.match(await p.getByText(/در آغاز هر ماه شمسی/).innerText(),/۲۰ میلیون/);
assert.deepEqual(errors,[]);await ctx.close();
console.log('PASS current rules and budget page',width,'dark/light');
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill());

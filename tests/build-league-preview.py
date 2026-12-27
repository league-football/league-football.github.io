#!/usr/bin/env python3
"""Build full, local-only copies of the release website with synthetic data.
Never serves the production URL or imports the real Supabase client."""
import pathlib, re, shutil, sys, zipfile
from html.parser import HTMLParser
R=pathlib.Path(__file__).resolve().parents[1]
OUT=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else R/'qa-preview').resolve()
OUT.mkdir(parents=True,exist_ok=True)
class ArchiveMask(HTMLParser):
    # Preserve the archive's page and table layout, mask historical data cells.
    def __init__(self): super().__init__(convert_charrefs=False); self.parts=[]; self.stack=[]
    void={'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'}
    def handle_starttag(self,t,a):
        self.parts.append(self.get_starttag_text())
        if t not in self.void:self.stack.append(t)
    def handle_endtag(self,t):
        self.parts.append('</'+t+'>')
        if t in self.stack:self.stack=self.stack[:len(self.stack)-1-self.stack[::-1].index(t)]
    def handle_startendtag(self,t,a): self.parts.append(self.get_starttag_text())
    def handle_data(self,d):
        mask='body' in self.stack and any(t in self.stack for t in ('td','p','li','bdi','small'))
        self.parts.append('نمونه' if mask and d.strip() else d)
    def handle_entityref(self,n):self.parts.append('&'+n+';')
    def handle_charref(self,n):self.parts.append('&#'+n+';')
    def handle_decl(self,d):self.parts.append('<!'+d+'>')
    def handle_comment(self,d):pass
SERVER='''#!/usr/bin/env python3
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import webbrowser, threading, functools, sys
root=Path(__file__).resolve().parent
port=int(sys.argv[1]) if len(sys.argv)>1 else PORT
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header("Content-Security-Policy","default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; frame-src 'self'; worker-src 'none'; form-action 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'")
  self.send_header("Cache-Control","no-store")
  super().end_headers()
 def do_POST(self): self.send_error(403,"Synthetic preview: writes cannot leave browser")
server=ThreadingHTTPServer(("127.0.0.1",port),functools.partial(Handler,directory=str(root)))
url=f"http://127.0.0.1:{port}/preview-launch.html"
print(url,flush=True)
if "--no-browser" not in sys.argv: threading.Timer(0.5,lambda:webbrowser.open(url)).start()
server.serve_forever()
'''
def build(name,width,port):
    dest=OUT/name
    if dest.exists():shutil.rmtree(dest)
    dest.mkdir()
    for f in R.iterdir():
        if f.is_file() and (f.name in ('index.html','recovery.html','offline-sw.js','calls.js','calls.css','news-pins.js','news-pins.css','referee-news-status.js') or f.name.startswith(('league-','manifest'))):
            shutil.copy2(f,dest/f.name)
    for d in ['account','assistant','statistics','archive-1405','assets','season2-lab']:shutil.copytree(R/d,dest/d)
    shutil.copy2(R/'season2-lab.js',dest/'season2-lab.js')
    # Client-only local demo. The actual UI source is preserved, including all route renderers.
    shutil.copy2(R/'tests/league-preview-mock.js',dest/'preview-mock.js')
    for f in [dest/'index.html',dest/'account/index.html',dest/'assistant/index.html',dest/'statistics/index.html',dest/'recovery.html']:
        if not f.exists():continue
        s=f.read_text()
        # Do not let the production client load from a CDN, even if the demo SDK fails.
        s,n=re.subn(r'<script\s+(?:defer\s+)?src="(?:https://cdn\.jsdelivr\.net/npm/@supabase/supabase-js[^"]*|/vendor/supabase-[0-9.]+\.js)"\s*>\s*</script>','<script src="/preview-mock.js"></script>',s)
        if f.name=='index.html' and f.parent.name in ('account','assistant','statistics',name):assert n==1,str(f)
        s=re.sub(r'<link[^>]+(?:href="https://cdn\.jsdelivr\.net[^"]*"|href="https://fonts\.[^"]*")[^>]*>','',s)
        s=s.replace('https://tzcmwolpvoygelavuxwz.supabase.co','https://preview-backend.invalid')
        s=re.sub(r'sb_publishable_[A-Za-z0-9_-]+','preview-only',s)
        s=s.replace('connect-src https://preview-backend.invalid',"connect-src 'self'")
        f.write_text(s)
    for f in dest.rglob('*.js'):
        if f.name=='preview-mock.js':continue
        s=f.read_text()
        s=s.replace('https://tzcmwolpvoygelavuxwz.supabase.co','https://preview-backend.invalid')
        s=re.sub(r'sb_publishable_[A-Za-z0-9_-]+','preview-only',s)
        f.write_text(s)
    f=dest/'archive-1405/index.html'
    f.write_text('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>آرشیو آزمایشی</title><h1>آرشیو ساختگی</h1><article id="points">تیم نمونه الف: ۱۰ امتیاز</article><a href="/#seasons">بازگشت به فصل‌ها</a></html>')
    # Existing historical announcement remains recognizably historical; not an active signup.
    launcher='''<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>پیش‌نمایش مستقل لیگ</title><style>body{margin:0;background:#111b2c;color:#f5f8ff;font:15px/1.6 Tahoma,Arial,sans-serif;text-align:center}nav{padding:9px;display:flex;flex-wrap:wrap;justify-content:center;gap:7px}a{color:#e5f0ff;background:#264a73;border-radius:8px;padding:8px 11px;text-decoration:none}a:focus-visible{outline:2px solid #fff}iframe{display:block;width:min(100%,WIDTHpx);height:calc(100dvh - 105px);min-height:500px;margin:auto;border:0;background:#0b1220}header{padding:9px;font-weight:bold}</style><header>پیش‌نمایش MODE · حساب‌های کاملاً ساختگی · بدون اتصال به تولید</header><nav><a target="demo" href="/?demoRole=player&amp;demoTeams=4&amp;demoNormalized=0#dashboard">فصل آزمایشی ۴ تیمی</a><a target="demo" href="/?demoRole=player&amp;demoTeams=5&amp;demoNormalized=0#dashboard">فصل آزمایشی ۵ تیمی</a><a target="demo" href="/?demoRole=player&amp;demoTeams=6&amp;demoNormalized=0#dashboard">فصل آزمایشی ۶ تیمی</a><a target="demo" href="/?demoRole=manager&amp;demoTeams=5&amp;demoNormalized=1#operations">عملیات فصل جدید (نمایش ۵ تیم)</a><a target="demo" href="/?demoRole=manager&amp;demoTeams=6&amp;demoNormalized=1#operations">عملیات فصل جدید (نمایش ۶ تیم)</a><a target="demo" href="/?demoRole=public#dashboard">عمومی</a><a target="demo" href="/account/?demoRole=player">بازیکن</a><a target="demo" href="/account/?demoRole=captain">کاپیتان</a><a target="demo" href="/account/?demoRole=referee#referee">داور</a><a target="demo" href="/account/?demoRole=manager">مدیر ۱</a><a target="demo" href="/account/?demoRole=manager2">مدیر ۲</a><a target="demo" href="/#dashboard">داشبورد</a><a target="demo" href="/?demoContractWindow=before&amp;demoRole=manager#contracts">قبل از مهلت قرارداد</a><a target="demo" href="/?demoContractWindow=after&amp;demoRole=manager#market">بعد از مهلت قرارداد</a><a target="demo" href="/?demoPosterThemes=1&amp;demoRole=public#news">پوسترهای روشن و تاریک اخبار</a><a target="demo" href="/assistant/">دستیار</a><a target="demo" href="/statistics/">مرکز آمار</a><a target="demo" href="/season2-lab/">آزمایشگاه فصل جدید</a></nav><iframe name="demo" title="نسخه کامل آزمایشی سایت" src="/?demoRole=player#dashboard"></iframe></html>'''
    (dest/'preview-launch.html').write_text(launcher.replace('WIDTH',str(width)).replace('MODE','موبایل' if name.endswith('mobile') else 'لپ‌تاپ'))
    (dest/'start.py').write_text(SERVER.replace('PORT',str(port)))
    (dest/'README.txt').write_text('این نسخه مستقل است و به Supabase، GitHub یا سایت رسمی وصل نمی‌شود.\nفایل ZIP را استخراج کنید. در همان پوشه python3 start.py را اجرا کنید.\nنشانی http://127.0.0.1:'+str(port)+'/preview-launch.html باز می‌شود.\nاز نوار بالا حساب آزمایشی را انتخاب کنید. تنظیم مهلت و ثبت/بررسی درخواست داوری با داده ساختگی قابل آزمایش است. سایر عملیات قدیمی ممکن است به صورت فقط خواندنی یا محدود به نمایش شبیه‌سازی شده باشند. هیچ آزمون رابط جایگزین آزمون SQL نیست.\nبرای پایان، Ctrl+C. برای پاک‌کردن تغییرات آزمایشی، داده سایت localhost را پاک کنید.')
    z=OUT/(name+'.zip')
    with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED) as a:
        for f in sorted(dest.rglob('*')):
            if f.is_file():a.write(f,f.relative_to(dest))
    with zipfile.ZipFile(z) as a: assert a.testzip() is None
    print(z, z.stat().st_size)
build('league-preview-mobile',390,8731)
build('league-preview-laptop',1440,8732)

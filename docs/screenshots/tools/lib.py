import json, os
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:5199'
W='/home/claude/work'
def launch(p):
    return p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
def new_page(browser, lang, scheme, w, h, dpr, touch=True, mobile=True):
    ctx = browser.new_context(viewport={'width':w,'height':h}, device_scale_factor=dpr,
        color_scheme=scheme, has_touch=touch, is_mobile=mobile,
        locale='el-GR' if lang=='el' else 'en-GB', timezone_id='Europe/Athens')
    # fixed clock: evening, 9 Dec 2026
    ctx.add_init_script("""(()=>{const fixed=new Date('2026-12-09T08:42:00+02:00').getTime();const D=Date;const off=fixed-D.now();
      class F extends D{constructor(...a){if(a.length===0){super(D.now()+off)}else{super(...a)}} static now(){return D.now()+off}}
      window.Date=F;})()""")
    page = ctx.new_page()
    page.goto(BASE+'/'); page.wait_for_timeout(800)
    data=json.load(open(f'{W}/demo-{lang}.json'))
    page.evaluate("""async (d)=>{const m=await import('/src/db/repo.ts');await m.importFarm(d)}""", data)
    page.goto(BASE+'/'); page.wait_for_timeout(1500)
    return ctx, page

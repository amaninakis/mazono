import sys, json
from lib import *
DEVICES = {
  'android': dict(w=412, h=869, dpr=2.5, touch=True, mobile=True),
  'iphone':  dict(w=393, h=774, dpr=3,   touch=True, mobile=True),
  'ipad':    dict(w=820, h=1136, dpr=2,  touch=True, mobile=True),
  'desktop': dict(w=1440, h=900, dpr=2,  touch=False, mobile=False),
}
def go(page, route):
    page.evaluate("(r)=>document.querySelector('#root').__vue_app__.config.globalProperties.$router.push(r)", route)
    page.wait_for_timeout(1400)
def latest_extraction(page):
    return page.evaluate("""async()=>{const m=await import('/src/db/db.ts');const a=(await m.localDb().extractions.toArray()).filter(x=>!x.deletedAt).sort((p,q)=>p.date<q.date?-1:1);return a.at(-1).id}""")
def settle(page, ms=900): page.wait_for_timeout(ms)

def scene_home(page, dev):  go(page,'/')
def scene_log(page, dev):   go(page,'/new')
def scene_journal(page, dev):
    go(page,'/journal')
    # open yesterday (8 Dec) so entries show
    page.get_by_text('8', exact=True).first.click() if False else None
    page.evaluate("""()=>{const cells=[...document.querySelectorAll('button')].filter(b=>b.textContent.trim().replace(/\\s+/g,' ')==='8'||/^8\\b/.test(b.textContent.trim()));cells.forEach(()=>{});}""")
    for b in page.locator('button').all():
        try:
            t=b.inner_text(timeout=200).strip().split('\n')[0]
        except Exception: continue
        if t=='8': b.click(); break
    settle(page)
def scene_oil(page, dev):   go(page,'/oil')
def scene_pressing(page, dev):
    go(page,'/oil/'+latest_extraction(page))
def scene_money(page, dev): go(page,'/money')
def scene_reports(page, dev): go(page,'/reports')
def scene_yield(page, dev):
    go(page,'/reports')
    page.get_by_text({'en':'Yield','el':'Απόδοση'}[LANG], exact=True).first.click(); settle(page,1500)
def scene_dark_home(page, dev): go(page,'/')
SCENES = {'home':scene_home,'log':scene_log,'journal':scene_journal,'oil':scene_oil,'pressing':scene_pressing,
          'money':scene_money,'reports':scene_reports,'yield':scene_yield}

LANG='en'
def run(lang, scheme, devs, scenes, tag=None):
    global LANG; LANG=lang
    tag = tag or f'{lang}-{scheme}'
    with sync_playwright() as p:
        b = launch(p)
        for d in devs:
            c = DEVICES[d]
            ctx,page = new_page(b, lang, scheme, c['w'], c['h'], c['dpr'], c['touch'], c['mobile'])
            for s in scenes:
                try:
                    SCENES[s](page, d)
                    page.wait_for_timeout(700)
                    page.screenshot(path=f'{W}/raw/{tag}-{d}-{s}.png')
                except Exception as e:
                    print('FAIL', tag, d, s, repr(e)[:200])
            ctx.close()
        b.close()
if __name__=='__main__':
    lang, scheme = sys.argv[1], sys.argv[2]
    devs = sys.argv[3].split(','); scenes = sys.argv[4].split(',')
    run(lang, scheme, devs, scenes)

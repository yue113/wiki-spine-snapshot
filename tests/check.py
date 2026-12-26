"""Offline interaction checks. Run python3 build.py before running this file."""
import json
import os
import re
import shutil
from pathlib import Path
from zipfile import ZipFile

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
TESTS = ROOT / "tests"
SPINE = Path(os.getenv("SPINE_WEBGL", ROOT / "node_modules/@esotericsoftware/spine-webgl/dist/iife/spine-webgl.js"))
SCRIPT = (ROOT / "WikiSpine.user.js").read_text(encoding="utf-8")
with ZipFile(ROOT / "WikiSpine-Chrome.zip") as z:
    assert z.testzip() is None
    MANIFEST = json.loads(z.read("manifest.json"))
    PANEL = z.read("panel.js").decode()
    assert PANEL == SCRIPT.split("// ==/UserScript==\n", 1)[1]
    assert re.search(r"@version\s+(\S+)", SCRIPT)[1] == MANIFEST["version"] == "5.1"
    assert all(z.read(n) == (ROOT / "extension" / n).read_bytes() for n in z.namelist())


def page_for(browser, kind, width, height, code=PANEL, setup=None):
    page = browser.new_page(viewport={"width":width,"height":height}, is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.set_default_timeout(10000)
    page.set_content('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><canvas width="256" height="400"></canvas>')
    if kind == "spine":
        page.add_script_tag(path=str(SPINE))
    page.add_script_tag(path=str(TESTS / (kind + ".js")))
    if setup:
        page.evaluate(setup)
    page.add_script_tag(content=code)
    page.evaluate("fixture.draw()")
    page.tap("#fold")
    page.tap("#pause")
    page.locator("#review").wait_for()
    return page,errors


def val(page):
    return float(page.input_value("#seconds"))


def seek(page, value):
    page.fill("#seconds", str(value))
    page.tap("#go")
    assert abs(val(page) - value) < 0.000002


def check_layout(p):
    assert p.locator("#still").evaluate("""c=>{
      const t=c.nextElementSibling, root=c.getRootNode(), section=root.querySelector('section')
      return t.id==='togglePlayback' && t.nextElementSibling.id==='playbackMenu'
        && root.querySelector('#review').lastElementChild.contains(root.querySelector('#cuts'))
        && section.scrollWidth<=section.clientWidth+1
        && section.getBoundingClientRect().left>=0
        && section.innerText.split('边缘裁切').length===2
    }""")
    assert p.locator('section').text_content().count('去透明留白') == 1


def check_menu(p, opened):
    assert p.get_attribute('#togglePlayback','aria-expanded') == str(opened).lower()
    for control in ['play','speed','loop','seek']:
        assert p.is_visible('#'+control) == opened
    for control in ['pause','next','back','seconds','go','zero','rate','toggleCuts']:
        assert p.is_visible('#'+control)
    check_layout(p)


def download(p, control, size):
    p.tap('#wide')
    p.select_option('#size',str(size))
    p.tap('#wide')
    with p.expect_download(timeout=40000) as dl:
        p.tap(control)
    file=dl.value
    assert f"-F{round(val(p)*1e6)}us-" in file.suggested_filename
    image=Image.open(file.path())
    image.load()
    assert image.format=='PNG'
    return image


def playback(browser, width, height, code):
    p,errors=page_for(browser,'pixi',width,height,code)
    assert val(p)==1 and p.evaluate('fixture.actor.state.timeScale')==0
    check_menu(p,False)
    p.tap('#next')
    assert abs(val(p)-1-1/120)<0.000002
    p.tap('#back')
    p.select_option('#rate','custom')
    p.fill('#ms','5')
    seek(p,1.125)
    p.tap('#next')
    assert val(p)==1.13
    p.tap('#back')
    assert val(p)==1.125
    p.tap('#toggleCuts')
    for i in range(6):
        p.tap('#togglePlayback')
        check_menu(p, i%2==0)
        assert p.is_visible('#cuts') and val(p)==1.125
    p.tap('#toggleCuts')
    p.tap('#togglePlayback')
    p.select_option('#speed','2')
    p.check('#loop')
    p.tap('#play')
    p.wait_for_function("fixture.pose>1.22")
    p.tap('#togglePlayback')
    check_menu(p,False)
    t=val(p)
    p.wait_for_timeout(100)
    assert t==val(p)
    p.tap('#togglePlayback')
    assert p.is_checked('#loop') and p.input_value('#speed')=='2' and p.inner_text('#play')=='播放'
    # Measure speed over animation frame callbacks, excluding Playwright input latency.
    for speed in [0.5,2]:
        seek(p,1)
        p.select_option('#speed',str(speed))
        ratio=p.evaluate("""async()=>{
          const r=document.querySelector('#frame-saving-panel').shadowRoot
          const play=r.querySelector('#play'),seconds=r.querySelector('#seconds')
          const start=performance.now(),v=+seconds.value
          play.click()
          await new Promise(resolve=>requestAnimationFrame(function tick(){
            if(performance.now()-start>=280) resolve()
            else requestAnimationFrame(tick)
          }))
          const elapsed=performance.now()-start
          play.click()
          return (+seconds.value-v)*1000/elapsed
        }""")
        assert abs(ratio-speed)<0.22*speed, (ratio,speed)
    p.uncheck('#loop')
    p.tap('#play')
    p.locator('#seek').evaluate("e=>e.scrollIntoView({block:'center'})")
    r=p.locator('#seek').bounding_box()
    x,y=r['x'],r['y']+r['height']/2
    p.mouse.move(x+30,y)
    p.mouse.down()
    p.mouse.move(x+.74*r['width'],y,steps=5)
    p.mouse.up()
    assert 5.5<val(p)<6.5 and p.inner_text('#play')=='播放'
    # Exercise native touch dragging as well as the desktop pointer path.
    cdp=p.context.new_cdp_session(p)
    for n in range(8):
        point={'x':x+r['width']*(.74-.065*n),'y':y}
        cdp.send('Input.dispatchTouchEvent',{'type':'touchMove' if n else 'touchStart','touchPoints':[point]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    cdp.detach()
    assert 1.8<val(p)<2.8, val(p)
    seek(p,7.95)
    p.tap('#play')
    p.wait_for_function("fixture.pose===8")
    assert val(p)==8 and p.inner_text('#play')=='播放'
    p.tap('#back')
    p.check('#loop')
    p.tap('#play')
    p.wait_for_function("fixture.pose<4")
    p.tap('#play')
    assert 0<val(p)<4
    p.tap('#next')
    assert download(p,'#save',3000).size==(3000,3000)
    p.tap('#play')
    p.tap('#pause')
    assert not p.is_visible('#review') and p.inner_text('#pause')=='暂停'
    assert p.evaluate("fixture.actor.state.timeScale") == 1.25
    assert p.evaluate("()=>{const a=fixture.actor,e=a.state.getCurrent(0),v=e.trackTime;a.update(.2);return e.trackTime-v}")>0.24
    assert not errors,errors
    p.close()
    print('PASS playback, folding, manual positioning, PNG, resume',width,height,flush=True)


def measure(p):
    return p.locator('#still').evaluate("""c=>{
      const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data
      let l=w,r=0,t=h,b=0
      for(let i=0;i<d.length;i+=4)if(d[i]>150){
        let x=i/4%w,y=Math.floor(i/4/w)
        l=Math.min(x,l);r=Math.max(x,r);t=Math.min(y,t);b=Math.max(y,b)
      }
      return [(r-l)/w,(r+l)/2/w,(b+t)/2/h]
    }""")


def preview(browser):
    p,errors=page_for(browser,'spine',390,844)
    v=measure(p)
    assert .75<v[0]<.85 and abs(v[1]-.5)<.02 and abs(v[2]-.5)<.02
    p.tap('text=查看全图')
    assert .07<measure(p)[0]<.09
    p.tap('text=聚焦主体')
    p.tap('#next')
    assert measure(p)==v
    check_menu(p,False)
    p.tap('#togglePlayback')
    check_menu(p,True)
    p.tap('#play')
    p.wait_for_function("Number(document.querySelector('#frame-saving-panel').shadowRoot.querySelector('#seconds').value)>.03")
    p.tap('#togglePlayback')
    assert measure(p)==v
    seek(p,.5)
    im=download(p,'#full',3000)
    assert im.size==(3000,3000)
    assert im.getpixel((1500,1500))==(0,0,0,255) and im.getpixel((2230,1380))[0]>150
    p.tap('#wide')
    p.check('#trim')
    p.tap('#wide')
    trimmed=download(p,'#save',3000)
    w,h=trimmed.size
    assert 2800<w<3000 and 1200<h<1500
    assert trimmed.getpixel((w//2,h//2))==(0,0,0,255) and trimmed.getpixel((w*3//4,h*41//100))[0]>150
    p.tap('#pause')
    assert p.evaluate("()=>{const a=fixture.player;a.drawFrame(.1);return !a.paused && Math.abs(a.animationState.getCurrent(0).trackTime-.6)<1e-5}")
    assert not errors,errors
    p.close()
    print('PASS Spine preview, panorama, trim, resume',v,trimmed.size,flush=True)


if __name__ == '__main__':
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path=os.getenv('CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader'])
        playback(browser,390,844,PANEL)
        playback(browser,320,640,SCRIPT)
        preview(browser)
        browser.close()

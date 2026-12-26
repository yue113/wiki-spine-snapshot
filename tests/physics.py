"""Check exact physics poses and the amount of work for a 120-second animation."""
from check import PANEL, ROOT, SPINE, TESTS, download, seek, val
import argparse
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

MODULES=Path(os.getenv("PIXI_MODULES", ROOT/"node_modules"))


def open_physics(browser, pixi=False, code=PANEL):
    p=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    errors=[]
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(12000)
    p.set_content('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><canvas width="256" height="400"></canvas>')
    if pixi:
        p.add_script_tag(path=str(MODULES/'pixi.js/dist/pixi.js'))
        p.add_script_tag(path=str(MODULES/'@esotericsoftware/spine-pixi-v8/dist/iife/spine-pixi-v8.js'))
    else:
        p.add_script_tag(path=str(SPINE))
    p.add_script_tag(path=str(TESTS/'physics.js'))
    p.evaluate('configurePhysics()')
    p.add_script_tag(content=code)
    p.evaluate('fixture.draw()')
    p.tap('#fold')
    p.tap('#pause')
    p.locator('#review').wait_for()
    return p,errors


def ready(p):
    p.wait_for_function("!document.querySelector('#frame-saving-panel').shadowRoot.querySelector('#save').disabled")
    assert p.locator('#still').evaluate("c=>c.width>0"),p.locator('section').inner_text()


def check_point(p,t):
    p.evaluate('fixture.updates=0')
    seek(p,t)
    ready(p)
    error=p.evaluate("t=>fixture.compare(t)",t)
    work=p.evaluate("fixture.updates")
    assert error is not None and error<1e-7,(t,error,work)
    return work


def cancel_cold_seek(p):
    # Two seeks in the same task must not allow the first request to publish late.
    assert p.evaluate("""()=>{
      const root=document.querySelector('#frame-saving-panel').shadowRoot
      root.querySelector('#seconds').value='118'
      root.querySelector('#go').click()
      const busy=root.querySelector('#save').disabled,updates=fixture.updates
      root.querySelector('#zero').click()
      return busy && updates<=365 && !root.querySelector('#save').disabled
    }""")
    p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))")
    assert val(p)==0 and p.evaluate("fixture.compare(0)")<1e-7


def playback(p,continuous):
    # Sample the actual requestAnimationFrame loop. The long run crosses the full clip at 2x.
    seek(p,0 if continuous else 119.6)
    ready(p)
    p.tap('#togglePlayback')
    p.select_option('#speed','2')
    p.check('#loop')
    data=p.evaluate("""async()=>{
      const root=document.querySelector('#frame-saving-panel').shadowRoot
      const button=root.querySelector('#play'),seconds=root.querySelector('#seconds')
      let previous=+seconds.value,frames=0,wrapped=false
      const start=performance.now(),initial=previous
      fixture.updates=0
      button.click()
      await new Promise(resolve=>requestAnimationFrame(function tick(){
        const now=+seconds.value
        frames++
        if(now<previous)wrapped=true
        previous=now
        if(wrapped || performance.now()-start>70000) resolve()
        else requestAnimationFrame(tick)
      }))
      const elapsed=(performance.now()-start)/1000
      button.click()
      const t=+root.querySelector('#seek').value
      return {frames,elapsed,wrapped,updates:fixture.updates,speed:(120-initial+t)/elapsed,error:fixture.compare(t)}
    }""")
    print('Loop',data,flush=True)
    assert data['wrapped'] and 1.6<data['speed']<2.2 and data['error']<1e-6
    assert data['updates']<=data['frames']*4+int(data['elapsed']*120)+70
    p.uncheck('#loop')
    seek(p,119.95)
    ready(p)
    p.select_option('#speed','0.5')
    p.tap('#play')
    p.wait_for_function("document.querySelector('#frame-saving-panel').shadowRoot.querySelector('#play').textContent==='播放'")
    assert val(p)==120 and p.evaluate('fixture.compare(120)')<1e-7
    p.tap('#togglePlayback')
    p.tap('#back')
    ready(p)
    assert p.evaluate('fixture.compare(120-1/120)')<1e-7
    p.tap('#next')
    assert val(p)==120


def run(browser,pixi,continuous):
    p,errors=open_physics(browser,pixi)
    ready(p)
    print('Runtime',p.evaluate("window.PIXI?.VERSION||'Spine WebGL'"),flush=True)
    cancel_cold_seek(p)
    first=check_point(p,119.95)
    nearby=check_point(p,119.967)
    jumps=[1,25,25.012,8.3,98.502,30.24999,30.25,30.2501,63.7,93.5,0.003,119.125,120]
    work=[check_point(p,t) for t in jumps]
    print('First long seek, nearby, subsequent seeks', first,nearby,work,flush=True)
    assert nearby<=5 and max(work)<=31
    im=download(p,'#save',3000)
    assert im.size==(3000,3000) and im.getbbox()
    assert p.evaluate("fixture.compare(120)")<1e-7
    playback(p,continuous)
    p.select_option('#anim','other')
    assert val(p)==0
    seek(p,1.2)
    ready(p)
    p.select_option('#anim','long')
    assert check_point(p,1.8)>90  # No stale checkpoints from another animation.
    p.tap('#pause')
    assert not p.is_visible('#review')
    assert not errors,errors
    print('PASS physics',flush=True)
    p.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--continuous',action='store_true',help='Play a complete 120 s loop per renderer at 2x.')
    args=parser.parse_args()
    with sync_playwright() as w:
        b=w.chromium.launch(executable_path=os.getenv('CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader'])
        for pixi in [False,True]:
            run(b,pixi,args.continuous)
        b.close()

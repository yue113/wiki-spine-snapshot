"""Fault injection for exit, playback, export and interrupted seeks."""
import os
import shutil

from playwright.sync_api import sync_playwright
from check import page_for, download, seek, val
from physics import open_physics


def exited(p, errors):
    assert p.is_hidden('#review') and p.inner_text('#pause')=='暂停'
    assert p.inner_text('#save')=='高清保存'
    assert all(p.is_enabled(k) for k in ['#save','#full','#pause','#instant'])
    assert not errors,errors


def pixi_failures(browser):
    p,errors=page_for(browser,'pixi',390,844)
    p.evaluate("""()=>{
      const f=fixture
      f.failures=[]
      PIXI.Container.prototype.destroy=function(){
        f.failures.push(['group',f.actor.state.timeScale])
        throw Error('group cleanup')
      }
      f.actor.constructor.prototype.destroy=function(){
        if(this===f.actor)f.liveDestroyed=true
        f.failures.push(['clone',f.actor.state.timeScale])
        throw Error('clone cleanup')
      }
      const create=PIXI.RenderTexture.create
      PIXI.RenderTexture.create=options=>{
        const target=create(options)
        target.destroy=()=>{f.failures.push(['target']);throw Error('texture cleanup')}
        return target
      }
    }""")
    p.tap('#pause')
    exited(p,errors)
    assert p.evaluate("fixture.actor.state.timeScale")==1.25
    assert p.evaluate("fixture.failures")==[['group',1.25],['clone',1.25]]
    p.tap('#pause')
    p.tap('#next')
    assert abs(val(p)-1-1/120)<.000002
    p.tap('#togglePlayback')
    p.tap('#play')
    p.wait_for_function('fixture.pose>1.05')
    p.tap('#play')
    seek(p,2.5)
    for control in ['#save','#full']:
        assert download(p,control,3000).size==(3000,3000)
        assert p.is_enabled('#pause') and p.is_enabled('#save')
    assert p.evaluate("fixture.failures.some(x=>x[0]==='target') && !fixture.liveDestroyed")
    p.tap('#pause')
    exited(p,errors)
    assert p.evaluate("fixture.actor.state.timeScale")==1.25
    assert p.evaluate("()=>{fixture.actor.update(.2);return fixture.actor.state.getCurrent(0).trackTime}")==2.75
    p.close()
    print('PASS Pixi disposal failures, repeat entry and two exports',flush=True)


def state_recovery(browser):
    p,errors=page_for(browser,'pixi',320,640,setup="()=>{fixture.actor.state.timeScale=0}")
    p.tap('#pause')
    exited(p,errors)
    assert p.evaluate('fixture.actor.state.timeScale')==0
    p.evaluate("fixture.actor.state.timeScale=.75")
    p.tap('#pause')
    p.evaluate("""()=>{
      const a=fixture.actor
      fixture.original=a.state
      a.state={...a.state,timeScale:1.5}
      a.state.getCurrent=()=>{fixture.newPlayerTouched=true;throw Error('new player is not ready')}
    }""")
    p.tap('#pause')
    exited(p,errors)
    assert p.evaluate('[fixture.original.timeScale,fixture.actor.state.timeScale]')==[.75,1.5]
    assert not p.evaluate('!!fixture.newPlayerTouched')
    p.evaluate("fixture.actor.state=fixture.original")
    p.tap('#pause')
    p.tap('#togglePlayback')
    p.tap('#play')
    p.evaluate("""()=>{
      window.cancelAnimationFrame=()=>{throw Error('cancel failed')}
      dispatchEvent(new Event('pagehide'))
    }""")
    exited(p,errors)
    frame_count=p.evaluate('fixture.frames')
    p.wait_for_timeout(120)
    assert p.evaluate('fixture.frames')==frame_count
    assert p.evaluate('fixture.actor.state.timeScale')==.75
    p.tap('#pause')
    p.evaluate("fixture.actor.destroyed=true")
    p.locator('#review').wait_for(state='hidden')
    exited(p,errors)
    assert p.evaluate('fixture.actor.state.timeScale')==.75
    p.close()
    print('PASS initially paused, replaced state, pagehide and disposed actor',flush=True)


def spine_failures(browser):
    p,errors=page_for(browser,'spine',390,844)
    p.evaluate("""()=>{
      const f=fixture
      f.calls=[]
      const fail=name=>()=>{f.calls.push([name,f.player.paused]);throw Error(name)}
      spine.GLTexture.prototype.dispose=fail('texture')
      spine.SceneRenderer.prototype.dispose=fail('renderer')
      const get=WebGLRenderingContext.prototype.getExtension
      WebGLRenderingContext.prototype.getExtension=function(name){
        if(name==='WEBGL_lose_context')return {loseContext:fail('context')}
        return get.call(this,name)
      }
      f.player.animationState.apply=fail('seek')
    }""")
    p.tap('#pause')
    exited(p,errors)
    calls=p.evaluate('fixture.calls')
    assert calls[0]==['seek',True] and calls[-2:]==[['renderer',False],['context',False]],calls
    assert ['texture',False] in calls and not p.evaluate('fixture.player.paused')
    p.evaluate('fixture.player.paused=true')
    p.tap('#pause')
    p.tap('#pause')
    exited(p,errors)
    assert p.evaluate('fixture.player.paused')
    p.evaluate("""()=>{
      let paused=false
      fixture.restoreCalls=0
      Object.defineProperty(fixture.player,'paused',{
        get(){return paused},
        set(v){
          if(!v && ++fixture.restoreCalls===1)throw Error('temporary setter failure')
          paused=v
        }
      })
    }""")
    p.tap('#pause')
    p.tap('#pause')
    exited(p,errors)
    assert p.evaluate('[fixture.player.paused,fixture.restoreCalls]')==[False,2]
    p.close()
    print('PASS Spine synchronization error, texture, renderer, GL context and pause state',flush=True)


def interrupted_seek(browser,pixi):
    p,errors=open_physics(browser,pixi)
    if pixi:
        p.evaluate("""()=>{
          const destroy=PIXI.Container.prototype.destroy
          fixture.destroyCalls=0
          PIXI.Container.prototype.destroy=function(options){
            const group=this.children?.some(child=>child instanceof spine.Spine)
            destroy.call(this,options)
            if(group){
              fixture.destroyCalls++
              throw Error('group raised after releasing its children')
            }
          }
        }""")
    result=p.evaluate("""()=>{
      const root=document.querySelector('#frame-saving-panel').shadowRoot
      root.querySelector('#seconds').value='119'
      root.querySelector('#go').click()
      const busy=root.querySelector('#save').disabled
      window.cancelAnimationFrame=()=>{throw Error('cancel failed')}
      root.querySelector('#pause').click()
      return [busy,fixture.updates]
    }""")
    assert result[0]
    if pixi:
        assert p.evaluate('fixture.destroyCalls')>=2
    exited(p,errors)
    p.wait_for_timeout(130)
    assert not errors and p.evaluate('fixture.updates')==result[1]
    assert p.evaluate("window.PIXI ? fixture.player.state.timeScale===1 : !fixture.player.paused")
    p.close()
    print('PASS interrupted physical seek', 'Pixi' if pixi else 'Spine WebGL',flush=True)


if __name__=='__main__':
    with sync_playwright() as w:
        b=w.chromium.launch(executable_path=os.getenv('CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader'])
        pixi_failures(b)
        state_recovery(b)
        spine_failures(b)
        interrupted_seek(b,False)
        interrupted_seek(b,True)
        b.close()

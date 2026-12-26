// ==UserScript==
// @name         Wiki Spine 快照
// @author       yue113
// @namespace    https://github.com/yue113/wiki-spine-snapshot
// @description  识别 Wiki 的 Spine 动画，逐帧预览并导出透明 PNG。
// @version      5.1
// @match        https://*.gamekee.com/*
// @match        https://bluearchive.wiki/*
// @match        https://wiki.biligame.com/*
// @match        https://*.wiki.gg/*
// @match        https://*.fandom.com/*
// @match        https://*.huijiwiki.com/*
// @match        https://*.moegirl.org.cn/*
// @match        https://*.schaledb.com/*
// @sandbox      raw
// @inject-into  page
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(()=>{
 if(document.getElementById('frame-saving-panel')){
  const button=document.getElementById('frame-saving-panel').shadowRoot?.querySelector('#fold')
  if(button?.textContent==='快照')button.click()
  return
 }
 const box=document.createElement('div')
 box.id='frame-saving-panel'
 box.style.cssText='position:fixed;right:6px;top:calc(8px + env(safe-area-inset-top,0px));z-index:2147483647'
 document.documentElement.append(box)
 const root=box.attachShadow({mode:'open'})
 root.innerHTML=`<style>section{background:#142e30;color:white;padding:6px;border-radius:12px;font:14px system-ui;max-width:92vw}button,select,a{font:inherit;border:none;padding:9px;border-radius:8px;color:#123;background:#c2ffe3;max-width:29vw;min-height:38px;padding:8px 5px}a{display:block;margin-top:5px;max-width:100%;min-height:0}section{max-height:85vh;overflow:auto}small{display:block;max-width:270px}select{background:#fff}</style><section><span><select aria-label="选择画布"></select> <button id="wide">设置</button> <button id="save">高清保存</button> </span><button id="fold">−</button><div hidden id="opts" style="padding:8px;line-height:2.5">
<button id="instant">原帧快拍</button> <select id="factor"><option value="0">自动</option><option value="2">最高 2×</option><option value="3">最高 3×</option><option value="4">最高 4×</option></select><br><label><input type="checkbox" id="trim">去透明留白</label><br>
比例 <input id="rw" type="number" min="1" max="9999" style="width:55px" placeholder="自动"> × <input id="rh" type="number" min="1" max="9999" style="width:55px" placeholder="自动"><br>
预览 <input id="zoom" type="range" min="40" max="100" step="5" value="100"><output>100%</output><br>
<button id="apply">调整画布</button> <button id="undo">恢复</button>
<div style="max-width:240px;line-height:1.5">比例留空跟随内容。缩放只调整预览。导出按原像素保留内容，比例不符时补透明边。</div></div><small></small></section>`
 const get=s=>root.querySelector(s), list=get('select'),msg=get('small'),btn=get('#save')
 get('#fold').onclick=e=>{const h=get('span').hidden=!get('span').hidden;msg.hidden=h;e.target.textContent=h?'快照':'−'}
 const opts=get('#opts'),zoom=get('#zoom')
 get('#wide').onclick=()=>opts.hidden=!opts.hidden
 get('#fold').addEventListener('click',()=>opts.hidden=true)
 function ratio(){
 const a=get('#rw'),b=get('#rh')
 if(!a.value&&!b.value)return 0
 if(!a.checkValidity()||!b.checkValidity()||!+a.value||!+b.value)return -1
 return a.value/b.value
 }
 let reset=()=>{}
 function apply(){
 const r=ratio()
 if(r<0){msg.textContent='请同时填写宽和高，或都留空';return}
 const c=items[list.selectedIndex]
 if(!c)return
 reset()
 const props=['width','height','max-width','max-height','scale']
 const old=props.map(k=>[k,c.style.getPropertyValue(k),c.style.getPropertyPriority(k)])
 reset=()=>{for(const [k,v,q] of old)c.style.setProperty(k,v,q);reset=()=>{}}
 if(r){
 const h=Math.min(1500,1500/r,Math.max(c.clientHeight,c.clientWidth/r))
 for(const [k,v] of [['width',Math.round(h*r)+'px'],['height',Math.round(h)+'px'],['max-width','none'],['max-height','none']])c.style.setProperty(k,v,'important')
 }
 c.style.setProperty('scale',zoom.value/100,'important')
 window.dispatchEvent(new Event('resize'))
 msg.textContent='请检查实际画布尺寸。若页面拉伸或构图未变，可点恢复。'
 }
 zoom.oninput=()=>get('output').textContent=zoom.value+'%'
 zoom.onchange=()=>{const c=items[list.selectedIndex];if(c)apply()}
 get('#apply').onclick=apply
 get('#undo').onclick=()=>{reset();zoom.value=100;zoom.oninput();get('#rw').value=get('#rh').value='';window.dispatchEvent(new Event('resize'));msg.textContent='已恢复'}
 let manualCanvas=false
 list.onchange=()=>{manualCanvas=true;get('#undo').click()}
 const players=new WeakMap()
 let items=[],signature='',prev
 function update(){
 const priority=c=>players.has(c)?2:Number(c.matches('.spine-player-canvas,.pixi-container canvas'))
 const next=[...document.querySelectorAll('canvas')].filter(c=>c.width&&c.height&&c.getClientRects().length).sort((a,b)=>priority(b)-priority(a)||b.width*b.height-a.width*a.height)
 const names=next.map((c,i)=>(priority(c)?'角色':'画布')+(i+1)+' · '+c.width+'×'+c.height)
 if(signature===JSON.stringify(names)&&next.every((c,i)=>items[i]===c))return
 const old=items[list.selectedIndex];if(!next.includes(old))manualCanvas=false;items=next;signature=JSON.stringify(names)
 list.replaceChildren(...(names.length?names:['等待画布']).map(n=>new Option(n)))
 list.selectedIndex=next.length&&old&&priority(next[0])>priority(old)&&!manualCanvas?0:Math.max(0,items.indexOf(old))
 }
 update();setInterval(update,1000)
 const mobile=matchMedia('(pointer:coarse)').matches
 const limit=mobile?15500000:21500000
 const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 function read(c){
  if(!c.isConnected||!c.width||!c.height)throw Error('画布已切换，请重新保存')
  const W=c.width,H=c.height
  if(W*H>22000000||Math.max(W,H)>8192)throw Error('超出安全尺寸，请降低页面缩放倍率')
  const out=document.createElement('canvas')
  out.width=W;out.height=H
  const ctx=out.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(c,0,0)
  let l=W,u=H,x2=-1,y2=-1,ink=0,color=false
  for(let y=0;y<H;y+=128){
   const data=ctx.getImageData(0,y,W,Math.min(H-y,128)).data
   for(let i=3,j=0;i<data.length;i+=4,j++)if(data[i]){
    const x=j%W,row=y+Math.floor(j/W)
    if(x<l)l=x;if(x>x2)x2=x;if(row<u)u=row;y2=row
    if(data[i]>32){ink++;if(!color&&(data[i-1]|data[i-2]|data[i-3])>8)color=true}
   }
  }
  if(!color&&ink&&c.matches('.spine-player-canvas,.pixi-container canvas')){out.width=0;return null}
  if(x2<0){out.width=0;return null}
  const edges=[l===0,u===0,x2===W-1,y2===H-1]
  return {out,W,H,l,u,w:x2-l+1,h:y2-u+1,ink,edges}
 }
 async function snap(c){
  for(let i=0;i<6;i++){
   if(i)await tick()
   const f=read(c)
   if(f)return f
  }
  throw Error('画布为空或只有黑影，请确认已登录并等角色显示后重试')
 }
 // Only intercept a selected context during a pending save.
 function captureGL(c,cap){
  const gl=c.getContext('webgl2')||c.getContext('webgl')||c.getContext('experimental-webgl')
  if(!gl||gl.isContextLost())return Promise.resolve(null)
  const W=c.width,H=c.height
  const [mx,my]=gl.getParameter(gl.MAX_VIEWPORT_DIMS)
  const side=Math.min(8192,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE))
  const scale=Math.min(cap,Math.min(side,mx)/W,Math.min(side,my)/H,Math.sqrt(limit/(W*H)))
  const w=Math.floor(W*scale),h=Math.floor(H*scale)
  if(cap!==1&&(w<=W||h<=H))return Promise.resolve(null)
  return new Promise((resolve,reject)=>{
   const undo=[]
   function patch(obj,key,desc){
    const before=Object.getOwnPropertyDescriptor(obj,key)
    Object.defineProperty(obj,key,{configurable:true,...desc})
    undo.push(()=>before?Object.defineProperty(obj,key,before):delete obj[key])
   }
   let busy=false,changed=false,timer
   function done(frame,error){
    clearTimeout(timer)
    while(undo.length)undo.pop()()
    if(error)reject(error);else resolve(frame)
   }
   const clear=gl.clear
   function start(mask){
    if(busy||!(mask&gl.COLOR_BUFFER_BIT)||gl.getParameter(gl.FRAMEBUFFER_BINDING)!==null)
     return clear.call(gl,mask)
    busy=true
    try{
     if(c.width!==W||c.height!==H||!c.isConnected)throw Error('尺寸已变化')
     if(cap===1){
      queueMicrotask(()=>{try{done(read(c))}catch(e){done(null,e)}})
      return clear.call(gl,mask)
     }
     const vp=gl.getParameter(gl.VIEWPORT),sc=gl.getParameter(gl.SCISSOR_BOX)
     const viewport=gl.viewport,scissor=gl.scissor
     const width=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,'width')
     const height=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,'height')
     const style=c.style.cssText
     const cw=c.clientWidth,ch=c.clientHeight
     undo.push(()=>{
      width.set.call(c,W);height.set.call(c,H)
      viewport.call(gl,...vp);scissor.call(gl,...sc)
      c.style.cssText=style
     })
     c.style.setProperty('width',cw+'px','important')
     c.style.setProperty('height',ch+'px','important')
     width.set.call(c,w);height.set.call(c,h)
     if(gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw Error('设备限制')
     // Keep projection and layout in original units. Scale only screen coordinates.
     const checkpoint=undo.length
     for(const [obj,key,v] of [[c,'width',W],[c,'height',H],[gl,'drawingBufferWidth',W],[gl,'drawingBufferHeight',H]])
      patch(obj,key,{get:()=>v,set:n=>{if(n!=v)changed=true}})
     const scaled=fn=>function(x,y,a,b){
      if(gl.getParameter(gl.FRAMEBUFFER_BINDING)!==null)return fn.call(gl,x,y,a,b)
      const l=Math.round(x*w/W),t=Math.round(y*h/H)
      return fn.call(gl,l,t,Math.round((x+a)*w/W)-l,Math.round((y+b)*h/H)-t)
     }
     patch(gl,'viewport',{value:scaled(viewport)})
     patch(gl,'scissor',{value:scaled(scissor)})
     gl.viewport(...vp);gl.scissor(...sc)
     queueMicrotask(()=>{
      try{
       // Remove logical getters before copying the real drawing buffer.
       while(undo.length>checkpoint)undo.pop()()
       if(changed||gl.isContextLost()||c.width!==w||c.height!==h)throw Error('重绘中断')
       done(read(c))
      }catch(e){done(null,e)}
     })
    }catch(e){done(null,e)}
    return clear.call(gl,mask)
   }
   patch(gl,'clear',{value:start})
   timer=setTimeout(()=>done(null),3500)
  })
 }
 async function save(hd){
  update()
  const c=items[list.selectedIndex],r=ratio(),trim=get('#trim').checked
  if(!c){msg.textContent='请等待画面加载';return}
  if(r<0){msg.textContent='请填写完整比例';return}
  const controls=[...root.querySelectorAll('button,input,select')]
  controls.forEach(e=>e.disabled=true)
  msg.textContent=hd?'正在比较原帧和高清重绘…':'正在保存当前帧…'
  try{
   const base=await captureGL(c,1).catch(()=>null)||await snap(c)
   let f=base
   if(hd){
    const cap=+get('#factor').value||(mobile?2:4)
    for(const n of [cap,1.5,1.25]){
     if(!c.isConnected||c.width!==base.W||c.height!==base.H)break
     msg.textContent='正在用 WebGL 重绘，最高 '+n+'×…'
     let test
     try{test=await captureGL(c,n)}catch{continue}
     if(!test)continue
     const k=test.W/base.W
     const coverage=test.ink/(k*k*Math.max(1,base.ink))
     if(coverage>.85&&coverage<1.17&&['l','u','w','h'].every((v,i)=>
        Math.abs(test[v]/k-base[v])<.045*(i%2?base.H:base.W)+2)&&
        !test.edges.some((v,i)=>v&&!base.edges[i])){
       f=test;break
     }
     test.out.width=0
    }
   }
   const note=hd?(f===base?'未获得更大有效画面，已保留原帧':'重绘 '+base.W+'×'+base.H+' → '+f.W+'×'+f.H):'原帧'
   if(f!==base)base.out.width=0
   const w=trim?f.w:f.W,h=trim?f.h:f.H
   const dw=r?Math.max(w,Math.ceil(h*r)):w,dh=r?Math.max(h,Math.ceil(w/r)):h
   if(dw*dh>22000000||Math.max(dw,dh)>8192)throw Error('请清空自定义比例再试')
   let result=f.out
   if(dw!==f.W||dh!==f.H||w!==f.W||h!==f.H){
    result=document.createElement('canvas')
    result.width=dw;result.height=dh
    result.getContext('2d').drawImage(f.out,trim?f.l:0,trim?f.u:0,w,h,Math.floor((dw-w)/2),Math.floor((dh-h)/2),w,h)
    f.out.width=0
   }
   const b=await new Promise(resolve=>result.toBlob(resolve,'image/png'))
   result.width=0
   if(!b)throw Error('无法编码 PNG，请改用原帧')
   if(prev)URL.revokeObjectURL(prev)
   const a=document.createElement('a')
   a.href=prev=URL.createObjectURL(b)
   a.download='WikiSpine-'+dw+'x'+dh+'-'+Date.now()+'.png'
   a.textContent='下载 PNG · '+dw+'×'+dh+' · '+(b.size/1e6).toFixed(2)+' MB'
   msg.replaceChildren(note+'。非透明范围 '+f.w+'×'+f.h+(f.edges.some(Boolean)?'，内容触边。':''),a)
   a.click()
  }catch(err){msg.textContent=err.name==='SecurityError'?'浏览器限制读取该画布':err.message}
  finally{controls.forEach(e=>e.disabled=false);update()}
 }
 // Retain only geometry and references to the textures already used by the player.
 const bar=document.createElement('div')
 bar.innerHTML=`<style>
 section{max-width:calc(100vw - 28px);max-height:90dvh}
 #deck[hidden]{display:none} #deck{display:flex;gap:4px;margin-top:5px}
 #deck button{flex:1;white-space:nowrap;max-width:none;min-height:42px}
 #full{background:#ffdb95}button:disabled{opacity:.5}
 #still{background:repeating-conic-gradient(#dce7eb 0 25%,#fff 0 50%) 0 0/22px 22px;display:block;width:100%;height:min(38vh,330px);object-fit:contain}
 #playbackMenu{padding:8px 10px 0;margin-bottom:6px;background:#0c2024;border-radius:10px}
 #seek{width:96%;margin:6px 2%;height:32px;accent-color:#87edc1;touch-action:pan-y}#details{font-size:12px}
 </style><div id="deck"><button id="pause">暂停</button><button id="back">上一帧</button><button id="next">下一帧</button><button id="full">存全景</button></div>
 <div hidden id="review"><button id="bg">预览底色 · 棋盘格</button> <small style="display:inline">仅预览</small><canvas id="still"></canvas>
 <button type="button" id="togglePlayback" aria-expanded="false" aria-controls="playbackMenu">播放设置</button>
 <div id="playbackMenu" hidden>
  <div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px">
   <button id="play">播放</button>
   <label>倍速 <select id="speed">
    <option>0.25</option><option>0.5</option><option selected>1</option><option>1.5</option><option>2</option>
   </select></label>
   <label><input type="checkbox" id="loop">循环</label>
  </div>
  <input aria-label="逐帧定位" type="range" id="seek" min="0" step="any">
 </div>
 <label>秒 <input id="seconds" type="number" min="0" step="any" style="width:88px;padding:6px;font-size:16px"></label> <button id="go">定位</button> <button id="zero">归零</button>
 <div id="details"></div></div>`
 get('span').parentNode.insertBefore(bar,msg)
 get('#fold').addEventListener('click',()=>bar.hidden=get('span').hidden)
 get('#instant').insertAdjacentHTML('beforebegin','全景 <select id="size"><option value="5000">5000 方图</option><option value="4000">4000 方图</option><option value="3000">3000 方图</option><option value="fit">5000 适配</option></select><br>')
 let bgIndex=0
 get('#bg').onclick=()=>{
  bgIndex=(bgIndex+1)%3
  get('#still').style.background=['','#000','#fff'][bgIndex]
  get('#bg').textContent='预览底色 · '+['棋盘格','黑','白'][bgIndex]
 }
 const pause=get('#pause'),back=get('#back'),next=get('#next'),full=get('#full'),seek=get('#seek'),review=get('#review'),details=get('#details')
 let owner,lib,frozenState,frozen=false,wasPaused=false,exporting=false,time=0,animation=null
 const hooks=new WeakSet()
 const active=()=>items[list.selectedIndex]
 review.insertAdjacentHTML('afterbegin','<select aria-label="动画" id="anim" style="width:100%;max-width:100%;margin:5px 0"></select>')
 const anim=get('#anim'),seconds=get('#seconds')
 get('#details').insertAdjacentHTML('afterend','<div style="margin-top:6px"><label>步长 <select id="rate" style="max-width:42vw"><option value="120">1/120 秒</option><option value="60">1/60 秒</option><option value="30">1/30 秒</option><option value="90">1/90 秒</option><option value="144">1/144 秒</option><option value="240">1/240 秒</option><option value="custom">自定义</option></select></label> <label id="customStep" hidden><input id="ms" type="number" inputmode="decimal" min="0.001" step="any" value="5" style="width:64px;font-size:16px"> 毫秒</label></div>')
 const rate=get('#rate'),ms=get('#ms'),pref='gamekee.frameStep.v42'
 try{
  const v=JSON.parse(localStorage.getItem(pref))
  if(v&&Array.from(rate.options).some(o=>o.value===v.rate)&&Number.isFinite(v.ms)&&v.ms>=0.001){
   rate.value=v.rate;ms.value=v.ms
  }
 }catch{}
 function interval(){return rate.value==='custom'?ms.valueAsNumber/1000:1/Number(rate.value)}
 function statusLine(){
  const delta=interval()
  const label=rate.value==='custom'?ms.value+' 毫秒':'1/'+rate.value+' 秒'
  details.textContent=time.toFixed(6)+' / '+animation.duration.toFixed(4)+' 秒 · '+(delta>=0.000001?'每步 '+label:'步长至少 0.001 毫秒')
 }
 function changeStep(){
  get('#customStep').hidden=rate.value!=='custom'
  if(frozen)statusLine()
  if(ms.valueAsNumber>=0.001)try{localStorage.setItem(pref,JSON.stringify({rate:rate.value,ms:ms.valueAsNumber}))}catch{}
 }
 get('#customStep').hidden=rate.value!=='custom'
 rate.onchange=ms.oninput=changeStep
 function moveStep(direction){
  if(!freeze())return
  const delta=interval()
  if(!(delta>=0.000001)){statusLine();return}
  show(time+direction*delta)
 }
 // Pixi v8 and pixi-spine v5–7 use a scene graph instead of SpinePlayer.
 const pixiHooks=new WeakSet(),pixiViews=new WeakMap(),pixiNodes=new WeakMap()
 function scanStage(renderer,stage,P){
  const canvas=parseInt(P.VERSION)>=8?renderer.canvas:renderer.view
  if(!canvas?.isConnected||!stage||!stage.children)return
  const now=performance.now(),last=pixiViews.get(canvas)
  if(last&&last.stage===stage&&now-last.time<650)return
  const nodes=[],stack=[stage]
  let count=0
  while(stack.length&&count++<4096){
   const n=stack.pop()
   if(!n||n.destroyed||n.visible===false||n.renderable===false||n.alpha===0)continue
   if(n.skeleton?.data?.animations?.length&&n.state?.setAnimation&&n.update){
    nodes.push(n);continue
   }
   if(n.children)for(const child of n.children)stack.push(child)
  }
  pixiViews.set(canvas,{stage,time:now})
  if(!nodes.length){if(players.get(canvas)?.player?.pixi)players.delete(canvas);return}
  nodes.sort((a,b)=>b.skeleton.slots.length-a.skeleton.slots.length)
  const prev=players.get(canvas)?.player
  const n=nodes.includes(prev?.node)?prev.node:nodes[0]
  let p=pixiNodes.get(n)
  if(!p){
   let stoppedState=null,oldSpeed=1
   p={canvas,renderer,P,pixi:true,node:n,
    get skeleton(){return n.skeleton},get animationState(){return n.state},
    get disposed(){return n.destroyed||!n.skeleton},
    get paused(){return !!stoppedState},set paused(v){
     if(v&&!stoppedState){
      const state=n.state
      if(!state)return
      oldSpeed=state.timeScale;stoppedState=state;state.timeScale=0
     }else if(!v&&stoppedState){
      // A page may replace node.state while the preview is open.
      stoppedState.timeScale=oldSpeed;stoppedState=null
     }
    }}
   pixiNodes.set(n,p)
  }
  players.set(canvas,{player:p,api:P})
 }
 function installPixi(){
  const P=window.PIXI
  if(!P||!P.RenderTexture)return
  for(const proto of new Set([P.AbstractRenderer?.prototype,P.Renderer?.prototype,P.WebGLRenderer?.prototype])){
   if(!proto||pixiHooks.has(proto)||!Object.hasOwn(proto,'render')||typeof proto.render!=='function')continue
   const render=proto.render
   try{
    proto.render=function(first,...args){
     const result=render.apply(this,arguments)
     if((!first?.target||first.target===this.view?.renderTarget)&&!args[0]?.renderTexture&&!args[0]?.baseTexture){
      try{scanStage(this,first?.container||first,P)}catch{}
     }
     return result
    }
    pixiHooks.add(proto)
   }catch{}
  }
 }
 // Cache only the physics integrator on our private, single-track skeleton.
 // Keep ticks on the original 60 Hz grid. A fractional last step is never a checkpoint.
 let physicsCache=null,seekJob=null
 function cacheFor(sk){
  const constraints=sk.physicsConstraints
  if(!frozen||!Number.isFinite(sk.time)||!constraints?.length||
     !constraints.every(c=>typeof c._reset==='boolean'&&Number.isFinite(c.lastTime)))return null
  const key=[owner,owner.skeleton,sk.data,sk.skin,sk.x,sk.y,sk.scaleX,sk.scaleY,animation,animation.duration,constraints.length]
  if(physicsCache&&key.every((v,i)=>v===physicsCache.key[i]))return physicsCache
  // Runtime variants with an unfamiliar layout use the original replay path.
  const fields=Object.keys(constraints[0]).filter(k=>typeof constraints[0][k]==='number')
  if(!fields.includes('remaining')||!fields.includes('lastTime')||
     !constraints.every(c=>fields.every(k=>typeof c[k]==='number'&&Object.getOwnPropertyDescriptor(c,k)?.writable)))return null
  const width=(fields.length+1)*constraints.length
  // At most 240 sparse samples and roughly 2 MiB of doubles, plus the most recent tick.
  const capacity=Math.max(1,Math.min(240,Math.floor(262144/width)))
  const stride=Math.max(30,Math.ceil(animation.duration*60/capacity))
  return physicsCache={key,fields,width,stride,points:new Map(),last:null}
 }
 function checkpoint(cache,sk,entry,tick){
  const values=new Float64Array(cache.width)
  let i=0
  for(const constraint of sk.physicsConstraints){
   values[i++]=Number(constraint._reset)
   for(const k of cache.fields)values[i++]=constraint[k]
  }
  const point={tick,clock:sk.time,track:entry.trackTime,values}
  cache.last=point
  if(tick%cache.stride===0)cache.points.set(tick,point)
 }
 function solvePhysics(sk,entry,step,slice){
  const cache=cacheFor(sk),end=Math.ceil(time*60)
  let point=null
  if(cache&&end>1){
   if(cache.last?.tick<end)point=cache.last
   for(let i=Math.floor((end-1)/cache.stride)*cache.stride;i>(point?.tick||0);i-=cache.stride){
    if(cache.points.has(i)){point=cache.points.get(i);break}
   }
  }
  // Apply the anchor pose first to reconstruct bones, slots and animation event cursors.
  entry.trackTime=point?.track??0
  step(entry.trackTime,0)
  if(point){
   sk.time=point.clock
   let j=0
   for(const constraint of sk.physicsConstraints){
    constraint._reset=!!point.values[j++]
    for(const k of cache.fields)constraint[k]=point.values[j++]
   }
  }
  const start=point?.tick||0,deadline=performance.now()+8
  for(let i=start+1;i<=end;i++){
   step(Math.min(time,i/60),Math.min(1/60,time-(i-1)/60))
   if(!cache||i===end)continue
   const n=i-start
   const defer=slice&&i+1<end&&(n>=360||(n%24===0&&performance.now()>=deadline))
   if(defer||i%cache.stride===0||i===end-1)checkpoint(cache,sk,entry,i)
   if(defer)return false
  }
  return true
 }
 // One failing runtime destructor must not interrupt other cleanup or lock the UI.
 let cleanupWarned=false
 function release(action){
  try{action();return true}
  catch(error){
   if(!cleanupWarned){cleanupWarned=true;console.warn('WikiSpine 预览资源清理异常',error)}
   return false
  }
 }
 function destroyPixi(group,clone){
  const options={children:true,texture:false,textureSource:false,baseTexture:false}
  if(!group||!release(()=>group.destroy(options))){
   release(()=>{if(!clone.destroyed)clone.destroy?.(options)})
  }
 }
 function dropFrame(){
  const frame=current
  current=null;view=null;extent=null
  if(frame?.dispose)release(()=>frame.dispose())
 }
 function cancelSeek(){
  if(seekJob===null)return
  const id=seekJob;seekJob=null
  release(()=>cancelAnimationFrame(id))
  play.disabled=full.disabled=btn.disabled=false
 }
 function pixiFrame(slice){
  const {node,P,renderer}=owner,source=node.skeleton
  const v8=parseInt(P.VERSION)>=8
  if(!source||!renderer?.render)throw Error('请等角色加载完成')
  const clone=v8?new node.constructor({skeletonData:source.data,autoUpdate:false,darkTint:node.darkTint}):new node.constructor(source.data)
  let group
  try{
   clone.autoUpdate=false
   group=new P.Container()
   group.addChild(clone)
   const sk=clone.skeleton
   if(source.skin)sk.setSkin(source.skin)
   resetPose(sk)
   const e=clone.state.setAnimation(0,animation.name,false)
   if(source.data.physicsConstraints?.length){
    if(!solvePhysics(sk,e,(_,dt)=>clone.update(dt),slice)){
     destroyPixi(group,clone)
     return null
    }
   }else{e.trackTime=time;clone.update(0)}
   const a=sk.getBoundsRect?.()||clone.getLocalBounds()
   if(!(a.width>0&&a.height>0&&Number.isFinite(a.width+a.height)))throw Error('动画当前帧为空')
   const box={x:a.x+a.width/2,y:a.y+a.height/2,w:a.width*1.025,h:a.height*1.025}
   const imgs=new Map()
   for(const slot of sk.drawOrder){
    const att=slot.getAttachment(),region=att?.region||att?.rendererObject
    const tex=region?.texture||region?.page?.texture
    const base=tex?.texture?.source||tex?.source||tex?.baseTexture||tex?.texture?.baseTexture||region?.page
    if(base?.width)imgs.set(base,(base.pixelWidth||base.width)+'×'+(base.pixelHeight||base.height))
   }
   return {pixi:true,group,clone,renderer,P,v8,box,imgs,id:Math.round(time*1e6)+'us',dispose(){destroyPixi(group,clone)}}
  }catch(e){destroyPixi(group,clone);throw e}
 }
 function drawPixi(f,ctx,W,H,k,roi){
  const {renderer:r,clone,group,P,v8,box}=f
  const tile=Math.min(1250,Math.max(W,H))
  const target=P.RenderTexture.create({width:tile,height:tile,resolution:1})
  try{
   clone.scale.set(k,k)
   for(let y=0;y<H;y+=tile)for(let x=0;x<W;x+=tile){
    clone.position.set((roi?-roi.x:W/2)-x-box.x*k,(roi?-roi.y:H/2)-y-box.y*k)
    if(v8)r.render({container:group,target,clear:true,clearColor:[0,0,0,0]})
    else if(parseInt(P.VERSION)===5)r.render(group,target,true)
    else r.render(group,{renderTexture:target,clear:true})
    const image=(r.extract||r.plugins.extract).canvas(target)
    const w=Math.min(tile,W-x),h=Math.min(tile,H-y)
    ctx.drawImage(image,0,0,w,h,x,y,w,h)
   }
  }finally{release(()=>target.destroy(true))}
 }

 function runtimeInfo(){
  const p=players.get(active())?.player
  const kind=p?.skeleton&&!p.disposed?(p.pixi?'PixiJS '+p.P.VERSION+' · ':'')+'Spine '+(p.skeleton.data.version||''):''
  const label=kind?kind+' · 逐帧 / 全景':active()?'尚未识别 Spine · 可尝试原帧快拍':'请先打开角色动态或纪念大厅'
  get('#deck').hidden=!frozen&&!kind
  statusBar.style.color=kind?'#aaffd6':'#ffd59d'
  if(statusBar.textContent!==label)statusBar.textContent=label
  if(!frozen)quality.hidden=!!p?.pixi
 }
 const statusBar=document.createElement('div')
 statusBar.style.cssText='font-size:12px;color:#aee9d9;margin-top:5px;line-height:1.5'
 bar.prepend(statusBar)
 function install(){
  installPixi()
  if(box.isConnected)setTimeout(runtimeInfo,0)

  if(frozen&&(owner.canvas!==active()||owner.disposed))resume(false)
  const names=new Set(['spine','spine_4_1_54',...Object.keys(window).filter(n=>/^spine_\d+(_\d+)*$/.test(n))])
  for(const name of names){
   const base=window[name]
   if(!base)continue
   const api=base.webgl?{...base,...base.webgl}:base
   const proto=api.SpinePlayer?.prototype
   if(!proto?.drawFrame||hooks.has(proto)||!api.AnimationState||!api.SkeletonRenderer||!Object.isExtensible(proto))continue
   const original=proto.drawFrame
   proto.drawFrame=function(...args){
    if(this.canvas&&!this.disposed){
     players.set(this.canvas,{player:this,api})
     if(frozen&&this===owner)this.paused=true
    }
    return original.apply(this,args)
   }
   hooks.add(proto)
  }
 }
 setInterval(install,500);install()
 function selectPlayer(){
  update()
  const found=players.get(active()),p=found?.player
  if(!p?.skeleton||!p.animationState||p.disposed)throw Error('请等待 Spine 角色加载，其他播放器可用高清保存')
  owner=p;lib=found.api
  const entry=p.animationState.getCurrent?.(0)??p.animationState.getTrack?.(0)
  animation=entry?.animation||p.skeleton.data.animations[0]
  if(!animation)throw Error('此角色没有动画轨道')
  time=entry?.getAnimationTime?.()??0
  if(entry?.reverse)time=animation.duration-time
 }
 // Independent runtime state: no page event callbacks, mixing history or image cache.
 function resetPose(sk){(sk.setToSetupPose||sk.setupPose).call(sk)}
 function pose(slice){
  const source=owner.skeleton
  const sk=new lib.Skeleton(source.data)
  sk.x=source.x;sk.y=source.y;sk.scaleX=source.scaleX;sk.scaleY=source.scaleY
  if(source.skin)sk.setSkin(source.skin)
  resetPose(sk)
  const state=new lib.AnimationState(new lib.AnimationStateData(source.data))
  const entry=state.setAnimation(0,animation.name,false)
  const apply=(t,dt)=>{
   if(dt>0){state.update(dt);sk.update?.(dt)}
   entry.trackTime=t
   state.apply(sk)
   sk.updateWorldTransform(lib.Physics?.update)
  }
  if(source.data.physicsConstraints?.length){
   if(!solvePhysics(sk,entry,apply,slice))return null
  }else apply(time,0)
  return sk
 }
 const edgePanel=document.createElement('div'),preview=get('#still'),raw=document.createElement('canvas')
 const directions=['left','right','top','bottom'],names=['左','右','上','下']
 edgePanel.innerHTML=`<style>
 section input,section select{font-size:16px} #cuts{margin:6px 0;padding:8px;background:#0c2024;border-radius:10px}
 #cuts button{padding:5px 7px;min-height:34px}
 .cutRow{display:grid;grid-template-columns:18px minmax(56px,1fr) 65px 14px 48px;align-items:center;gap:4px;margin:5px 0}
 .cutRow input{min-width:0;width:100%;box-sizing:border-box;accent-color:#87edc1}
 .cutRow input[type=number]{font:16px system-ui;padding:5px 2px;text-align:center;border:0;border-radius:5px;background:#fff;color:#123;appearance:textfield}
 .cutRow input::-webkit-inner-spin-button{appearance:none}
 #cuts label{line-height:2} #texInfo{line-height:1.55;font-size:13px;margin:5px 0;max-width:310px}
 #still{touch-action:none;user-select:none;-webkit-touch-callout:none;cursor:zoom-in}
 #loupe{position:fixed;pointer-events:none;z-index:4;background:#142e30;border:2px solid #87edc1;border-radius:12px;padding:5px;text-align:center;box-shadow:0 4px 22px #0008}
 #glass{display:block;background:repeating-conic-gradient(#dce7eb 0 25%,#fff 0 50%) 0 0/18px 18px}
 :is(#toggleCuts,#togglePlayback){display:flex;align-items:center;justify-content:space-between;width:100%;max-width:none;min-height:42px;padding:8px 12px;margin:6px 0;background:#21484a;color:white}
 :is(#toggleCuts,#togglePlayback)::after{content:"▾";color:#a9f5d3}
 :is(#toggleCuts,#togglePlayback)[aria-expanded="true"]::after{content:"▴"}
 #cuts[hidden]{display:none}
 </style><button type="button" id="toggleCuts" aria-expanded="false" aria-controls="cuts">边缘裁切</button><div id="cuts" hidden> <button id="allAuto">四边自动</button> <button id="resetCuts">重置</button>
 ${directions.map((d,i)=>`<div class="cutRow"><b>${names[i]}</b><input aria-label="${names[i]}边滑块" type="range" min="0" max="45" step="0.01" id="${d}Cut" value="0"><input aria-label="${names[i]}边百分比" id="${d}Pct" type="number" inputmode="decimal" min="0" max="45" step="0.01" value="0"><span>%</span><button id="${d}Auto">自动</button></div>`).join('')}
 <label><input type="checkbox" id="soft">柔化底边</label><small>按可见宽高内收，点数字输入 0–45%。</small></div>`
 review.append(edgePanel)
 const toggleCuts=get('#toggleCuts'),cutMenu=get('#cuts')
 toggleCuts.onclick=()=>{
  cutMenu.hidden=!cutMenu.hidden
  toggleCuts.setAttribute('aria-expanded',String(!cutMenu.hidden))
 }

 const info=document.createElement('div')
 info.id='texInfo';info.style.whiteSpace='pre-line';edgePanel.before(info)
 const glassBox=document.createElement('div')
 glassBox.id='loupe';glassBox.hidden=true
 glassBox.innerHTML='<canvas id="glass"></canvas><div id="glassNote"></div>'
 root.append(glassBox)
 const glass=get('#glass'),cuts=[0,0,0,0]
 let current=null,extent=null
 // Measure the composite, never remove attachments or change the export camera.
 const focused=document.createElement('canvas'),viewMode=document.createElement('button')
 viewMode.hidden=true
 preview.before(viewMode)
 let originalView=false,view=null
 viewMode.onclick=()=>{originalView=!originalView;show(time)}
 function focusPreview(f,size){
  view=null;viewMode.hidden=true
  const {l,r,t,b}=extent,W=raw.width,H=raw.height
  const area=(r-l)*(b-t)
  const pixels=raw.getContext('2d').getImageData(0,0,W,H).data
  let dark=0,count=0,x0=W,x1=0,y0=H,y1=0
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){
   const i=(y*W+x)*4
   if(pixels[i+3]<192)continue
   if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<=12){dark++;continue}
   count++
   x0=Math.min(x0,x);x1=Math.max(x1,x+1)
   y0=Math.min(y0,y);y1=Math.max(y1,y+1)
  }
  const w=x1-x0,h=y1-y0
  // Require a dense, small window surrounded by an almost solid black field.
  if(dark<area*.8||count<64||count<w*h*.25||w>(r-l)*.35||h>(b-t)*.45)return
  viewMode.hidden=false
  viewMode.textContent=originalView?'聚焦主体':'查看全图'
  if(originalView)return
  const box=bounds(f),unit=Math.max(box.w,box.h)/size
  const dx=(x0+x1-W)/2,dy=(y0+y1-H)/2
  const camera={x:box.x+dx*unit,y:box.y+(f.pixi?dy:-dy)*unit,
   w:w*1.25*unit,h:h*1.25*unit}
  const frame={...f,box:camera}
  try{paint(frame,focused,size,true)}
  catch{viewMode.hidden=true;return}
  const scale=size/(1.25*Math.max(w,h))
  const X=x=>(x-W/2-dx)*scale+focused.width/2
  const Y=y=>(y-H/2-dy)*scale+focused.height/2
  view={frame,edges:{l:X(l),r:X(r),t:Y(t),b:Y(b)}}
 }
 function updatePreview(){
  if(!current||!extent)return
  const ctx=preview.getContext('2d')
  ctx.clearRect(0,0,preview.width,preview.height);ctx.drawImage(view?focused:raw,0,0)
  clipEdges(preview,ctx,view?.edges||extent)
 }
 function setCut(i,value,editing=false){
  const d=directions[i],v=Math.round(Math.min(45,Math.max(0,Number(value)||0))*100)/100
  cuts[i]=v;get('#'+d+'Cut').value=v
  if(!editing)get('#'+d+'Pct').value=v
 }
 function automatic(){
  if(!extent)return [0,0,0,0]
  const {l,r,t,b,left,right}=extent,w=r-l,h=b-t
  return [suggest(left.map(x=>x-l),w),suggest(right.map(x=>r-x),w),
   Math.min(45,detectBottom(raw,true)*raw.height/h),Math.min(45,detectBottom(raw,false)*raw.height/h)]
 }
 directions.forEach((d,i)=>{
  const range=get('#'+d+'Cut'),num=get('#'+d+'Pct')
  range.oninput=()=>{setCut(i,range.value);updatePreview()}
  num.onfocus=()=>num.select()
  num.oninput=()=>{if(num.value!==''){setCut(i,num.value,true);updatePreview()}}
  num.onblur=()=>{setCut(i,num.value);updatePreview()}
  num.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')num.blur()}
  get('#'+d+'Auto').onclick=()=>{setCut(i,automatic()[i]);updatePreview()}
 })
 get('#allAuto').onclick=()=>{automatic().forEach((v,i)=>setCut(i,v));updatePreview()}
 get('#resetCuts').onclick=()=>{cuts.forEach((v,i)=>setCut(i,0));get('#soft').checked=false;updatePreview()}
 get('#soft').onchange=updatePreview
 function clipEdges(out,ctx,a){
  if(!cuts.some(Boolean))return
  const W=out.width,H=out.height,w=a.r-a.l,h=a.b-a.t
  const [L,R,T,B]=cuts
  const l=L?Math.round(a.l+w*L/100):0,r=R?Math.round(a.r-w*R/100):W
  const t=T?Math.round(a.t+h*T/100):0,b=B?Math.round(a.b-h*B/100):H
  if(L)ctx.clearRect(0,0,l,H)
  if(R)ctx.clearRect(r,0,W-r,H)
  if(T)ctx.clearRect(0,0,W,t)
  if(B)ctx.clearRect(0,b,W,H-b)
  if(B&&get('#soft').checked){
   const start=b-Math.max(1,h*.035)
   const fade=ctx.createLinearGradient(0,start,0,b)
   fade.addColorStop(0,'transparent');fade.addColorStop(1,'black')
   ctx.save();ctx.globalCompositeOperation='destination-out';ctx.fillStyle=fade;ctx.fillRect(0,start,W,b-start);ctx.restore()
  }
 }
 function textureInfo(f){
  quality.hidden=!!f.pixi
  if(f.pixi){
   info.textContent='PixiJS 原生采样 · '+(f.imgs.size?'图集 '+[...f.imgs.values()].join('、'):'未提供纹理尺寸')+'。长按预览或点放大镜查看细节。'
   return
  }
  const images=new Map(),ratios=[],stride=f.tint?12:8
  let total=0
  for(const {img,vertices:v,indices:idx} of f.parts){
   const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height
   images.set(img,w+'×'+h)
   for(let j=0;j+2<idx.length;j+=3){
    const a=idx[j]*stride,b=idx[j+1]*stride,c=idx[j+2]*stride
    const area=o=>Math.abs((v[b+o]-v[a+o])*(v[c+o+1]-v[a+o+1])-(v[c+o]-v[a+o])*(v[b+o+1]-v[a+o+1]))
    const world=area(0),tex=area(6)*w*h
    if(world>0&&tex>0){ratios.push([Math.sqrt(tex/world),world]);total+=world}
   }
  }
  let sum=0,estimate=0
  const box=bounds(f)
  for(const [ratio,weight] of ratios.sort((a,b)=>a[0]-b[0])){
   sum+=weight
   if(sum>=total/2){estimate=Math.round(Math.max(box.w,box.h)*ratio);break}
  }
  const counts=new Map()
  for(const dims of images.values())counts.set(dims,(counts.get(dims)||0)+1)
  info.textContent='实测图集 '+Array.from(counts,([d,n])=>d+' × '+n+' 张').join('、')+(estimate?'。\n估算长边约 '+estimate+' px 时采样接近 1∶1，各部位有差异。':'')+'\n长按预览并拖动查看高清细节。'
 }
 let pinned=false,held=null,delayLens=0,lensRAF=0
 const pin=document.createElement('button')
 pin.id='pinGlass';pin.style.width="82px";pin.textContent='放大镜'
 preview.before(pin)
 pin.onclick=()=>{
  if(pinned)return endLens()
  if(!current)return
  const r=preview.getBoundingClientRect()
  pinned=true;pin.textContent='关放大镜'
  held={x:r.left+r.width/2,y:r.top+r.height/2,center:true}
  drawLens()
 }
 function endLens(){
  pinned=false;pin.textContent='放大镜'
  held=null;glassBox.hidden=true
  const id=lensRAF;lensRAF=0
  if(delayLens){release(()=>clearTimeout(delayLens));delayLens=0}
  if(id)release(()=>cancelAnimationFrame(id))
 }
 function drawLens(){
  lensRAF=0
  if(!held||!current||!extent||!frozen||exporting)return endLens()
  const rect=preview.getBoundingClientRect(),scale=Math.min(rect.width/preview.width,rect.height/preview.height)
  const u=held.center?0:(held.x-rect.left-rect.width/2)/scale,v=held.center?0:(held.y-rect.top-rect.height/2)/scale
  const target=+get('#size').value||5000,ratio=target/Math.max(preview.width,preview.height)
  const css=Math.min(200,Math.floor(innerWidth*.48),Math.floor(innerHeight*.36))
  const n=Math.max(96,Math.min(480,Math.round(css*devicePixelRatio)))
  const x=Math.round(u*ratio-n/2),y=Math.round(v*ratio-n/2)
  try{
   paint(view?.frame||current,glass,target,false,{x,y,n})
   const edges=view?.edges||extent
   const X=a=>(a-preview.width/2)*ratio-x,Y=a=>(a-preview.height/2)*ratio-y
   clipEdges(glass,glass.getContext('2d'),{l:X(edges.l),r:X(edges.r),t:Y(edges.t),b:Y(edges.b)})
   glass.style.width=glass.style.height=css+'px'
   glass.style.background=preview.style.background
   get('#glassNote').textContent=target+' px 档 · 局部重绘'
   glassBox.style.left=Math.max(4,Math.min(innerWidth-css-20,held.x-css/2))+'px'
   glassBox.style.top=(held.y>innerHeight/2?8:Math.max(8,innerHeight-css-52))+'px'
   glassBox.hidden=false
  }catch(e){endLens();msg.textContent=e.message}
 }
 preview.oncontextmenu=e=>e.preventDefault()
 preview.onpointerdown=e=>{
  if(!current||(held&&!pinned)||e.button!==0)return
  preview.setPointerCapture(e.pointerId)
  held={x:e.clientX,y:e.clientY,id:e.pointerId}
  if(pinned)drawLens();else delayLens=setTimeout(drawLens,280)
 }
 preview.onpointermove=e=>{
  if(!held||held.id!==e.pointerId)return
  held.x=e.clientX;held.y=e.clientY
  if(!glassBox.hidden&&!lensRAF)lensRAF=requestAnimationFrame(drawLens)
 }
 preview.onpointerup=preview.onpointercancel=preview.onlostpointercapture=()=>{if(!pinned)endLens();else if(held)held.id=null}
 window.addEventListener('blur',endLens)
 get('section').addEventListener('scroll',()=>{if(pinned)endLens()})
 get('#fold').addEventListener('click',endLens)
 function contour(out,ctx,threshold){
  const W=out.width,H=out.height
  let l=W,r=0,t=H,b=0
  const left=[],right=[]
  for(let y=0;y<H;y+=64){
   const h=Math.min(64,H-y),pixels=ctx.getImageData(0,y,W,h).data
   for(let i=0;i<h;i++){
    let x=0,z=W,base=i*W*4+3
    while(x<W&&pixels[base+x*4]<=threshold)x++
    if(x===W)continue
    while(z>x&&pixels[base+(z-1)*4]<=threshold)z--
    l=Math.min(l,x);r=Math.max(r,z);t=Math.min(t,y+i);b=y+i+1
    left.push(x);right.push(z)
   }
  }
  if(r<=l||b<=t)throw Error('画面为空，请还原侧边')
  return {l,r,t,b,left,right}
 }
 function suggest(dist,w){
  // Use sustained near-vertical runs and avoid deep cuts on curved outlines.
  const band=dist.filter(x=>x<=w*.12).sort((a,b)=>a-b)
  if(band.length<Math.max(8,dist.length*.12))return 0
  const inset=band.length===dist.length?band[band.length-1]:band[Math.floor(band.length*.88)]
  return inset<1?0:Math.min(12,Math.ceil(1000*inset/w)/10)
 }
 function trimFull(out){
  if(!get('#trim').checked)return out
  const {l,r,t,b}=contour(out,out.getContext('2d'),0)
  if(!l&&!t&&r===out.width&&b===out.height)return out
  const dst=document.createElement('canvas')
  dst.width=r-l;dst.height=b-t
  const ctx=dst.getContext('2d')
  if(!ctx)throw Error('设备内存不足')
  ctx.imageSmoothingEnabled=false
  ctx.drawImage(out,l,t,r-l,b-t,0,0,r-l,b-t)
  out.width=0
  return dst
 }
 function detectBottom(out,flip){
  const scale=Math.min(1,480/Math.max(out.width,out.height))
  const w=Math.max(1,Math.round(out.width*scale)),h=Math.max(1,Math.round(out.height*scale))
  const probe=document.createElement('canvas')
  probe.width=w;probe.height=h
  const ctx=probe.getContext('2d',{willReadFrequently:true})
  if(flip){ctx.translate(0,h);ctx.scale(1,-1)}
  ctx.drawImage(out,0,0,w,h)
  const pixels=ctx.getImageData(0,0,w,h).data,depth=new Int32Array(w)
  let last=0,first=h
  for(let x=0;x<w;x++)for(let y=0;y<h;y++)if(pixels[4*(y*w+x)+3]>64){
   depth[x]=y+1;last=Math.max(last,y+1);first=Math.min(first,y)
  }
  const height=last-first,span=Math.max(5,Math.round(w*.018)),flat=[]
  if(height<15)return 0
  for(let i=0;i<=w-span;i++){
   let lo=h,hi=0
   for(let j=i;j<i+span;j++){lo=Math.min(lo,depth[j]);hi=Math.max(hi,depth[j])}
   if(lo>=last-height*.13&&hi-lo<=Math.max(1,height*.005))flat.push(lo)
  }
  if(flat.length<Math.max(5,w*.035))return 0
  flat.sort((a,b)=>a-b)
  const line=flat[Math.min(flat.length-1,Math.ceil(w*.012))]-1
  return Math.max(0,Math.min(40,Math.round(1000*(last-line)/h)/10))
 }
 function geometry(slice=false){
  if(owner.pixi)return pixiFrame(slice)
  const skeleton=pose(slice)
  if(!skeleton)return null
  const tint=owner.sceneRenderer?.twoColorTint??true
  const renderer=new lib.SkeletonRenderer(owner.context,tint)
  renderer.premultipliedAlpha=!!(owner.config?.premultipliedAlpha??!!owner.animationState.getTrack)
  const parts=[]
  let blend=[770,771,1]
  renderer.draw({
   setBlendMode(mode,pma,dst){
    if(dst!==undefined){blend=[mode,dst,pma];return}
    if(typeof pma==="number"){blend=[mode,pma,mode];return}
    if(pma===undefined)pma=true
    const src=pma?1:770
    blend=[[src,771,1],[src,1,1],[774,771,1],[1,769,1]][mode]||[src,771,1]
   },
   draw(tex,v,idx){
    if(idx.length)parts.push({img:tex.getImage(),vertices:new Float32Array(v),indices:new Uint16Array(idx),blend})
   }
  },skeleton)
  return {lib,tint,parts,id:Math.round(time*1000000)+'us',alpha:owner.context.gl.getContextAttributes()?.premultipliedAlpha??true}
 }
 function resume(seekLive){
  if(!frozen)return
  const p=owner
  // Stop the page hook from pausing the player again, even during reentrant callbacks.
  frozen=false
  try{
   if(seekJob!==null)msg.textContent=''
   if(!seekLive||p.disposed||p.animationState!==frozenState)return
   const state=frozenState,entry=state.getCurrent?.(0)??state.getTrack?.(0)
   if(entry?.animation===animation&&!entry.mixingFrom&&!entry.next&&
    state.tracks?.filter(Boolean).length===1&&entry.animationStart===0&&entry.animationEnd===animation.duration){
    const t=entry.reverse?animation.duration-time:time
    entry.trackTime=entry.trackLast=entry.nextTrackLast=t
    entry.animationLast=entry.nextAnimationLast=entry.getAnimationTime()
    resetPose(p.skeleton);if(p.pixi)p.node.update(0);else{state.apply(p.skeleton);p.skeleton.updateWorldTransform(lib.Physics?.update)}
    p.playTime=time
    msg.textContent=''
   }else msg.textContent='已恢复网页原动画'
  }catch{
   msg.textContent='网页播放器无法同步选中帧，已退出预览'
  }finally{
   // Restore the page before touching any disposable preview objects.
   try{p.paused=wasPaused}
   catch{
    try{p.paused=wasPaused}
    catch{msg.textContent='网页播放器未能恢复，请使用网页播放控件'}
   }
   review.hidden=true;pause.textContent='暂停'
   btn.textContent='高清保存';get('#instant').disabled=false
   stopPlayback();cancelSeek();endLens()
   physicsCache=null;owner=lib=animation=frozenState=null;originalView=false
   dropFrame()
   raw.width=focused.width=preview.width=glass.width=0
   freeSurface()
  }
 }
 function freeze(){
  if(frozen)return true
  try{
   selectPlayer()
   anim.replaceChildren(...owner.skeleton.data.animations.map(a=>new Option(a.name+' · '+a.duration.toFixed(3)+' s',a.name)))
   anim.value=animation.name
   wasPaused=owner.paused;frozenState=owner.animationState
   frozen=true;owner.paused=true
   pause.textContent='返回网页';btn.textContent='存选中帧';get('#instant').disabled=true
   opts.hidden=true;review.hidden=false
   return true
  }catch(e){resume(false);msg.textContent=e.message;return false}
 }
 const playbackMenu=get('#playbackMenu'),togglePlayback=get('#togglePlayback')
 togglePlayback.onclick=()=>{
  playbackMenu.hidden=!playbackMenu.hidden
  togglePlayback.setAttribute('aria-expanded',String(!playbackMenu.hidden))
  if(playbackMenu.hidden)pausePreview()
 }
 const play=get('#play'),speed=get('#speed'),loop=get('#loop')
 let playback=null,lastTick=0
 function stopPlayback(){
  if(playback===null)return
  const id=playback;playback=null
  play.textContent='播放'
  release(()=>cancelAnimationFrame(id))
 }
 function queuePlayback(){
  const id=requestAnimationFrame(()=>{if(frozen&&playback===id)advance()})
  playback=id
 }
 function pausePreview(){
  if(playback!==null)show(time)
 }
 function advance(){
  const now=performance.now(),duration=animation.duration
  const t=time+(now-lastTick)*Number(speed.value)/1000
  lastTick=now
  if(t>=duration&&!loop.checked)return show(duration)
  show(t%duration,true)
  if(current)queuePlayback()
  else stopPlayback()
 }
 play.onclick=()=>{
  if(playback!==null)return pausePreview()
  if(!frozen||exporting||!(animation.duration>0))return
  if(time>=animation.duration)show(0)
  lastTick=performance.now()
  play.textContent='暂停'
  queuePlayback()
 }
 speed.onchange=()=>{if(playback!==null)lastTick=performance.now()}
 seek.onpointerdown=seconds.onfocus=pausePreview
 get('#fold').addEventListener('click',pausePreview)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pausePreview()})
 function show(t,playing=false){
  if(!playing)stopPlayback()
  if(!frozen||!Number.isFinite(t))return
  cancelSeek()
  time=Math.min(animation.duration,Math.max(0,t))
  play.disabled=!(animation.duration>0)
  seek.max=animation.duration;seek.value=time;seconds.max=animation.duration;seconds.value=+time.toFixed(6)
  statusLine()
  endLens();viewMode.hidden=true;dropFrame()
  renderPreview(playing)
 }
 function renderPreview(playing){
  const still=get('#still')
  try{
   const f=geometry(!playing)
   if(!f){
    // Yield during a cold seek. A new seek or exit cancels the pending frame.
    still.width=0
    play.disabled=full.disabled=btn.disabled=true
    msg.textContent='正在计算物理帧…'
    const id=requestAnimationFrame(()=>{
     if(!frozen||seekJob!==id)return
     cancelSeek();renderPreview(false)
    })
    seekJob=id
    return
   }
   current=f
   paint(f,raw,playing?480:960,true)
   extent=contour(raw,raw.getContext('2d'),32)
   focusPreview(f,playing?480:960)
   const source=view?focused:raw
   still.width=source.width;still.height=source.height
   textureInfo(f);updatePreview();msg.textContent=''
  }
  catch(e){dropFrame();still.width=0;msg.textContent=e.message}
 }
 pause.onclick=()=>{if(frozen)resume(true);else if(freeze())show(time)}
 back.onclick=()=>moveStep(-1)
 next.onclick=()=>moveStep(1)
 seek.oninput=()=>show(+seek.value)
 anim.onchange=()=>{physicsCache=null;originalView=false;animation=owner.skeleton.data.findAnimation(anim.value);show(0)}
 get('#go').onclick=()=>show(+seconds.value)
 seconds.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();show(+seconds.value)}}
 get('#zero').onclick=()=>show(0)
 list.addEventListener('change',()=>resume(false))
 window.addEventListener('pagehide',()=>resume(false))
 let surface
 function freeSurface(){
  if(!surface)return
  const {gl,textures,renderer}=surface
  surface=null
  for(const t of textures.values())release(()=>t.dispose())
  release(()=>renderer.dispose())
  release(()=>gl.getExtension('WEBGL_lose_context')?.loseContext())
 }
 const quality=document.createElement('div')
 quality.innerHTML='<label>纹理 <select id="sampling" style="max-width:50vw"><option value="0.55">清晰</option><option value="0">自然</option><option value="0.90">更锐</option></select></label> <small id="sampleNote" style="display:inline"></small>'
 edgePanel.before(quality)
 const sampling=get('#sampling')
 sampling.onchange=()=>{if(frozen)show(time)}
 function makeSurface(f,c,gl){
  const high=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision>=20
  const derivatives=high&&!!gl.getExtension('OES_standard_derivatives')
  const original=gl.shaderSource
  // Only modify the private export context. Keep original filtering for minification.
  if(high)gl.shaderSource=function(shader,src){
   if(src.includes('v_texCoords')){
    src=src.replace(/precision\s+mediump\s+float;/g,'precision highp float;')
    if(derivatives&&src.includes('uniform sampler2D u_texture;')&&/texture2D\(u_texture,\s*v_texCoords\)/.test(src)){
     src='#extension GL_OES_standard_derivatives : enable\n'+src.replace('uniform sampler2D u_texture;',`uniform sampler2D u_texture;
      uniform highp vec3 gkSample;
      vec2 gkCoord(vec2 uv){
       vec2 p=uv*gkSample.xy-0.5;
       float footprint=max(length(dFdx(p)),length(dFdy(p)));
       float amount=gkSample.z*(1.0-smoothstep(0.32,1.0,footprint));
       vec2 a=fract(p);
       return uv+amount*(a*a*(3.0-2.0*a)-a)/gkSample.xy;
      }`).replace(/texture2D\(u_texture,\s*v_texCoords\)/g,'texture2D(u_texture,gkCoord(v_texCoords))')
    }
   }
   return original.call(this,shader,src)
  }
  let renderer
  try{renderer=new f.lib.SceneRenderer(c,gl,f.tint)}
  catch(e){
   if(!high)throw e
   gl.shaderSource=original
   renderer=new f.lib.SceneRenderer(c,gl,f.tint)
  }finally{if(high)gl.shaderSource=original}
  return renderer
 }
 function prepare(f){
  if(surface&&(surface.lib!==f.lib||surface.tint!==f.tint||surface.alpha!==f.alpha||surface.gl.isContextLost()))freeSurface()
  if(!surface){
   const c=document.createElement('canvas')
   const gl=c.getContext('webgl',{alpha:true,premultipliedAlpha:f.alpha,antialias:false,depth:false,stencil:false})
   if(!gl)throw Error('无法创建离屏 WebGL 画布')
   const renderer=makeSurface(f,c,gl)
   surface={c,gl,renderer,textures:new Map(),lib:f.lib,tint:f.tint,alpha:f.alpha}
  }
  const {textures,renderer}=surface
  for(const p of f.parts)if(!textures.has(p.img)){
   const t=new f.lib.GLTexture(renderer.context,p.img)
   textures.set(p.img,t)
  }
  return surface
 }
 function bounds(f){
  if(f.box)return f.box
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity
  for(const {vertices:v,indices} of f.parts)for(const n of indices){
   const j=n*(f.tint?12:8),x=v[j],y=v[j+1]
   l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y)
  }
  if(!(r>l&&t>b&&Number.isFinite(r-l+t-b)))throw Error('此帧没有可绘制的角色')
  return f.box={x:(l+r)/2,y:(b+t)/2,w:(r-l)*1.025,h:(t-b)*1.025}
 }
 // Tile the orthographic projection, never stretch the phone screenshot.
 function paint(f,out,size,fit,roi=null){
  const box=bounds(f),k=size/Math.max(box.w,box.h)
  const W=roi?roi.n:fit?Math.ceil(box.w*k-1e-7):size,H=roi?roi.n:fit?Math.ceil(box.h*k-1e-7):size
  out.width=W;out.height=H
  const ctx=out.getContext('2d',{willReadFrequently:size>1000})
  if(!ctx)throw Error('内存不足')
  if(f.pixi)drawPixi(f,ctx,W,H,k,roi)
  else {
  const {c,gl,renderer:r,textures}=prepare(f)
  const tile=Math.min(roi?roi.n:size,1250,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
  if(c.width!==tile||c.height!==tile){c.width=c.height=tile}
  if(gl.drawingBufferWidth!==tile||gl.drawingBufferHeight!==tile)throw Error('显存不足')
  gl.viewport(0,0,tile,tile)
  r.camera.viewportWidth=r.camera.viewportHeight=tile;r.camera.zoom=1/k
  for(let y=0;y<H;y+=tile)for(let x=0;x<W;x+=tile){
   r.camera.position.set(box.x+(x+tile/2+(roi?roi.x:-W/2))/k,box.y-(y+tile/2+(roi?roi.y:-H/2))/k,0)
   gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
   r.begin()
   if(surface.sampleLoc===undefined){
    surface.sampleLoc=gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM),'gkSample')
    sampling.disabled=!surface.sampleLoc
    get('#sampleNote').textContent=surface.sampleLoc?'仅放大时生效':'已回退自然采样'
   }
   const loc=surface.sampleLoc
   let last='',lastImg=null
   try{
    for(const {img,vertices,indices,blend} of f.parts){
     if(loc&&img!==lastImg){
      r.batcher.flush()
      gl.uniform3f(loc,img.naturalWidth||img.width,img.naturalHeight||img.height,+sampling.value)
      lastImg=img
     }
     const key=blend.join(',')
     if(key!==last){
      r.batcher.flush()
      gl.blendFuncSeparate(blend[0],blend[1],blend[2],blend[1]);last=key
     }
     r.batcher.draw(textures.get(img),vertices,indices)
    }
   }finally{r.end()}
   if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('离屏绘制失败')
   const w=Math.min(tile,W-x),h=Math.min(tile,H-y)
   ctx.drawImage(c,0,0,w,h,x,y,w,h)
  }
  }
  if(roi)return
  if(out!==raw&&out!==focused&&cuts.some(Boolean))clipEdges(out,ctx,contour(out,ctx,32))
  let color=false
  for(let row=0;row<H&&!color;row+=64){
   const pixels=ctx.getImageData(0,row,W,Math.min(H-row,64)).data
   for(let j=0;j<pixels.length;j+=4)if(pixels[j+3]>32&&(pixels[j]|pixels[j+1]|pixels[j+2])>8){color=true;break}
  }
  if(!color)throw Error('画面为空或只有黑影，请确认已登录且角色已加载')
 }
 async function panorama(){
  pausePreview()
  if(exporting)return
  let f
  try{if(!frozen)selectPlayer();f=geometry()}catch(e){msg.textContent=e.message;return}
  exporting=true
  const controls=[...root.querySelectorAll('button,select,input')].filter(e=>!e.disabled)
  controls.forEach(e=>e.disabled=true)
  const mode=get('#size').value,max=+mode||5000
  let error
  try{
   for(const size of [5000,4000,3000,2000].filter(s=>s<=max)){
    let out=document.createElement('canvas')
    try{
     msg.textContent='正在离屏绘制 '+size+' 像素…';await tick()
     paint(f,out,size,mode==='fit')
     out=trimFull(out)
     const blob=await new Promise(resolve=>out.toBlob(resolve,'image/png'))
     if(!blob)throw Error('设备无法导出此尺寸')
     if(prev)URL.revokeObjectURL(prev)
     const a=document.createElement('a'),dims=out.width+'×'+out.height
     a.href=prev=URL.createObjectURL(blob)
     a.download='WikiSpine-'+dims+'-F'+f.id+'-'+Date.now()+'.png'
     a.textContent='下载 PNG · '+dims+' · '+(blob.size/1e6).toFixed(2)+' MB'
     msg.replaceChildren(size<max?'设备已自动降档':'已保存全景',a);a.click()
     return
    }catch(e){error=e;if(/黑影|角色/.test(e.message))break}
    finally{out.width=0}
   }
   msg.textContent=error?.message||'导出失败'
  }finally{
   exporting=false
   controls.forEach(e=>e.disabled=false)
   if(f?.dispose)release(()=>f.dispose())
   if(!frozen){freeSurface();owner=lib=animation=null}
  }
 }
 full.onclick=panorama
 btn.onclick=()=>frozen?panorama():save(true)

 get('#instant').onclick=()=>save(false)
 get('#fold').click()
 if(window!==window.top){const checkFrame=()=>{box.hidden=!items.length};checkFrame();setInterval(checkFrame,1200)}
})()

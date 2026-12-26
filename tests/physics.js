// Two linked springs and reset keys make incorrect warm starts observable.
window.configurePhysics=async()=>{
  const S=window.spine,P=window.PIXI
  const canvas=document.querySelector('canvas')
  const img=document.createElement('canvas')
  img.width=img.height=32
  const ctx=img.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,32,32)
  const atlas=new S.TextureAtlas('a.png\nsize: 32,32\nfilter: Linear,Linear\nblock\nbounds: 0,0,32,32\n')
  const texture=P?S.SpineTexture.from(P.Texture.from(img).source):new S.GLTexture(canvas.getContext('webgl'),img)
  atlas.pages[0].setTexture(texture)
  const json=new S.SkeletonJson(new S.AtlasAttachmentLoader(atlas))
  const path=Array.from({length:481},(_,i)=>({time:i/4,x:30*Math.sin(i*.43),y:26*Math.cos(i*.71)}))
  const root={translate:path,rotate:path.map(({time,x})=>({time,value:x}))}
  const data=json.readSkeletonData({
    bones:[{name:'root'},{name:'arm',parent:'root',length:35},{name:'tip',parent:'arm',x:35,length:10}],
    slots:[{name:'body',bone:'root',attachment:'block',color:'4499ccff'},
           {name:'marker',bone:'tip',attachment:'block',color:'ee6622ff'}],
    skins:[{name:'default',attachments:{body:{block:{width:36,height:54}},marker:{block:{width:16,height:16}}}}],
    physics:[
      {name:'joint',bone:'arm',rotate:1,x:.6,y:.6,scaleX:.1,damping:.83,strength:96,gravity:2,order:0},
      {name:'end',bone:'tip',x:1,y:1,rotate:.7,damping:.94,strength:55,fps:50,order:1}
    ],
    animations:{long:{bones:{root},physics:{
      joint:{reset:[{time:30.25},{time:93.5}],wind:[{time:0,value:.5},{time:70,value:2}]},
      end:{reset:[{time:63.7}]}
    }},other:{bones:{root:{rotate:[{time:0,value:0},{time:2,value:45}]}}}}
  })
  function create(){
    const node=P?new S.Spine({skeletonData:data,autoUpdate:false}):null
    const sk=node?.skeleton||new S.Skeleton(data)
    sk.setToSetupPose()
    const state=node?.state||new S.AnimationState(new S.AnimationStateData(data))
    const entry=state.setAnimation(0,'long',false)
    const apply=(t,dt)=>{
      if(node)return node.update(dt)
      if(dt>0){state.update(dt);sk.update(dt)}
      entry.trackTime=t
      state.apply(sk)
      sk.updateWorldTransform(S.Physics.update)
    }
    return {node,sk,state,entry,apply}
  }
  const live=create()
  let player,draw
  if(P){
    const renderer=await P.autoDetectRenderer({preference:'webgl',canvas,width:256,height:400})
    const stage=new P.Container()
    stage.addChild(live.node)
    player=live.node
    draw=()=>renderer.render({container:stage})
  }else{
    S.SpinePlayer=class {drawFrame(){}}
    player=Object.assign(new S.SpinePlayer(),{canvas,context:{gl:canvas.getContext('webgl')},
      skeleton:live.sk,animationState:live.state,paused:false})
    draw=()=>player.drawFrame()
  }
  const f=window.fixture={player,draw,updates:0,reference:false,actual:null}
  const signature=sk=>sk.bones.flatMap(b=>[b.a,b.b,b.c,b.d,b.worldX,b.worldY])
  const update=S.Skeleton.prototype.updateWorldTransform
  S.Skeleton.prototype.updateWorldTransform=function(...args){
    const result=update.apply(this,args)
    if(!f.reference&&this!==live.sk){
      f.updates++
      f.actual=this
    }
    return result
  }
  // Independent replay from time zero, matching the original fixed-step implementation.
  f.compare=(time)=>{
    f.reference=true
    const sim=create()
    try{
      sim.apply(0,0)
      for(let i=1;i<=Math.ceil(time*60);i++)
        sim.apply(Math.min(time,i/60),Math.min(1/60,time-(i-1)/60))
      const reference=signature(sim.sk),actual=signature(f.actual)
      return Math.max(...actual.map((v,i)=>Math.abs(v-reference[i])))
    }finally{
      sim.node?.destroy({children:true})
      f.reference=false
    }
  }
}

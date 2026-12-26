// Generated geometry only. Use the real runtime for skeleton evaluation and WebGL rendering.
(() => {
  const S=window.spine
  S.SpinePlayer=class { drawFrame(dt=0){ if(!this.paused)this.animationState.update(dt) } }
  const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl')
  const atlas=new S.TextureAtlas('a.png\nsize: 32,32\nfilter: Linear,Linear\nblock\nbounds: 0,0,32,32\n')
  const img=document.createElement('canvas');img.width=img.height=32
  const ctx=img.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,32,32)
  atlas.pages[0].setTexture(new S.GLTexture(gl,img))
  const json=new S.SkeletonJson(new S.AtlasAttachmentLoader(atlas))
  const model={
    bones:[{name:'root'}],
    slots:[{name:'mask',bone:'root',attachment:'block',color:'000000ff'},
           {name:'scene',bone:'root',attachment:'block',color:'ff9911ff'}],
    skins:[{name:'default',attachments:{mask:{block:{width:1000,height:450}},
      scene:{block:{x:250,y:40,width:80,height:80}}}}],
    animations:{idle5:{bones:{root:{rotate:[{time:0,value:0},{time:2,value:0}]}}}}
  }
  const data=json.readSkeletonData(model)
  const state=new S.AnimationState(new S.AnimationStateData(data))
  state.setAnimation(0,'idle5',true)
  const player=Object.assign(new S.SpinePlayer(),{
    canvas,context:{gl},skeleton:new S.Skeleton(data),animationState:state,paused:false
  })
  window.fixture={player,draw:()=>player.drawFrame()}
})()

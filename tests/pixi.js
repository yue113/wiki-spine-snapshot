// Synthetic Pixi-compatible scene. The live actor and preview clones have independent clocks.
(() => {
  const canvas = document.querySelector('canvas')
  const animations = [{name:'walk',duration:8},{name:'rest',duration:0}]
  const data = {animations,findAnimation:name=>animations.find(a=>a.name===name)}
  const stats = window.fixture = {updates:0, destroyed:0, clones:0, frames:0}
  class Actor {
    constructor(input) {
      const data = input.skeletonData || input
      this.skeleton = {data, setToSetupPose(){}, drawOrder:[]}
      this.state = {
        timeScale:1.25,tracks:[],
        setAnimation:(track,name)=>{
          const animation = data.findAnimation(name)
          const entry = {animation,trackTime:0,animationStart:0,animationEnd:animation.duration,
            getAnimationTime(){return this.trackTime}}
          this.state.tracks[track]=entry
          return entry
        },
        getCurrent:i=>this.state.tracks[i]
      }
      this.scale = {set(){}}
      this.position = {set(){}}
      stats.clones++
    }
    update(delta) {
      const entry=this.state.getCurrent(0)
      entry.trackTime += delta*this.state.timeScale
      if(this!==stats.actor) {
        stats.updates++
        stats.pose=entry.trackTime
      }
    }
    getLocalBounds(){return {x:0,y:0,width:100,height:100}}
  }
  class Renderer {
    constructor() {
      this.view=this.canvas=canvas
      this.extract={canvas:t=>t}
    }
    render(stage, options) {
      const target=stage.target || options?.renderTexture
      if(!target)return
      stats.frames++
      const ctx=target.getContext('2d')
      ctx.fillStyle='orange'
      ctx.fillRect(5,5,target.width-10,target.height-10)
    }
  }
  class Container {
    addChild(node){this.node=node}
    destroy(){stats.destroyed++}
  }
  window.PIXI={VERSION:'7',Renderer,Container,RenderTexture:{
    create({width}) {
      const target=document.createElement('canvas')
      target.width=target.height=width
      target.destroy=()=>{target.width=0}
      return target
    }
  }}
  stats.actor=new Actor(data)
  stats.actor.state.setAnimation(0,'walk').trackTime=1
  stats.draw=()=>new Renderer().render({children:[stats.actor]})
})()

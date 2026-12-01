const motion=matchMedia('(prefers-reduced-motion: reduce)');
type Field={draw:(seconds:number)=>void;resize:()=>void;dispose:()=>void};

customElements.define('meteor-field',class extends HTMLElement {
  #observer?:IntersectionObserver;
  #size?:ResizeObserver;
  #abort?:AbortController;
  #field?:Field;
  #frame=0;
  #visible=false;
  #failed=false;
  #loading=false;
  #time=0;
  #last=0;

  connectedCallback(){
    this.#abort=new AbortController();
    const {signal}=this.#abort;
    this.#observer=new IntersectionObserver(([entry])=>{this.#visible=entry.isIntersecting;void this.#sync()});
    this.#observer.observe(this);
    this.#size=new ResizeObserver(()=>this.#field?.resize());
    this.#size.observe(this);
    motion.addEventListener('change',()=>void this.#sync(),{signal});
    document.addEventListener('visibilitychange',()=>void this.#sync(),{signal});
    document.querySelector('#opening[open]')?.addEventListener('close',()=>void this.#sync(),{signal,once:true});
  }

  disconnectedCallback(){
    this.#abort?.abort();this.#observer?.disconnect();this.#size?.disconnect();
    this.#visible=false;this.#loading=false;this.#drop();
  }

  #stop(){cancelAnimationFrame(this.#frame);this.#frame=0;this.#last=0}
  #drop(){this.#stop();this.#field?.dispose();this.#field=undefined;delete this.dataset.rendering}
  #allowed(){
    const connection=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
    return this.isConnected&&this.#visible&&!document.hidden&&!motion.matches&&!connection?.saveData&&!document.querySelector('#opening[open]');
  }

  async #sync(){
    if(!this.#allowed()){this.#stop();if(motion.matches)this.#drop();return}
    if(this.#failed||this.#loading)return;
    if(!this.#field){
      const signal=this.#abort?.signal;
      const mount=this.querySelector<HTMLElement>('[data-meteor-render]');
      if(!mount)return;
      this.#loading=true;
      try{
        const THREE=await import('three');
        if(signal?.aborted||!this.#allowed())return;
        this.#field=createField(THREE,mount,()=>{this.#failed=true;this.#drop()});
        this.#field.draw(this.#time);
        this.dataset.rendering='';
      }catch{if(!signal?.aborted){this.#failed=true;this.#drop()}}
      finally{if(!signal?.aborted)this.#loading=false}
    }
    if(this.#field&&!this.#frame&&this.#allowed())this.#frame=requestAnimationFrame(this.#tick);
  }

  #tick=(now:number)=>{
    if(!this.#field||!this.#allowed()){this.#stop();return}
    if(this.#last)this.#time+=Math.min((now-this.#last)/1000,.05);
    this.#last=now;this.#field.draw(this.#time);this.#frame=requestAnimationFrame(this.#tick);
  };
});

function createField(THREE:typeof import('three'),mount:HTMLElement,onLost:()=>void):Field{
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:false,powerPreference:'low-power'});
  const gl=renderer.getContext();
  const constrained=matchMedia('(pointer: coarse)').matches||(navigator.hardwareConcurrency||4)<=4;
  const background=!!mount.closest('.meteor-background');
  const count=background?(constrained?420:900):(constrained?1800:4800);
  const scale=background?3.4:1;
  const camera=new THREE.PerspectiveCamera(48,1,.1,100);camera.position.z=29;
  const scene=new THREE.Scene();
  const time={value:0},aspect={value:1},dpr={value:1};
  const tails=3,orbit=new Float32Array(count*4),style=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    const k=i*4,radius=4+Math.sqrt(Math.random())*37;
    orbit.set([radius,Math.random()*Math.PI*2,.08+Math.random()*.27,(Math.random()-.5)*15],k);
    style.set([.24+Math.random()**2*(background?7.5:3),.1+Math.random()**2*(background?1.2:.6),Math.random(),Math.random()],k);
  }
  const vertex=`
    attribute vec4 orbit;
    attribute vec4 meteorStyle;
    uniform float time, aspect, dpr, scale;
    varying vec4 glow;
    void main(){
      float trail=position.x;
      float a=orbit.y-time*orbit.z+trail*meteorStyle.x/orbit.x;
      float x=cos(a)*orbit.x, y=sin(a)*orbit.x*.86;
      vec3 p=vec3(-14.0*clamp(aspect,.72,1.8)+x,-3.5+y+x*.16,orbit.w);
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=max(1.,(1.2+meteorStyle.w*2.8)*scale*dpr*clamp(24./-view.z,.55,1.35));
      vec3 shade=mix(vec3(.64,.42,1.),vec3(1.,.67,.98),meteorStyle.z);
      glow=vec4(shade,meteorStyle.y*pow(1.-trail,1.6));
    }`;
  function makeGeometry(lines:boolean){
    const steps=lines?tails*2:1,length=count*steps;
    const geometry=new THREE.BufferGeometry();
    const p=new Float32Array(length*3),a=new Float32Array(length*4),b=new Float32Array(length*4);
    for(let i=0;i<count;i++)for(let j=0;j<steps;j++){
      const v=i*steps+j,k=i*4;
      if(lines)p[v*3]=(Math.floor(j/2)+j%2)/tails;
      a.set(orbit.subarray(k,k+4),v*4);b.set(style.subarray(k,k+4),v*4);
    }
    geometry.setAttribute('position',new THREE.BufferAttribute(p,3));
    geometry.setAttribute('orbit',new THREE.BufferAttribute(a,4));
    geometry.setAttribute('meteorStyle',new THREE.BufferAttribute(b,4));
    return geometry;
  }
  function makeMaterial(points:boolean){
    return new THREE.ShaderMaterial({uniforms:{time,aspect,dpr,scale:{value:scale}},vertexShader:vertex,fragmentShader:`
      varying vec4 glow;
      void main(){
        ${points?'float soft=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));':'float soft=.46;'}
        gl_FragColor=vec4(glow.rgb,glow.a*soft);
      }`,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false});
  }
  const lines=new THREE.LineSegments(makeGeometry(true),makeMaterial(false));
  const points=new THREE.Points(makeGeometry(false),makeMaterial(true));
  lines.frustumCulled=points.frustumCulled=false;
  scene.add(lines,points);
  const canvas=renderer.domElement;
  canvas.addEventListener('webglcontextlost',onLost,{once:true});
  mount.append(canvas);
  function resize(){
    const w=mount.clientWidth,h=mount.clientHeight;
    if(!w||!h||gl.isContextLost())return;
    aspect.value=camera.aspect=w/h;camera.updateProjectionMatrix();
    dpr.value=Math.min(devicePixelRatio,constrained?1:1.25);
    renderer.setPixelRatio(dpr.value);renderer.setSize(w,h,false);renderer.render(scene,camera);
  }
  resize();
  return {resize,draw(seconds){time.value=seconds;renderer.render(scene,camera)},dispose(){
    canvas.removeEventListener('webglcontextlost',onLost);
    lines.geometry.dispose();points.geometry.dispose();lines.material.dispose();points.material.dispose();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}

export {};

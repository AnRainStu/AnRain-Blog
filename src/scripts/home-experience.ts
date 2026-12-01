import {translate} from '../i18n';
import {mountShowcase} from './showcase';

const reduce=matchMedia('(prefers-reduced-motion: reduce)');

export function mountHome(){
  const stage=document.querySelector<HTMLElement>('[data-home-stage]');
  const glass=stage?.querySelector<HTMLElement>('[data-home-glass]');
  const root=glass?.querySelector<HTMLElement>('[data-home-experience]');
  if(!stage||!glass||!root)return ()=>{};
  const ctl=new AbortController(),{signal}=ctl;
  const panels=[...root.querySelectorAll<HTMLElement>('[data-home-panel]')];
  const tabs=[...document.querySelectorAll<HTMLButtonElement>('[data-home-tab]')];
  const counter=root.querySelector<HTMLElement>('[data-home-counter]')!;
  let active=0,lastWheel=-Infinity,typingTimer=0;
  let typed:HTMLElement|undefined;
  let touch:PointerEvent|undefined;
  let suppressClick=false;

  function finishTyping(){
    window.clearTimeout(typingTimer);
    typed?.remove();
    typed=undefined;
  }

  function type(panel:HTMLElement){
    finishTyping();
    const text=panel.querySelector<HTMLElement>('[data-home-type]');
    if(!text||reduce.matches)return;
    let original=text.querySelector('.home-original');
    if(!original){
      original=document.createElement('span');original.className='home-original';
      original.textContent=text.textContent;text.replaceChildren(original);
    }
    const phrase=original.textContent||'';
    const characters=Intl.Segmenter?Array.from(new Intl.Segmenter(document.documentElement.lang).segment(phrase),part=>part.segment):Array.from(phrase);
    if(!characters.length)return;
    typed=document.createElement('span');
    typed.className='home-typed';
    typed.setAttribute('aria-hidden','true');
    text.append(typed);
    let length=0;
    const tick=()=>{
      if(!typed)return;
      typed.textContent=characters.slice(0,++length).join('');
      if(length===characters.length){finishTyping();return}
      typingTimer=window.setTimeout(tick,Math.min(32,600/characters.length));
    };
    tick();
  }

  const select=(next:number)=>{
    if(next===active||!panels[next])return;
    const movedFocus=panels[active].contains(document.activeElement);
    active=next;
    panels.forEach((panel,index)=>{
      panel.classList.toggle('is-active',index===active);
      panel.classList.toggle('is-before',index<active);
      panel.inert=index!==active;
    });
    tabs.forEach((tab,index)=>{
      if(index===active)tab.setAttribute('aria-current','true');else tab.removeAttribute('aria-current');
    });
    if(movedFocus)tabs[active].focus({preventScroll:true});
    counter.textContent=`${String(active+1).padStart(2,'0')} / ${String(panels.length).padStart(2,'0')}`;
    type(panels[active]);
    root.dispatchEvent(new Event('home:section',{bubbles:true}));
  };

  root.addEventListener('wheel',event=>{
    if(event.ctrlKey||Math.abs(event.deltaY)<12||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
    if((event.target as Element).closest('.archive-detail'))return;
    const panel=panels[active];
    if(panel.scrollHeight-panel.clientHeight>2&&(panel.contains(event.target as Node)||panel.id==='home-lab'))return;
    event.preventDefault();
    if(performance.now()-lastWheel<430)return;
    lastWheel=performance.now();
    select(active+Math.sign(event.deltaY));
  },{passive:false,signal});
  root.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||!(event.target===root||(event.target as Element).matches('[data-home-tab]')))return;
    const next=['ArrowDown','PageDown','ArrowRight'].includes(event.key);
    if(!next&&!['ArrowUp','PageUp','ArrowLeft'].includes(event.key))return;
    event.preventDefault();select(active+(next?1:-1));
    if(event.target!==root)tabs[active].focus({preventScroll:true});
  },{signal});
  root.addEventListener('pointerdown',event=>{
    suppressClick=false;
    if(event.pointerType==='touch'&&event.isPrimary&&!(event.target as Element).closest('input,select,button,dialog,.archive-detail'))touch=event;
  },{signal});
  root.addEventListener('pointercancel',()=>{touch=undefined},{signal});
  root.addEventListener('pointerup',event=>{
    if(touch?.pointerId!==event.pointerId)return;
    const x=touch.clientX-event.clientX,y=touch.clientY-event.clientY;
    touch=undefined;
    if(Math.abs(x)<45||Math.abs(x)<Math.abs(y)*1.3)return;
    suppressClick=true;
    select(active+Math.sign(x));
  },{signal});
  root.addEventListener('click',event=>{
    if(!suppressClick)return;
    suppressClick=false;
    event.preventDefault();event.stopImmediatePropagation();
  },{capture:true,signal});
  tabs.forEach(tab=>tab.addEventListener('click',()=>{
    const index=panels.findIndex(panel=>panel.id===tab.getAttribute('aria-controls'));
    if(index>=0)select(index);
  },{signal}));
  mountCommand(root,signal,select);
  const archive=mountArchive(root,signal);
  const openTarget=()=>{
    const key=location.hash.slice(1);
    if(key.startsWith('post-')){select(1);archive.open(key.slice(5));return}
    const hashIndex=({workbench:0,rom:1,lab:2,projects:3,contact:4} as Record<string,number>)[key];
    if(hashIndex!==undefined){select(hashIndex);return}
    const segments=location.pathname.split('/').filter(Boolean);
    if(segments[0]==='en'||segments[0]==='ja')segments.shift();
    if(segments[0]==='post'&&segments[1]){select(1);archive.open(segments[1]);return}
    const pathIndex=({about:0,rom:1,lab:2,projects:3,contact:4} as Record<string,number>)[segments[0]??''];
    if(pathIndex!==undefined)select(pathIndex);
  };
  openTarget();
  // The boot screen stays until the model is drawn, with a hard timeout so a slow network never traps the visitor.
  const boot=document.querySelector<HTMLElement>('[data-boot]');
  let booted=false;
  const finishBoot=()=>{if(booted||!boot)return;booted=true;boot.classList.add('is-done')};
  window.setTimeout(finishBoot,9000);
  const liveHost=root.querySelector<HTMLElement>('[data-showcase]');
  if(liveHost){
    const start=()=>void mountShowcase(liveHost,signal).finally(finishBoot);
    const idle=(window as Window&{requestIdleCallback?:(cb:()=>void,opts?:{timeout:number})=>number}).requestIdleCallback;
    if(idle)idle(start,{timeout:1500});
    else window.setTimeout(start,900);
  }else finishBoot();
  reduce.addEventListener('change',finishTyping,{signal});
  if(!reduce.matches)void mountTilt(stage,glass,signal).catch(()=>{});
  return ()=>{ctl.abort();finishTyping()};
}

function mountCommand(root:HTMLElement,signal:AbortSignal,select:(index:number)=>void){
  const form=root.querySelector<HTMLFormElement>('[data-command-form]');
  if(!form)return;
  const input=form.querySelector<HTMLInputElement>('[data-command]')!;
  const out=form.querySelector<HTMLOutputElement>('[data-command-out]')!;
  const t=translate(location.pathname);
  const openSupport=()=>root.querySelector<HTMLDialogElement>('#support')?.showModal();
  const go=(key:string)=>{
    const index=({workbench:0,home:0,rom:1,lab:2,projects:3,contact:4} as Record<string,number>)[key];
    if(index===undefined)return false;
    select(index);return true;
  };
  let timer=0;
  const reply=(text:string)=>{
    out.textContent=text;out.hidden=false;
    window.clearTimeout(timer);
    timer=window.setTimeout(()=>{out.hidden=true},3200);
  };
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const name=input.value.trim().split(/\s+/)[0];
    if(!name)return;
    if(go(name)){reply(`→ ${name}`);input.value='';return}
    switch(name){
      case 'help':reply('rom · lab · projects · contact · support · theme · clear');break;
      case 'ls':reply(`workbench  rom  lab  projects  contact`);break;
      case 'support':openSupport();reply(t('请作者喝可乐'));break;
      case 'theme':{
        const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
        document.documentElement.dataset.theme=next;
        try{localStorage.setItem('theme',next)}catch{}
        reply(`theme → ${next}`);break;
      }
      case 'clear':out.hidden=true;break;
      default:reply(`? command not found: ${name} · help`);
    }
    input.value='';
  },{signal});
  signal.addEventListener('abort',()=>window.clearTimeout(timer),{once:true});
}

function mountArchive(root:HTMLElement,signal:AbortSignal){
  const panel=root.querySelector<HTMLElement>('#home-rom');
  const data=root.querySelector<HTMLScriptElement>('[data-archive-posts]');
  if(!panel||!data)return {open(){}};
  const t=translate(location.pathname);
  type Entry={id:string;title:string;category:string;summary:string;version:string;body:string;published_at:string;download_url:string;extra_url:string;extra_label:string;support?:boolean};
  const posts=JSON.parse(data.textContent||'[]') as Entry[];
  const byId=new Map(posts.map(post=>[String(post.id),post]));
  const deck=panel.querySelector<HTMLElement>('[data-archive-deck]')!;
  const gestureHint=panel.querySelector<HTMLElement>('[data-archive-gesture]')!;
  const folders=[...deck.querySelectorAll<HTMLButtonElement>('[data-folder]')];
  const browser=panel.querySelector<HTMLElement>('[data-archive-browser]')!;
  const files=[...browser.querySelectorAll<HTMLButtonElement>('[data-post]')];
  const counter=panel.querySelector<HTMLElement>('[data-archive-count]')!;
  const fileCount=panel.querySelector<HTMLElement>('[data-archive-file-count]')!;
  const groupTitle=panel.querySelector<HTMLElement>('[data-archive-group-title]')!;
  const groupPath=panel.querySelector<HTMLElement>('[data-archive-path]')!;
  const view=panel.querySelector<HTMLElement>('[data-archive-post]')!;
  const back=panel.querySelector<HTMLButtonElement>('[data-archive-back]')!;
  const up=panel.querySelector<HTMLButtonElement>('[data-archive-up]')!;
  const groups=['native','official','port','app'];
  let folderIndex=0,currentGroup='',lockUntil=0,swiped=false;
  const dismissGesture=()=>gestureHint.classList.add('is-dismissed');
  const pad=(value:number)=>String(value).padStart(2,'0');
  const renderFolders=()=>{
    folders.forEach((folder,position)=>{
      const offset=(position-folderIndex+folders.length)%folders.length;
      folder.hidden=false;
      folder.style.setProperty('--o',String(offset));
      folder.classList.toggle('is-current',offset===0);
      folder.style.zIndex=String(40-offset);
    });
    counter.textContent=`${pad(folderIndex+1)} / ${pad(folders.length)}`;
  };
  const renderFiles=()=>{
    const visible=files.filter(file=>file.dataset.group===currentGroup);
    files.forEach(file=>{
      file.hidden=file.dataset.group!==currentGroup;
    });
    fileCount.textContent=`${pad(visible.length)} ${t('文件')}`;
  };
  const openGroup=(group:string)=>{
    if(!groups.includes(group))return;
    currentGroup=group;
    const folder=folders.find(item=>item.dataset.folder===group);
    groupTitle.textContent=folder?.querySelector('strong')?.textContent||group.toUpperCase();
    groupPath.textContent=`ROM / ${groupTitle.textContent}`;
    renderFiles();
    deck.hidden=true;
    browser.hidden=false;
    view.hidden=true;
  };
  const closeGroup=()=>{
    browser.hidden=true;
    deck.hidden=false;
    currentGroup='';
    renderFolders();
  };
  const openPost=(id:string)=>{
    const item=byId.get(id);
    if(!item)return;
    openGroup(files.find(file=>file.dataset.post===id)?.dataset.group||'');
    panel.querySelector('[data-post-cat]')!.textContent=`${t(item.category)} · ${item.published_at}`;
    panel.querySelector('[data-post-title]')!.textContent=t(item.title);
    panel.querySelector('[data-post-summary]')!.textContent=t(item.summary);
    panel.querySelector('[data-post-body]')!.textContent=t(item.body);
    const download=panel.querySelector<HTMLAnchorElement>('[data-post-download]')!;
    download.hidden=!item.download_url;
    if(item.download_url)download.href=item.download_url;
    const extra=panel.querySelector<HTMLAnchorElement>('[data-post-extra]')!;
    extra.hidden=!item.extra_url;
    if(item.extra_url){extra.href=item.extra_url;extra.textContent=`${t(item.extra_label||'资源与工具')} ↗`;}
    view.hidden=false;view.scrollTop=0;back.focus({preventScroll:true});
    if(item.support)document.querySelector<HTMLDialogElement>('#support')?.showModal();
  };
  const stepFolder=(delta:number)=>{
    folderIndex=(folderIndex+delta+folders.length)%folders.length;
    renderFolders();
  };
  deck.addEventListener('wheel',event=>{
    if(Math.abs(event.deltaY)<10)return;
    dismissGesture();
    event.preventDefault();event.stopPropagation();
    if(performance.now()<lockUntil)return;
    lockUntil=performance.now()+220;
    stepFolder(event.deltaY>0?1:-1);
  },{passive:false,signal});
  let startX=0,startY=0,gesture=false;
  deck.addEventListener('pointerdown',event=>{
    startX=event.clientX;startY=event.clientY;gesture=true;event.stopPropagation();
  },{signal});
  deck.addEventListener('pointerup',event=>{
    if(!gesture)return;
    gesture=false;
    const dx=event.clientX-startX,dy=event.clientY-startY;
    if(Math.abs(dx)<40||Math.abs(dx)<Math.abs(dy))return;
    dismissGesture();event.stopPropagation();swiped=true;
    stepFolder(dx<0?1:-1);
  },{signal});
  deck.addEventListener('pointercancel',()=>{gesture=false},{signal});
  deck.addEventListener('click',event=>{
    if(swiped){swiped=false;event.preventDefault();event.stopPropagation();return}
    const folder=(event.target as Element).closest<HTMLButtonElement>('[data-folder]');
    if(folder?.classList.contains('is-current')){dismissGesture();openGroup(folder.dataset.folder||'')}
  },{signal});
  up.addEventListener('click',closeGroup,{signal});
  browser.addEventListener('click',event=>{
    const file=(event.target as Element).closest<HTMLButtonElement>('[data-post]');
    if(file?.dataset.post)openPost(file.dataset.post);
  },{signal});
  back.addEventListener('click',()=>{view.hidden=true;browser.hidden=false},{signal});
  panel.addEventListener('keydown',event=>{if(event.key==='Escape'&&!view.hidden){view.hidden=true;browser.hidden=false}},{signal});
  renderFolders();
  for(const group of groups){
    const count=files.filter(file=>file.dataset.group===group).length;
    panel.querySelector<HTMLElement>(`[data-folder-count="${group}"]`)!.textContent=`${pad(count)} ${t('文件')}`;
  }
  fetch('/api/releases',{signal}).then(response=>response.ok?response.json():[]).then((rows:Array<Record<string,unknown>>)=>{
    if(!Array.isArray(rows))return;
    for(const row of rows){
      const id=String(row.ID);
      const current=byId.get(id);
      if(!current)continue;
      byId.set(id,{...current,title:String(row.Title??current.title),category:String(row.Category??current.category),summary:String(row.Summary??current.summary),body:String(row.Body??current.body),version:String(row.Version??''),published_at:String(row.PublishedAt??current.published_at),download_url:String(row.DownloadURL??''),extra_url:String(row.ExtraURL??''),extra_label:String(row.ExtraLabel??'')});
    }
  }).catch(()=>{});
  return {open:openPost};
}

async function mountTilt(stage:HTMLElement,glass:HTMLElement,signal:AbortSignal){
  const {Object3D,MathUtils}=await import('three');
  if(signal.aborted)return;
  const card=new Object3D();
  const coarse=navigator.maxTouchPoints>0&&!matchMedia('(hover:hover) and (pointer:fine)').matches;
  const restX=coarse?.07:0,restY=coarse?-.09:0;
  card.rotation.set(restX,restY,0);
  if(coarse)card.scale.setScalar(.94);
  card.updateMatrix();
  glass.style.setProperty('--home-orientation',`matrix3d(${card.matrix.elements.join(',')})`);
  let x=restX,y=restY,frame=0,last=0;
  function draw(now:number){
    const dt=last?Math.min((now-last)/1000,.05):1/60;
    last=now;
    card.rotation.x=MathUtils.damp(card.rotation.x,x,coarse?30:18,dt);
    card.rotation.y=MathUtils.damp(card.rotation.y,y,coarse?30:18,dt);
    const settled=Math.abs(card.rotation.x-x)+Math.abs(card.rotation.y-y)<.001;
    if(settled){card.rotation.x=x;card.rotation.y=y}
    card.updateMatrix();
    glass.style.setProperty('--home-orientation',`matrix3d(${card.matrix.elements.join(',')})`);
    frame=settled?0:requestAnimationFrame(draw);
  }
  function schedule(){if(!frame){last=0;frame=requestAnimationFrame(draw)}}
  function reset(){
    x=restX;y=restY;
    glass.style.removeProperty('--light-x');glass.style.removeProperty('--light-y');
    schedule();
  }
  function aim(cx:number,cy:number){
    if(reduce.matches)return;
    const bounds=stage.getBoundingClientRect();
    const px=MathUtils.clamp((cx-bounds.left)/bounds.width,0,1);
    const py=MathUtils.clamp((cy-bounds.top)/bounds.height,0,1);
    x=restX+(.5-py)*.34;
    y=restY+(px-.5)*.43;
    glass.style.setProperty('--light-x',`${px*100}%`);
    glass.style.setProperty('--light-y',`${py*100}%`);
    schedule();
  }
  stage.addEventListener('click',event=>{
    if(reduce.matches||!coarse)return;
    const bounds=stage.getBoundingClientRect();
    const px=MathUtils.clamp((event.clientX-bounds.left)/bounds.width,0,1);
    const py=MathUtils.clamp((event.clientY-bounds.top)/bounds.height,0,1);
    x=MathUtils.clamp(restX+(.5-py)*.65,-.35,.4);
    y=MathUtils.clamp(restY+(px-.5)*.75,-.42,.32);
    schedule();
  },{signal});
  stage.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse')aim(event.clientX,event.clientY);
  },{passive:true,signal});
  stage.addEventListener('pointerleave',event=>{
    if(event.pointerType==='mouse')reset();
  },{signal});
  reduce.addEventListener('change',()=>{
    if(!reduce.matches)return;
    x=restX;y=restY;
    cancelAnimationFrame(frame);frame=0;
    card.rotation.set(restX,restY,0);card.updateMatrix();
    glass.style.setProperty('--home-orientation',`matrix3d(${card.matrix.elements.join(',')})`);
  },{signal});
  signal.addEventListener('abort',()=>cancelAnimationFrame(frame),{once:true});
}

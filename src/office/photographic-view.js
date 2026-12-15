// Photographic architectural cutaway (static images) with fail-safe WebGL fallback.
// All operations, agents and sector selection remain bound to the existing API.
const CDN_BASE='https://raw.githubusercontent.com/RuanMarcos38/R2R-Enterprise-3D/main/public/archviz/';
export function photographicImageCandidates(filename){
 if(!/^(fachada|piso_[1-5])\.webp$/.test(filename))throw Error('Asset fotográfico não autorizado');
 return ['/archviz/'+filename,CDN_BASE+filename];
}
export function createPhotographicOffice({mount,floorSelect,units,agents,onFloor,onAgent}){
 const root=document.createElement('div');
 root.className='archviz-photo-stage';
 root.setAttribute('aria-label','Visualização fotográfica do escritório R2R');
 root.hidden=true;
 const frame=document.createElement('div');frame.className='archviz-photo-frame';
 const img=document.createElement('img');
 img.alt='Fachada arquitetônica de referência do R2R Enterprise 3D, cinco pavimentos';
 img.loading='eager';img.decoding='async';
 frame.appendChild(img);
 const floorHitboxes=[];
 for(let i=0;i<5;i++){
  const button=document.createElement('button');button.type='button';
  button.className='archviz-floor-hotspot';
  button.style.top=([119,255,384,509,628][i]/890*100)+'%';
  button.style.height=([133,127,121,115,116][i]/890*100)+'%';
  button.style.left='24.2%';button.style.width='51.9%';
  const floor=4-i;
  button.setAttribute('aria-label','Abrir '+(floor+1)+'º pavimento: '+units[floor]);
  button.title='Abrir '+(floor+1)+'º pavimento';
  button.addEventListener('click',()=>onFloor(floor));
  frame.appendChild(button);floorHitboxes.push(button);
 }
 root.appendChild(frame);
 const info=document.createElement('div');info.className='archviz-photo-info';
 const title=document.createElement('span');title.className='archviz-photo-title';
 const chips=document.createElement('div');chips.className='archviz-agent-chips';
 info.append(title,chips);root.append(info);
 mount.appendChild(root);
 let requested=false,visible=false,successfulSource='',lastFilename='',attempt=0,requestId=0;
 let currentCandidates=[];
 function sync(){
  const loaded=requested&&Boolean(successfulSource)&&img.complete&&img.naturalWidth>0;
  visible=loaded;
  root.hidden=!loaded;
 }
 function requestPhoto(filename){
  if(lastFilename===filename&&successfulSource){sync();return;}
  lastFilename=filename;
  successfulSource='';attempt=0;requestId++;
  currentCandidates=photographicImageCandidates(filename);
  img.style.display='';
  // Never cover the functional 3D canvas while the image is unavailable.
  sync();
  img.src=currentCandidates[0];
 }
 img.addEventListener('load',()=>{
  if(!requested)return;
  if(img.naturalWidth===0){successfulSource='';sync();return;}
  successfulSource=img.currentSrc||img.src;
  root.classList.remove('archviz-asset-error');
  sync();
 });
 img.addEventListener('error',()=>{
  if(attempt+1<currentCandidates.length){
   attempt++;
   img.src=currentCandidates[attempt];
   return;
  }
  successfulSource='';
  root.classList.add('archviz-asset-error');
  // Final failure: reveal the living Three.js architecture rather than an empty panel.
  sync();
  console.warn('R2R: arquivo fotográfico indisponível; mantendo Escritório 3D.',lastFilename);
 });
 function setMode(view,value){
  requested=view==='front'||view==='inside';
  if(!requested){sync();return;}
  const index=/^[0-4]$/.test(String(value))?Number(value):null;
  const building=index===null||view==='front';
  root.classList.toggle('archviz-is-building',building);
  root.classList.toggle('archviz-is-floor',!building);
  floorHitboxes.forEach(b=>b.hidden=!building);
  title.textContent=building?'Fachada fotográfica · selecione um pavimento':units[index]+' · fotografia de referência';
  chips.replaceChildren();
  if(!building){
   const company=index===4?'Presidência':units[index];
   for(const agent of agents.filter(a=>a.company===company)){
    const b=document.createElement('button');b.type='button';b.className='archviz-agent-chip';
    b.textContent=agent.name;b.title='Selecionar '+agent.name;
    b.addEventListener('click',()=>onAgent(agent.id));
    chips.appendChild(b);
   }
  }
  requestPhoto(building?'fachada.webp':'piso_'+(index+1)+'.webp');
  sync();
 }
 return {setMode,isVisible:()=>visible,dispose(){requested=false;root.remove();}};
}

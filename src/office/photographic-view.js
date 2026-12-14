// Photographic ArchViz mode. This is intentionally a *photographic*
 // representation, not a fake 360° panorama or a mesh derived from one photo.
 // All employee, floor and activity selectors are backed by the existing API.
export function createPhotographicOffice({mount,floorSelect,units,agents,onFloor,onAgent}){
 const root=document.createElement('div');
 root.className='archviz-photo-stage';
 root.setAttribute('aria-label','Visualização fotográfica do escritório R2R');
 root.hidden=true;
 const frame=document.createElement('div');frame.className='archviz-photo-frame';
 const img=document.createElement('img');
 img.alt='Fotografia arquitetônica de referência do prédio corporativo R2R com cinco pavimentos';
 img.loading='eager';img.decoding='async';
 frame.appendChild(img);
 const floorHitboxes=[];
 for(let i=0;i<5;i++){
  const target=document.createElement('button');target.type='button';
  target.className='archviz-floor-hotspot';
  target.style.top=([119,255,384,509,628][i]/890*100)+'%';
  target.style.height=([133,127,121,115,116][i]/890*100)+'%';
  target.style.left='24.2%';target.style.width='51.9%';
  const floor=4-i;
  target.setAttribute('aria-label','Abrir '+(floor+1)+'º pavimento: '+units[floor]);
  target.title='Abrir '+(floor+1)+'º pavimento';
  target.addEventListener('click',()=>onFloor(floor));
  frame.appendChild(target);floorHitboxes.push(target);
 }
 root.appendChild(frame);
 const info=document.createElement('div');info.className='archviz-photo-info';
 const title=document.createElement('span');title.className='archviz-photo-title';
 const chips=document.createElement('div');chips.className='archviz-agent-chips';
 info.append(title,chips);root.append(info);
 mount.appendChild(root);
 const images={all:'/archviz/fachada.webp'};
 for(let i=0;i<5;i++)images[i]='/archviz/piso_'+(i+1)+'.webp';
 let visual=false;
 img.addEventListener('error',()=>{
  // An asset build may not have finished yet; keep the usable live 3D view.
  root.classList.add('archviz-asset-error');
  title.textContent='Referência fotográfica indisponível. Use as vistas 3D.';
  img.style.display='none';
 });
 img.addEventListener('load',()=>{
  root.classList.remove('archviz-asset-error');
  img.style.display='';
 });
 function setMode(view,value){
  // Side/rear/top remain genuinely navigable WebGL and are not misrepresented
  // as photography of unseen geometry.
  const show=view==='front'||view==='inside';
  visual=show;root.hidden=!show;
  if(!show)return;
  const index=/^[0-4]$/.test(String(value))?Number(value):null;
  const building=index===null||view==='front';
  root.classList.toggle('archviz-is-building',building);
  root.classList.toggle('archviz-is-floor',!building);
  img.src=images[building?'all':index];
  floorHitboxes.forEach(x=>x.hidden=!building);
  title.textContent=building?'Fachada fotográfica · selecione um pavimento':units[index]+' · Ambiente fotográfico de referência';
  chips.replaceChildren();
  if(!building){
   const company=index===4?'Presidência':units[index];
   const active=agents.filter(a=>a.company===company);
   for(const a of active){
    const b=document.createElement('button');
    b.type='button';b.className='archviz-agent-chip';
    b.textContent=a.name;b.title='Selecionar '+a.name;
    b.addEventListener('click',()=>onAgent(a.id));
    chips.appendChild(b);
   }
  }
 }
 return {setMode,isVisible:()=>visual,dispose:()=>root.remove()};
}

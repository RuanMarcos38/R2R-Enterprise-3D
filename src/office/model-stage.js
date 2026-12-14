import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// Generated textured GLB is separate from the operational scene.
// It is displayed only for whole-building oblique views; people and screens
// captured in this mesh are architectural decoration, not live employees.
export function createArchvizMeshStage(THREE,{scene,floors,roof,facade,mount}){
 const loader=new GLTFLoader();
 let model=null,loading=false,failed=false,mode='front',floor='all';
 let finish=null;
 const status=document.createElement('div');
 status.className='archviz-mesh-status';
 status.setAttribute('role','status');
 status.hidden=true;
 mount.appendChild(status);
 function restoreLiveScene(){
   const all=floor==='all',exterior=floor==='facade',idx=Number(floor);
   floors.forEach((group,i)=>group.visible=all||exterior||i===idx);
   roof.visible=all||exterior;
   facade.visible=exterior;
 }
 function apply(){
   const showMesh=model&&(['side','rear','top'].includes(mode))&&(floor==='all'||floor==='facade');
   if(model)model.visible=Boolean(showMesh);
   if(showMesh){
     floors.forEach(group=>group.visible=false);
     roof.visible=false;
     facade.visible=false;
   }else restoreLiveScene();
 }
 function attach(gltf){
   if(!gltf?.scene)throw Error('GLB without scene');
   model=gltf.scene;
   model.traverse(node=>{
     if(!node.isMesh)return;
     node.castShadow=false;
     node.receiveShadow=true;
     const materials=Array.isArray(node.material)?node.material:[node.material];
     materials.forEach(mat=>{
       if(!mat)return;
       if(mat.map){mat.map.colorSpace=THREE.SRGBColorSpace;mat.map.anisotropy=4;}
       mat.needsUpdate=true;
     });
   });
   const box=new THREE.Box3().setFromObject(model);
   const size=box.getSize(new THREE.Vector3()),origin=box.getCenter(new THREE.Vector3());
   if(![size.x,size.y,size.z].every(Number.isFinite)||size.y<.1)
     throw Error('GLB without valid architecture geometry');
   // Uniform scaling avoids distorted people and rooms.
   // Depth limit prevents an over-expanded reconstruction of unseen sides.
   const scale=Math.min(17.0/Math.max(size.x,.01),18.2/size.y,12.5/Math.max(size.z,.01));
   model.scale.setScalar(scale);
   model.position.set(-origin.x*scale, .15-box.min.y*scale, -origin.z*scale);
   scene.add(model);
   status.textContent='Malha arquitetônica 3D texturizada · movimento de câmera livre';
   apply();
 }
 function fetchModel(){
   if(loading||model||failed)return;
   loading=true;
   status.hidden=false;
   status.textContent='Carregando modelo arquitetônico 3D…';
   loader.load('/archviz/building.glb',
     gltf=>{loading=false;try{attach(gltf)}catch(err){fail(err)}},
     undefined,
     fail
   );
 }
 function fail(error){
   loading=false;failed=true;
   status.textContent='Modelo GLB indisponível; visualização 3D operacional preservada.';
   restoreLiveScene();
   // The public image view remains fully operational and accurate to supplied reference.
   console.warn('R2R ArchViz GLB load:',error?.message||error);
 }
 function setMode(nextMode,nextFloor){
   mode=nextMode;floor=String(nextFloor);
   const wants=['side','rear','top'].includes(mode)&&(floor==='all'||floor==='facade');
   status.hidden=!wants;
   if(wants)fetchModel();
   apply();
 }
 return {setMode,status,dispose(){
   if(model){scene.remove(model);model.traverse(node=>{
     if(!node.isMesh)return;
     node.geometry?.dispose?.();
     (Array.isArray(node.material)?node.material:[node.material]).forEach(mat=>mat?.dispose?.());
   });}
   status.remove();
 }};
}

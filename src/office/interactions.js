// 3D movement that visualizes a recorded interaction; does not imply an AI
// agent has physically executed external tasks.
export function permittedInteraction(source,target){
 if(!source||!target||source.id===target.id)return false;
 return source.company===target.company||
        source.company==='Presidência'||target.company==='Presidência';
}
export function visitPath(THREE,source,target){
 // Source/target world positions (all floor heights are respected).
 const a=source.clone(),b=target.clone();
 const departure=new THREE.Vector3(6.2,a.y,3.35);
 const arrival=new THREE.Vector3(6.2,b.y,3.35);
 const approach=new THREE.Vector3(b.x+.65,b.y,b.z+.7);
 const targets=[a,departure,arrival,approach,b,approach,arrival,departure,a];
 // Hold close to the recipient for a short meeting.
 const lengths=[0];let total=0;
 for(let i=1;i<targets.length;i++){
  const distance=targets[i].distanceTo(targets[i-1]);
  total+=distance;lengths.push(total);
 }
 return {points:targets,lengths,total};
}
export function sampleVisit(THREE,path,progress){
 const u=Math.max(0,Math.min(1,progress));
 if(u>=1)return path.points[path.points.length-1].clone();
 const distance=path.total*u;
 for(let i=1;i<path.points.length;i++){
  if(distance<=path.lengths[i]){
   const span=path.lengths[i]-path.lengths[i-1];
   const t=span>0?(distance-path.lengths[i-1])/span:0;
   return path.points[i-1].clone().lerp(path.points[i],t);
  }
 }
 return path.points[path.points.length-1].clone();
}

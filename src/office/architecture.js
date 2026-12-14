// Architectural enhancement layer for the existing real-time Three.js office.
// Additive geometry only: no task/backend/agent data is simulated or modified.
export function furnishArchitecture(THREE,{scene,floors,facade,roof,units,tradingUnit}){
 const pbr=(color,metalness=.12,roughness=.48,extra={})=>new THREE.MeshPhysicalMaterial({color,metalness,roughness,...extra});
 const graphite=pbr('#1c2933',.78,.27), bronze=pbr('#b39463',.73,.24);
 const walnut=pbr('#765139',.05,.36), stone=pbr('#d7d4cb',.03,.7);
 const slate=pbr('#53636b',.38,.39), cream=pbr('#eee8da',.02,.55);
 const light=pbr('#fff3d2',0,.4,{emissive:'#fff1cc',emissiveIntensity:1.8});
 const glass=pbr('#d5f3fa',.08,.09,{transparent:true,opacity:.19,depthWrite:false,side:THREE.DoubleSide});
 const emerald=pbr('#2c665b',.17,.42), darkGlass=pbr('#0c2030',.35,.17,{transparent:true,opacity:.76,depthWrite:false});
 const mesh=(parent,w,h,d,x,y,z,mat)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m};
 const sphere=(parent,r,x,y,z,mat)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(r,16,12),mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m};
 const cylinder=(parent,r1,r2,h,x,y,z,mat)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,12),mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m};
 function downlight(group,x,z){
   cylinder(group,.11,.11,.035,x,3.12,z,graphite);
   cylinder(group,.075,.075,.015,x,3.096,z,light);
 }
 function pendant(group,x,z){
   mesh(group,.012,.48,.012,x,2.72,z,graphite);
   cylinder(group,.28,.42,.18,x,2.43,z,graphite);
   cylinder(group,.3,.3,.024,x,2.33,z,light);
 }
 function tree(group,x,z,tall=1){
   cylinder(group,.22,.19,.34*tall,x,.22*tall,z,stone);
   cylinder(group,.034,.042,.76*tall,x,.74*tall,z,walnut);
   for(let i=0;i<7;i++){
     const a=i*2.399963;const r=.16+(i%3)*.085;
     const leaf=sphere(group,.19+((i*3)%4)*.022,x+Math.cos(a)*r,1.03*tall+(i%3)*.17*tall,z+Math.sin(a)*r,emerald);
     leaf.scale.set(.8,1.5,.78);
   }
 }
 function framedArt(group,x,y,z,dim=1){
   mesh(group,.92*dim,.62*dim,.048,x,y,z,graphite);
   mesh(group,.82*dim,.52*dim,.052,x,y,z+.034,cream);
   mesh(group,.58*dim,.11*dim,.056,x-.06*dim,y-.105*dim,z+.064,emerald);
   mesh(group,.38*dim,.15*dim,.055,x+.13*dim,y+.04*dim,z+.064,bronze);
 }
 function sofa(group,x,z){
   mesh(group,2.6,.24,.91,x,.37,z,cream);
   mesh(group,2.62,.65,.17,x,.68,z+.43,cream);
   mesh(group,.21,.56,.94,x-1.29,.56,z,walnut);
   mesh(group,.21,.56,.94,x+1.29,.56,z,walnut);
   for(const dx of [-.7,.7])mesh(group,.98,.31,.17,x+dx,.61,z+.25,pbr('#d8d1c3'));
   mesh(group,2.1,.12,.64,x,.33,z-1.07,walnut);
   for(const dx of [-.85,.85])mesh(group,.06,.28,.06,x+dx,.19,z-1.07,bronze);
 }
 function meetingTable(group,x,z){
   mesh(group,3.2,.105,1.13,x,.71,z,walnut);
   for(const dx of [-1.08,1.08])mesh(group,.14,.66,.7,x+dx,.35,z,graphite);
   for(const dz of [-.88,.88])for(const dx of [-1,.0,1]){
     mesh(group,.42,.07,.41,x+dx,.36,z+dz,slate);
     mesh(group,.09,.5,.07,x+dx,.36,z+dz,graphite);
     mesh(group,.43,.48,.09,x+dx,.7,z+dz+(dz<0?-.19:.19),slate);
   }
 }
 function wallSlats(group,left,right,z){
   for(let x=left;x<right;x+=.31)mesh(group,.035,2.75,.075,x,1.47,z,bronze);
 }
 floors.forEach((floor,index)=>{
   const executive=units[index]==='Presidência Digital';
   const trading=units[index]===tradingUnit;
   // Depth, railings, warm integrated lighting and dark anodised metal provide
   // realistic silhouettes from front, rear, sides, and elevated camera angles.
   for(const x of [-8.38,8.38]){
     mesh(floor,.12,3.14,.13,x,1.55,4.77,graphite);
     mesh(floor,.12,3.14,.13,x,1.55,-4.79,graphite);
   }
   for(const z of [-4.73,4.73]){
     mesh(floor,16.9,.10,.17,0,3.18,z,graphite);
     mesh(floor,16.9,.035,.14,0,3.095,z,bronze);
     mesh(floor,16.9,.035,.075,0,.09,z,graphite);
   }
   // Back wall with fluted veneer and architectural framed panels.
   mesh(floor,12.85,2.75,.12,.35,1.46,-4.63,executive?walnut:graphite);
   wallSlats(floor,4.9,6.7,-4.53);
   for(const x of [-5.2,-1.4,2.4]){
     mesh(floor,2.45,1.73,.045,x,1.63,-4.54,executive?walnut:slate);
     mesh(floor,2.32,1.57,.055,x,1.65,-4.49,executive?stone:darkGlass);
     mesh(floor,2.4,.04,.065,x,2.48,-4.45,bronze);
   }
   for(const x of [-6.2,-3.2,.25,3.7,6.35]){
     downlight(floor,x,-3.55);downlight(floor,x,2.65);
   }
   for(const x of [-6.75,6.75])tree(floor,x,2.15,.83);
   // Front-facing tempered glass edge: keeps office cutaway open and preserves
   // existing ray-casting hit targets on the agents.
   for(const x of [-7.1,-3.55,0,3.55,7.1]){
     mesh(floor,.055,.72,.07,x,.37,4.62,bronze);
   }
   mesh(floor,14.35,.028,.06,0,.76,4.64,bronze);
   for(let x=-5.35;x<=5.4;x+=3.55){
     const pane=new THREE.Mesh(new THREE.PlaneGeometry(3.48,.62),glass);
     pane.position.set(x,.43,4.63);floor.add(pane);
   }
   if(executive){
     // Penthouse CEO reception, private lounge and boardroom.
     mesh(floor,4.35,.14,1.35,.5,.73,-1.48,walnut);
     mesh(floor,4.2,.07,.12,.5,.88,-.85,bronze);
     mesh(floor,3.4,.55,.16,.5,.46,-2.12,graphite);
     mesh(floor,4.1,.065,1.9,.5,.085,-1.48,stone);
     sofa(floor,-4.5,.9);
     meetingTable(floor,4.5,1.0);
     for(const x of [-4.5,.55,4.5])pendant(floor,x,.1);
     framedArt(floor,-3.6,1.62,-4.43,1.5);
   }else if(trading){
     // Continuous wall of market-display glass, with no made-up numbers.
     mesh(floor,11.85,1.08,.08,-.3,1.74,-4.42,darkGlass);
     for(let i=0;i<5;i++){
       const x=-4.8+i*2.25;
       mesh(floor,2.1,.82,.011,x,1.73,-4.37,graphite);
       for(let j=0;j<12;j++){
         mesh(floor,.11,.008,.015,x-.82+j*.15,1.45+Math.sin(j*.86+i)*.12,-4.36,j%3===0?bronze:emerald);
       }
     }
     mesh(floor,11.8,.05,.10,-.3,2.37,-4.34,light);
   }else if(index===2){
     // A restrained consultation area for the bronzeamento team.
     mesh(floor,2.9,.12,1.3,4.5,.7,1.3,stone);
     mesh(floor,2.3,.9,.1,4.5,.55,1.95,walnut);
     for(const x of [3.65,4.5,5.35]){
       cylinder(floor,.09,.12,.38,x,1.12,-3.45,cream);
       sphere(floor,.12,x,1.35,-3.45,bronze);
     }
     framedArt(floor,3.35,1.71,-4.44,1.25);
   }else{
     framedArt(floor,4.65,1.65,-4.4,1.32);
     mesh(floor,2.0,.72,.12,4.65,1.06,-4.37,walnut);
   }
 });
 // Wrap roof in a premium parapet, glazed skylight and service cores.
 for(const z of [-4.92,4.92])mesh(roof,17.25,.36,.14,0,.28,z,graphite);
 for(const x of [-8.55,8.55])mesh(roof,.14,.36,10.1,x,.28,0,graphite);
 mesh(roof,3.7,.11,2.7,-4.65,.88,1.4,bronze);
 mesh(roof,3.5,.052,2.54,-4.65,.95,1.4,darkGlass);
 for(const x of [-6.35,-2.95])for(const z of [.2,2.6])mesh(roof,.12,.16,.12,x,.81,z,graphite);
 // Additional facade accents stay with the facade visibility toggle.
 for(const x of [-8.45,8.45]){
   mesh(facade,.14,5*3.65,.15,x,8.1,5.06,graphite);
   mesh(facade,.07,5*3.65,.07,x,8.1,5.16,bronze);
 }
 for(let i=0;i<5;i++){
   mesh(facade,17.1,.075,.13,0,i*3.65+3.52,5.03,graphite);
   mesh(facade,17.1,.028,.14,0,i*3.65+3.57,5.14,bronze);
 }
 return {version:'architectural-2026-12',hasRealHumans:false};
}

// Stable visual individuality only: actual agent identities and activity status
// remain sourced from the existing application state and API.
export function detailAvatar(THREE,group,agent){
 const id=Number(agent.id)||1;
 const cloth=['#263d55','#4c565f','#5a4147','#314e4b','#856b55','#30485c'][id%6];
 const face=['#deb596','#9b694d','#f0c4ac','#77543c'][id%4];
 const hair=['#262327','#493124','#704e36','#191f28'][id%4];
 const mat=(c,m=0,r=.7)=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r});
 const add=(geometry,material,pos,scale)=>{const m=new THREE.Mesh(geometry,material);m.position.set(...pos);m.scale.set(...scale);m.castShadow=true;group.add(m);return m};
 const shell=new THREE.CylinderGeometry(.162,.195,.50,14,2);
 add(shell,mat(cloth),[0,.99,.012],[1,1,1]);
 const collar=mat('#eee7dc');
 for(const side of [-1,1]){
   const lapel=add(new THREE.BoxGeometry(.076,.18,.015),collar,[side*.07,1.121,-.139],[1,1,1]);
   lapel.rotation.z=side*.37;
 }
 add(new THREE.SphereGeometry(.036,12,8),mat(face),[0,1.295,-.124],[.73,.84,.52]);
 const iris=mat('#2c302e');
 for(const side of [-1,1]){
   add(new THREE.SphereGeometry(.017,12,8),mat('#e7dbcb'),[side*.052,1.368,-.116],[1,1,.5]);
   add(new THREE.SphereGeometry(.009,12,8),iris,[side*.052,1.368,-.125],[1,1,.6]);
 }
 const femme=[2,4,6,8,10,12,14,16,18,20,22,26,28,30,32,34].includes(id);
 if(femme){
   const back=add(new THREE.SphereGeometry(.14,16,12),mat(hair),[0,1.34,.10],[1,1.5,.53]);
   back.rotation.x=-.11;
 }else{
   add(new THREE.SphereGeometry(.13,16,12),mat(hair),[0,1.453,.003],[1.06,.38,1.04]);
 }
 // Thin metallic belt and garment finishing, visible at closer inspection.
 add(new THREE.BoxGeometry(.29,.017,.014),mat('#b8a383',.56,.33),[0,.74,-.122],[1,1,1]);
 return group;
}
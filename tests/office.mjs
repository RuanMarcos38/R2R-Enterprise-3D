import assert from 'node:assert/strict';
import * as THREE from 'three';
import {furnishArchitecture,detailAvatar} from '../src/office/architecture.js';
const scene=new THREE.Scene();
const floors=Array.from({length:5},()=>new THREE.Group());
const roof=new THREE.Group(),facade=new THREE.Group();
const units=['R2R Marketing Digital','R&R Estratégia & Performance','R&R Bronzeamento','Mesa de Trading B3 & Forex','Presidência Digital'];
const result=furnishArchitecture(THREE,{scene,floors,facade,roof,units,tradingUnit:units[3]});
assert.equal(result.version,'architectural-2026-12');
assert.equal(result.hasRealHumans,false);
assert.ok(floors.every(f=>f.children.length>50),'cada andar recebe geometria arquitetônica');
assert.ok(roof.children.length>5,'cobertura detalhada');
assert.ok(facade.children.length>10,'fachada tridimensional');
for(let id=1;id<=34;id++){
 const group=new THREE.Group();detailAvatar(THREE,group,{id});
 assert.ok(group.children.length>=7,'detalhes individuais dos 34 agentes');
}
console.log('Escritório 3D: arquitetura cinco andares, fachada, cobertura e 34 personagens OK');

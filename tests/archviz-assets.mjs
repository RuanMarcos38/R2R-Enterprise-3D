import assert from 'node:assert/strict';
import fs from 'node:fs';
import {photographicImageCandidates} from '../src/office/photographic-view.js';
for(const name of ['fachada.webp',...Array.from({length:5},(_,i)=>'piso_'+(i+1)+'.webp')]){
 const paths=photographicImageCandidates(name);
 assert.equal(paths[0],'/archviz/'+name);
 assert.match(paths[1],/^https:\/\/raw\.githubusercontent\.com\/RuanMarcos38\/R2R-Enterprise-3D\/main\/public\/archviz\//);
 assert(fs.statSync('public/archviz/'+name).size>8000,'asset ausente: '+name);
 assert(fs.statSync('dist/archviz/'+name).size>8000,'asset ausente na compilação: '+name);
}
assert.throws(()=>photographicImageCandidates('../secret.env'));
console.log('ArchViz: seis fotos publicadas no build e rotas de contingência válidas');

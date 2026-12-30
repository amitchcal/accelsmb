import {readFileSync,writeFileSync,copyFileSync} from "node:fs";
const O=JSON.parse(readFileSync("take/marks-old.json")),N=JSON.parse(readFileSync("../client2b/take/marks.json"));
const T=Object.fromEntries(JSON.parse(readFileSync("texts.json"))),mod=Object.fromEntries([...readFileSync("show.mjs","utf8").matchAll(/await slide\("(\w+)","([^"]+)"/g)].map(m=>[m[1],m[2]]));
let F=O.frames,M=O.marks; const drop=new Set(["05","150","151","152","153"]);
const after=M.find(m=>m.id==="154"),before=M[M.findIndex(m=>drop.has(m.id))-1],f0=F.find(f=>f[1]>=after.from-0.05);
F=[...F.filter(f=>f[1]<=before.to),[f0[0],after.from],...F.filter(f=>f[1]>after.from)];
for(const id of ["01","163"]){const o=M.find(m=>m.id===id),n=N.marks.find(m=>m.id===id);
 // the new slide takes the old one's place in time; there is room, because the other scenes only move later
 const d=n.to-o.to+o.from-n.from; const nf=N.frames.filter(f=>f[1]>=n.from-0.3&&f[1]<n.to).map(([f,t])=>{const g="f/s"+id+f.slice(2);copyFileSync("../client2b/take/"+f,"take/"+g);return[g,Math.max(t,n.from)-n.from+o.from]});
 F=[...F.filter(f=>f[1]<o.from),...nf,...F.filter(f=>f[1]>=o.to).map(([f,t])=>[f,t+d])];
 M=M.map(m=>m===o?{...n,from:o.from,to:o.to+d}:m.from>=o.to-0.001?{...m,from:m.from+d,to:m.to+d}:m);}
M=M.filter(m=>!drop.has(m.id)).map(m=>({...m,text:T[m.id],mod:mod[m.id]??m.mod.replace(/^17 · /,"16 · ")}));
writeFileSync("take/marks.json",JSON.stringify({marks:M,frames:F}));console.log(M.length,M.every(m=>m.text),Object.keys(T).length,F.length,[...new Set(M.map(m=>m.mod))].join(" | "));

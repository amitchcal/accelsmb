import {S,sharp,chromium} from "./lib.mjs"; import {readFileSync,writeFileSync,mkdirSync,rmSync} from "node:fs"; import {spawn} from "node:child_process";
const T=S+"take/",B=S+"build/"; rmSync(B,{recursive:true,force:true}); mkdirSync(B);
const {marks,frames}=JSON.parse(readFileSync(T+"marks.json")), dur=JSON.parse(readFileSync(S+"dur.json","utf8")), only=process.argv.slice(2);
const ff=(a)=>new Promise((ok,no)=>{const p=spawn("ffmpeg",["-v","error","-y",...a],{stdio:["ignore","inherit","inherit"]});p.on("exit",c=>c?no(new Error("ffmpeg "+a.at(-1))):ok())});
const cut=(t)=>{const out=[];for(const s of t.split(/(?<=[.?!])\s+/).map(x=>x.trim()).filter(Boolean)){if([...s].length<=100){out.push(s);continue;}let c="";for(const w of s.split(/(?<=,)\s+/)){if(c&&[...(c+" "+w)].length>95){out.push(c);c=w;}else c=c?c+" "+w:w;}out.push(c);}const m=[];for(const s of out){if(m.length&&[...(m.at(-1)+s)].length<62)m[m.length-1]+=" "+s;else m.push(s);}return m;};
const b=await chromium.launch({executablePath:"/usr/bin/google-chrome"}),p=await(await b.newContext({viewport:{width:1920,height:150}})).newPage();
await p.setContent(`<style>body{margin:0;width:1920px;height:150px;background:#0b2f2a;border-top:4px solid #ffc64a;box-sizing:border-box;display:flex;align-items:center;gap:44px;padding:0 48px;font-family:"Segoe UI";color:#fff}#m{flex:0 0 270px;font-size:27px;font-weight:700;color:#ffc64a;line-height:1.25}#t{font-size:35px;line-height:1.35}</style><div id=m></div><div id=t></div>`);
const FPS=30; let sums=[]; const jobs=[];
for(const [i,m] of marks.entries()){ const a=dur[m.text]; if(!a)throw new Error("no voice "+m.id);
 const card=/^(0|16)\d/.test(m.id), D=Math.max(a+0.6,card?m.acted+0.35:m.acted*0.62+0.35), N=Math.round(D*FPS), secs=N/FPS;
 const slow=card?1:Math.min(1.8,Math.max(0.62,(secs-1)/Math.max(m.acted,0.5))); // actions spread over the words
 let first=frames.findLastIndex(f=>f[1]<=m.from+0.02); if(first<0||(i&&frames[first][1]<marks[i-1].to-0.3&&frames[first+1]?.[1]-m.from<0.4))first++;
 // the first picture after a change of screen belongs to the new screen, even if it came slightly before the mark
 const fr=[];for(let k=Math.max(first,0);k<frames.length&&frames[k][1]<m.to&&(frames[k][1]-m.from)*slow<secs;k++)fr.push([frames[k][0],Math.max(0,frames[k][1]-m.from)*slow]);
 let list="ffconcat version 1.0\n";fr.forEach(([f,t],k)=>{const e=k+1<fr.length?fr[k+1][1]:secs+0.5;const from=k?t:0;list+=`file '${T}${f}'\nduration ${Math.max(e-from,0.001).toFixed(4)}\n`;});list+=`file '${T}${fr.at(-1)[0]}'\n`;
 writeFileSync(`${B}${m.id}.txt`,list);
 const parts=cut(m.text), all=parts.reduce((x,s)=>x+[...s].length,0); let c="ffconcat version 1.0\n",last;
 for(const [k,s] of parts.entries()){await p.evaluate(([x,y])=>{document.getElementById("m").textContent=x;document.getElementById("t").textContent=y},[m.mod,s]);last=`${B}${m.id}-${k}.png`;await p.screenshot({path:last});c+=`file '${last}'\nduration ${([...s].length/all*a+(k?0:0.15)+(k===parts.length-1?5:0)).toFixed(4)}\n`;} c+=`file '${last}'\n`; writeFileSync(`${B}${m.id}-c.txt`,c);
 sums.push([m.id,m.mod,secs]);
 if(only.length&&!only.includes(m.id))continue;
 jobs.push(async()=>{await ff(["-safe","0","-f","concat","-i",`${B}${m.id}.txt`,"-safe","0","-f","concat","-i",`${B}${m.id}-c.txt`,"-filter_complex",`[0:v]fps=${FPS},scale=1920:930:flags=lanczos,setsar=1,format=yuv420p[a];[1:v]fps=${FPS},scale=1920:150,setsar=1,format=yuv420p[b];[a][b]vstack,tpad=stop_mode=clone:stop_duration=3[v]`,"-map","[v]","-frames:v",String(N),"-r",String(FPS),"-c:v","libx264","-preset","veryfast","-crf","21","-threads","4","-video_track_timescale","15360",`${B}${m.id}.mp4`]);
  await ff(["-i",`${S}voice/${m.id}.mp3`,"-af",`adelay=150:all=1,aresample=48000,apad,atrim=0:${secs}`,"-ac","2",`${B}${m.id}.wav`]);}); }
await b.close();
const q=[...jobs]; await Promise.all([0,1,2].map(async()=>{while(q.length)await q.shift()();}));
const used=marks.filter(m=>!only.length||only.includes(m.id)); for(const x of ["mp4","wav"])writeFileSync(`${B}all-${x}.txt`,used.map(m=>`file '${B}${m.id}.${x}'`).join("\n"));
let t=0,meta=";FFMETADATA1\ntitle=AccelSMB by Vividha Enterprise\n",prev,start=0;const ch=[];for(const [i,mod,s] of sums){if(mod!==prev){if(prev)ch.push([prev,start,t]);prev=mod;start=t;}t+=s;}ch.push([prev,start,t]);
for(const [n,a,e] of ch)meta+=`[CHAPTER]\nTIMEBASE=1/1000\nSTART=${a*1000|0}\nEND=${e*1000|0}\ntitle=${n}\n`;writeFileSync(B+"meta.txt",meta);writeFileSync(B+"chapters.json",JSON.stringify(ch));
await ff(["-safe","0","-f","concat","-i",B+"all-mp4.txt","-safe","0","-f","concat","-i",B+"all-wav.txt","-i",B+"meta.txt","-map","0:v","-map","1:a","-map_metadata","2","-c:v","copy","-af","loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000","-c:a","aac","-b:a","160k","-movflags","+faststart",S+"video.mp4"]);
console.log((t/60).toFixed(1),"min");

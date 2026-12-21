"use strict";
const $=id=>document.getElementById(id),v=$('media'),canvas=$('stage'),ctx=canvas.getContext('2d');
const raw=document.createElement('canvas'),r=raw.getContext('2d',{willReadFrequently:true});
let w,h,duration=5,sample=true,fx='color',scene='',marks=[],drag=null,link='',writing=false,ready=false,rec,download;
const scenes={},message=t=>$('status').textContent=t;
function select(group,key,value){
 for(const b of $(group).children)b.setAttribute('aria-pressed',b.dataset[key]===value);
}
for(const b of $('effects').children)b.onclick=()=>{fx=b.dataset.fx;select('effects','fx',fx);toggle('mask',false);toggle('compare',false);draw()};
for(const b of $('scenes').children){
 const name=b.dataset.bg;
 if(name){const im=scenes[name]=new Image();im.onload=()=>draw();im.src=name+'.webp';b.style.backgroundImage='url('+im.src+')'}
 b.onclick=()=>{scene=name;select('scenes','bg',scene);toggle('compare',false);toggle('mask',false);draw()}
}
function toggle(id,on){$(id).setAttribute('aria-pressed',on);$(id).textContent=id==='mask'?(on?'Hide mask':'Show mask'):(on?'See edits':'See original')}
const isOn=id=>$(id).getAttribute('aria-pressed')==='true';
for(const id of ['mask','compare'])$(id).onclick=()=>{toggle(id,!isOn(id));toggle(id==='mask'?'compare':'mask',false);draw()};
function load(file){
 v.pause();ready=false;message('Loading clip…');
 if(link)URL.revokeObjectURL(link);
 sample=!file;marks=[];$('undo').hidden=true;
 $('clip').textContent=sample?'Studio take 01':file.name;
 $('tip').textContent=sample?'SAM 2 tracked the spray can across 75 frames. Drag a box on the video to replace the selection.':'Pause and drag a box over an object. Scrub forward and draw another box to follow its motion.';
 v.src=sample?'studio.mp4':(link=URL.createObjectURL(file));v.load()
}
v.onerror=()=>message('Unable to decode this clip. Try an H.264 MP4.');
v.onloadeddata=()=>{
 const scale=Math.min(1,720/Math.max(v.videoWidth,v.videoHeight));
 w=canvas.width=sample?432:Math.max(2,2*Math.round(v.videoWidth*scale/2));h=canvas.height=sample?480:Math.max(2,2*Math.round(v.videoHeight*scale/2));
 raw.width=w*(sample?2:1);raw.height=h;canvas.style.aspectRatio=w+'/'+h;canvas.style.objectFit='contain';
 duration=Math.min(5,v.duration||5);$('time').max=duration;ready=true;message('');draw();
 if(sample&&!matchMedia('(prefers-reduced-motion: reduce)').matches)v.play().catch(()=>{})
};
$('sample').onclick=()=>load();$('upload').onclick=()=>$('file').click();
$('file').onchange=e=>{if(e.target.files[0])load(e.target.files[0]);e.target.value=''};
const viewport=canvas.parentElement;
viewport.ondragover=e=>e.preventDefault();
viewport.ondrop=e=>{e.preventDefault();if(!writing&&e.dataTransfer.files[0])load(e.dataTransfer.files[0])};
function xy(e){
 const b=canvas.getBoundingClientRect(),s=Math.min(b.width/w,b.height/h);
 return [Math.max(0,Math.min(w,(e.clientX-b.left-b.width/2)/s+w/2)),Math.max(0,Math.min(h,(e.clientY-b.top-b.height/2)/s+h/2))]
}
canvas.onpointerdown=e=>{if(!ready||writing)return;v.pause();canvas.setPointerCapture(e.pointerId);let p=xy(e);drag=[...p,...p];toggle('compare',false);toggle('mask',true)};
canvas.onpointermove=e=>{if(drag){drag.splice(2,2,...xy(e));draw()}};
canvas.onpointercancel=()=>{drag=null;draw()};
canvas.onpointerup=e=>{
 if(!drag)return;
 const [x,y]=drag,[u,z]=xy(e);drag=null;
 if(Math.abs(u-x)>4&&Math.abs(z-y)>4){
 marks.push({t:v.currentTime,b:[Math.min(x,u),Math.min(y,z),Math.max(x,u),Math.max(y,z)]});$('undo').hidden=false
 }
 draw()
};
$('undo').onclick=()=>{marks.pop();$('undo').hidden=!marks.length;draw()};
function box(t){
 const keys=[...new Map(marks.map(m=>[m.t,m])).values()].sort((a,b)=>a.t-b.t);
 if(!keys.length)return null;
 const right=keys.findIndex(m=>m.t>=t);
 if(right<0)return keys[keys.length-1].b;
 if(!right)return keys[0].b;
 const a=keys[right-1],b=keys[right];return a.b.map((n,i)=>n+(b.b[i]-n)*(t-a.t)/(b.t-a.t))
}
function draw(){
 if(!ready||v.readyState<2)return;
 const t=v.currentTime,rect=box(t),strength=$('mix').value/100,hex=$('tint').value;
 const col=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 $('pct').textContent=$('mix').value+'%';$('time').value=t;$('clock').textContent=t.toFixed(2)+' / '+duration.toFixed(2);
 const stride=raw.width,phase=t/duration;
 r.drawImage(v,0,0,stride,h);
 const frame=r.getImageData(0,0,stride,h),a=frame.data;
 const original=isOn('compare'),mask=isOn('mask'),bg=scenes[scene];
 let plate=null;
 if(!original&&bg?.naturalWidth&&(rect||sample)){
 const k=Math.max(w/bg.width,h/bg.height);r.drawImage(bg,(w-bg.width*k)/2,(h-bg.height*k)/2,k*bg.width,k*bg.height);
 plate=r.getImageData(0,0,w,h).data
 }
 let left=w,right=0,top=h,bottom=0;
 if(!original)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const i=4*(y*stride+x),inside=rect?x>=rect[0]&&y>=rect[1]&&x<=rect[2]&&y<=rect[3]:sample&&a[i+4*w]>120;
 if(!inside){
 if(plate&&!mask){const j=4*(y*w+x);a[i]=plate[j];a[i+1]=plate[j+1];a[i+2]=plate[j+2]}
 continue
 }
 left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 const light=(a[i]*.3+a[i+1]*.59+a[i+2]*.11)/255;
 const wave=Math.sin(y*.16+8*t+Math.sin(x*.05)*2);
 const grain=((x*73856093^y*19349663^Math.floor(15*t)*83492791)>>>0)%1000/1000;
 for(let j=0;j<3;j++){
 let val=a[i+j];
 if(mask)val=[255,225,85][j];
 else if(fx==='color')val=col[j]*(.35+light)+light**3*85;
 else if(fx==='glow')val+=col[j]*(.6+.4*Math.sin(t*5));
 else if(fx==='water')val=[18,150,238][j]*(.45+light+.3*wave)+90*wave**8;
 else if(fx==='sand')val=[245,185,90][j]*(.15+light*.65+grain*.65);
 else if(fx==='bolt')val+=Math.max(0,wave)*[80,145,210][j];
 a[i+j]+=(val-a[i+j])*(mask ? .68 : strength)
 }
 }
 r.putImageData(frame,0,0);ctx.drawImage(raw,0,0,w,h,0,0,w,h);
 if(original)return;
 ctx.save();
 if(drag){ctx.strokeStyle='#ffe255';ctx.lineWidth=2;ctx.strokeRect(drag[0],drag[1],drag[2]-drag[0],drag[3]-drag[1])}
 if(!mask&&right>left){
 ctx.globalAlpha=strength;
 if(fx==='bolt'){
 ctx.strokeStyle='#e5ffff';ctx.shadowBlur=12;ctx.shadowColor='#54bcff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo((left+right)/2,top);
 for(let i=1;i<=24;i++)ctx.lineTo((left+right)/2+Math.sin(i*17+Math.floor(t*15))*18,top+(bottom-top)*i/24);
 ctx.stroke()
 }
 if(fx==='sand'){
 ctx.fillStyle='#efc56c';
 for(let i=0;i<350;i++){
 const p=(i*.387+t*.85)%1;
 ctx.fillRect(right-(right-left)*.25+Math.sin(i*43)*12+p*80,bottom-(bottom-top)*((i*.097)%1)+p*p*95,2,2)
 }}
 }
 ctx.restore();
 if(!mask){
 const fade=Math.max(0,1-Math.abs(phase-.5)*5);
 ctx.save();ctx.globalAlpha=fade;
 switch($('transition').value){
 case 'dip':ctx.fillStyle='black';ctx.fillRect(0,0,w,h);break;
 case 'dissolve':ctx.drawImage(v,0,0,sample?w:v.videoWidth,v.videoHeight,0,0,w,h);break;
 case 'portal':if(fade>0){ctx.translate(w/2,h/2);ctx.rotate(t*7);ctx.scale(fade,fade);for(let i=32;i>0;i--){ctx.fillStyle='hsl('+(110+i)+' 90% '+(10+55*Math.abs(Math.sin(i*.32+t*3)))+'%)';ctx.rotate(.28);ctx.beginPath();ctx.ellipse(0,0,i*w/38,i*h/44,0,0,Math.PI*2);ctx.fill()}}break;
 }
 ctx.restore()
 }
}
function loop(){draw();if(v.currentTime>=duration-.001){v.pause();if(!writing)v.currentTime=0;return}if(!v.paused)requestAnimationFrame(loop)}
v.onplay=()=>{$('play').textContent='Pause';loop()};
v.onpause=()=>{$('play').textContent='Play';if(writing&&rec?.state==='recording')rec.stop()};
v.onseeked=draw;
$('play').onclick=()=>{if(v.paused){if(v.currentTime>=duration-.01)v.currentTime=0;v.play().catch(()=>message('Unable to play clip.'))}else v.pause()};
$('time').oninput=e=>{v.pause();v.currentTime=+e.target.value};
for(const id of ['tint','mix','transition'])$(id).oninput=draw;
$('reset').onclick=()=>{marks=[];$('undo').hidden=true;$('tint').value='#ff395d';$('mix').value=86;$('transition').value='';$('effects').children[1].click();$('scenes').children[0].click();v.currentTime=0;message('')};
function lock(state){writing=state;document.querySelectorAll('main button,main input,select').forEach(b=>b.disabled=state)}
$('save').onclick=async()=>{
 if(!ready)return;
 if(!window.MediaRecorder||!canvas.captureStream)return message('Use a browser with video recording support to export.');
 v.pause();lock(true);message('Recording the preview. Keep this tab visible.');
 try{
 if(v.currentTime!==0)await new Promise(resolve=>{v.addEventListener('seeked',resolve,{once:true});v.currentTime=0});
 draw();
 const chunks=[],stream=canvas.captureStream(30),type=['video/webm;codecs=vp8','video/mp4','video/webm'].find(s=>MediaRecorder.isTypeSupported(s));
 rec=new MediaRecorder(stream,type?{mimeType:type}:{});
 rec.ondataavailable=e=>chunks.push(e.data);
 rec.onstop=()=>{
 stream.getTracks().forEach(t=>t.stop());lock(false);
 if(download)URL.revokeObjectURL(download);
 const a=document.createElement('a');download=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType}));a.href=download;a.download='spray-studio.'+(rec.mimeType.includes('mp4')?'mp4':'webm');a.textContent='Save again';message('Export ready. ');$('status').append(a);a.click()
 };
 await v.play();rec.start()
 }catch(e){lock(false);message('Export unavailable. Try Chrome or a different clip.')}
};
load();

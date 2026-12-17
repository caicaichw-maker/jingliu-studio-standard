import { neuralDestinations, neuralMeshTopology } from './neuralGeometry'
import { measureNeuralScene, type NeuralSceneVariant, type NeuralSceneMetrics } from './neuralSceneLayout'
import { createCoreLight } from './neuralCoreLight'

type Point = { x:number; y:number; z:number }
type CoreVertex = Point & { light:number; phase:number }
type JellyPosition = { x:number; y:number; size:number }
type JellyNode = { x:number; y:number; phase:number; scale:number; opacity:number; color:readonly [number,number,number] }
/** Same procedural mesh and jellyfish renderer as the original approved demo. */
export function createNeuralPainter(ctx:CanvasRenderingContext2D, variant:NeuralSceneVariant='home', active=-1) {
let W=0,H=0,time=0,layout=measureNeuralScene(0,0,variant)
let spinX=.15,spinY=0,glow=.85
const selected=active,TAU=Math.PI*2
let seed=7024
const rand=():number=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
const clamp=(x:number,a:number,b:number):number=>Math.max(a,Math.min(b,x))
const nodes:JellyNode[]=neuralDestinations.map((destination,index)=>({
 x:0,y:0,phase:[.4,2.2,4.3,1.3][index],scale:[1,.96,.95,.94][index],opacity:1,color:destination.color,
}))
const dust=Array.from({length:90},()=>({x:rand(),y:rand(),z:rand(),phase:rand()*TAU}))
const vertices: CoreVertex[]=[],edges: [number,number][]=[],faces: [number,number,number][]=[],rings=neuralMeshTopology.rings,cols=neuralMeshTopology.columns;
for(let r=0;r<=rings;r++)for(let c=0;c<cols;c++){
 let th=Math.PI*(r+.15)/(rings+.3),ph=TAU*(c+(r%2)*.5)/cols;
 th+=(rand()-.5)*.045;ph+=(rand()-.5)*.065;
 const distortion=1+.07*Math.sin(ph*5+th*7)+.035*Math.cos(ph*9-th*4);
 vertices.push({x:Math.sin(th)*Math.cos(ph)*distortion,y:Math.cos(th)*distortion,z:Math.sin(th)*Math.sin(ph)*distortion,light:rand(),phase:rand()*TAU});
}
for(let r=0;r<=rings;r++)for(let c=0;c<cols;c++){
 const a=r*cols+c,b=r*cols+(c+1)%cols;edges.push([a,b]);
 if(r<rings){const d=(r+1)*cols+c,e=(r+1)*cols+(c+1)%cols;edges.push([a,d],[a,e]);faces.push([a,b,e],[a,e,d]);}
}
function sprite(color: string): HTMLCanvasElement{const s=document.createElement('canvas');s.width=s.height=64;const c=s.getContext('2d')!,g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,246,1)');g.addColorStop(.07,'rgba(255,255,238,.95)');g.addColorStop(.18,'rgba('+color+',.5)');g.addColorStop(.45,'rgba('+color+',.12)');g.addColorStop(1,'rgba('+color+',0)');c.fillStyle=g;c.fillRect(0,0,64,64);return s;}
const silver=sprite('216,228,239'),signalSprite=sprite('187,166,222'),colored=nodes.map(n=>sprite(n.color.join(',')));
function star(x:number,y:number,size:number,alpha=1,s:HTMLCanvasElement=signalSprite):void{if(alpha<.005||size<=0)return;const oldAlpha=ctx.globalAlpha;ctx.globalAlpha=oldAlpha*clamp(alpha,0,1);ctx.drawImage(s,x-size,y-size,size*2,size*2);ctx.globalAlpha=oldAlpha;}
const home = variant === 'home'
let highlighted = -1, highlightStarted = 0
const coreLight = createCoreLight(ctx, star,
 { color: '169,211,224', sprite: sprite('145,212,225') },
 { color: '194,161,246', sprite: sprite('181,145,245') },
 { color: '255,188,105', sprite: sprite('255,168,68') })
// The wave arrives at the bell shortly before its contraction.
const signalPhase = (n:JellyNode) => (time * .29 + n.phase / TAU) % 1
function path(points: Point[],color:string,width=1):void{ctx.beginPath();for(let i=0;i<points.length;i++){const p=points[i];if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);}ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function rotate(p: Point,ax:number,ay:number,az=0):Point{let x=p.x*Math.cos(ay)+p.z*Math.sin(ay),z=-p.x*Math.sin(ay)+p.z*Math.cos(ay),y=p.y*Math.cos(ax)-z*Math.sin(ax);z=p.y*Math.sin(ax)+z*Math.cos(ax);return{x:x*Math.cos(az)-y*Math.sin(az),y:x*Math.sin(az)+y*Math.cos(az),z};}
function project(p:Point,cx:number,cy:number,s:number):Point{const k=3.7/(3.7-p.z);return{x:cx+p.x*s*k,y:cy+p.y*s*k,z:p.z};}
function drawBackground():void{ctx.globalCompositeOperation='source-over';ctx.fillStyle='#0c0d0f';ctx.fillRect(0,0,W,H);const{cx,cy,r}=layout;
 let g=ctx.createRadialGradient(cx,cy,r*.2,cx,cy,r*2.1);g.addColorStop(0,'#25222b');g.addColorStop(.4,'#1b1920');g.addColorStop(1,'#0c0d0f');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 for(const d of dust){const x=W*.5+(d.x-.5)*W*.85+Math.sin(time*.07+d.phase)*8,y=H*.48+(d.y-.5)*H*.68+Math.cos(time*.09+d.phase)*7;ctx.fillStyle='rgba(205,215,207,'+(.04+d.z*.15)+')';ctx.beginPath();ctx.arc(x,y,.4+d.z*1.2,0,TAU);ctx.fill();}
}
function drawSphere():void{const{cx,cy,r}=layout,ay=time*.105+spinY,ax=spinX+Math.sin(time*.12)*.05;
 if(home){coreLight.prepare(time,ay,ax);coreLight.drawOrbit(layout,time,glow,false);}
 const ps=vertices.map(v=>{const s=1+.014*Math.sin(time*.85+v.phase);return project(rotate({x:v.x*s,y:v.y*s,z:v.z*s},ax,ay),cx,cy,r);});
 // Rear hemisphere, then shaded body, then front triangles and points.
 ctx.lineWidth=.55;ctx.strokeStyle='rgba(188,198,191,.09)';ctx.beginPath();for(const[a,b]of edges){if(ps[a].z+ps[b].z>0)continue;ctx.moveTo(ps[a].x,ps[a].y);ctx.lineTo(ps[b].x,ps[b].y);}ctx.stroke();
 let body=ctx.createRadialGradient(cx-r*.24,cy-r*.2,r*.08,cx,cy,r*1.03);body.addColorStop(0,home?'rgba(29,25,38,.88)':'rgba(7,10,9,.82)');body.addColorStop(.6,home?'rgba(47,42,60,.62)':'rgba(10,13,11,.80)');body.addColorStop(.88,home?'rgba(108,110,132,.26)':'rgba(19,22,19,.46)');body.addColorStop(1,'rgba(22,26,21,0)');ctx.fillStyle=body;ctx.beginPath();ctx.arc(cx,cy,r*1.08,0,TAU);ctx.fill();
 coreLight.drawNucleus(layout,time,ay,ax,home?glow:glow*.62)
 for(const f of faces){const a=ps[f[0]],b=ps[f[1]],c=ps[f[2]],z=(a.z+b.z+c.z)/3;if(z<0)continue;const shade=(Math.sin(f[0]*1.7)*.5+.5)*.08+.012;ctx.fillStyle=home?'rgba(195,190,218,'+shade*(1-z*.65)+')':'rgba(187,190,170,'+shade+')';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();ctx.fill();}
 // Batch strokes by depth to keep work bounded on phone GPUs/CPUs.
 for(let layer=0;layer<4;layer++){ctx.beginPath();for(const[a,b]of edges){const z=(ps[a].z+ps[b].z)*.5;if(z<0||Math.min(3,Math.floor(z*3.7))!==layer)continue;ctx.moveTo(ps[a].x,ps[a].y);ctx.lineTo(ps[b].x,ps[b].y);}ctx.strokeStyle='rgba(204,210,195,'+(.12+layer*.06)+')';ctx.lineWidth=.5+layer*.09;ctx.stroke();}
 // Warm signal wave travels over the lattice; cool highlights skim the opposite side.
 ctx.globalCompositeOperation='lighter';
 for(let i=0;i<ps.length;i++){const p=ps[i],v=vertices[i];if(p.z<-.3)continue;const energy=Math.pow(Math.max(0,Math.sin(v.x*3.2+v.y*2.4+v.z*2-time*.75)),12),cold=Math.pow(Math.max(0,Math.cos(v.x*4-v.z*3+time*.4)),22);
  const depth=clamp((p.z+.4)/1.4,.06,1);ctx.fillStyle='rgba(217,224,212,'+(.16*depth)+')';ctx.beginPath();ctx.arc(p.x,p.y,.55+depth*.4,0,TAU);ctx.fill();
  if(energy>.12&&v.light>.32)star(p.x,p.y,(5+energy*16)*r/160,energy*depth*glow*.95,signalSprite);
  if(energy>.72&&v.light>.82)star(p.x,p.y,26*r/160,energy*depth*glow*.6,signalSprite);
  if(cold>.45&&v.light>.78)star(p.x,p.y,(4+cold*12)*r/160,cold*depth*glow*.85,silver);
 }
 // Inner seed cluster gives the transparent shell a dark, living center.
 if(home)coreLight.drawOrbit(layout,time,glow,true)
 else for(let i=0;i<66;i++){const a=i*2.39996+time*.17,rr=r*(.13+.22*((i*19%83)/83)),x=cx+Math.cos(a)*rr,y=cy+Math.sin(a)*rr*.9;star(x,y,2.5+(i%6)*.8,(.18+.26*Math.sin(time+i)**2)*glow,i%4===0?silver:signalSprite);}
 ctx.globalCompositeOperation='source-over';
}
function connection(i:number,j:JellyPosition):void{const{cx,cy,r}=layout,n=nodes[i],dx=j.x-cx,dy=j.y-cy,len=Math.hypot(dx,dy),start={x:cx+dx/len*r*.82,y:cy+dy/len*r*.82},end={x:j.x,y:j.y+j.size*.18};
 const color=n.color.join(','),focus=selected<0||selected===i,alpha=(focus?1:variant==='directory'?.42:.13)*n.opacity;
 const control={x:(start.x+end.x)/2,y:(start.y+end.y)/2+Math.sin(time*.4+n.phase)*12};
 const point=(u:number)=>({x:(1-u)*(1-u)*start.x+2*(1-u)*u*control.x+u*u*end.x,y:(1-u)*(1-u)*start.y+2*(1-u)*u*control.y+u*u*end.y});
 ctx.globalCompositeOperation='lighter';
 for(const [width,opacity] of [[8,.018],[3,.06],[.8,.48]]){ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.quadraticCurveTo(control.x,control.y,end.x,end.y);ctx.strokeStyle='rgba('+color+','+opacity*alpha+')';ctx.lineWidth=width;ctx.stroke();}
 if(home && i===highlighted){
  const progress=clamp((time-highlightStarted)/.53,0,1)
  ctx.strokeStyle='rgba('+color+',.74)'
  ctx.lineWidth=1.5
  ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.quadraticCurveTo(control.x,control.y,end.x,end.y);ctx.stroke()
  const crest=point(progress)
  star(crest.x,crest.y,16,glow*Math.sin(Math.PI*progress),colored[i])
 }
 if(home){
  const head=signalPhase(n)
  for(let k=0;k<8;k++){
   const u=head-k*.009
   if(u<0)break
   const p=point(u),strength=(1-k/8)*Math.min(1,u*14,(1-head)*18)
   star(p.x,p.y,k===0?12:5,alpha*glow*strength,colored[i])
  }
 }else for(let k=0;k<5;k++){let u=((time*.085+k/5+n.phase*.1)%1);if(i%2===0)u=1-u;const p=point(u);star(p.x,p.y,6.5,alpha*glow*(.4+.6*Math.sin(u*Math.PI)),k%2?colored[i]:signalSprite);}
 star(start.x,start.y,13,alpha*glow*.65,colored[i]);ctx.globalCompositeOperation='source-over';
}
function jellyPosition(n:JellyNode,i:number):JellyPosition{return{x:n.x+Math.sin(time*.26+n.phase)*5,y:n.y+Math.sin(time*.52+n.phase)*8,size:layout.jellySize*n.scale};}
function drawJelly(n:JellyNode,i:number,j:JellyPosition):void{const focus=selected<0||selected===i,opacity=(focus?1:variant==='directory'?.6:.23)*n.opacity,sz=j.size,phase=signalPhase(n);
 const contraction=Math.exp(-((phase-.14)**2)/.006),pulse=home?1.05-.18*contraction:1+.055*Math.sin(time*1.65+n.phase),tilt=-.28+Math.sin(time*.24+n.phase)*.13;
 const transform=(p:Point)=>project(rotate(p,.08+Math.sin(time*.2)*.1,time*.06+n.phase*.3,tilt),j.x,j.y,sz);
 const rgb=n.color.join(',');
 function bell(u:number,a:number):Point{const rho=Math.sin(u*Math.PI/2)*(1+.035*Math.sin(a*8+u*6+time));return{x:rho*Math.cos(a)*pulse,y:-Math.cos(u*Math.PI/2)*(.88+(home?.17*contraction:0))+.12+Math.sin(a*12+time*1.7)*.018*u,z:rho*Math.sin(a)*pulse};}
 // Very thin membrane; the shaded inner edge remains visible through the shell.
 const outline=[];for(let k=0;k<=36;k++){const a=TAU*k/36;outline.push(transform({x:Math.cos(a)*pulse,y:.12,z:Math.sin(a)*pulse}));}
 ctx.globalCompositeOperation='lighter';ctx.globalAlpha=opacity;
 // Bell meridians are irregular strands rather than opaque solids.
 for(let k=0;k<24;k++){const a=TAU*k/24,pts=[];for(let q=0;q<=16;q++)pts.push(transform(bell(q/16,a)));path(pts,'rgba('+rgb+','+(.07+(k%5===0?.13:0))+')',.65);}
 for(let q=1;q<=10;q++){const pts=[];for(let k=0;k<=44;k++)pts.push(transform(bell(q/10,TAU*k/44)));path(pts,'rgba('+rgb+','+(q===10?.42:.065)+')',q===10?1:.55);}
 ctx.fillStyle='rgba('+rgb+',.017)';ctx.beginPath();outline.forEach((p,k)=>k?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();
 // Light catching on the bell membrane, with fixed deterministic distribution.
 for(let k=0;k<82;k++){const u=.12+.88*((k*43%113)/113),a=k*2.39996,p=transform(bell(u,a)),bright=(.5+.5*Math.sin(k*2.3+time*1.3+n.phase));star(p.x,p.y,(k%7===0?3.3:1.35),opacity*glow*(.15+bright*.48),colored[i]);}
 path(outline,'rgba('+rgb+',.23)',.7);
 if(home){
  const center=transform({x:0,y:-.23,z:.05})
  star(center.x,center.y,sz*(.85+.28*contraction),glow*(.58+.36*contraction),colored[i])
  if(i===highlighted){path(outline,'rgba('+rgb+',.85)',1.4);star(center.x,center.y,sz*1.16,glow*.65,colored[i])}
  // Eight luminous canals run along the transparent bell. A crest travels
  // from the crown to the rim, followed by delayed waves along the tentacles.
  for(let rib=0;rib<8;rib++){
   const points:Point[]=[]
   const angle=rib*TAU/8
   for(let step=0;step<=14;step++){
    const u=step/14
    points.push(transform(bell(u,angle+.24*Math.sin(u*3+rib))))
   }
   path(points,'rgba('+rgb+','+(.2+.36*contraction*glow)+')',.95)
   const u=Math.min(1,phase*2.8)
   const crest=transform(bell(u,angle+.24*Math.sin(u*3+rib)))
   star(crest.x,crest.y,sz*.14,glow*Math.max(0,1-phase*2),colored[i])
  }
 }
 // Long outer tentacles travel as delayed waves, each rooted on the bell rim.
 for(let k=0;k<22;k++){const a=k*TAU/22,length=1.35+.95*(.5+.5*Math.sin(k*8.31)),pts=[];
  for(let q=0;q<=24;q++){const u=q/24,wave=time*1.45-u*4.8+n.phase+k*.55;const root=home?pulse:.84;
   const wake=home?u*.30*Math.sin(TAU*phase-u*4.5):0;
   const p={x:Math.cos(a)*(root+.27*u)+Math.sin(wave)*.24*u+u*u*.64+wake,y:.12+u*length,z:Math.sin(a)*(root+.13*u)+Math.cos(wave*.85)*.22*u};pts.push(transform(p));}
  path(pts,'rgba('+rgb+','+(k%4===0?.30:.13)+')',k%4===0?.75:.45);
  if(home && k%4===0){
   const u=(phase+k*.037)%1,pos=u*24,step=Math.min(23,Math.floor(pos)),mix=pos-step
   const a=pts[step],b=pts[step+1]
   star(a.x+(b.x-a.x)*mix,a.y+(b.y-a.y)*mix,sz*.11,glow*Math.sin(u*Math.PI)*.8,colored[i])
  }
  if(k%3===0){const tip=pts[22];star(tip.x,tip.y,2.2,opacity*glow*.3,colored[i]);}
 }
 // Four folded oral arms under the bell: tightly folded, brighter and shorter.
 for(let k=0;k<4;k++){const pts=[];for(let q=0;q<=44;q++){const u=q/44,a=k*Math.PI/2+u*6+time*.45;pts.push(transform({x:Math.cos(a)*(.15+u*.16)+Math.sin(u*29+time*2+k)*.075,y:.02+u*1.16,z:Math.sin(a)*(.15+u*.16)}));}path(pts,'rgba('+rgb+',.38)',1.35);for(let q=0;q<pts.length;q+=5)star(pts[q].x,pts[q].y,3,opacity*glow*.42,colored[i]);}
 star(j.x,j.y+sz*.2,sz*.38,opacity*glow*.23,colored[i]);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}

return {paintOrb(width:number,height:number,seconds:number):void {
 // Compact workbench previews use the same nucleus, orbit and depth-sorted shell.
 time=seconds;spinX=.22;spinY=seconds*.16;glow=.98
 layout={cx:width/2,cy:height/2,r:Math.min(width*.31,height*.43),jellySize:0,destinations:[]}
 ctx.clearRect(0,0,width,height)
 drawSphere()
},highlight(index:number,seconds:number):boolean {
 if(index===highlighted)return false
 highlighted=index;highlightStarted=seconds;return true
},paint(width:number,height:number,seconds:number,appearance:{pitch:number;yaw:number;glow:number}, transitionLayout?:NeuralSceneMetrics, transparent=false):JellyPosition[] | undefined {
 spinX=appearance.pitch;spinY=appearance.yaw;glow=appearance.glow
 W=width;H=height;time=seconds;layout=transitionLayout ?? measureNeuralScene(width,height,variant)
 if(width<=0||height<=0)return
 nodes.forEach((node,index)=>{
  node.x=layout.destinations[index].x;node.y=layout.destinations[index].y
 })
 if(transparent)ctx.clearRect(0,0,W,H);else drawBackground()
 const positions=nodes.map(jellyPosition)
 for(let i=0;i<nodes.length;i++)if(nodes[i].opacity>0)connection(i,positions[i])
 drawSphere()
 for(let i=0;i<nodes.length;i++)if(nodes[i].opacity>0)drawJelly(nodes[i],i,positions[i])
 return positions
}}
}

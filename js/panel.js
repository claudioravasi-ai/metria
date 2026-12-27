/* ============================================================
   Panel de próximo control (VCC y VEDA). Es el único: reemplaza a los dos bloques de la portada.
   Se usa en la portada y, a pantalla completa, desde «Seguimiento» (views/panel-control.js).
   Lienzo FIJO de 1440 × 1084 (pedido de Claudio, 27-12-2026): se achica o agranda entero, siempre con sus columnas.
   Va dentro de un «shadow root»: ni sus estilos tocan a METRIA ni los de METRIA a él. Nada se guarda ni se manda.
   Las reglas están en engine/panel.js.
   ============================================================ */
import { agendaPanel, fechaLarga, hoyISO, ICONO_GOOGLE } from './engine/agenda.js';
import { textoIntervalo } from './engine/vigilancia.js';
import { BASE, NOM, vcc, veda, sacar, kExt, resolverPanel, faltaSint, cambioSint, SINT, SIN, juntar } from './engine/panel.js';
import { alternarTema } from './views/shell.js';

const PLANTILLA = `<div class="caja" hidden>
<div id="lienzo">
<nav class="riel" aria-label="Estudio"><button class="logo" id="logo" aria-label="Volver a empezar" title="Volver a empezar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg></button><button id="t-vcc" aria-label="Colonoscopía (VCC)">VCC</button><button id="t-veda" aria-label="Endoscopía alta (VEDA)">VEDA</button><button id="cero" aria-label="Volver a empezar" title="Volver a empezar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/></svg></button><div class="luz"><button id="dia" aria-label="Claro"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg></button><button id="noche" aria-label="Oscuro"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/></svg></button></div></nav>
<div class="centro">
<div class="arriba"><div class="pas">Edad <button id="e-" aria-label="Un año menos">−</button><b id="edad"></b><button id="e+" aria-label="Un año más">+</button></div><label class="pas" id="fec" for="fecha">Estudio del<input type="date" id="fecha"></label><span class="ej">Nada se guarda</span></div>
<header class="saludo"><div aria-live="polite"><h3 id="frase"></h3><p id="sub"></p></div><div class="casos" id="casos" role="group"></div></header>
<div class="tit"><h3 id="que"></h3><small>Mové los controles: la fecha cambia sola</small><div><span class="vista" role="group" aria-label="Forma de ver"><button id="v-t" aria-label="Tarjetas"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><rect x="2" y="2" width="7" height="7" rx="2"/><rect x="11" y="2" width="7" height="7" rx="2"/><rect x="2" y="11" width="7" height="7" rx="2"/><rect x="11" y="11" width="7" height="7" rx="2"/></svg></button><button id="v-l" aria-label="Lista"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor"><rect x="2" y="3" width="16" height="4" rx="2"/><rect x="2" y="12" width="16" height="4" rx="2"/></svg></button><button id="h-s"></button></span></div></div>
<div id="zona"><div class="cartas" id="c-vcc"></div><div class="cartas" id="c-veda"></div><div class="cartas" id="d-vcc"></div><div class="cartas" id="d-veda"></div><div class="lista" id="lista"></div><div class="tapa" id="tapa" hidden><p id="tapa-t"></p><button id="tapa-b">Ya me la hice</button></div></div>
<div class="tit"><h3>Antecedentes</h3></div>
<div><div class="abajo" id="a-vcc"></div><div class="abajo" id="a-veda"></div></div>
</div>
<aside class="der" aria-label="Próximo control"><h3>Próximo control</h3><div class="quien"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v9a5 5 0 0 0 10 0V9"/><circle cx="17" cy="6" r="2.5"/><path d="M12 17v4"/></svg></span><div><b id="q-n"></b><small id="q-s"></small></div><div><button id="q-a" aria-label="Estudio anterior">‹</button><button id="q-b" aria-label="Estudio siguiente">›</button></div></div>
<div class="vit" id="vit"><div class="vit-luz"></div><div class="vit-in"><div class="v-cab"><i></i><span>En vivo · </span><strong id="v-cab"></strong></div><div class="tk" id="v-tk"></div><div class="bq"><small>Calendario a 10 años</small><strong id="v-tit"></strong><div class="lin" id="v-lin" role="img"></div><div class="an"><span>Hoy</span><span>5 años</span><span>10 años</span></div></div><div class="pts" role="group" aria-label="Qué estudio ver"><button id="p-vcc" aria-label="VCC"></button><button id="p-veda" aria-label="VEDA"></button></div></div></div>
<div id="calz"></div><ul class="por" id="por" tabindex="0" aria-label="Por qué"></ul><button class="otro" id="otro"></button><div class="agendas" id="agendas"></div></aside>
</div><button id="zoom" hidden></button></div>`;

/** @param {function} [cerrar] si está, el panel ocupa toda la pantalla y el primer botón vuelve. */
export function crearPanel({cerrar}={}){
const h=(t,p={},...c)=>{const e=document.createElement(t);for(const[k,v]of Object.entries(p))k in e&&k!=='role'&&k!=='style'?e[k]=v:e.setAttribute(k,v);e.append(...c.filter(x=>x!=null));return e};
const el=document.createElement('div'),raiz=el.attachShadow({mode:'open'}),hojaCss=h('link',{rel:'stylesheet',href:'css/panel.css'});
el.className='panel-control';raiz.innerHTML=PLANTILLA;const caja=raiz.querySelector('.caja');hojaCss.onload=()=>{caja.hidden=false;encaja()};raiz.prepend(hojaCss);
const $=s=>raiz.getElementById(s),may=t=>t[0].toUpperCase()+t.slice(1),decir=m=>m===null?'Sin control':m===0?'Ahora':textoIntervalo(m);
const S={...BASE,fecha:hoyISO()},syncs=[],SIND=[['no','No'],['lynch','Lynch'],['pol','Poliposis']];let vista='t',hoja='s',caso='';
const set=(o,c='')=>{caso=c;o=cambioSint(o);if(o.fam&&!('famEdad'in o)){if(o.fam==='joven'&&S.famEdad>=60)o.famEdad=50;if(o.fam==='viejo'&&S.famEdad<60)o.famEdad=65}if(o.fam==='no')o.famDos=false;Object.assign(S,o);if(S.bc>S.bm)S.bc=S.bm;syncs.forEach(f=>f());salida()};
/* ---------- controles ---------- */
const seg=(k,t,ops,{nuevo,si,alto}={})=>{const bs=ops.map(([v,l,tt])=>h('button',{type:'button',title:tt||'',onclick:()=>set({[k]:v})},l)),s=t?h('span',{className:nuevo?'nu':''},t):null;syncs.push(()=>bs.forEach((b,i)=>{b.setAttribute('aria-pressed',S[k]===ops[i][0]);b.disabled=si?!si():false}));return h('div',{className:alto?'seg alto':'seg',role:'group','aria-label':t||k},s,...bs)};
const chip=(k,t,{nuevo,tt,si}={})=>{const b=h('button',{type:'button',className:'chip'+(nuevo?' nu':''),title:tt||'',onclick:()=>set({[k]:!S[k]})},t);syncs.push(()=>{b.setAttribute('aria-pressed',!!S[k]);b.disabled=si?!si():false});return b};
/* Praga C y M: la C nunca pasa a la M (si sube, la arrastra) */
const paso=(k,t)=>{const b=h('b'),va=d=>{const v=Math.max(0,Math.min(14,S[k]+d));set(k==='bc'?{bc:v,bm:Math.max(v,S.bm)}:{bm:v})},a=h('button',{type:'button','aria-label':`${t}: un centímetro menos`,onclick:()=>va(-1)},'−'),z=h('button',{type:'button','aria-label':`${t}: un centímetro más`,onclick:()=>va(1)},'+');syncs.push(()=>{b.textContent=S[k]+' cm';a.disabled=!S[k];z.disabled=S[k]===14});return h('div',{className:'cm',role:'group','aria-label':t},h('small',{},t),h('div',{},a,b,z))};
const fila=(...c)=>h('div',{className:'seg'},...c);
const FIL={vcc:[],veda:[],vcc2:[],veda2:[]};
const carta=(e,t,num,est,...c)=>{const n=h('span',{className:'num'}),b=h('span',{className:'est'});const pone=()=>{const[a,u]=num(),[tx,cl]=est();n.replaceChildren(String(a),h('small',{},u));b.textContent=tx;b.className='est '+(cl||'')};syncs.push(pone);FIL[e].push([t,num,est]);return h('section',{className:'carta'},h('div',{className:'cab'},h('h3',{},t),h('div',{className:'val'},b,n)),...c)};
const mini=(t,on,nuevo,c,nota)=>{const m=h('section',{className:'mini'},h('h3',{className:nuevo?'nu':''},t),nota?h('p',{},nota):null,...c);syncs.push(()=>m.classList.toggle('si',on()));return m};
const NS='http://www.w3.org/2000/svg',sv=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e};
/* pólipos sobre una línea: tocar el quinto pone cinco; tocar el último lo saca */
const linea=(k,t,palo)=>{const s=sv('svg',{viewBox:'0 0 440 92',class:'graf',role:'group','aria-label':t}),y=i=>palo?26+((i*37)%30):46+26*Math.sin(i*1.15),x=i=>24+(i-1)*43.5;
  if(palo){s.append(sv('rect',{x:0,y:22,width:440,height:46,rx:12,fill:'var(--limaS)',opacity:.6}))}else{let d='';for(let q=0;q<=432;q+=6){const i=1+(q-20)/43.5;d+=`${q?'L':'M'}${q+4} ${46+26*Math.sin(i*1.15)}`}s.append(sv('path',{d,fill:'none',stroke:'#818cf8','stroke-width':3,'stroke-linecap':'round'}))}
  const gs=Array.from({length:10},(_,j)=>{const i=j+1,g=sv('g',{tabindex:0,role:'button','aria-label':`${i}${i===10?' o más':''} ${t}`}),c=sv('circle',{cx:x(i),cy:y(i),r:11});g.append(sv('rect',{x:x(i)-21,y:0,width:42,height:92,fill:'transparent'}));if(palo)g.append(sv('path',{d:`M${x(i)} 84V${y(i)}`,stroke:'var(--borde)','stroke-width':4,'stroke-linecap':'round'}));g.append(c);const va=()=>set({[k]:S[k]===i?i-1:i});g.onclick=va;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();va()}};s.append(g);return[c,i]});
  syncs.push(()=>gs.forEach(([c,i])=>{const on=i<=S[k];c.setAttribute('fill',on?(palo?'#e58a5f':'#6366f1'):'var(--carta)');c.setAttribute('stroke',on?(palo?'#b85f35':'#4338ca'):'var(--borde)');c.setAttribute('stroke-width',2.5);c.setAttribute('r',on?13:10)}));return s};
/* arco que gira debajo de una marca fija: se arrastra, con las flechas o tocando un número */
function dial(k,t,min,max,u,zonas){
  const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),paso=9.5,R=150,cx=170,cy=176;s.setAttribute('viewBox','0 0 340 178');s.setAttribute('class','dial');s.setAttribute('tabindex','0');s.setAttribute('role','slider');s.setAttribute('aria-label',t);s.setAttribute('aria-valuemin',min);s.setAttribute('aria-valuemax',max);
  const p=(r,a)=>[cx+r*Math.sin(a*Math.PI/180),cy-r*Math.cos(a*Math.PI/180)],sect=(a,b,r1,r2)=>{const[A,B]=p(r2,a),[C,D]=p(r2,b),[E,F]=p(r1,b),[G,H]=p(r1,a),g=b-a>180?1:0;return`M${A} ${B}A${r2} ${r2} 0 ${g} 1 ${C} ${D}L${E} ${F}A${r1} ${r1} 0 ${g} 0 ${G} ${H}Z`};
  let vis=S[k],raf=0;const pinta=()=>{let o='';for(let v=min;v<=max;v++){const a=(v-vis)*paso;if(Math.abs(a)>88)continue;const z=zonas.filter(z=>v>=z[0]).pop(),[x,y]=p(R-24,a),sel=v===S[k];o+=`<path d="${sect(a-paso/2+.5,a+paso/2-.5,R-46,R)}" fill="${z[1]}" opacity="${sel?1:.62}"/>`;if(sel||v%2===0||max<16)o+=`<text x="${x}" y="${y}" transform="rotate(${a} ${x} ${y})" text-anchor="middle" dominant-baseline="central" font-size="${sel?19:13}" font-weight="${sel?800:600}" fill="#0f172a">${v}</text>`}
    const[a1,b1]=p(R+2,0);s.innerHTML=o+`<path d="${sect(-90,90,0,R-54)}" fill="#1e2250"/><path d="M${a1-8} ${b1-13}h16l-8 13z" fill="var(--tinta)"/><text x="${cx}" y="${cy-42}" text-anchor="middle" font-size="36" font-weight="800" fill="#ffffff">${S[k]}</text><text x="${cx}" y="${cy-18}" text-anchor="middle" font-size="14" font-weight="600" fill="#c7d2fe">${u}</text>`;s.setAttribute('aria-valuenow',S[k]);s.setAttribute('aria-valuetext',`${S[k]} ${u}`)};
  const anda=()=>{const d=S[k]-vis;if(Math.abs(d)<.02||matchMedia('(prefers-reduced-motion:reduce)').matches){vis=S[k];raf=0;return pinta()}vis+=d*.24;pinta();raf=requestAnimationFrame(anda)};
  const lim=v=>Math.max(min,Math.min(max,Math.round(v)));let x0=null,v0,mov;
  s.onpointerdown=e=>{x0=e.clientX;v0=S[k];mov=false;s.setPointerCapture(e.pointerId)};
  s.onpointermove=e=>{if(x0===null)return;const d=(e.clientX-x0)/(s.getBoundingClientRect().width/340)/24;if(Math.abs(d)>.15)mov=true;if(mov&&lim(v0-d)!==S[k])set({[k]:lim(v0-d)})};
  s.onpointerup=e=>{if(!mov&&x0!==null){const r=s.getBoundingClientRect(),q=340/r.width,x=(e.clientX-r.left)*q-cx,y=cy-(e.clientY-r.top)*q;if(Math.hypot(x,y)>R-54)set({[k]:lim(S[k]+Math.atan2(x,y)*180/Math.PI/paso)})}x0=null};s.onpointercancel=()=>{x0=null};
  s.onkeydown=e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(d){e.preventDefault();set({[k]:lim(S[k]+d)})}};
  syncs.push(()=>{if(!raf)raf=requestAnimationFrame(anda)});return s}

/* gráficos del original: curva con barras suaves (adenomas) y barras con globito (Barrett). X = lo encontrado, Y = años hasta el control, calculados por el mismo motor */
const curva=(e,al,barras,{k,vals,rot,uni,tope,falta,fijo})=>{const w=421,L=58,T=34,B=al-20,cw=(w-L-6)/vals.length,px=i=>L+6+(i+.5)*cw,s=sv('svg',{viewBox:`0 0 ${w} ${al}`,class:'graf lineal',tabindex:0,role:'slider','aria-valuemin':vals[0],'aria-valuemax':vals.at(-1),'aria-label':`${uni(2).replace(/^\S+ /,'')}: arrastrá o usá las flechas`});
  const tx=(x,y,t,o={})=>{const q=sv('text',{x,y,'font-size':13,'font-weight':600,fill:'var(--gris)','text-anchor':'middle',...o});q.textContent=t;return q},id='g'+k,gd=(i,c1,o1,c2,o2)=>{const g=sv('linearGradient',{id:id+i,x1:0,y1:0,x2:0,y2:1});g.append(sv('stop',{offset:0,'stop-color':c1,'stop-opacity':o1}),sv('stop',{offset:1,'stop-color':c2,'stop-opacity':o2}));return g};
  const def=sv('defs',{});def.append(gd(1,'#818cf8',.5,'#818cf8',.06),gd(2,'#a5b4fc',1,'#6366f1',1),gd(3,'#818cf8',.3,'#818cf8',0));
  const py=m=>B-6-(B-6-T)*Math.min(1,(m===null?tope*12:m)/(tope*12));
  s.append(def,sv('path',{d:`M${L} ${T-6}V${B}H${w}`,fill:'none',stroke:'var(--borde)','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'}));
  for(const y of[tope,tope/2,0])s.append(tx(L-8,py(y*12)+4.5,y===tope?`${y} años`:String(y).replace('.',','),{'text-anchor':'end'}));
  const cols=vals.map((v,i)=>{const r=sv('rect',{width:barras?cw*.62:cw*.5,x:px(i)-(barras?cw*.31:cw*.25),rx:barras?6:cw*.25});s.append(r);return r}),area=sv('path',{fill:`url(#${id}3)`}),l=sv('path',{fill:'none',stroke:'#6366f1','stroke-width':barras?2:3.5,'stroke-linecap':'round',...(barras?{'stroke-dasharray':'1 6'}:{})});if(!barras)s.append(area);s.append(l);
  const pts=vals.map((v,i)=>{const c=sv('circle',{cx:px(i),r:3.5});s.append(c);return c}),nums=vals.map((v,i)=>{const t=tx(px(i),B+16,rot[i]);s.append(t);return t});
  const gl=sv('g',{}),caja=sv('rect',{height:24,rx:12,fill:barras?'#818cf8':'#1e2250'}),let_=tx(0,0,'',{'font-size':13.5,'font-weight':800,fill:barras?'#0f172a':'#ffffff'});gl.append(caja,let_);s.append(gl);
  const nota=h('p',{className:'falta'}),ley=m=>decir(m).replace('En ','');
  syncs.push(()=>{if(S.est!==e)return;const de=(q,v)=>{const o=S[q];S[q]=v;const m=sacar(e==='vcc'?vcc(S,true):veda(S,true)).meses;S[q]=o;return m},M=vals.map(v=>de(k,v)),j=vals.indexOf(S[k]),Y=M.map(py);
    let d='',u=-1;for(let i=0;i<Y.length;i++){if(M[i]===null){u=-1;continue}if(u<0){d+=`M${px(i)} ${Y[i]}`;u=i;continue}const m=(px(i-1)+px(i))/2;d+=barras?`L${px(i)} ${Y[i]}`:`C${m} ${Y[i-1]} ${m} ${Y[i]} ${px(i)} ${Y[i]}`}l.setAttribute('d',d);area.setAttribute('d',M.includes(null)?'':`${d}V${B-1}H${px(0)}Z`);
    cols.forEach((r,i)=>{const y=barras?Y[i]:T-4;r.setAttribute('y',y);r.setAttribute('height',Math.max(2,B-1-y));r.setAttribute('fill',`url(#${id}${barras&&i===j?2:1})`);r.setAttribute('opacity',barras?(M[i]===null?0:1):i===j?1:.5)});
    pts.forEach((c,i)=>{const y=i===j;c.setAttribute('cy',Y[i]);c.setAttribute('r',y?8:barras&&M[i]!==null?3.5:0);c.setAttribute('fill',y?'var(--carta)':'#6366f1');c.setAttribute('stroke',y?'#4338ca':'none');c.setAttribute('stroke-width',y?4:0)});nums.forEach((t,i)=>{t.setAttribute('fill',i===j?'var(--tinta)':'var(--gris)');t.setAttribute('font-weight',i===j?800:600)});
    let_.textContent=`${uni(S[k])} · ${ley(M[j])}`;const an=let_.textContent.length*7.6+22,x=Math.max(L+4,Math.min(w-an,px(j)-an/2)),y=Math.max(0,Y[j]-37);caja.setAttribute('x',x);caja.setAttribute('width',an);caja.setAttribute('y',y);let_.setAttribute('x',x+an/2);let_.setAttribute('y',y+16.8);
    s.setAttribute('aria-valuenow',S[k]);s.setAttribute('aria-valuetext',let_.textContent);nota.textContent=falta(M,j,de)});
  const va=ev=>{const r=s.getBoundingClientRect(),i=Math.max(0,Math.min(vals.length-1,Math.floor(((ev.clientX-r.left)/r.width*w-L-6)/cw)));if(vals[i]!==S[k])set({[k]:vals[i]})};
  if(fijo){s.setAttribute('role','img');s.removeAttribute('tabindex');s.style.cursor='default';return[s]}
  s.onpointerdown=ev=>{s.setPointerCapture(ev.pointerId);va(ev)};s.onpointermove=ev=>{if(s.hasPointerCapture(ev.pointerId))va(ev)};
  s.onkeydown=ev=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[ev.key];if(!d)return;ev.preventDefault();set({[k]:vals[Math.max(0,Math.min(vals.length-1,vals.indexOf(S[k])+d))]})};
  return[s,nota]};
const num=m=>m===null?1e9:m,antes=(M,j)=>{for(let i=j+1;i<M.length;i++)if(num(M[i])<num(M[j]))return[i-j,decir(M[i]).toLowerCase()];return null};
const boston=()=>h('div',{className:'bos'},...[['bd','Derecho'],['bt','Transverso'],['bi','Izquierdo']].map(([k,t])=>{const i=h('i'),e=h('em'),b=h('button',{type:'button',onclick:()=>set({[k]:(S[k]+3)%4})},h('b',{},i,e),t);syncs.push(()=>{i.style.height=`${14+S[k]*28}%`;e.textContent=S[k];b.classList.toggle('mal',S[k]<2);b.setAttribute('aria-label',`Boston colon ${t.toLowerCase()}: ${S[k]} de 3. Tocar para cambiar`)});return b}));
const eggim=()=>h('div',{className:'eg',role:'group','aria-label':'EGGIM'},...Array.from({length:10},(_,j)=>{const v=j+1,b=h('button',{type:'button','aria-label':`EGGIM ${v}`,onclick:()=>set({eggim:S.eggim===v?v-1:v})},h('i',{style:`height:${22+v*7.6}%`}));syncs.push(()=>{b.className=(v<=S.eggim?'si':'')+(v>=5?' x':'')});return b}));
const V='#c7d2fe',A='#fde68a',Rj='#f7b9a0',ROM=['0','I','II','III','IV'],pol=n=>n===1?'pólipo':'pólipos',hay=()=>S.ade+S.ser>0,mala=()=>S.bd+S.bt+S.bi<6||Math.min(S.bd,S.bt,S.bi)<2;
$('c-vcc').append(
 carta('vcc','Adenomas',()=>[S.ade>10?'+10':S.ade,pol(S.ade)],()=>!S.ade?['Ninguno']:S.ade>=10?['Muy alto','x']:S.ade>=5?['Riesgo alto','x']:S.alto?['Alto grado','x']:['Pocos'],...curva('vcc',122,false,{k:'ade',vals:[0,1,2,3,4,5,6,7,8,9,10,11],rot:[0,1,2,3,4,5,6,7,8,9,10,'+10'],uni:n=>n>10?'Más de 10 adenomas':n===1?'1 adenoma':`${n} adenomas`,tope:10,falta:(M,j,de)=>{const a=antes(M,j),b=S.ade?antes(Array.from({length:41-S.tam},(_,i)=>de('tam',S.tam+i)),0):null;return[a&&`${a[0]} adenoma${a[0]>1?'s':''} más: ${a[1]}`,b&&`${b[0]} mm más: ${b[1]}`].filter(Boolean).join(' · ')||'Sumar o agrandar no adelanta más la fecha'}}),fila(chip('alto','Displasia de alto grado',{si:()=>S.ade>0}),chip('vello','Velloso',{nuevo:1,si:()=>S.ade>0,tt:'Lo cuenta la guía de EE. UU.; la europea de 2020 ya no'})),seg('rese','Se resecó',[['completa','Completo'],['fragmentos','En fragmentos'],['dudosa','Dudoso'],['sin','No']],{si:hay})),
 carta('vcc','Limpieza (Boston)',()=>[S.bd+S.bt+S.bi,'de 9'],()=>mala()?['Mala','x']:!S.ciego?['Incompleta','m']:['Adecuada'],boston(),chip('ciego','Se llegó al ciego')),
 carta('vcc','Pólipos serrados',()=>[S.ser===10?'10+':S.ser,pol(S.ser)],()=>!S.ser?['Ninguno']:S.serTam>=10||S.serDis?['Riesgo alto','x']:['Chicos'],linea('ser','serrados',1),seg('serTam','Tamaño',[[5,'Menos de 10 mm'],[12,'10 mm o más']],{si:()=>S.ser>0}),chip('serDis','Con displasia',{si:()=>S.ser>0})),
 carta('vcc','Adenoma mayor',()=>[S.tam,'mm'],()=>!S.ade?['Sin adenomas']:S.tam>=20?['Muy grande','x']:S.tam>=10?['Riesgo alto','m']:['Chico'],dial('tam','Tamaño del adenoma mayor',1,40,'mm',[[1,V],[10,A],[20,Rj]])));
$('a-vcc').append(
 mini('Familiar directo',()=>S.fam!=='no',1,[seg('fam','',[['no','No'],['viejo','60 o más'],['joven','Antes de 60','También si son dos familiares o más']])],'Cáncer de colon: a qué edad'),
 mini('Colitis o Crohn',()=>S.eii!=='no',1,[seg('eii','',[['no','No'],['bajo','Bajo'],['medio','Medio'],['alto','Alto']])],'Según el riesgo'),
 mini('Síndrome',()=>S.sind!=='no',0,[seg('sind','',SIND)],'Hereditario'),
 mini('Guía de pólipos',()=>S.guia==='us',1,[seg('guia','',[['esge','Europa'],['us','EE. UU.']])],'ESGE 2020 o USMSTF 2020'));
const ro=[0,1,2,3,4].map(x=>[x,ROM[x]]);
$('c-veda').append(
 carta('veda','Atrofia del estómago',()=>[S.kim==='0'?'No':S.kim,S.kim==='0'?'':'Kimura'],()=>kExt(S)||Math.max(S.olga,S.olgim)>=3?['Extensa','x']:S.kim!=='0'||S.olga||S.olgim?['Limitada','m']:['Normal'],seg('kim','Kimura',['0','C1','C2','C3','O1','O2','O3'].map(x=>[x,x==='0'?'No':x]),{nuevo:1}),seg('olga','OLGA',ro),seg('olgim','OLGIM',ro,{nuevo:1})),
 carta('veda','Metaplasia (EGGIM)',()=>[S.eggim,'de 10'],()=>S.eggim>=5?['Extensa','x']:S.eggim?['Limitada','m']:['Normal'],eggim(),seg('hp','H. pylori',[['no','No'],['si','Sí, a tratar'],['per','Persiste']]),chip('mi','Metaplasia incompleta')),
 carta('veda','Lesiones',()=>[S.la==='no'?'—':'LA '+S.la,''],()=>S.ulc||S.adeG||S.polG==='grande'||['C','D'].includes(S.la)?['Con control','x']:S.la!=='no'||S.polG!=='no'?['Leve','m']:['Ninguna'],seg('la','Esofagitis',[['no','No'],['A','A'],['B','B'],['C','C'],['D','D']]),seg('polG','Pólipo hiperplásico',[['no','No tiene'],['chico','Uno, menos de 10 mm'],['grande','10 mm o más, o varios','Ya sacado']],{alto:1}),fila(chip('ulc','Úlcera de estómago'),chip('adeG','Pólipo adenoma',{tt:'Adenoma de estómago ya sacado'}))),
 carta('veda','Esófago de Barrett',()=>S.bm?[`C${S.bc} M${S.bm}`,'cm']:['No',''],()=>!S.bm?['No tiene']:S.dis!=='sin'?['Displasia','x']:S.bm>=10?['Muy largo','x']:S.bm>=3?['Largo','m']:['Corto'],fila(paso('bc','C · toda la vuelta'),paso('bm','M · lo más largo')),...curva('veda',112,true,{k:'bm',fijo:1,vals:Array.from({length:15},(_,i)=>i),rot:Array.from({length:15},(_,i)=>i),uni:n=>n?`${n} cm`:'Sin Barrett',tope:5,falta:(M,j)=>{const a=antes(M,j);return a?`${a[0]} cm más: ${a[1]}`:'Más largo no adelanta más la fecha'}}),seg('dis','Displasia',[['sin','No'],['indefinida','Indefinida'],['bajo','Bajo grado'],['alto','Alto grado']],{si:()=>S.bm>0})));
$('a-veda').append(
 mini('Cirrosis',()=>S.cir!=='no',1,[seg('cir','',[['no','No'],['sin','Sin várices'],['chicas','Chicas']])],'Várices del esófago'),
 mini('Causa del hígado',()=>S.cir!=='no'&&S.act,0,[fila(chip('act','Activa',{si:()=>S.cir!=='no'}),chip('beta','Betabloqueante',{si:()=>S.cir!=='no'}))],'Solo si hay cirrosis'),
 mini('Duodeno',()=>S.spi!=='no',1,[seg('spi','',[['no','No'],['1','0-I'],['2','II'],['3','III'],['4','IV']])],'Poliposis familiar: Spigelman'),
 mini('Familiar directo',()=>S.famG,0,[seg('famG','',[[false,'No'],[true,'Sí']])],'Cáncer de estómago'));

/* ---------- síntomas y estudios previos (lo que antes era el otro panel) ---------- */
const duo=(...c)=>h('div',{className:'duo'},...c),cuantos=(...k)=>k.filter(x=>S[x]).length,sint=e=>[()=>faltaSint(S,e)?['?','']:[cuantos(...SINT[e]),cuantos(...SINT[e])===1?'síntoma':'síntomas'],()=>faltaSint(S,e)?['Obligatorio','x']:cuantos(...SINT[e])?['Se estudia','x']:['Ninguno']];
/* la pregunta obligatoria: una respuesta siempre, aunque sea «no tengo ninguno» */
const ninguno=e=>{const b=h('button',{type:'button',className:'chip ningu',onclick:()=>{const v=!S[SIN[e]];if(v)hoja='h';set({[SIN[e]]:v},caso)}},'No tengo ninguno');syncs.push(()=>b.setAttribute('aria-pressed',!!S[SIN[e]]));return b},pide=(e,c)=>{syncs.push(()=>c.classList.toggle('pide',faltaSint(S,e)));return c};
/* un número con − y + */
const pasos=(k,t,min,max,ver,{si,cambia}={})=>{const b=h('b'),va=d=>{const n=Math.max(min,Math.min(max,S[k]+d));set({[k]:n,...(cambia?cambia(n):{})})},a=h('button',{type:'button','aria-label':`${t}: menos`,onclick:()=>va(-1)},'−'),z=h('button',{type:'button','aria-label':`${t}: más`,onclick:()=>va(1)},'+');syncs.push(()=>{const q=si?!si():false;b.textContent=ver(S[k]);a.disabled=q||S[k]<=min;z.disabled=q||S[k]>=max});return h('div',{className:'cm',role:'group','aria-label':t},h('small',{},t),h('div',{},a,b,z))};
const plazo=(e,k,p)=>carta(e+'2','Tu estudio anterior',()=>S[k]?[S[k],S[k]===1?'año':'años']:['—',''],()=>!S[p]?['Sin estudio']:S[k]?['Manda este','m']:['No indicó'],seg(p,`¿Ya te hiciste una ${e.toUpperCase()}?`,[[true,'Sí'],[false,'No']]),h('p',{className:'txt'},'Si tu médico ya te dijo cuándo repetirla, ponelo acá: ese plazo manda sobre las guías.'),pasos(k,'Repetirla a los',0,10,n=>n?`${n} ${n===1?'año':'años'}`:'No me lo dijo',{si:()=>S[p]}));
const sexo=()=>seg('sexo','Sexo',[['F','Mujer'],['M','Varón']]);
$('d-vcc').append(
 pide('vcc',carta('vcc2','¿Tenés síntomas?',...sint('vcc'),duo(chip('sangre','Sangre o moco al ir de cuerpo'),chip('habito','Cambio en el hábito intestinal'),chip('peso','Bajé de peso sin buscarlo'),chip('anemia','Anemia por falta de hierro'),ninguno('vcc')))),
 carta('vcc2','Sangre oculta en materia fecal',()=>[{no:'—',neg:'Negativo',negViejo:'Negativo',pos:'Positivo'}[S.fit],''],()=>({no:['Sin test'],neg:['Al día'],negViejo:['Vencido','m'],pos:['Se estudia','x']})[S.fit],h('p',{className:'txt'},'Es el test que se hace en casa, también llamado FIT.'),h('div',{className:'seg dos'},...seg('fit','',[['no','No me lo hice'],['pos','Positivo'],['neg','Negativo, hace menos de un año'],['negViejo','Negativo, hace más de un año']]).children)),
 plazo('vcc','indVcc','previaVcc'),
 carta('vcc2','Sobre vos y tu familia',()=>[S.fam==='no'?'—':S.famEdad,S.fam==='no'?'':'años tenía'],()=>S.ccr?['Operado','x']:S.fam==='no'?['Sin familiares']:S.famDos||S.fam==='joven'?['Riesgo alto','x']:['Con familiar','m'],sexo(),chip('ccr','Me operaron de cáncer de colon o recto'),h('div',{className:'seg fe'},pasos('famEdad','Edad del familiar al enfermarse',20,90,n=>`${n} años`,{si:()=>S.fam!=='no',cambia:n=>({fam:n<60?'joven':'viejo'})}),chip('famDos','Son dos o más',{si:()=>S.fam!=='no'}))));
$('d-veda').append(
 pide('veda',carta('veda2','¿Tenés síntomas?',...sint('veda'),duo(chip('sangreAlta','Vómito con sangre o materia fecal negra'),chip('tragar','Me cuesta tragar'),chip('vomitos','Vómitos que se repiten'),chip('peso','Bajé de peso sin buscarlo'),chip('anemia','Anemia por falta de hierro'),chip('dolor','Dolor o ardor que no se va'),ninguno('veda')))),
 carta('veda2','Acidez o reflujo',()=>[S.reflujo==='no'?'No':S.reflujo==='corto'?'< 5':'5+',S.reflujo==='no'?'':'años'],()=>S.reflujo==='largo'?['De años','m']:S.reflujo==='corto'?['Reciente']:['Ninguno'],seg('reflujo','Todas las semanas',[['no','No'],['corto','Menos de 5 años'],['largo','5 años o más']],{alto:1}),duo(...[['tabaco','Fumo o fumé'],['obesidad','Obesidad'],['europea','Ascendencia europea'],['famEso','Familiar con Barrett']].map(([k,t])=>chip(k,t,{si:()=>S.reflujo==='largo'})))),
 plazo('veda','indVeda','previaVeda'),
 carta('veda2','Sobre vos y tu familia',()=>[S.sind==='no'&&!S.cdh1?'—':S.cdh1?'CDH1':S.sind==='lynch'?'Lynch':'PAF',''],()=>S.cdh1?['Centro experto','x']:S.sind!=='no'?['Hereditario','m']:['Sin síndrome'],sexo(),seg('sind','Síndrome',SIND),chip('cdh1','Mutación CDH1'),seg('baveno','Hígado: menos de 20 kPa y más de 150.000 plaquetas',[['si','Sí, las dos'],['no','No'],['nose','No sé']],{alto:1,si:()=>S.cir!=='no'&&!S.previaVeda})));
/* ---------- resultado ---------- */
const CASOS={vcc:[['Sin hallazgos',{ade:0}],['2 chicos',{}],['15 mm',{ade:1,tam:15}],['En fragmentos',{ade:1,tam:25,rese:'fragmentos'}]],veda:[['Normal',{}],['Barrett',{bc:2,bm:4}],['Atrofia',{kim:'O2',olga:3,olgim:3}],['Cirrosis',{cir:'chicas'}]]};
const DIA=['dom','lun','mar','mié','jue','vie','sáb'],MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'],MES3=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],corta=f=>{const[a,m,d]=f.split('-').map(Number);return`${may(DIA[new Date(a,m-1,d).getDay()])} ${d} ${MES3[m-1]} ${a}`};
const MODOS=['vcc','veda'],ROT={vcc:'VCC',veda:'VEDA'};
let firma='';
/* la tarjeta animada del inicio, con el resultado de verdad */
function tarjeta(r,e){
  const lado=r.tipo==='fecha'?corta(r.fecha):r.tipo==='nada'?'Sin control':r.tipo==='guardia'?'Guardia':r.tipo==='consulta'?'Consultá':r.tipo==='falta'?'¿Síntomas?':'Ya te toca',grave=r.tipo==='guardia'||r.ficha[1]==='muy-alto';
  $('v-cab').textContent=NOM[e];$('v-tk').className='tk'+(grave?' grave':r.tipo==='nada'||r.tipo==='falta'?' calma':'');
  $('v-tk').replaceChildren(h('small',{},'PRÓXIMO CONTROL · '+r.ficha[0].toUpperCase()),h('div',{className:'fil'},h('strong',{},ROT[e]),h('span',{},lado)),h('span',{className:'cod'},r.tipo==='nada'?'Solo si aparecen síntomas':r.tipo==='fecha'||r.tipo==='falta'?r.plazo:r.frase));
  const y0=+hoyISO().slice(0,4),an=f=>Math.max(0,Math.min(10,Math.round((new Date(f)-new Date(hoyISO()))/31557600000))),q=r.tipo==='nada'||r.tipo==='falta'?[]:r.hitos.length?r.hitos.map(an):[0];
  $('v-tit').textContent=r.tipo==='fecha'?`${NOM[e]} ${/^(En|Empezás)/.test(r.plazo)?r.plazo.toLowerCase():''}`.trim():NOM[e]+(r.tipo==='nada'?': sin control':r.tipo==='falta'?': falta contestar':': ahora');
  $('v-lin').replaceChildren(...Array.from({length:11},(_,i)=>{const on=q.includes(i);return h('i',{className:(i?'':'hoy ')+(on?e:'')+(q[0]===i?' p':''),style:`--n:${i}`,title:on?(i?String(y0+i):'Ahora'):''})}));
  $('v-lin').setAttribute('aria-label',r.hitos.length?r.hitos.map(fechaLarga).join('; '):r.tipo==='nada'?'Sin controles':r.tipo==='falta'?'Falta contestar los síntomas':'Ahora');
  MODOS.forEach(k=>$('p-'+k).setAttribute('aria-pressed',k===e));
  const f=$('v-tk').textContent;if(f!==firma){if(firma){const c=$('vit');c.classList.remove('cambia');void c.offsetWidth;c.classList.add('cambia')}firma=f}}
function salida(){
  const R={vcc:resolverPanel(S,'vcc'),veda:resolverPanel(S,'veda')},e=S.est,falta=faltaSint(S,e),r=R[e],previa=e==='vcc'?S.previaVcc:S.previaVeda,ver=hoja==='h'?e:e+'2';
  for(const k of['vcc','veda']){$('t-'+k).setAttribute('aria-pressed',k===e);$('c-'+k).hidden=!(k===e&&hoja==='h'&&vista==='t');$('d-'+k).hidden=!(k===e&&hoja==='s'&&vista==='t');$('a-'+k).hidden=k!==e}
  $('h-s').setAttribute('aria-pressed',hoja==='s'&&vista==='t');
  const nS=cuantos(...SINT[e]);$('h-s').replaceChildren('Síntomas',falta?h('em',{},'Obligatorio'):nS?h('em',{},String(nS)):'');
  $('v-t').setAttribute('aria-pressed',vista==='t'&&hoja==='h');$('v-l').setAttribute('aria-pressed',vista==='l');$('lista').hidden=vista==='t';
  if(vista==='l')$('lista').replaceChildren(...FIL[ver].map(([t,n,b])=>{const[a,u]=n(),[tx,cl]=b();return h('button',{type:'button',onclick:()=>{vista='t';salida()}},h('span',{className:'ic'},e==='vcc'?'C':'E'),t,h('span',{className:'num'},String(a),h('small',{},u)),h('span',{className:'est '+(cl||'')},tx))}));
  /* sin los síntomas contestados, o sin estudio previo, no se cargan hallazgos */
  const tapa=(falta||!previa)&&hoja==='h';$('tapa').hidden=!tapa;$('c-'+e).inert=tapa;$('zona').classList.toggle('velo',tapa);$('tapa-t').textContent=falta?'Primero contestá si tenés síntomas':`Marcaste que nunca te hiciste una ${NOM[e].toLowerCase()}`;$('tapa-b').textContent=falta?'Contestar los síntomas':'Ya me la hice';
  $('fec').hidden=!previa;
  $('edad').textContent=S.edad;$('que').textContent=hoja==='s'?(e==='vcc'?'Antes de la colonoscopía':'Antes de la endoscopía alta'):e==='vcc'?'Lo que mostró la colonoscopía':'Lo que mostró la endoscopía alta';
  tarjeta(r,e);
  if(r.fecha){const[a,m,dd]=r.fecha.split('-').map(Number),ini=(new Date(a,m-1,1).getDay()+6)%7,n=new Date(a,m,0).getDate();$('calz').replaceChildren(h('p',{className:'mes'},`${may(MES[m-1])} de ${a}`),h('div',{className:'cal'},...['L','M','M','J','V','S','D'].map(q=>h('b',{},q)),...Array.from({length:ini},()=>h('span',{className:'v'})),...Array.from({length:n},(_,i)=>h('span',{className:i+1===dd?'si':''},String(i+1)))))}
  else $('calz').replaceChildren(h('p',{className:'mes'},r.tipo==='falta'?'Falta contestar los síntomas':'Sin fecha para agendar'),h('div',{className:'sin'},r.tipo==='falta'?'La fecha aparece cuando contestes si tenés síntomas.':'Con estos datos no hay un control para poner en el calendario.'));
  $('frase').textContent=r.frase;$('sub').textContent=r.sub;$('frase').classList.toggle('chica',$('frase').textContent.length>30);
  $('casos').setAttribute('aria-label','Casos de ejemplo');
  $('casos').replaceChildren(...CASOS[e].map(([t,o])=>h('button',{type:'button','aria-pressed':caso===e+t,onclick:()=>{hoja=falta?'s':'h';/* el ejemplo cambia los hallazgos, no lo que contestaste de síntomas */const sint=Object.fromEntries([...new Set([...SINT.vcc,...SINT.veda,...Object.values(SIN)])].map(k=>[k,S[k]]));set({...BASE,est:e,fecha:S.fecha,edad:S.edad,sexo:S.sexo,...o});Object.assign(S,sint);set({},e+t)}},t)));
  $('q-n').textContent=NOM[e];$('q-s').textContent=ROT[e];
  const x=e==='vcc'?'veda':'vcc',y=R[x].tipo==='fecha'?R[x].plazo.replace(/^Empezás a los/,'A los'):R[x].tipo==='nada'?'Sin control':R[x].tipo==='falta'?'¿Síntomas?':'Ya',j=juntar(R.veda,R.vcc);
  /* si las dos caen a 6 meses o menos, un renglón lo avisa */
  $('por').replaceChildren(...(j.juntas&&j.fecha?[h('li',{},`La ${ROT[x]} te toca para la misma época: consultá si se pueden hacer juntas.`)]:[]),...r.motivos.map(z=>h('li',{},z.texto,z.guia?h('small',{},z.guia+(z.nuevo?' · dato más preciso':'')):null)));$('por').scrollTop=0;
  $('otro').replaceChildren(h('span',{className:'ic','aria-hidden':'true'},'→'),h('span',{},ROT[x]),h('span',{},y));
  const g=r.ag,A=$('agendas');A.hidden=!g;if(!g)return A.replaceChildren();
  const ic=h('span',{className:'ic','aria-hidden':'true'});ic.innerHTML=ICONO_GOOGLE;
  A.replaceChildren(h('a',{className:'agenda',href:g.enlace,target:'_blank',rel:'noopener noreferrer',title:'Se abre Google Calendar con la fecha puesta. Van solo el estudio y la fecha.','aria-label':`${g.boton} en Google Calendar: ${fechaLarga(g.fecha)}`},ic,h('span',{},g.tipo==='control'?'Agendar en Google Calendar':g.boton,h('small',{},fechaLarga(g.fecha)))));
}
const modo=m=>{if(faltaSint(S,m)){hoja='s';vista='t'}set({est:m},caso)};
for(const m of MODOS){$('t-'+m).onclick=()=>modo(m);$('p-'+m).onclick=()=>modo(m)}
$('q-a').onclick=$('q-b').onclick=$('otro').onclick=()=>modo(S.est==='vcc'?'veda':'vcc');
$('h-s').onclick=()=>{hoja='s';vista='t';salida()};
$('tapa-b').onclick=()=>{if(faltaSint(S,S.est)){hoja='s';return salida()}hoja='h';set({[S.est==='vcc'?'previaVcc':'previaVeda']:true})};
$('cero').onclick=()=>{hoja='s';vista='t';set({...BASE,est:S.est,fecha:S.fecha},'')};$('v-t').onclick=()=>{hoja='h';vista='t';salida()};$('v-l').onclick=()=>{vista='l';salida()};
$('e-').onclick=()=>set({edad:Math.max(18,S.edad-1)});$('e+').onclick=()=>set({edad:Math.min(95,S.edad+1)});
$('fecha').value=S.fecha;$('fecha').max=hoyISO();$('fecha').oninput=e=>{if(/^[12]\d{3}-/.test(e.target.value)&&e.target.value<=hoyISO())set({fecha:e.target.value})};
/* claro u oscuro: el mismo de toda METRIA */
const oscuro=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches},tema=()=>{const o=oscuro();caja.classList.toggle('noche',o);$('dia').setAttribute('aria-pressed',!o);$('noche').setAttribute('aria-pressed',o)};
$('dia').onclick=()=>{if(oscuro())alternarTema()};$('noche').onclick=()=>{if(!oscuro())alternarTema()};
const mira=new MutationObserver(tema);mira.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});matchMedia('(prefers-color-scheme:dark)').addEventListener('change',tema);tema();
if(cerrar){const b=$('logo');b.setAttribute('aria-label','Volver a METRIA');b.title='Volver a METRIA';b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';b.onclick=cerrar}else $('logo').onclick=()=>$('cero').click();
/* el lienzo entra entero, siempre con sus dos columnas; en el celular (menos de 560 px, o acostado) se acomoda en columna */
let real=false;const encaja=()=>{const W=caja.clientWidth,w=Math.min(W,document.documentElement.clientWidth);if(!w)return;const movil=w<560||(innerHeight<500&&matchMedia('(pointer:coarse)').matches);caja.classList.toggle('movil',movil);const L=$('lienzo');
  if(movil){if(vista!=='t'){vista='t';salida()}caja.style.height='';L.style.transform='';$('zoom').hidden=true;caja.classList.remove('real');return}
  const H=innerHeight,k=Math.min((w-12)/1440,(H-12)/1084),z=real?1:k,alto=cerrar?H:real?Math.min(H,1096):1084*k+12+(k<.6?36:0);caja.classList.toggle('real',real);caja.style.height=alto+'px';
  L.style.transform=`translate(${Math.max(real?0:6,(W-1440*z)/2)}px,${real?0:cerrar?Math.max(6,(alto-1084*z)/2):6}px) scale(${z})`;$('zoom').hidden=k>=.6&&!real;$('zoom').textContent=real?'Ver todo':'Agrandar'};
$('zoom').onclick=()=>{real=!real;encaja();caja.scrollTo(0,0)};
new ResizeObserver(encaja).observe(caja);addEventListener('resize',encaja);
set({},'vcc2 chicos');encaja();
return{el,S,set,enfocar:()=>$('t-vcc').focus()}}

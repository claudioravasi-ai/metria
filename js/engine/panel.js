/* ============================================================
   Panel de próximo control: un solo cálculo para VCC y VEDA.
   Junta lo que antes eran dos paneles: «¿te corresponde?» (síntomas, estudio previo, sangre oculta,
   familia; engine/colon.js y engine/veda.js) y «¿cuándo lo repito?» (lo que mostró el estudio;
   engine/vigilancia.js, más datos finos con su guía).
   Orden: 1) síntomas de alarma, 2) nunca se hizo el estudio, 3) plazo que puso el médico, 4) lo que mostró.
   No toca la pantalla ni guarda nada.
   ============================================================ */
import { evaluarAlta, evaluarBaja, sumarMeses, textoIntervalo, CATEGORIAS } from './vigilancia.js';
import { evaluarColon } from './colon.js';
import { evaluarVeda } from './veda.js';
import { agendaPaciente, agendaPanel, fechaLarga, hoyISO } from './agenda.js';

/* Los síntomas se contestan siempre, antes que nada: deciden la conducta por encima del calendario (pedido de Claudio, 27-12-2026) */
export const SINT={vcc:['sangre','habito','peso','anemia'],veda:['sangreAlta','tragar','vomitos','peso','anemia','dolor']};
export const SIN={vcc:'sinVcc',veda:'sinVeda'};
/** ¿Falta contestar los síntomas de ese estudio? */
export const faltaSint=(S,e)=>!S[SIN[e]]&&!SINT[e].some(k=>S[k]);
/** Marcar un síntoma saca el «no tengo ninguno», y al revés. Devuelve los cambios completos. */
export function cambioSint(o){
  const r={...o};
  for(const e of['vcc','veda']){if(o[SIN[e]])for(const k of SINT[e])r[k]=false;else if(SINT[e].some(k=>o[k]))r[SIN[e]]=false}
  return r}
export const BASE={sinVcc:false,sinVeda:false,est:'vcc',guia:'esge',edad:54,sexo:'F',ade:2,tam:6,alto:false,vello:false,ser:0,serTam:5,serDis:false,rese:'completa',bd:3,bt:3,bi:2,ciego:true,fam:'no',famEdad:65,famDos:false,sind:'no',eii:'no',ccr:false,
 bm:0,bc:0,dis:'sin',la:'no',ulc:false,kim:'0',olga:0,olgim:0,eggim:0,mi:false,hp:'no',famG:false,polG:'no',adeG:false,cir:'no',act:true,beta:false,spi:'no',cdh1:false,
 previaVcc:true,previaVeda:true,indVcc:0,indVeda:0,sangre:false,habito:false,peso:false,anemia:false,fit:'no',sangreAlta:false,tragar:false,vomitos:false,dolor:false,reflujo:'no',tabaco:false,obesidad:false,europea:false,famEso:false,baveno:'nose'};
const famAlto=S=>S.fam==='joven'||(S.fam!=='no'&&S.famDos);
/* ---------- reglas ---------- */
const it=(riesgo,meses,texto,guia,serie)=>({riesgo,meses,texto,guia,serie,nuevo:true});
export const kExt=S=>['C3','O1','O2','O3'].includes(S.kim);
export function vcc(S,fino){
  const mala=S.bd+S.bt+S.bi<6||Math.min(S.bd,S.bt,S.bi)<2,hay=S.ade+S.ser>0,may=Math.max(S.ade?S.tam:0,S.ser?S.serTam:0),frag=hay&&S.rese==='fragmentos';
  const b={preparacion:mala?'inadecuada':'adecuada',incompleta:!S.ciego,adenomas:S.ade,tamanoMax:S.ade?S.tam:0,displasiaAlta:S.ade>0&&S.alto,serrados:S.ser,serradoGrande:S.ser>0&&S.serTam>=10,serradoDisplasia:S.ser>0&&S.serDis,piecemeal:frag&&may>=20,sinResecar:hay&&S.rese==='sin',resecIncompleta:hay&&S.rese==='dudosa',lynch:S.sind==='lynch',poliposis:S.sind==='pol',eii:!fino&&S.eii!=='no',...(S.ccr?{cirugia:null}:{}),familiarCCR:!fino&&S.fam!=='no'};
  let l=evaluarBaja(b,{edad:S.edad});
  if(frag&&may<20)l.push({riesgo:'bajo',meses:null,texto:'En fragmentos con menos de 20 mm: la guía no adelanta el control. Lo define tu médico.',guia:'ESGE 2020'});
  if(!fino)return l;
  if(S.guia==='us'&&hay&&!b.sinResecar&&!b.resecIncompleta&&!b.piecemeal){
    const g='USMSTF 2020',avz=S.ade>0&&(S.tam>=10||S.alto||S.vello),sa=S.ser>0&&(S.serTam>=10||S.serDis),n=Math.max(S.ade,S.ser);let x;
    if(avz||sa||n>=5)x=it('alto',36,`${avz?(S.vello&&S.tam<10&&!S.alto?'Adenoma con componente velloso':'Adenoma avanzado'):sa?'Serrado grande o con displasia':'De 5 a 10 pólipos'}: a los 3 años.`,g,[36,60,60]);
    else if(n>=3)x=it('intermedio',36,'De 3 a 4 pólipos chicos: entre los 3 y los 5 años. La fecha es la más temprana.',g,[36,60]);
    else if(S.ser)x=it('bajo',60,'1 o 2 serrados chicos: entre los 5 y los 10 años. La fecha es la más temprana.',g,[60]);
    else x=it('bajo',84,'1 o 2 adenomas chicos: entre los 7 y los 10 años. La fecha es la más temprana.',g,[84]);
    l=l.filter(q=>!/^Pólipos de (alto|bajo) riesgo/.test(q.texto));if(S.ade===10)l=l.map(q=>q.texto.startsWith('10 o más adenomas')?{...q,meses:null,serie:null,texto:'10 adenomas: además, consulta genética para descartar poliposis.',guia:'ESGE 2020'}:q);if(S.ade<=10)l.push(x)}
  if(famAlto(S))l.push(it('intermedio',60,'Familiar directo con cáncer antes de los 60, o dos familiares: cada 5 años.','USMSTF 2017',[60,60]));
  else if(S.fam!=='no')l.push(it('bajo',null,'Un familiar directo de 60 años o más: empieza a los 40, pero con el plazo de cualquier persona.','USMSTF 2017'));
  if(S.eii!=='no'){const[m,r,t]={bajo:[60,'intermedio','riesgo bajo: cada 5 años (la guía británica de 2025 prefiere cada 3; lo define tu médico)'],medio:[24,'alto','riesgo intermedio: cada 2 a 3 años. La fecha es la más temprana'],alto:[12,'alto','riesgo alto: todos los años']}[S.eii];l.push(it(r,m,`Colitis ulcerosa o Crohn del colon, ${t}.`,'ECCO 2023',Array(Math.floor(120/m)).fill(m)))}
  return l}
export function veda(S,fino){
  const ol=Math.max(S.olga,fino?S.olgim:0),ext=kExt(S)||(fino&&S.eggim>=5),a={barrett:S.bm>0,barrettM:S.bm,barrettC:S.bc,barrettDisplasia:S.dis,esofagitis:S.la,ulceraGastrica:S.ulc,olga:ol,atrofia:ext?'extensa':S.kim!=='0'||(fino&&(S.eggim>0||S.mi))?'antro':null,miIncompleta:S.mi,familiarGastrico:S.famG,hpPersistente:S.hp==='per',hp:S.hp!=='no',poliposGastricos:S.adeG?'adenoma':S.polG!=='no'?'hiperplasicos':'no',hiperplasicos:{tamano:S.polG==='grande'?12:5,cantidad:1}};
  let l=evaluarAlta(a,{edad:S.edad});if(!fino)return l;
  if(S.cir!=='no'){const m=S.cir==='sin'?(S.act?24:36):(S.act?12:24);l.push(S.beta?it('bajo',null,'Cirrosis con betabloqueante: no hace falta la endoscopía para buscar várices.','AASLD 2024 · BSG 2026'):it(S.cir==='sin'?'intermedio':'alto',m,`Cirrosis ${S.cir==='sin'?'sin várices':'con várices chicas'}, causa ${S.act?'activa':'controlada'}, sin betabloqueante: ${m===12?'al año':`a los ${m/12} años`}. Si está descompensada, todos los años.`,'AASLD 2024 · BSG 2026',Array(Math.floor(120/m)).fill(m)))}
  if(S.spi!=='no'){const m={1:60,2:36,3:12,4:6}[S.spi];l.push(it(m<=12?'alto':'intermedio',m,`Poliposis familiar, Spigelman ${{1:'0 o I',2:'II',3:'III',4:'IV'}[S.spi]}: ${textoIntervalo(m).toLowerCase()}${m===6?', y evaluar cirugía':''}.`,'ESGE 2019',Array(Math.min(12,Math.floor(120/m))).fill(m)))}
  if(S.sind==='lynch')l.push(it('intermedio',24,'Síndrome de Lynch: endoscopía alta cada 2 a 4 años, desde los 30 a 40. La fecha es la más temprana. Si la mutación es PMS2, en general no hace falta.','NCCN 2025',[24,24,24,24,24]));
  if(S.sind==='pol'&&S.spi==='no')l.push(it('intermedio',60,'Poliposis familiar: nunca más de 5 años. Con el grado de Spigelman (abajo) el plazo sale justo.','ESGE 2019',[60,60]));
  if(S.cdh1)l.push(it('muy-alto',0,'Mutación CDH1: el seguimiento lo hace un centro de referencia, junto con genética. Pedí la consulta ahora.','Centro especializado'));
  if(l.length>1)l=l.filter(x=>!x.texto.startsWith('Endoscopia alta sin hallazgos'));
  return l}
export const sacar=l=>{const c=l.filter(x=>Number.isFinite(x.meses)),m=c.sort((a,b)=>a.meses-b.meses||CATEGORIAS[b.riesgo].orden-CATEGORIAS[a.riesgo].orden)[0]||null;return{l,m,meses:m?m.meses:null,riesgo:l.reduce((r,x)=>CATEGORIAS[x.riesgo].orden>CATEGORIAS[r].orden?x.riesgo:r,'bajo')}};

/* ---------- un solo resultado ---------- */
export const NOM={vcc:'Colonoscopía',veda:'Endoscopía alta'};
const anios=n=>`${n} ${n===1?'año':'años'}`;
const paraColon=S=>({sexo:S.sexo,edad:S.edad,previa:false,resultado:'nose',intervaloIndicado:null,condicion:S.ccr?'ccr':S.sind!=='no'?'sindrome':S.eii!=='no'?'eii':'ninguna',perdidaPeso:S.peso,cambioHabito:S.habito,sangreMoco:S.sangre,anemia:S.anemia,fit:S.fit,familiar:S.fam==='no'?'ninguno':'1',familiares1:S.famDos?2:1,edadFamiliar:S.famEdad});
const paraVeda=(S,condicion)=>({sexo:S.sexo,edad:S.edad,previa:false,intervaloIndicado:null,condicion,sangreAlta:S.sangreAlta,tragar:S.tragar,vomitos:S.vomitos,perdidaPeso:S.peso,anemia:S.anemia,dolor:S.dolor,reflujo:S.reflujo,tabaco:S.tabaco,obesidad:S.obesidad,europea:S.europea,familiarEsofago:S.famEso,familiarGastrico:S.famG,betabloqueante:S.beta,baveno:S.baveno});
/* sin estudio previo puede haber más de una condición: gana la que lo pide antes y se suman los motivos */
function primeraVeda(S){
  const c=[S.cdh1&&'cdh1',S.cir!=='no'&&'cirrosis',S.sind==='lynch'&&'lynch',S.sind==='pol'&&'paf'].filter(Boolean),l=(c.length?c:['ninguna']).map(k=>evaluarVeda(paraVeda(S,k))).sort((a,b)=>b.valor-a.valor);
  return{...l[0],motivos:[...new Set(l.flatMap(x=>x.motivos))].slice(0,5)}}
export const alarma=(S,e)=>S.peso||S.anemia||(e==='vcc'?S.sangre||S.habito||S.fit==='pos':S.sangreAlta||S.tragar||S.vomitos);
const COLOR={no:'bajo',screening:'cielo',consulta:'cielo',programada:'intermedio',rapida:'muy-alto'};

/** @returns {tipo:'fecha'|'ya'|'consulta'|'nada'|'guardia', fecha, frase, sub, plazo, ficha:[texto,color], motivos:[{texto,guia,nuevo}], hitos:[fechas], ag} */
export function resolver(S,e,hoy=hoyISO()){
  const U=e.toUpperCase(),previa=e==='vcc'?S.previaVcc:S.previaVeda,ind=e==='vcc'?S.indVcc:S.indVeda;
  if(alarma(S,e)||!previa){
    const r=e==='vcc'?evaluarColon(paraColon(S)):primeraVeda(S),ag=agendaPaciente(r.cuando,{sigla:U,edad:S.edad},hoy)||null,guardia=/^Andá a la guardia/.test(r.cuando),t=guardia?'guardia':!ag?'nada':ag.tipo==='control'||ag.tipo==='fit'?'fecha':ag.tipo==='turno'?'ya':'consulta';
    return{tipo:t,fecha:t==='fecha'?ag.fecha:null,frase:r.cuando,sub:/^Ninguno/.test(r.estudio)?r.categoria.nombre:r.estudio,plazo:t==='fecha'?r.cuando:t==='nada'?'Sin fecha':t==='guardia'?'Ahora':'Ya',ficha:[r.categoria.corto,COLOR[r.categoria.id]],motivos:r.motivos.map(texto=>({texto,guia:''})),hitos:t==='fecha'?[ag.fecha]:[],ag}}
  const f=sacar(e==='vcc'?vcc(S,true):veda(S,true)),urg=f.meses===0;let meses=f.meses,l=[...f.l].sort((a,b)=>(b===f.m)-(a===f.m)),serie=(f.m&&f.m.serie)||[meses];
  if(ind&&!urg){meses=ind*12;serie=[meses];l=[{texto:`Tu médico te indicó repetirla a los ${anios(ind)}: ese plazo manda sobre los de las guías.${f.meses!==null&&f.meses<meses?` Ojo: con lo que marcaste, la guía la pide ${textoIntervalo(f.meses).toLowerCase()}. Consultalo.`:''}`,guia:'Plazo indicado',riesgo:'bajo'},...l]}
  if(e==='veda'){
    if(S.dolor)l.unshift({texto:'Tenés molestias de estómago que no se van: consultá, sin esperar la fecha del control. Tu médico ve si hace falta repetirla o cambiar el tratamiento.',guia:'ACG 2017'});
    if(S.reflujo!=='no'&&!S.bm&&!['C','D'].includes(S.la))l.push({texto:'El reflujo por sí solo no pide repetir la endoscopía si la anterior no mostró Barrett ni esofagitis grave. Si no mejora con el tratamiento, consultá.',guia:'ACG 2022'})}
  if(e==='vcc'&&S.fit==='neg')l.push({texto:'El test de sangre oculta negativo no reemplaza el control con colonoscopía.',guia:'USMSTF 2020'});
  const motivos=l.map(x=>({texto:x.texto,guia:x.guia,nuevo:x.nuevo})),ficha=[CATEGORIAS[f.riesgo].nombre,f.riesgo];
  if(meses===null&&e==='veda'&&S.dolor)return{tipo:'consulta',fecha:null,frase:'Consultá con tu médico',sub:'Por las molestias que no se van',plazo:'Ya',ficha:['Con síntomas','intermedio'],motivos,hitos:[],ag:null};
  if(meses===null)return{tipo:'nada',fecha:null,frase:`No hace falta repetir la ${U}`,sub:'Solo si aparecen síntomas',plazo:'Sin control',ficha,motivos,hitos:[],ag:null};
  const fecha=sumarMeses(S.fecha,meses),ag=agendaPanel(fecha,U,hoy);
  if(urg)return{tipo:'ya',fecha:null,frase:`${U}: actuar ahora`,sub:'Resolver sin esperar',plazo:'Ahora',ficha,motivos,hitos:[],ag};
  if(fecha<=hoy)return{tipo:'ya',fecha:null,frase:`${U}: ya te toca`,sub:`Te tocaba el ${fechaLarga(fecha)}`,plazo:'Ya te toca',ficha,motivos,hitos:[],ag};
  const hitos=[];let s=0;for(const y of serie){s+=y;if(s>120)break;hitos.push(sumarMeses(S.fecha,s))}
  return{tipo:'fecha',fecha,frase:`Próxima ${U} ${textoIntervalo(meses).toLowerCase()}`,sub:fechaLarga(fecha),plazo:textoIntervalo(meses),ficha,motivos,hitos,ag}}

/** Lo que usa la pantalla: sin los síntomas contestados no hay fecha. El test de sangre oculta positivo no espera. */
export const resolverPanel=(S,e,hoy=hoyISO())=>faltaSint(S,e)&&!alarma(S,e)?{tipo:'falta',fecha:null,frase:'Primero: ¿tenés síntomas?',sub:'Es obligatorio: los síntomas deciden antes que el calendario',plazo:'Falta contestar',ficha:['Falta un dato','cielo'],motivos:[{texto:`Contestá los síntomas de la ${e.toUpperCase()}. Si tenés alguno, la conducta la marca el síntoma y no la fecha del control. Si no tenés, tocá «No tengo ninguno».`,guia:''}],hitos:[],ag:null}:resolver(S,e,hoy);

/** VEDA + VCC: si caen a 6 meses o menos, conviene hacerlas juntas en la fecha más temprana (mismo criterio que Seguimiento). */
export function juntar(v,c,hoy=hoyISO()){
  const ya=x=>x.tipo==='ya',S='VEDA + VCC',dif=v.fecha&&c.fecha?Math.abs((new Date(v.fecha)-new Date(c.fecha))/2629800000):null;
  if(v.tipo==='guardia')return{juntas:false,frase:v.frase,sub:'Después se programan los controles',ags:[]};
  if(ya(v)&&ya(c))return{juntas:true,ya:true,frase:'VEDA y VCC: las dos ya te tocan',sub:'Pedí un solo turno para las dos',ags:[agendaPanel(hoy,S,hoy)]};
  if(dif!==null&&dif<=6){const fecha=v.fecha<c.fecha?v.fecha:c.fecha;return{juntas:true,fecha,frase:'VEDA y VCC juntas',sub:fechaLarga(fecha),ags:[agendaPanel(fecha,S,hoy)]}}
  const t=(x,u)=>`${u}: ${x.tipo==='fecha'?fechaLarga(x.fecha).replace(/^\d+ de /,''):x.tipo==='nada'?'sin control':'ya'}`;
  return{juntas:false,frase:`${t(v,'VEDA')} · ${t(c,'VCC')}`,sub:v.tipo==='nada'||c.tipo==='nada'?'Solo una tiene control':'Van en fechas distintas',ags:[v.ag,c.ag].filter(Boolean)}}

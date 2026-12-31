(function(){
"use strict";
var $=function(id){return document.getElementById(id);};
var eur=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"});
var MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
var COLORES=[["c1","Azul"],["c2","Naranja"],["c3","Aguamarina"],["c4","Amarillo"],["c5","Rosa"],["c6","Verde"],["c7","Violeta"],["c8","Rojo"]];
var K="mis-sobres-app-v1",KT="mis-sobres-tema";
var S={sobres:[],movs:[],cfg:{inicio:null,cobro:425,rapidos:[]},cola:[],url:"",sinc:0,
       tipo:"gasto",ultimo:null,ciclo:null,confirm:null,subiendo:false,fallo:false,
       imp:{mov:"",tr:"",sal:""},pro:null,colaPro:[],vistos:{},proEstado:"",editando:null,fijosHechos:[],fijEdit:[],parteTocada:false,salPersona:"",trModo:"mover",trSobre:null,rapEdit:[]};

/* ---------- fechas: el mes empieza el antepenúltimo día ---------- */
function pad(n){return n<10?"0"+n:""+n;}
function hoyStr(){var d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
/* Antepenúltimo día laborable (de lunes a viernes) del mes. */
function diaCobro(y,m){var d=new Date(y,m+1,0).getDate(),n=0;for(;d>0;d--){var w=new Date(y,m,d).getDay();if(w!==0&&w!==6&&++n===3)return d;}return 1;}
function idxAuto(str){var p=str.split("-"),y=+p[0],m=+p[1]-1,d=+p[2];return y*12+m-(d>=diaCobro(y,m)?0:1);}
function inicioAuto(idx){var y=Math.floor(idx/12),m=idx%12;return y+"-"+pad(m+1)+"-"+pad(diaCobro(y,m));}
function addDias(str,n){var p=str.split("-"),d=new Date(+p[0],+p[1]-1,+p[2]+n);return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
/* El mes nuevo SOLO empieza cuando pulsas «He cobrado». Hasta entonces sigues en el mes anterior. */
function cobros(){return (S.cfg&&S.cfg.cobros)||{};}
function base(){return S.cfg&&typeof S.cfg.inicio==="number"?S.cfg.inicio:idxAuto(hoyStr());}
function claveCobro(fecha){return idxDe(fecha)+1;}
function inicioDe(k){var c=cobros();if(c[k])return c[k];return inicioAuto(k);}
function idxDe(str){var b=base(),c=cobros();if(str<inicioAuto(b))return Math.min(idxAuto(str),b-1);var k=b;while(c[k+1]&&str>=c[k+1])k++;return k;}
function cobrado(k){return k<=base()||!!cobros()[k];}
function corto(str){var p=str.split("-");return (+p[2])+" "+MES[+p[1]-1];}
function antes(str){var p=str.split("-"),d=new Date(+p[0],+p[1]-1,+p[2]-1);return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function diasHasta(str){var p=str.split("-"),a=new Date(+p[0],+p[1]-1,+p[2]),h=new Date();h=new Date(h.getFullYear(),h.getMonth(),h.getDate());return Math.round((a-h)/864e5);}
function mesCorto(idx){var p=inicioDe(idx+1).split("-");return MES[+p[1]-1];}
function num(v){var n=parseFloat(String(v==null?"":v).replace(/\s|€/g,"").replace(",","."));return isFinite(n)?Math.round(n*100)/100:NaN;}
function r2(n){return Math.round(n*100)/100;}
function uid(p){return p+Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function ahora(){return idxDe(hoyStr());}
function color(s){return "var(--"+(s&&s.color?s.color:"c1")+")";}

/* ---------- limpieza de datos ---------- */
function limpiaSobres(l){
  var out=(Array.isArray(l)?l:[]).filter(function(x){return x&&x.id;}).map(function(x){return {
    id:String(x.id),nombre:String(x.nombre||"Sobre"),tipo:["ahorro","viaje","cerrado","cartera"].indexOf(x.tipo)>=0?x.tipo:"gasto",orden:+x.orden||0,
    cambios:(Array.isArray(x.cambios)?x.cambios:[]).filter(function(c){return c&&typeof c.c==="number"&&typeof c.m==="number";}).map(function(c){return {c:c.c,m:c.m};}),
    color:/^c[1-8]$/.test(x.color)?x.color:"",meta:+x.meta>0?+x.meta:0,metaNombre:String(x.metaNombre||""),
    etiquetas:(Array.isArray(x.etiquetas)?x.etiquetas:[]).map(String).filter(Boolean).slice(0,12)};}).sort(function(a,b){return a.orden-b.orden;});
  out.forEach(function(s,i){if(!s.color)s.color=COLORES[i%8][0];});
  return out;
}
function limpiaMovs(l){return (Array.isArray(l)?l:[]).filter(function(x){return x&&x.id;}).map(function(x){
  var t=["gasto","ingreso","traspaso","colchon","saldo","ajuste"].indexOf(x.tipo)>=0?x.tipo:"gasto";
  return {id:String(x.id),tipo:t,importe:+x.importe||0,sobre:String(x.sobre||""),destino:String(x.destino||""),nota:String(x.nota||""),etiqueta:String(x.etiqueta||""),
    fecha:/^\d{4}-\d{2}-\d{2}$/.test(x.fecha)?x.fecha:hoyStr(),ts:+x.ts||0,extra:x.extra&&typeof x.extra==="object"&&!Array.isArray(x.extra)?x.extra:{}};});}
function limpiaRapidos(l){return (Array.isArray(l)?l:[]).filter(function(x){return x&&x.nombre&&+x.importe>0&&x.sobre;}).map(function(x){return {id:String(x.id||uid("r")),nombre:String(x.nombre),importe:r2(+x.importe),sobre:String(x.sobre),etiqueta:String(x.etiqueta||"")};}).slice(0,12);}
function limpiaFijos(l){return (Array.isArray(l)?l:[]).filter(function(x){return x&&x.nombre&&+x.importe>0&&x.sobre&&+x.dia>=1&&+x.dia<=31;}).map(function(x){return {id:String(x.id||uid("f")),nombre:String(x.nombre),importe:r2(+x.importe),sobre:String(x.sobre),dia:Math.round(+x.dia)};}).slice(0,20);}
function limpiaCfg(c,prev){prev=prev||S.cfg;c=c||{};return {inicio:typeof c.inicio==="number"?c.inicio:prev.inicio,cobro:typeof c.cobro==="number"?c.cobro:prev.cobro,
  rapidos:Array.isArray(c.rapidos)?limpiaRapidos(c.rapidos):(prev.rapidos||[]),fijos:Array.isArray(c.fijos)?limpiaFijos(c.fijos):(prev.fijos||[]),cobros:limpiaCobros(c.cobros!==undefined?c.cobros:prev.cobros),reparto:limpiaReparto(c.reparto!==undefined?c.reparto:prev.reparto),
  suma:Array.isArray(c.suma)?c.suma.map(String).slice(0,50):(c.suma===undefined&&Array.isArray(prev.suma)?prev.suma:null)};}
function limpiaReparto(o){var r={};if(o&&typeof o==="object"&&!Array.isArray(o))Object.keys(o).forEach(function(k){var v=+o[k];if(v>0&&v<=100)r[k]=r2(v);});return r;}
function limpiaCobros(o){var r={};if(o&&typeof o==="object"&&!Array.isArray(o))Object.keys(o).forEach(function(k){if(/^\d+$/.test(k)&&/^\d{4}-\d{2}-\d{2}$/.test(o[k]))r[k]=o[k];});return r;}

/* ---------- guardar en el dispositivo ---------- */
function grabar(){try{localStorage.setItem(K,JSON.stringify({sobres:S.sobres,movs:S.movs,cfg:S.cfg,cola:S.cola,url:S.url,sinc:S.sinc,ultimo:S.ultimo,fijosHechos:S.fijosHechos,pro:S.pro,colaPro:S.colaPro,vistos:Object.keys(S.vistos)}));}catch(e){}}
function cargar(){
  var c=null;try{c=JSON.parse(localStorage.getItem(K)||"null");}catch(e){}
  if(c&&Array.isArray(c.sobres)){
    S.sobres=limpiaSobres(c.sobres);S.movs=limpiaMovs(c.movs);S.cola=Array.isArray(c.cola)?c.cola:[];
    S.url=typeof c.url==="string"?c.url:"";S.sinc=+c.sinc||0;S.ultimo=c.ultimo||null;
    S.cfg=limpiaCfg(c.cfg,{inicio:ahora(),cobro:425,rapidos:[],fijos:[]});S.fijosHechos=Array.isArray(c.fijosHechos)?c.fijosHechos.slice(-200):[];
    S.pro=c.pro&&c.pro.uid&&c.pro.key?c.pro:null;S.colaPro=Array.isArray(c.colaPro)?c.colaPro:[];
    S.vistos={};(Array.isArray(c.vistos)?c.vistos:[]).forEach(function(o){S.vistos[o]=1;});
  }else{
    var n=ahora();S.cfg={inicio:n,cobro:425,rapidos:[],fijos:[]};
    S.sobres=limpiaSobres([["comida","Comida","gasto",100],["transporte","Transporte","gasto",75],["para-mi","Para mí","gasto",100],["ahorro-intocable","Ahorro intocable","ahorro",100],["ahorro-material","Ahorro material","ahorro",50]]
      .map(function(x,i){return {id:x[0],nombre:x[1],tipo:x[2],orden:i+1,cambios:[{c:n,m:x[3]}]};}));
    grabar();
  }
}

/* ---------- cambios: se aplican aquí al instante y se ponen en cola para la hoja ---------- */
function aplicar(op){
  if(op.t==="add"){if(!S.movs.some(function(m){return m.id===op.mov.id;}))S.movs.push(limpiaMovs([op.mov])[0]);}
  else if(op.t==="del"){S.movs=S.movs.filter(function(m){return m.id!==op.id;});}
  else if(op.t==="sobres"){S.sobres=limpiaSobres(op.sobres);}
  else if(op.t==="cfg"){S.cfg=limpiaCfg(op.cfg);}
  else if(op.t==="snap"){S.sobres=limpiaSobres(op.sobres);S.movs=limpiaMovs(op.movs);S.cfg=limpiaCfg(op.cfg,{inicio:ahora(),cobro:425,rapidos:[],fijos:[]});}
}
function hacer(op){hacerVarios([op]);}
function hacerVarios(ops){ops.forEach(function(op){op.oid=uid("o");aplicar(op);S.cola.push(op);if(S.pro){S.vistos[op.oid]=1;S.colaPro.push(op);}});grabar();pintar();subir();Pro.enviar();}
function subir(){
  if(!S.url||S.subiendo)return;
  if(navigator.onLine===false){aviso();return;}
  S.subiendo=true;aviso();
  var envio=S.cola.slice(),cuerpo={ops:envio,init:S.sinc?null:{sobres:S.sobres,cfg:S.cfg}};
  var ctl=typeof AbortController==="function"?new AbortController():null,t=setTimeout(function(){if(ctl)ctl.abort();},20000),bien=false;
  fetch(S.url,{method:"POST",body:JSON.stringify(cuerpo),redirect:"follow",signal:ctl?ctl.signal:undefined})
    .then(function(r){return r.json();})
    .then(function(d){
      if(!d||!d.ok)throw new Error("respuesta");
      var ids={};envio.forEach(function(o){ids[o.oid]=1;});
      S.cola=S.cola.filter(function(o){return !ids[o.oid];});
      if(S.pro){
        /* Con Pro, la verdad está en la sincronización cifrada: de la hoja solo se traen los pagos del atajo del iPhone. */
        var nuevos=limpiaMovs(d.movs).filter(function(m){return /^ap-/.test(m.id)&&!S.movs.some(function(x){return x.id===m.id;});});
        if(nuevos.length)setTimeout(function(){hacerVarios(nuevos.map(function(m){return {t:"add",mov:m};}));},0);
      }else{
        var ss=limpiaSobres(d.sobres);if(ss.length)S.sobres=ss;
        S.movs=limpiaMovs(d.movs);
        if(d.cfg&&typeof d.cfg.inicio==="number")S.cfg=limpiaCfg(d.cfg);
        S.cola.forEach(aplicar);
      }
      S.sinc=Date.now();S.fallo=false;bien=true;grabar();pintar();aplicarFijos();
    })
    .catch(function(){S.fallo=true;})
    .then(function(){clearTimeout(t);S.subiendo=false;aviso();if(bien&&S.cola.length)subir();});
}
function aviso(){
  var n=S.cola.length,t="";
  if(!S.url)t="Guardando solo en este dispositivo. Para guardar también en Drive, pulsa «Ajustar sobres» y pega la dirección de tu hoja.";
  else if(S.subiendo)t=n?"Subiendo "+n+(n===1?" cambio":" cambios")+" a tu hoja…":"";
  else if(n)t="Sin conexión con la hoja. "+n+(n===1?" cambio guardado aquí; se subirá solo.":" cambios guardados aquí; se subirán solos.");
  else if(S.fallo)t="Sin conexión con la hoja. Ves lo último guardado en este dispositivo.";
  $("status").textContent=t;
}

/* ---------- cálculo ---------- */
function primero(){var c=typeof S.cfg.inicio==="number"?S.cfg.inicio:ahora();return Math.min(c,ahora());}
function mensualEn(s,idx){var c=(s.cambios||[]).slice().sort(function(a,b){return a.c-b.c;});if(!c.length)return 0;var v=c[0].m;for(var i=0;i<c.length;i++){if(c[i].c<=idx)v=c[i].m;}return v;}
/* Datos de un sobre en el mes k: asignado, gastado, añadido, movido y colchón usado. */
function delMes(s,k){
  var r={asig:k>=primero()?mensualEn(s,k):0,g:0,i:0,tin:0,tout:0,c:0,aj:0,sa:0,pr:0,gs:0,is:0,tis:0,tos:0};
  S.movs.forEach(function(m){
    if(idxDe(m.fecha)!==k)return;
    var ex=m.extra||{};
    if(m.tipo==="traspaso"){if(m.sobre===s.id){if(ex.sobDe)r.tos+=m.importe;else r.tout+=m.importe;}if(m.destino===s.id){if(ex.sobA)r.tis+=m.importe;else r.tin+=m.importe;}return;}
    if(m.sobre!==s.id)return;
    if(ex.sob&&m.tipo==="gasto"){r.gs+=m.importe;return;}
    if(ex.sob&&m.tipo==="ingreso"){r.is+=m.importe;return;}
    if(m.tipo==="saldo"){r.pr+=efectoSobre(m);return;}
    if(m.tipo==="gasto")r.g+=m.importe;else if(m.tipo==="ingreso")r.i+=m.importe;else if(m.tipo==="colchon")r.c+=m.importe;else if(m.tipo==="ajuste"){if(m.extra&&m.extra.sobrante)r.sa+=m.importe;else r.aj+=m.importe;}
  });
  r.disp=r.asig+r.i+r.aj+r.pr+r.tin-r.tout+r.c;r.queda=r.disp-r.g;
  r.sx=r.sa+r.is-r.gs+r.tis-r.tos; /* lo que cambian los sobrantes este mes, sin tocar lo del mes */
  return r;
}
function calc(s){
  var now=ahora(),ini=primero(),total=0,cur=null;
  for(var k=ini;k<=now;k++){var d=delMes(s,k);total+=d.asig+d.i+d.aj+d.sx+d.pr+d.tin-d.tout-d.g;if(k===now)cur=d;}
  return {mes:cur.asig,disp:cur.disp,gastado:cur.g,queda:cur.queda,total:total,colchon:total-cur.queda};
}
function porTipo(t){return S.sobres.filter(function(s){return s.tipo===t;});}
function sobrePorId(id){for(var i=0;i<S.sobres.length;i++)if(S.sobres[i].id===id)return S.sobres[i];return null;}
function nombreSobre(id){var s=sobrePorId(id);return s?s.nombre:"Sobre borrado";}
/* Cuentas con amigos: + te debe, − le debes. Solo tu parte cuenta como gasto en los sobres. */
function clavePersona(n){return String(n||"").trim().toLowerCase();}
/* Cómo cambia lo que te deben (+) o debes (−) con cada movimiento con un amigo */
function efectoCuenta(m){var d=(m.extra||{}).dir;return d==="pago"||d==="presto"?m.importe:d==="ajuste"?m.importe:-m.importe;}
/* Préstamos: el dinero sale de (o entra en) un sobre */
function efectoSobre(m){var d=(m.extra||{}).dir;return d==="presto"?-m.importe:d==="recibo"?m.importe:0;}
function cuentas(){
  var map={};
  S.movs.forEach(function(m){
    var e=m.extra||{},p=null,d=0;
    var lista=[];
    if(m.tipo==="gasto"&&e.comp&&e.comp.persona){
      var ps=Array.isArray(e.comp.personas)&&e.comp.personas.length?e.comp.personas:[e.comp.persona];
      if(e.comp.pago==="yo"){d=((+e.comp.total||0)-m.importe)/ps.length;ps.forEach(function(x){lista.push([x,d]);});}
      else lista.push([e.comp.persona,-m.importe]);
    }
    else if(m.tipo==="saldo"&&e.persona)lista.push([e.persona,efectoCuenta(m)]);
    else return;
    lista.forEach(function(it){
      var k=clavePersona(it[0]);if(!k)return;
      if(!map[k])map[k]={nombre:String(it[0]).trim(),saldo:0};
      map[k].saldo+=it[1];
    });
  });
  return Object.keys(map).map(function(k){var x=map[k];x.saldo=r2(x.saldo);return x;}).sort(function(a,b){return Math.abs(b.saldo)-Math.abs(a.saldo);});
}
/* Gastos fijos: se apuntan solos en el mes actual cuando llega su día. */
function fechaFijo(k,dia){
  var p=inicioDe(k).split("-"),y=+p[0],m=+p[1]-1,d0=+p[2];
  if(dia<d0){m++;if(m>11){m=0;y++;}}
  var ult=new Date(y,m+1,0).getDate();
  return y+"-"+pad(m+1)+"-"+pad(Math.min(dia,ult));
}
function aplicarFijos(){
  var k=ahora(),hoy=hoyStr(),ops=[];
  if(k<primero())return;
  (S.cfg.fijos||[]).forEach(function(f){
    if(!sobrePorId(f.sobre))return;
    var fe=fechaFijo(k,f.dia),id="fijo-"+f.id+"-"+k;
    if(fe>hoy||S.fijosHechos.indexOf(id)>=0||S.movs.some(function(m){return m.id===id;}))return;
    S.fijosHechos.push(id);
    ops.push({t:"add",mov:{id:id,tipo:"gasto",importe:f.importe,sobre:f.sobre,sobreNombre:nombreSobre(f.sobre),nota:f.nombre,etiqueta:"",fecha:fe,ts:Date.now(),extra:{fijo:f.id}}});
  });
  if(ops.length){hacerVarios(ops);toast(ops.length===1?"Gasto fijo apuntado: "+ops[0].mov.nota:ops.length+" gastos fijos apuntados");}
}
function finTxt(k){return k>=ahora()?"hoy":corto(antes(inicioDe(k+1)));}
function diasRestantes(){return Math.max(1,diasHasta(inicioDe(ahora()+1)));}

/* ---------- pintar ---------- */
function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
/* Los sobrantes de cada sobre funcionan como un sobre más: su valor en los formularios es "sob:<id>" */
function esSob(v){return /^sob:/.test(v||"");}
function idSob(v){return String(v||"").replace(/^sob:/,"");}
function nomSob(id,sob){return (sob?"Sobrantes · ":"")+nombreSobre(id);}
function pintar(){
  var gasto=porTipo("gasto"),ahorro=porTipo("ahorro"),tot=0,tAh=0,dias=diasRestantes();
  var lg=$("lGasto");lg.textContent="";
  if(!S.sobres.length)lg.appendChild(el("div","card","Todavía no hay sobres. Pulsa «Ajustar sobres» para crear el primero."));
  gasto.forEach(function(s){
    var c=calc(s);tot+=c.queda;
    var card=el("div","card sobre");card.style.borderLeftColor=color(s);
    var r=el("div","row");
    r.appendChild(el("span","name",s.nombre));
    r.appendChild(el("span","amt num"+(c.queda<0?" neg":""),eur.format(c.queda)));card.appendChild(r);
    var frac=c.disp>0?Math.max(0,Math.min(1,c.queda/c.disp)):0;
    var st=c.queda<0?"over":(frac<0.25?"low":"");
    var bar=el("div","bar "+st),fill=el("i");fill.style.width=(c.queda<0?100:frac*100)+"%";bar.appendChild(fill);card.appendChild(bar);
    var meta=el("div","meta");
    meta.appendChild(el("span","num","Gastado "+eur.format(c.gastado)+" de "+eur.format(c.disp)));
    if(st==="over")meta.appendChild(el("span","pill over","Te pasaste "+eur.format(-c.queda)));
    else if(st==="low")meta.appendChild(el("span","pill low","Queda poco"));
    card.appendChild(meta);
    if(c.queda>0)card.appendChild(el("div","meta num","Puedes gastar ≈ "+eur.format(r2(c.queda/dias))+" al día"));
    lg.appendChild(card);
  });
  pintarViajes();
  var la=$("lAhorro");la.textContent="";
  if(gasto.length){
    var tSob=0,ls=$("lSob");ls.textContent="";var tot2=$("sobTotal");tot2.classList.remove("neg");
    gasto.forEach(function(s){
      var c=calc(s);tSob+=c.colchon;
      var card=el("div","card sobre sobcard");card.style.borderLeftColor=color(s);
      var r=el("div","row");r.appendChild(el("span","name",s.nombre));
      r.appendChild(el("span","amt num"+(c.colchon<0?" neg":""),eur.format(c.colchon)));card.appendChild(r);
      card.appendChild(el("span","meta","Sobrantes de "+s.nombre));
      var bs=el("div","sobbtns");
      [["− Gasto","Gastar de los sobrantes de "+s.nombre,function(){abrirMov("gasto","sob:"+s.id);}],
       ["+ Añadir","Añadir dinero a los sobrantes de "+s.nombre,function(){abrirMov("ingreso","sob:"+s.id);}],
       ["⇄ Mover","Mover dinero de los sobrantes de "+s.nombre,function(){abrirTr("mover","sob:"+s.id);}]].forEach(function(x){
        var b=el("button","btn small",x[0]);b.type="button";b.setAttribute("aria-label",x[1]);b.addEventListener("click",x[2]);bs.appendChild(b);});
      if(c.colchon>=0.01){var bu=el("button","btn small","Usar este mes");bu.type="button";bu.setAttribute("aria-label","Pasar sobrantes de "+s.nombre+" a este mes");bu.addEventListener("click",function(){abrirTr("colchon",s.id);});bs.appendChild(bu);}
      card.appendChild(bs);ls.appendChild(card);
    });
    tot2.textContent=eur.format(tSob);if(tSob<0)tot2.classList.add("neg");
    tAh+=tSob;
  }
  $("secSob").hidden=!gasto.length;
  ahorro.forEach(function(s){
    var c=calc(s);tAh+=c.total;
    var card=el("div","card sobre");card.style.borderLeftColor=color(s);
    card.appendChild(el("span","name",s.nombre));
    card.appendChild(el("span","amt num"+(c.total<0?" neg":""),eur.format(c.total)));
    if(s.meta>0){
      var f=Math.max(0,Math.min(1,c.total/s.meta));
      var bar=el("div","bar meta"),fill=el("i");fill.style.width=(f*100)+"%";bar.appendChild(fill);card.appendChild(bar);
      card.appendChild(el("span","meta num",(s.metaNombre?s.metaNombre+": ":"Meta: ")+Math.round(f*100)+" % de "+eur.format(s.meta)));
    }
    card.appendChild(el("span","meta num","+"+eur.format(c.mes)+" al mes"));
    la.appendChild(card);
  });
  pintarCartera();
  porTipo("cartera").forEach(function(x){tAh+=calc(x).total;});
  var tCarp=totalSobres();
  $("ahorroTotal").textContent="Total "+eur.format(tCarp);$("ahorroTotal").classList.toggle("neg",tCarp<0);
  $("tTotal").textContent=eur.format(tot);
  var prox=inicioDe(ahora()+1),d=diasHasta(prox);
  $("tCobro").textContent=d<=0?"Sueldo previsto el "+corto(prox)+" · pulsa «He cobrado» cuando llegue":"Cobras el "+corto(prox)+(d===1?" (mañana)":" (en "+d+" días)");
  $("tDia").textContent=tot>0?"≈ "+eur.format(r2(tot/dias))+" al día":"";
  $("tAhorro").textContent="Ahorrado: "+eur.format(tAh);
  var cs=cuentas(),neto=r2(cs.reduce(function(a,c){return a+c.saldo;},0));
  $("tDeuda").textContent=neto<0?"Debes a amigos: "+eur.format(-neto):neto>0?"Te deben: "+eur.format(neto):"";
  pintarCuentas(cs,neto);pintarRepo();
  pintarCobro();
  pintarRapidos();pintarFiltros();pintarResumen();pintarMovs();aviso();
}
function pintarCobro(){
  var hoy=hoyStr(),k=ahora(),prox=inicioAuto(k+1);
  var suave=false,txt="";S.cobroKey=k+1;S.cobroConfirmar=false;
  if(hoy>=addDias(prox,-6))txt="¿Ya te ha llegado el sueldo?";
  else if(hoy>addDias(inicioDe(k),10)){txt="¿Te han pagado antes de tiempo?";S.cobroConfirmar=true;suave=true;}
  else S.cobroKey=null;
  $("bCobrado").hidden=!txt;$("bCobrado").classList.toggle("fuerte",!!txt&&!suave);$("bCobrado").textContent="He cobrado";S.cobroArmado=false;
}
function heCobrado(){
  if(S.cobroKey==null)return;
  if(S.cobroConfirmar&&!S.cobroArmado){
    S.cobroArmado=true;$("bCobrado").textContent="¿Seguro? Faltan "+diasHasta(inicioAuto(ahora()+1))+" días";
    setTimeout(function(){if(S.cobroArmado)pintarCobro();},6000);return;
  }
  var hoy=hoyStr(),key=S.cobroKey,c=JSON.parse(JSON.stringify(cobros())),antes=c[key];
  c[key]=hoy;
  var cfg=JSON.parse(JSON.stringify(S.cfg));cfg.cobros=c;
  hacer({t:"cfg",cfg:cfg});
  toast("¡Mes nuevo! Lo que sobró pasa a Sobrantes",function(){var c2=JSON.parse(JSON.stringify(cobros()));if(antes)c2[key]=antes;else delete c2[key];var cf=JSON.parse(JSON.stringify(S.cfg));cf.cobros=c2;hacer({t:"cfg",cfg:cf});toast("Deshecho");});
}
/* Reparto del dinero extra por porcentajes. */
function repartoActual(){
  var lst=porTipo("gasto").concat(porTipo("ahorro")),r=S.cfg.reparto||{};
  if(lst.some(function(s){return r[s.id]>0;}))return lst.map(function(s){return [s,+r[s.id]||0];});
  var tot=lst.reduce(function(a,s){return a+mensualEn(s,ahora());},0);
  return lst.map(function(s){return [s,tot>0?r2(mensualEn(s,ahora())/tot*100):0];});
}
function repartir(imp){
  var rs=repartoActual().filter(function(x){return x[1]>0;}),sum=rs.reduce(function(a,x){return a+x[1];},0),out=[],acc=0;
  rs.forEach(function(x,i){var v=i===rs.length-1?r2(imp-acc):r2(imp*x[1]/sum);acc=r2(acc+v);out.push([x[0],v]);});
  return out.filter(function(x){return x[1]>0;});
}
function pintarRep(){
  var on=S.tipo==="ingreso"&&!$("repWrap").hidden&&$("fRep").checked;
  $("sobreWrap").hidden=on;
  if(!on){$("repPrev").textContent="";return;}
  var imp=num(S.imp.mov)||0;
  $("repPrev").textContent=repartir(imp||100).map(function(x){return x[0].nombre+" "+(imp?eur.format(x[1]):Math.round(x[1])+" %");}).join(" · ");
}
function pintarViajes(){
  var vs=porTipo("viaje"),box=$("lViajes");box.textContent="";$("secViajes").hidden=!vs.length;
  vs.forEach(function(s){
    var c=calc(s),gast=0;S.movs.forEach(function(m){if(m.tipo==="gasto"&&m.sobre===s.id)gast+=m.importe;});
    var card=el("div","card sobre viaje");card.style.borderLeftColor=color(s);
    var r=el("div","row");r.appendChild(el("span","name",s.nombre));r.appendChild(el("span","amt num"+(c.total<0?" neg":""),eur.format(c.total)));card.appendChild(r);
    if(s.meta>0){
      var f=Math.max(0,Math.min(1,gast/s.meta)),st=gast>s.meta?"over":f>0.75?"low":"";
      var bar=el("div","bar "+st),fill=el("i");fill.style.width=(f*100)+"%";bar.appendChild(fill);card.appendChild(bar);
      card.appendChild(el("div","meta num","Gastado "+eur.format(gast)+" de "+eur.format(s.meta)+" de presupuesto"));
    }else card.appendChild(el("div","meta num","Gastado "+eur.format(gast)));
    if(/^\d{4}-\d{2}-\d{2}$/.test(s.metaNombre)){var dd=diasHasta(s.metaNombre);card.appendChild(el("div","meta",dd>=0?"Hasta el "+corto(s.metaNombre)+(dd===0?" (hoy)":" (en "+dd+" días)"):"Terminó el "+corto(s.metaNombre)+": ciérralo para devolver lo que sobre"));}
    var acts=el("div","meta"),b1=el("button","btn small","Meter dinero"),b2=el("button","btn small","Cerrar viaje");
    b1.type="button";b2.type="button";
    b1.addEventListener("click",function(){abrirTr("mover",null,s.id);});
    b2.addEventListener("click",function(){abrirTr("cerrar",s.id);});
    acts.appendChild(b1);acts.appendChild(b2);card.appendChild(acts);
    box.appendChild(card);
  });
}
/* Qué entra en el «Total» del apartado Sobres. "__sob" = sobrantes de otros meses */
function sumaElegible(){return porTipo("ahorro").concat(porTipo("viaje")).concat(porTipo("cartera"));}
function sumaIds(){
  if(Array.isArray(S.cfg.suma))return S.cfg.suma;
  return sumaElegible().filter(function(x){return x.tipo!=="cartera"&&!/intocable/i.test(x.nombre);}).map(function(x){return x.id;});
}
function totalSobres(){
  var ids=sumaIds(),t=0;
  ids.forEach(function(id){
    if(id==="__sob")porTipo("gasto").forEach(function(g){t+=calc(g).colchon;});
    else{var x=sobrePorId(id);if(x&&x.tipo!=="gasto")t+=calc(x).total;}
  });
  return r2(t);
}
function pintarSumaAj(){
  var box=$("aSumaTot");box.textContent="";var sel=sumaIds();
  [{id:"__sob",nombre:"Sobrantes de otros meses"}].concat(sumaElegible()).forEach(function(x){
    var l=el("label","check"),i=el("input");i.type="checkbox";i.className="asuma";i.value=x.id;i.checked=sel.indexOf(x.id)>=0;
    l.appendChild(i);l.appendChild(document.createTextNode(" "+x.nombre));box.appendChild(l);
  });
}
/* Cartera: el dinero en efectivo que llevas encima */
function pintarCartera(){
  var box=$("lCartera");box.textContent="";var cs=porTipo("cartera");
  cs.forEach(function(s){
    var c=calc(s),card=el("div","card sobre");card.style.borderLeftColor=color(s);
    var r=el("div","row");r.appendChild(el("span","name","👛 "+s.nombre));r.appendChild(el("span","amt num"+(c.total<0?" neg":""),eur.format(c.total)));card.appendChild(r);
    card.appendChild(el("span","meta","Dinero en efectivo"));
    var bs=el("div","sobbtns");
    [["− Gasto","Gastar efectivo de "+s.nombre,function(){abrirMov("gasto",s.id);}],
     ["+ Meter","Meter dinero en "+s.nombre,function(){abrirMov("ingreso",s.id);}],
     ["🏧 Sacar del cajero","Sacar dinero del cajero a "+s.nombre,function(){abrirTr("mover",null,s.id);var g0=porTipo("gasto")[0];if(g0)$("trDe").value=g0.id;$("trTitulo").textContent="Sacar del cajero";$("trNota").textContent="Elige de qué sobre sale el dinero que has sacado.";}],
     ["⇄ Mover","Mover dinero de "+s.nombre,function(){abrirTr("mover",s.id);}]].forEach(function(x){
      var b=el("button","btn small",x[0]);b.type="button";b.setAttribute("aria-label",x[1]);b.addEventListener("click",x[2]);bs.appendChild(b);});
    card.appendChild(bs);box.appendChild(card);
  });
  $("bCartera").hidden=cs.length>0;
}
function crearCartera(){
  var now=ahora(),n={id:"cartera",nombre:"Cartera",tipo:"cartera",orden:-1,cambios:[{c:now,m:0}],color:COLORES[5][0],meta:0,metaNombre:"",etiquetas:[]};
  if(sobrePorId("cartera"))n.id=uid("s");
  hacer({t:"sobres",sobres:S.sobres.concat([n])});toast("Cartera añadida. Pulsa «+ Meter» para poner lo que llevas.");
}
/* Botón que pide un segundo toque para confirmar */
function botonSeguro(txt,aria,fn){var b=el("button","btn small",txt);b.type="button";b.setAttribute("aria-label",aria);
  b.addEventListener("click",function(){if(b.dataset.ok){fn();}else{b.dataset.ok="1";b.textContent="¿Seguro?";b.classList.add("warn");
    setTimeout(function(){if(b.isConnected){delete b.dataset.ok;b.textContent=txt;b.classList.remove("warn");}},4000);}});return b;}
/* Gastos que tienes que devolver a su sobre */
function porReponer(){
  var hecho={};S.movs.forEach(function(m){var r=(m.extra||{}).repone;if(r)hecho[r]=(hecho[r]||0)+m.importe;});
  return S.movs.filter(function(m){return m.tipo==="gasto"&&m.extra&&m.extra.reponer&&m.extra.rid;})
    .map(function(m){return {mov:m,falta:r2(m.importe-(hecho[m.extra.rid]||0))};})
    .filter(function(x){return x.falta>0.004;}).sort(function(a,b){return a.mov.fecha<b.mov.fecha?-1:1;});
}
function pintarRepo(){
  var l=porReponer(),box=$("lRepo");box.textContent="";$("secRepo").hidden=!l.length;
  $("repoTotal").textContent=l.length?"Faltan "+eur.format(l.reduce(function(a,x){return a+x.falta;},0)):"";
  l.forEach(function(x){
    var m=x.mov,card=el("div","card"),r=el("div","persona"),izq=el("div");
    izq.appendChild(el("div","quien",m.nota||"Gasto"));
    izq.appendChild(el("div","note","De "+nombreSobre(m.sobre)+" · "+corto(m.fecha)+(x.falta<m.importe?" · ya has devuelto "+eur.format(r2(m.importe-x.falta)):"")));
    r.appendChild(izq);
    var der=el("div","persona");der.appendChild(el("span","cuanto num neg",eur.format(x.falta)));
    var b=el("button","btn small","Reponer");b.type="button";b.setAttribute("aria-label","Reponer "+eur.format(x.falta)+" en "+nombreSobre(m.sobre));
    b.addEventListener("click",function(){abrirTr("reponer",m.id);});der.appendChild(b);
    r.appendChild(der);card.appendChild(r);
    var acc=el("div","sobbtns");
    var bc=el("button","btn small","Cambiar");bc.type="button";bc.setAttribute("aria-label","Cambiar el gasto "+(m.nota||"")+" (importe, sobre, nombre)");
    bc.addEventListener("click",function(){editar(m);});acc.appendChild(bc);
    acc.appendChild(botonSeguro("Quitar de la lista","Quitar "+(m.nota||"gasto")+" de Por reponer, sin borrar el gasto",function(){
      var nuevo=JSON.parse(JSON.stringify(m));nuevo.extra=Object.assign({},nuevo.extra,{reponer:false});delete nuevo.extra.rid;
      hacerVarios([{t:"del",id:m.id},{t:"add",mov:nuevo}]);toast("Quitado de Por reponer (el gasto sigue apuntado)");}));
    acc.appendChild(botonSeguro("Borrar gasto","Borrar del todo el gasto "+(m.nota||""),function(){quitar(m.id);toast("Gasto borrado");}));
    card.appendChild(acc);
    izq.style.cursor="pointer";izq.setAttribute("role","button");izq.tabIndex=0;izq.addEventListener("click",function(){editar(m);});
    box.appendChild(card);
  });
}
function pintarCuentas(cs,neto){
  var sec=$("secCuentas"),box=$("lCuentas");box.textContent="";
  cs=cs.filter(function(c){return c.saldo!==0;});
  sec.hidden=false;
  $("cuentasTotal").textContent=neto<0?"En total debes "+eur.format(-neto):neto>0?"En total te deben "+eur.format(neto):"Todo cuadrado";
  cs.forEach(function(c){
    var card=el("div","card"),r=el("div","persona"),izq=el("div");
    izq.appendChild(el("div","quien",c.nombre));
    izq.appendChild(el("div","note",c.saldo<0?"Le debes":c.saldo>0?"Te debe":"Estáis en paz"));
    r.appendChild(izq);
    var der=el("div","persona");
    der.appendChild(el("span","cuanto num"+(c.saldo<0?" neg":c.saldo>0?" pos":""),eur.format(Math.abs(c.saldo))));
    if(c.saldo!==0){var b=el("button","btn small","Saldar");b.type="button";b.setAttribute("aria-label","Saldar cuentas con "+c.nombre);b.addEventListener("click",function(){abrirSal(c);});der.appendChild(b);}
    r.appendChild(der);card.appendChild(r);
    var acc=el("div","sobbtns");
    var bv=el("button","btn small","Cambiar");bv.type="button";bv.setAttribute("aria-label","Cambiar o borrar cuentas con "+c.nombre);
    bv.addEventListener("click",function(){abrirSal(c,"ver");});acc.appendChild(bv);
    acc.appendChild(botonSeguro("Quitar","Quitar a "+c.nombre+" (dejar las cuentas en paz)",function(){
      S.editando=null;apuntar({tipo:"saldo",importe:r2(-c.saldo),sobre:"",nota:"Cuentas cerradas con "+c.nombre,fecha:hoyStr(),extra:{persona:c.nombre,dir:"ajuste"}});}));
    card.appendChild(acc);box.appendChild(card);
    izq.style.cursor="pointer";izq.setAttribute("role","button");izq.tabIndex=0;izq.setAttribute("aria-label","Ver y cambiar cuentas con "+c.nombre);
    izq.addEventListener("click",function(){abrirSal(c,"ver");});
    izq.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();abrirSal(c,"ver");}});
  });
  if(!cs.length)box.appendChild(el("p","note","Nadie te debe nada ni debes a nadie. Pulsa «+ Apuntar» si alguien te presta dinero o se lo prestas tú."));
}
function pintarRapidos(){
  var box=$("lRapidos");box.textContent="";
  S.cfg.rapidos.forEach(function(r){
    var s=sobrePorId(r.sobre);if(!s)return;
    var b=el("button","rap");b.type="button";
    var dt=el("span","dot");dt.style.background=color(s);b.appendChild(dt);
    b.appendChild(el("span",null,r.nombre));b.appendChild(el("b","num",eur.format(r.importe)));
    b.setAttribute("aria-label","Apuntar "+r.nombre+", "+eur.format(r.importe)+", sobre "+s.nombre);
    b.addEventListener("click",function(){S.editando=null;apuntar({tipo:"gasto",importe:r.importe,sobre:r.sobre,nota:r.nombre,etiqueta:r.etiqueta,fecha:hoyStr()});});
    box.appendChild(b);
  });
  box.hidden=!box.childNodes.length;
}
function pintarFiltros(){
  var fc=$("fCiclo"),now=ahora(),ini=primero(),prev=S.ciclo==null?now:S.ciclo;
  fc.textContent="";
  for(var i=now;i>=ini;i--){var o=el("option",null,(i===now?"Este mes · ":"")+corto(inicioDe(i))+" – "+finTxt(i));o.value=i;fc.appendChild(o);}
  var all=el("option",null,"Todo");all.value="todo";fc.appendChild(all);
  fc.value=String(prev);if(fc.value!==String(prev))fc.value=String(now);
  var fs=$("fSobre"),ps=fs.value;fs.textContent="";
  var t=el("option",null,"Todos los sobres");t.value="";fs.appendChild(t);
  S.sobres.forEach(function(s){var o=el("option",null,s.nombre);o.value=s.id;fs.appendChild(o);});
  fs.value=ps;if(fs.value!==ps)fs.value="";
}
function ciclosSel(){var v=$("fCiclo").value,now=ahora();if(v==="todo"){var a=[];for(var k=primero();k<=now;k++)a.push(k);return a;}return [+v];}
function tile(lbl,val,cls){var t=el("div","tile");t.appendChild(el("span",null,lbl));t.appendChild(el("b","num"+(cls?" "+cls:""),val));return t;}

/* ---------- resumen ---------- */
function datosResumen(){
  var ks=ciclosSel(),now=ahora(),fs=$("fSobre").value,todo=$("fCiclo").value==="todo";
  var gs=porTipo("gasto"),as=porTipo("ahorro");
  if(fs){gs=gs.filter(function(s){return s.id===fs;});as=as.filter(function(s){return s.id===fs;});}
  var r={ks:ks,todo:todo,acabado:!todo&&ks[0]<now,gs:gs,as:as,gastado:0,anadido:0,ahorrado:0,sobra:0,porSobre:[]};
  gs.forEach(function(s){var g=0,d=0,q=0;ks.forEach(function(k){var x=delMes(s,k);g+=x.g+x.gs;d+=x.disp;q+=x.queda;r.anadido+=x.i+x.is;});r.gastado+=g;r.sobra+=q;r.porSobre.push([s,g,d,q]);});
  as.forEach(function(s){ks.forEach(function(k){var x=delMes(s,k);r.ahorrado+=x.asig+x.i+x.aj+x.tin-x.tout-x.g;r.anadido+=x.i;});});
  return r;
}
function pintarResumen(){
  var r=datosResumen();
  $("resTitulo").textContent=r.todo?"Resumen de todo":r.acabado?"Resumen del mes":"Resumen de este mes";
  var box=$("resumen");box.textContent="";
  box.appendChild(tile("Gastado",eur.format(r.gastado)));
  box.appendChild(tile("Dinero añadido",eur.format(r.anadido)));
  box.appendChild(tile("Ahorrado",eur.format(r.ahorrado)));
  if(r.gs.length)box.appendChild(tile(r.todo||r.acabado?"Sobró (a Sobrantes)":"Te sobra ahora",eur.format(r.sobra),r.sobra<0?"neg":""));
}
function periodoTxt(r){if(r.todo)return "Todo";var k=r.ks[0];return corto(inicioDe(k))+" – "+finTxt(k);}
function abrirExp(){
  var r=datosResumen(),L=[],fs=$("fSobre").value;
  L.push("MIS SOBRES · "+periodoTxt(r)+(fs?" · "+nombreSobre(fs):""));
  L.push("");
  L.push("Gastado: "+eur.format(r.gastado));
  L.push("Dinero añadido: "+eur.format(r.anadido));
  L.push("Ahorrado: "+eur.format(r.ahorrado));
  if(r.gs.length)L.push((r.todo||r.acabado?"Sobró (a Sobrantes): ":"Te sobra ahora: ")+eur.format(r.sobra));
  if(r.porSobre.length){L.push("");L.push("POR SOBRE");r.porSobre.forEach(function(x){L.push("· "+x[0].nombre+": gastado "+eur.format(x[1])+" de "+eur.format(x[2])+" (queda "+eur.format(x[3])+")");});}
  if(r.as.length){L.push("");L.push("AHORRO (TOTAL)");r.as.forEach(function(s){L.push("· "+s.nombre+": "+eur.format(calc(s).total));});}
  var vs=porTipo("viaje");if(vs.length&&!fs){L.push("");L.push("VIAJES Y PLANES");vs.forEach(function(s){L.push("· "+s.nombre+": quedan "+eur.format(calc(s).total));});}
  var cs=cuentas().filter(function(c){return c.saldo!==0;});
  if(cs.length&&!fs){L.push("");L.push("CUENTAS CON AMIGOS");cs.forEach(function(c){L.push("· "+c.nombre+": "+(c.saldo<0?"le debes ":"te debe ")+eur.format(Math.abs(c.saldo)));});}
  var ms=movsFiltrados();
  if(ms.length){L.push("");L.push("MOVIMIENTOS");ms.forEach(function(m){var d=descMov(m);L.push(corto(m.fecha)+" · "+d.tit+" · "+d.sub+" · "+d.q);});}
  $("expTitulo").textContent="Resumen · "+periodoTxt(r);
  $("expTexto").textContent=L.join("\n");
  $("vExp").classList.add("on");
}

/* ---------- movimientos ---------- */
function personasTxt(c){return (Array.isArray(c.personas)&&c.personas.length?c.personas:[c.persona]).join(", ");}
function descMov(m){
  var ex=m.extra||{},tit,sub,q,cls="",extraTxt="";
  if(ex.comp&&ex.comp.persona)extraTxt=ex.comp.pago==="yo"?" · con "+personasTxt(ex.comp)+" (pagaste "+eur.format(+ex.comp.total||0)+")":" · pagó "+ex.comp.persona;
  if(ex.fijo)extraTxt+=" · fijo";
  if(ex.reponer)extraTxt+=" · por reponer";if(ex.repone)extraTxt+=" · reposición";
  if(m.tipo==="ajuste"){tit=m.nota||"Ajuste de saldo";sub=nombreSobre(m.sobre);q=(m.importe<0?"−":"+")+eur.format(Math.abs(m.importe));cls=m.importe<0?"":"pos";}
  else if(m.tipo==="saldo"){
    var DT={pago:"Pagado a "+ex.persona,cobro:ex.persona+" te pagó",presto:"Prestado a "+ex.persona,recibo:ex.persona+" te prestó",ajuste:"Corrección con "+ex.persona};
    tit=m.nota||DT[ex.dir]||DT.cobro;sub="Cuentas con amigos"+(m.sobre?" · "+nombreSobre(m.sobre):"");
    q=ex.dir==="presto"?"−"+eur.format(m.importe):ex.dir==="recibo"?"+"+eur.format(m.importe):"↔ "+eur.format(Math.abs(m.importe));cls=ex.dir==="recibo"?"pos":"";}
  else if(m.tipo==="traspaso"){tit=m.nota||"Dinero movido";sub=nomSob(m.sobre,ex.sobDe)+" → "+nomSob(m.destino,ex.sobA);q="⇄ "+eur.format(m.importe);}
  else if(m.tipo==="colchon"){tit=m.nota==="Del colchón"||!m.nota?"De sobrantes":m.nota;sub=nombreSobre(m.sobre);q="↑ "+eur.format(m.importe);}
  else if(m.tipo==="ingreso"){tit=m.nota||"Dinero añadido";sub=nomSob(m.sobre,ex.sob);q="+"+eur.format(m.importe);cls="pos";}
  else{tit=m.nota||"Gasto";sub=nomSob(m.sobre,ex.sob);q="−"+eur.format(m.importe);}
  return {tit:tit,sub:sub+(m.etiqueta?" · "+m.etiqueta:"")+extraTxt,q:q,cls:cls};
}
function sinTildes(t){return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");}
function movsFiltrados(){
  var q=sinTildes($("fBuscar").value.trim()),ks=q?null:ciclosSel(),fs=$("fSobre").value;
  var lista=S.movs.filter(function(m){
    if(ks&&ks.indexOf(idxDe(m.fecha))<0)return false;
    if(fs&&m.sobre!==fs&&m.destino!==fs)return false;
    if(!q)return true;
    var d=descMov(m);
    return sinTildes(d.tit+" "+d.sub+" "+String(m.importe).replace(".",",")).indexOf(q)>=0;
  });
  lista.sort(function(a,b){return a.fecha===b.fecha?(b.ts||0)-(a.ts||0):(a.fecha<b.fecha?1:-1);});
  return lista;
}
function pintarMovs(){
  var box=$("lMovs");box.textContent="";
  var lista=movsFiltrados(),q=$("fBuscar").value.trim();
  if(!lista.length){box.appendChild(el("div","empty",q?"No hay nada que coincida con «"+q+"».":"No hay movimientos aquí. Pulsa «− Gasto» cuando gastes algo."));return;}
  lista.forEach(function(m){
    var row=el("div","mov"),w=el("div","what"),d=descMov(m);
    var s=sobrePorId(m.sobre),dt=el("span","dot");dt.style.background=m.tipo==="saldo"?"var(--muted)":color(s);row.appendChild(dt);
    w.appendChild(el("b",null,d.tit));
    w.appendChild(el("span",null,corto(m.fecha)+" · "+d.sub));
    w.setAttribute("role","button");w.tabIndex=0;w.setAttribute("aria-label","Modificar: "+d.tit+", "+d.q);
    w.addEventListener("click",function(){editar(m);});
    w.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();editar(m);}});
    row.appendChild(w);
    row.appendChild(el("span","q num "+d.cls,d.q));
    var b=el("button","btn small"+(S.confirm===m.id?" danger":""),S.confirm===m.id?"¿Seguro?":"Borrar");b.type="button";
    b.setAttribute("aria-label",(S.confirm===m.id?"Confirmar borrar ":"Borrar ")+d.tit);
    b.addEventListener("click",function(){borrar(m.id);});
    row.appendChild(b);box.appendChild(row);
  });
}
var toastT=null,toastAccion=null;
function toast(t,accion){
  var x=$("toast");$("toastTxt").textContent=t;toastAccion=accion||null;
  $("toastBtn").hidden=!accion;x.classList.toggle("solo",!accion);x.classList.add("on");
  clearTimeout(toastT);toastT=setTimeout(function(){x.classList.remove("on");toastAccion=null;},accion?6000:2200);
}
$("toastBtn").addEventListener("click",function(){var a=toastAccion;$("toast").classList.remove("on");toastAccion=null;if(a)a();});
function cerrar(id){$(id).classList.remove("on");}
/* ---------- modificar un movimiento ---------- */
function editar(m){
  var ex=m.extra||{};
  if(m.tipo==="gasto"||m.tipo==="ingreso"){
    abrirMov(m.tipo);$("repWrap").hidden=true;pintarRep();
    $("movTitulo").textContent=m.tipo==="gasto"?"Modificar gasto":"Modificar entrada";$("movOk").textContent="Guardar cambios";
    var r=document.querySelector('input[name="sobre"][value="'+(ex.sob?"sob:":"")+m.sobre+'"]');if(r){r.checked=true;pintarEtiq();}
    if(m.etiqueta){var e=document.querySelector('input[name="etiq"][value="'+m.etiqueta.replace(/"/g,'')+'"]');if(e){e.checked=true;e.dataset.on="1";}}
    $("fNota").value=m.nota;$("fFecha").value=m.fecha;$("fRepo").checked=!!ex.reponer;
    var imp=m.importe;
    if(ex.comp&&ex.comp.persona){
      $("fComp").checked=true;
      document.querySelector('input[name="pago"][value="'+(ex.comp.pago==="yo"?"yo":"otro")+'"]').checked=true;
      $("fPersona").value=(Array.isArray(ex.comp.personas)&&ex.comp.personas.length?ex.comp.personas:[ex.comp.persona]).join(", ");
      if(ex.comp.pago==="yo"){imp=+ex.comp.total||m.importe;$("fParte").value=fmtImp(m.importe);S.parteTocada=true;}
    }
    S.imp.mov=fmtImp(imp);pintarPantalla("mov");
  }else if(m.tipo==="traspaso"){
    abrirTr("mover");$("trTitulo").textContent="Modificar movimiento de dinero";
    $("trDe").value=(ex.sobDe?"sob:":"")+m.sobre;$("trA").value=(ex.sobA?"sob:":"")+m.destino;S.imp.tr=fmtImp(m.importe);pintarPantalla("tr");$("trNombre").value=m.nota;
  }else if(m.tipo==="colchon"){
    if(!sobrePorId(m.sobre)){toast("Ese sobre ya no existe: bórralo y apúntalo de nuevo");return;}
    abrirTr("colchon",m.sobre);$("trTitulo").textContent="Modificar uso de sobrantes";S.imp.tr=fmtImp(m.importe);pintarPantalla("tr");$("trNombre").value=m.nota==="De sobrantes"||m.nota==="Del colchón"?"":m.nota;
  }else if(m.tipo==="saldo"){
    var c=cuentas().filter(function(x){return clavePersona(x.nombre)===clavePersona(ex.persona);})[0]||{nombre:ex.persona,saldo:0};
    abrirSal(c);$("salTitulo").textContent="Modificar · "+ex.persona;
    var dd=SAL_TXT[ex.dir]?ex.dir:"cobro";
    document.querySelector('input[name="dir"][value="'+dd+'"]').checked=true;
    if(dd==="ajuste"){var sd=c.saldo;document.querySelector('input[name="salAj"][value="'+(sd<0?"debo":sd>0?"debe":"paz")+'"]').checked=true;S.imp.sal=fmtImp(Math.abs(sd));}
    else S.imp.sal=fmtImp(m.importe);
    if(m.sobre)$("salSobre").value=m.sobre;
    pintarPantalla("sal");$("salNombre").value=m.nota;pintarSalForm();
  }else return;
  S.editando=m;
}

/* ---------- teclado numérico ---------- */
function montarTeclado(cual){
  var box=$(cual+"Teclado");
  ["1","2","3","4","5","6","7","8","9",",","0","⌫"].forEach(function(k){
    var b=el("button",null,k);b.type="button";
    b.setAttribute("aria-label",k==="⌫"?"Borrar cifra":k===","?"Coma":k);
    b.addEventListener("click",function(){tecla(cual,k);});box.appendChild(b);
  });
}
function tecla(cual,k){
  var v=S.imp[cual];
  if(k==="⌫")v=v.slice(0,-1);
  else if(k===","){if(v.indexOf(",")<0)v=(v||"0")+",";}
  else{if(v.indexOf(",")>=0&&v.split(",")[1].length>=2)return;if(v.replace(",","").length>=7)return;v=(v==="0"?"":v)+k;}
  S.imp[cual]=v;pintarPantalla(cual);
}
function pintarPantalla(cual){var p=$(cual+"Pantalla"),v=S.imp[cual];p.textContent=(v||"0")+" €";p.classList.toggle("vacia",!v);if(cual==="mov"){pintarComp();pintarRep();}}
document.addEventListener("keydown",function(e){
  var cual=$("vMov").classList.contains("on")?"mov":$("vTr").classList.contains("on")?"tr":$("vSal").classList.contains("on")?"sal":null;
  if(!cual)return;
  if(e.key==="Escape"){cerrar("vMov");cerrar("vTr");cerrar("vSal");return;}
  var t=e.target;if(t&&(t.tagName==="INPUT"||t.tagName==="SELECT"))return;
  if(/^[0-9]$/.test(e.key)){tecla(cual,e.key);e.preventDefault();}
  else if(e.key===","||e.key==="."){tecla(cual,",");e.preventDefault();}
  else if(e.key==="Backspace"){tecla(cual,"⌫");e.preventDefault();}
});

/* ---------- apuntar ---------- */
function fmtImp(n){return String(r2(n)).replace(".",",");}
function nombreMov(mov){var e=mov.extra||{};return mov.tipo==="saldo"?"Cuentas · "+e.persona:mov.tipo==="traspaso"?nomSob(mov.sobre,e.sobDe)+" → "+nomSob(mov.destino,e.sobA):nomSob(mov.sobre,e.sob);}
function reemplazar(viejo,mov){
  if(["traspaso","colchon","saldo"].indexOf(mov.tipo)>=0)mov.fecha=viejo.fecha;
  var ex=viejo.extra||{};if(ex.fijo){mov.extra=mov.extra||{};mov.extra.fijo=ex.fijo;}
  if(ex.rid&&mov.extra&&mov.extra.reponer)mov.extra.rid=ex.rid;
  if(ex.repone){mov.extra=mov.extra||{};mov.extra.repone=ex.repone;}
  mov.id=uid("m");mov.ts=viejo.ts||Date.now();mov.sobreNombre=nombreMov(mov);
  var pend=!S.subiendo&&S.cola.some(function(o){return o.t==="add"&&o.mov.id===viejo.id;});
  if(pend){S.cola=S.cola.filter(function(o){return !(o.t==="add"&&o.mov.id===viejo.id);});S.movs=S.movs.filter(function(m){return m.id!==viejo.id;});hacerVarios([{t:"add",mov:mov}]);}
  else hacerVarios([{t:"del",id:viejo.id},{t:"add",mov:mov}]);
  toast("Cambios guardados");
}
function apuntar(mov){
  if(S.editando){var v=S.editando;S.editando=null;reemplazar(v,mov);return;}
  var s=sobrePorId(mov.sobre),antes=s&&s.tipo==="gasto"?calc(s):null;
  mov.id=uid("m");mov.ts=Date.now();
  mov.sobreNombre=nombreMov(mov);
  if(mov.sobre)S.ultimo=mov.sobre;
  hacer({t:"add",mov:mov});
  var txt=mov.tipo==="gasto"?"Gasto apuntado":mov.tipo==="ingreso"?"Dinero añadido":mov.tipo==="colchon"?"Sobrante usado":mov.tipo==="saldo"?"Cuentas actualizadas":mov.extra&&mov.extra.repone?"Repuesto":"Dinero movido";
  if(antes&&mov.tipo==="gasto"){
    var des=calc(s),fa=antes.disp>0?antes.queda/antes.disp:0,fd=des.disp>0?des.queda/des.disp:0;
    if(des.queda<0&&antes.queda>=0)txt+=" · Te has pasado en "+s.nombre;
    else if(fd<0.25&&fa>=0.25)txt+=" · A "+s.nombre+" le queda menos del 25 %";
  }
  var id=mov.id;
  toast(txt,function(){quitar(id);toast("Deshecho");});
}
function abrirMov(tipo,pre){
  if(!S.sobres.length){abrirAj();return;}
  S.editando=null;$("movOk").textContent="Guardar";
  S.tipo=tipo;S.imp.mov="";pintarPantalla("mov");
  $("movTitulo").textContent=tipo==="gasto"?"Apuntar gasto":"Añadir dinero";
  $("movSobreLab").textContent=tipo==="gasto"?"¿De qué sobre?":"¿A qué sobre va?";
  $("fNota").value="";$("fFecha").value=hoyStr();$("movErr").textContent="";
  $("compWrap").hidden=tipo!=="gasto";$("repoWrap").hidden=tipo!=="gasto";$("fRepo").checked=false;$("repWrap").hidden=tipo!=="ingreso";$("fRep").checked=true;$("fComp").checked=false;$("fPersona").value="";$("fParte").value="";S.parteTocada=false;
  document.querySelector('input[name="pago"][value="yo"]').checked=true;
  var pc=$("fPersChips");pc.textContent="";
  cuentas().slice(0,8).forEach(function(c){var b=el("button","btn small",c.nombre);b.type="button";b.addEventListener("click",function(){var v=$("fPersona").value.trim(),ya=v.split(",").map(clavePersona);if(ya.indexOf(clavePersona(c.nombre))<0)$("fPersona").value=v?v+", "+c.nombre:c.nombre;pintarComp();});pc.appendChild(b);});
  pintarComp();
  var ch=$("fChips");ch.textContent="";
  var orden=porTipo("gasto").concat(porTipo("cartera")).concat(porTipo("viaje")).concat(porTipo("ahorro"));
  var marcado=S.ultimo&&orden.some(function(s){return s.id===S.ultimo;})?S.ultimo:null;
  orden.forEach(function(s,i){
    var l=el("label"),inp=el("input");inp.type="radio";inp.name="sobre";inp.value=s.id;inp.id="chip"+i;
    if(s.id===marcado)inp.checked=true;
    inp.addEventListener("change",pintarEtiq);
    var sp=el("span"),dt=el("span","dot");dt.style.background=color(s);sp.appendChild(dt);sp.appendChild(document.createTextNode(s.nombre));
    l.appendChild(inp);l.appendChild(sp);ch.appendChild(l);
  });
  porTipo("gasto").forEach(function(s,i){
    var l=el("label"),inp=el("input");inp.type="radio";inp.name="sobre";inp.value="sob:"+s.id;inp.id="chipS"+i;
    inp.addEventListener("change",pintarEtiq);
    var sp=el("span","sobchip"),dt=el("span","dot");dt.style.background=color(s);sp.appendChild(dt);sp.appendChild(document.createTextNode("Sobrantes · "+s.nombre));
    l.appendChild(inp);l.appendChild(sp);ch.appendChild(l);
  });
  if(pre){var pr=document.querySelector('input[name="sobre"][value="'+pre+'"]');if(pr){pr.checked=true;if(tipo==="ingreso"){$("repWrap").hidden=true;}}}
  pintarEtiq();pintarRep();
  $("vMov").classList.add("on");setTimeout(function(){$("movPantalla").focus();},50);
}
function pintarEtiq(){
  var sel=document.querySelector('input[name="sobre"]:checked'),s=sel?sobrePorId(idSob(sel.value)):null,box=$("fEtiq");box.textContent="";
  var tags=s&&S.tipo==="gasto"?s.etiquetas:[];
  $("fEtiqWrap").hidden=!tags.length;
  tags.forEach(function(t,i){
    var l=el("label"),inp=el("input");inp.type="radio";inp.name="etiq";inp.value=t;inp.id="etq"+i;
    inp.addEventListener("click",function(){if(this.dataset.on==="1"){this.checked=false;this.dataset.on="";}else{Array.prototype.forEach.call(document.querySelectorAll('input[name="etiq"]'),function(x){x.dataset.on="";});this.dataset.on="1";}});
    l.appendChild(inp);l.appendChild(el("span",null,t));box.appendChild(l);
  });
}
function guardarMov(ev){
  ev.preventDefault();
  var imp=num(S.imp.mov),sel=document.querySelector('input[name="sobre"]:checked'),et=document.querySelector('input[name="etiq"]:checked'),f=$("fFecha").value||hoyStr();
  if(!(imp>0)){$("movErr").textContent="Escribe un importe mayor que 0.";return;}
  if(S.tipo==="ingreso"&&!$("repWrap").hidden&&$("fRep").checked&&!S.editando){
    var partes=repartir(imp);if(!partes.length){$("movErr").textContent="No hay sobres para repartir.";return;}
    var gid=uid("g"),ts=Date.now(),nota=$("fNota").value.trim()||"Dinero extra",ids=[];
    var ops=partes.map(function(x,i){var id=uid("m");ids.push(id);return {t:"add",mov:{id:id,tipo:"ingreso",importe:x[1],sobre:x[0].id,sobreNombre:x[0].nombre,nota:nota,etiqueta:"",fecha:f,ts:ts+i,extra:{reparto:gid}}};});
    cerrar("vMov");hacerVarios(ops);
    toast(eur.format(imp)+" repartidos entre "+partes.length+" sobres",function(){ids.forEach(function(id){quitar(id);});toast("Deshecho");});
    return;
  }
  if(!sel){$("movErr").textContent="Elige un sobre.";return;}
  var mov={tipo:S.tipo,importe:imp,sobre:idSob(sel.value),nota:$("fNota").value.trim(),etiqueta:et?et.value:"",fecha:f};
  if(S.tipo==="gasto"&&$("fRepo").checked){mov.extra={reponer:true,rid:uid("rp")};}
  if(S.tipo==="gasto"&&$("fComp").checked){
    var pers=personasCampo(),pago=document.querySelector('input[name="pago"]:checked').value;
    if(!pers.length){$("movErr").textContent="Escribe con quién lo compartes.";return;}
    if(pago==="yo"){
      var parte=$("fParte").value.trim()===""?r2(imp/(pers.length+1)):num($("fParte").value);
      if(!(parte>=0)||parte>imp){$("movErr").textContent="Tu parte tiene que estar entre 0 y "+eur.format(imp)+".";return;}
      mov.importe=parte;mov.extra=Object.assign(mov.extra||{},{comp:{persona:pers[0],personas:pers,pago:"yo",total:imp}});
    }else{
      if(pers.length>1){$("movErr").textContent="Si pagó otra persona, pon solo su nombre.";return;}
      mov.extra=Object.assign(mov.extra||{},{comp:{persona:pers[0],pago:"otro",total:imp}});
    }
  }
  if(esSob(sel.value))mov.extra=Object.assign(mov.extra||{},{sob:true});
  cerrar("vMov");
  apuntar(mov);
}
function pintarComp(){
  var on=$("fComp").checked&&S.tipo==="gasto";$("compBox").hidden=!on;
  var pago=(document.querySelector('input[name="pago"]:checked')||{}).value||"yo",imp=num(S.imp.mov)||0,pers=personasCampo(),n=Math.max(1,pers.length),per=pers.length?pers.join(", "):"esa persona";
  $("parteWrap").hidden=pago!=="yo";
  $("movImpLab").textContent=on&&pago==="yo"?"Lo que pagaste en total (€)":on?"Tu parte, lo que le debes (€)":"Importe (€)";
  if(!on)return;
  if(pago==="yo"&&!S.parteTocada)$("fParte").value=imp?String(r2(imp/(n+1))).replace(".",","):"";
  if(pago==="yo"){var pt=$("fParte").value.trim()===""?r2(imp/(n+1)):num($("fParte").value);
    $("compNota").textContent=pt>=0&&pt<=imp?"Se apunta "+eur.format(pt)+" como gasto tuyo y "+(n>1?"cada uno ("+per+") te deberá ":per+" te deberá ")+eur.format(r2((imp-pt)/n))+".":"";}
  else $("compNota").textContent="Se apunta "+eur.format(imp)+" como gasto tuyo y quedará que le debes "+eur.format(imp)+" a "+per+". Cuando le pagues, pulsa «Saldar».";
}
function personasCampo(){var vistos={};return $("fPersona").value.split(",").map(function(x){return x.trim();}).filter(function(x){var k=clavePersona(x);if(!k||vistos[k])return false;vistos[k]=1;return true;}).slice(0,10);}
var SAL_TXT={pago:"Le he pagado lo que le debía",cobro:"Me ha pagado lo que me debía",presto:"Le he prestado dinero",recibo:"Me ha prestado / dado dinero",ajuste:"Corregir lo que hay"};
function salDir(){return (document.querySelector('input[name="dir"]:checked')||{}).value;}
function pintarSalForm(){
  var d=salDir(),c=S.salCuenta||{saldo:0};
  $("salSobreWrap").hidden=!(d==="presto"||d==="recibo");
  $("salAjWrap").hidden=d!=="ajuste";
  $("salSobreLab").textContent=d==="presto"?"¿De qué sobre sale?":"¿A qué sobre va?";
  $("salImpLab").textContent=d==="ajuste"?"Cantidad correcta (€)":"Importe (€)";
  $("salNota").textContent=d==="ajuste"?"Pon cuánto es de verdad. La app apunta la diferencia y no toca tus sobres.":
    d==="presto"?"Sale de un sobre y quedará que te lo debe.":d==="recibo"?"Entra en un sobre y quedará que se lo debes.":
    (c.saldo<0?"Le debes "+eur.format(-c.saldo)+".":c.saldo>0?"Te debe "+eur.format(c.saldo)+".":"Estáis en paz.")+" Esto no cuenta como gasto: ya lo apuntaste en su día.";
}
function abrirSal(c,modo){
  S.editando=null;c=c||{nombre:"",saldo:0};S.salCuenta=c;
  $("salNombre").value="";$("salErr").textContent="";
  S.salPersona=c.nombre;$("salPersonaWrap").hidden=!!c.nombre;$("salPersona").value="";
  $("salTitulo").textContent=c.nombre?"Cuentas con "+c.nombre:"Apuntar con alguien";
  Object.keys(SAL_TXT).forEach(function(k){var e=$("salTxt_"+k);if(e)e.textContent=SAL_TXT[k];});
  var dir=!c.nombre?"presto":modo==="ver"?"ajuste":c.saldo<0?"pago":"cobro";
  if(!c.nombre){$("salOpt_pago").hidden=true;$("salOpt_cobro").hidden=true;$("salOpt_ajuste").hidden=true;}else{$("salOpt_pago").hidden=false;$("salOpt_cobro").hidden=false;$("salOpt_ajuste").hidden=false;}
  document.querySelector('input[name="dir"][value="'+dir+'"]').checked=true;
  S.imp.sal=dir==="ajuste"?fmtImp(Math.abs(c.saldo)):dir==="presto"?"":String(Math.abs(c.saldo)).replace(".",",");pintarPantalla("sal");
  document.querySelector('input[name="salAj"][value="'+(c.saldo<0?"debo":c.saldo>0?"debe":"paz")+'"]').checked=true;
  var sel=$("salSobre");sel.textContent="";
  porTipo("gasto").concat(porTipo("cartera")).concat(porTipo("ahorro")).concat(porTipo("viaje")).forEach(function(x){var o=el("option",null,x.nombre);o.value=x.id;sel.appendChild(o);});
  if(S.ultimo&&sobrePorId(S.ultimo))sel.value=S.ultimo;
  $("salRenWrap").hidden=!c.nombre;$("salRen").value=c.nombre||"";
  pintarSalHist();pintarSalForm();
  $("vSal").classList.add("on");setTimeout(function(){(c.nombre?$("salPantalla"):$("salPersona")).focus();},50);
}
function movsDePersona(nombre){
  var k=clavePersona(nombre);if(!k)return [];
  return S.movs.filter(function(m){var e=m.extra||{};
    if(m.tipo==="saldo")return clavePersona(e.persona)===k;
    if(m.tipo==="gasto"&&e.comp){var ps=Array.isArray(e.comp.personas)&&e.comp.personas.length?e.comp.personas:[e.comp.persona];return ps.some(function(x){return clavePersona(x)===k;});}
    return false;}).sort(function(a,b){return a.fecha<b.fecha?1:a.fecha>b.fecha?-1:(b.ts||0)-(a.ts||0);});
}
function pintarSalHist(){
  var box=$("salHist");box.textContent="";var l=movsDePersona(S.salPersona);
  $("salHistWrap").hidden=!l.length;
  l.slice(0,20).forEach(function(m){
    var d=descMov(m),b=el("button","histrow");b.type="button";
    b.appendChild(el("span",null,d.tit));b.appendChild(el("span","note",corto(m.fecha)));b.appendChild(el("span","num "+d.cls,d.q));
    b.setAttribute("aria-label","Cambiar: "+d.tit+", "+d.q);
    b.addEventListener("click",function(){cerrar("vSal");editar(m);});
    var fila=el("div","histfila"),x=el("button","btn small","Borrar");x.type="button";x.setAttribute("aria-label","Borrar: "+d.tit);
    x.addEventListener("click",function(){if(x.dataset.ok){quitar(m.id);toast("Movimiento borrado");pintarSalHist();S.salCuenta=cuentas().filter(function(c){return clavePersona(c.nombre)===clavePersona(S.salPersona);})[0]||{nombre:S.salPersona,saldo:0};pintarSalForm();}
      else{x.dataset.ok="1";x.textContent="¿Seguro?";setTimeout(function(){if(x.isConnected){delete x.dataset.ok;x.textContent="Borrar";}},4000);}});
    fila.appendChild(b);fila.appendChild(x);box.appendChild(fila);
  });
}
function renombrarPersona(viejo,nuevo){
  var kv=clavePersona(viejo),ops=[];
  movsDePersona(viejo).forEach(function(m){
    var c=JSON.parse(JSON.stringify(m)),e=c.extra||{};
    if(e.persona&&clavePersona(e.persona)===kv)e.persona=nuevo;
    if(e.comp){if(e.comp.persona&&clavePersona(e.comp.persona)===kv)e.comp.persona=nuevo;
      if(Array.isArray(e.comp.personas))e.comp.personas=e.comp.personas.map(function(x){return clavePersona(x)===kv?nuevo:x;});}
    c.sobreNombre=nombreMov(c);ops.push({t:"del",id:m.id},{t:"add",mov:c});
  });
  if(ops.length)hacerVarios(ops);
}
function guardarSal(ev){
  ev.preventDefault();
  var imp=num(S.imp.sal),dir=salDir(),persona=S.salPersona||$("salPersona").value.trim();
  if(!persona){$("salErr").textContent="Escribe con quién.";return;}
  if(!dir){$("salErr").textContent="Elige qué ha pasado.";return;}
  var mov={tipo:"saldo",importe:imp,sobre:"",nota:$("salNombre").value.trim(),fecha:hoyStr(),extra:{persona:persona,dir:dir}};
  if(dir==="ajuste"){
    var sentido=(document.querySelector('input[name="salAj"]:checked')||{}).value||"paz";
    if(sentido!=="paz"&&!(imp>0)){$("salErr").textContent="Escribe la cantidad correcta.";return;}
    var meta=sentido==="debe"?imp:sentido==="debo"?-imp:0;
    var actual=(S.salCuenta||{}).saldo||0;
    if(S.editando&&S.editando.tipo==="saldo")actual-=efectoCuenta(S.editando);
    var dif=r2(meta-actual);if(Math.abs(dif)<0.005){$("salErr").textContent="Ya está así: no hay nada que corregir.";return;}
    mov.importe=dif;if(!mov.nota)mov.nota="Corrección con "+persona;
  }else{
    if(!(imp>0)){$("salErr").textContent="Escribe un importe mayor que 0.";return;}
    if(dir==="presto"||dir==="recibo"){mov.sobre=$("salSobre").value;if(!mov.sobre){$("salErr").textContent="Elige un sobre.";return;}}
  }
  cerrar("vSal");apuntar(mov);
}
function quitar(id){
  var pend=S.cola.filter(function(o){return o.t==="add"&&o.mov.id===id;}).length>0;
  if(pend&&!S.subiendo){S.cola=S.cola.filter(function(o){return !(o.t==="add"&&o.mov.id===id);});S.movs=S.movs.filter(function(m){return m.id!==id;});grabar();pintar();}
  else hacer({t:"del",id:id});
}
function borrar(id){
  if(S.confirm!==id){S.confirm=id;pintarMovs();setTimeout(function(){if(S.confirm===id){S.confirm=null;pintarMovs();}},5000);return;}
  S.confirm=null;quitar(id);toast("Movimiento borrado");
}

/* ---------- mover dinero y usar colchón ---------- */
function abrirTr(modo,sobreId,destinoId){
  if(S.sobres.length<1){abrirAj();return;}
  S.editando=null;
  S.trModo=modo;S.trSobre=sobreId||null;S.imp.tr="";pintarPantalla("tr");$("trErr").textContent="";$("trNombre").value="";$("trNombre").parentNode.hidden=modo==="cerrar";
  var de=$("trDe"),a=$("trA");de.textContent="";a.textContent="";
  var orden=porTipo("gasto").concat(porTipo("cartera")).concat(porTipo("ahorro")).concat(porTipo("viaje"));
  orden.forEach(function(s){var o1=el("option",null,s.nombre+" ("+eur.format(s.tipo==="gasto"?calc(s).queda:calc(s).total)+")");o1.value=s.id;de.appendChild(o1);
    if(modo==="cerrar"&&s.id===sobreId)return;var o2=el("option",null,s.nombre);o2.value=s.id;a.appendChild(o2);});
  if(modo==="mover"||modo==="reponer"||modo==="cerrar")porTipo("gasto").forEach(function(s){
    var o1=el("option",null,"Sobrantes · "+s.nombre+" ("+eur.format(calc(s).colchon)+")");o1.value="sob:"+s.id;de.appendChild(o1);
    var o2=el("option",null,"Sobrantes · "+s.nombre);o2.value="sob:"+s.id;a.appendChild(o2);});
  $("trDeWrap").hidden=modo==="cerrar";$("trAWrap").hidden=false;
  if(modo==="reponer"){
    var gm=S.movs.filter(function(m){return m.id===sobreId;})[0],px=porReponer().filter(function(x){return x.mov.id===sobreId;})[0];
    if(!gm||!px){toast("Ya está repuesto");return;}
    S.trRepone=gm;
    var ox=el("option",null,"Dinero nuevo (de fuera)");ox.value="__extra";de.appendChild(ox);
    $("trTitulo").textContent="Reponer · "+(gm.nota||"gasto");
    $("trNota").textContent="Devuelve el dinero a "+nombreSobre(gm.sobre)+". Faltan "+eur.format(px.falta)+". Puede salir de otro sobre o ser dinero nuevo.";
    $("trSel").hidden=false;$("trAWrap").hidden=true;a.value=gm.sobre;
    var otro=orden.filter(function(s){return s.id!==gm.sobre;})[0];de.value=otro?otro.id:"__extra";
    S.imp.tr=fmtImp(px.falta);pintarPantalla("tr");
  }else if(modo==="colchon"){
    var s=sobrePorId(sobreId),c=calc(s);
    $("trTitulo").textContent="Usar sobrante · "+s.nombre;
    $("trNota").textContent="Tienes "+eur.format(c.colchon)+" sobrantes de "+s.nombre+". Elige a qué sobre lo pasas para gastarlo este mes.";
    $("trSel").hidden=false;$("trDeWrap").hidden=true;$("trA").value=s.id;
  }else if(modo==="cerrar"){
    var v=sobrePorId(sobreId),cv=calc(v);
    $("trTitulo").textContent="Cerrar · "+v.nombre;
    $("trNota").textContent=cv.total>0?"Te sobran "+eur.format(cv.total)+". Elige a qué sobre vuelven.":"No sobra nada. Al cerrarlo desaparece de la pantalla (sus gastos se quedan guardados).";
    $("trSel").hidden=false;
    S.imp.tr=cv.total>0?String(r2(cv.total)).replace(".",","):"";pintarPantalla("tr");
    var ah=porTipo("ahorro");if(ah.length)a.value=ah[0].id;
  }else{
    $("trTitulo").textContent="Mover dinero";
    $("trNota").textContent="Pasa dinero de un sobre a otro este mes.";
    $("trSel").hidden=false;
    if(destinoId){a.value=destinoId;var g=porTipo("ahorro");if(g.length)de.value=g[0].id;}
    else if(esSob(sobreId)){de.value=sobreId;a.value=idSob(sobreId);$("trNota").textContent="Pasa dinero de los sobrantes a un sobre (por ejemplo, a este mes) o a otros sobrantes.";}
    else if(orden.length>1)a.value=orden[1].id;
  }
  $("vTr").classList.add("on");setTimeout(function(){$("trPantalla").focus();},50);
}
function guardarTr(ev){
  ev.preventDefault();
  var imp=num(S.imp.tr);
  if(S.trModo==="cerrar"){
    var v=sobrePorId(S.trSobre),cv=calc(v),ops=[];
    if(imp>0){
      if(imp>r2(cv.total)){$("trErr").textContent="Solo sobran "+eur.format(cv.total)+".";return;}
      ops.push({t:"add",mov:{id:uid("m"),tipo:"traspaso",importe:imp,sobre:v.id,destino:$("trA").value,sobreNombre:v.nombre+" → "+nombreSobre($("trA").value),nota:"Cierre de "+v.nombre,etiqueta:"",fecha:hoyStr(),ts:Date.now()}});
    }
    var nuevos=S.sobres.map(function(s){var c=JSON.parse(JSON.stringify(s));if(c.id===v.id)c.tipo="cerrado";return c;});
    ops.push({t:"sobres",sobres:nuevos});
    cerrar("vTr");hacerVarios(ops);toast(v.nombre+" cerrado");return;
  }
  if(!(imp>0)){$("trErr").textContent="Escribe un importe mayor que 0.";return;}
  if(S.trModo==="colchon"){
    var s=sobrePorId(S.trSobre),c=calc(s);
    var lim=r2(c.colchon+(S.editando&&S.editando.tipo==="colchon"&&S.editando.sobre===s.id?S.editando.importe:0));
    if(imp>lim){$("trErr").textContent="De sobrantes solo hay "+eur.format(lim)+".";return;}
    var dest=$("trA").value||s.id;
    if(dest===s.id||S.editando){cerrar("vTr");apuntar({tipo:"colchon",importe:imp,sobre:s.id,nota:$("trNombre").value.trim()||"De sobrantes",fecha:hoyStr()});return;}
    var f=hoyStr(),ts=Date.now();
    cerrar("vTr");
    hacerVarios([{t:"add",mov:{id:uid("m"),tipo:"colchon",importe:imp,sobre:s.id,sobreNombre:s.nombre,nota:$("trNombre").value.trim()||"De sobrantes",etiqueta:"",fecha:f,ts:ts}},
                 {t:"add",mov:{id:uid("m"),tipo:"traspaso",importe:imp,sobre:s.id,destino:dest,sobreNombre:s.nombre+" → "+nombreSobre(dest),nota:$("trNombre").value.trim()||"Sobrante de "+s.nombre,etiqueta:"",fecha:f,ts:ts+1}}]);
    toast("Pasados "+eur.format(imp)+" de sobrantes a "+nombreSobre(dest));return;
  }
  var de=$("trDe").value,a=$("trA").value;
  if(S.trModo==="reponer"){
    var gm=S.trRepone,px=porReponer().filter(function(x){return x.mov.id===gm.id;})[0],falta=px?px.falta:0;
    if(imp>falta+0.004){$("trErr").textContent="Solo faltan "+eur.format(falta)+".";return;}
    var nota=$("trNombre").value.trim()||"Reponer: "+(gm.nota||"gasto");
    cerrar("vTr");
    if(de==="__extra")apuntar({tipo:"ingreso",importe:imp,sobre:gm.sobre,nota:nota,etiqueta:"",fecha:hoyStr(),extra:{repone:gm.extra.rid}});
    else{if(de===gm.sobre){$("trErr").textContent="Elige otro sobre.";return;}var exr={repone:gm.extra.rid};if(esSob(de))exr.sobDe=true;apuntar({tipo:"traspaso",importe:imp,sobre:idSob(de),destino:gm.sobre,nota:nota,fecha:hoyStr(),extra:exr});}
    return;
  }
  if(de===a){$("trErr").textContent="Elige dos sitios distintos.";return;}
  var tx={tipo:"traspaso",importe:imp,sobre:idSob(de),destino:idSob(a),nota:$("trNombre").value.trim(),fecha:hoyStr()};
  if(esSob(de)||esSob(a)){tx.extra={};if(esSob(de))tx.extra.sobDe=true;if(esSob(a))tx.extra.sobA=true;}
  cerrar("vTr");apuntar(tx);
}

/* ---------- ajustes ---------- */
function selColor(val,label){
  var s=el("select");s.setAttribute("aria-label",label);
  COLORES.forEach(function(c){var o=el("option",null,c[1]);o.value=c[0];s.appendChild(o);});s.value=val;return s;
}
function abrirAj(){
  $("ajErr").textContent="";$("nNombre").value="";$("nMensual").value="";
  $("aCobro").value=String(S.cfg.cobro).replace(".",",");
  $("aUrl").value=S.url;pintarPro();pintarSumaAj();
  try{$("aTema").value=JSON.parse(localStorage.getItem(KT)||'"auto"');}catch(e){$("aTema").value="auto";}
  $("aUrlEstado").textContent=S.url?(S.sinc?"Conectada. Última subida: "+new Date(S.sinc).toLocaleString("es-ES"):"Aún no se ha podido conectar."):"Sin conectar: los datos solo están en este dispositivo.";
  var box=$("aLista");box.textContent="";
  porTipo("gasto").concat(porTipo("ahorro")).forEach(function(s){
    var b=el("div","ajsobre");b.dataset.id=s.id;b.style.borderLeftColor=color(s);
    var r=el("div","two"),n=el("input"),m=el("input");
    n.type="text";n.value=s.nombre;n.maxLength=30;n.setAttribute("aria-label","Nombre del sobre");n.className="an";
    m.type="text";m.inputMode="decimal";m.value=String(mensualEn(s,ahora())).replace(".",",");m.setAttribute("aria-label","Euros al mes de "+s.nombre);m.className="am";
    m.addEventListener("input",suma);r.appendChild(n);r.appendChild(m);b.appendChild(r);
    var cs=selColor(s.color,"Color de "+s.nombre);cs.className="ac";cs.addEventListener("change",function(){b.style.borderLeftColor="var(--"+cs.value+")";});
    b.appendChild(cs);
    if(s.tipo==="gasto"){
      var et=el("input");et.type="text";et.className="aet";et.value=s.etiquetas.join(", ");et.placeholder="Etiquetas: ropa, salidas, juegos";et.setAttribute("aria-label","Etiquetas de "+s.nombre+", separadas por comas");b.appendChild(et);
    }else{
      var r2_=el("div","two"),mt=el("input"),mn=el("input");
      mt.type="text";mt.inputMode="decimal";mt.className="amt2";mt.value=s.meta?String(s.meta).replace(".",","):"";mt.placeholder="Meta (€)";mt.setAttribute("aria-label","Meta de ahorro de "+s.nombre);
      mn.type="text";mn.className="amn";mn.maxLength=30;mn.value=s.metaNombre;mn.placeholder="Para qué";mn.setAttribute("aria-label","Para qué es la meta de "+s.nombre);
      r2_.appendChild(mt);r2_.appendChild(mn);b.appendChild(r2_);
    }
    box.appendChild(b);
  });
  S.rapEdit=S.cfg.rapidos.map(function(r){return {id:r.id,nombre:r.nombre,importe:r.importe,sobre:r.sobre,etiqueta:r.etiqueta};});
  S.fijEdit=(S.cfg.fijos||[]).map(function(f){return {id:f.id,nombre:f.nombre,importe:f.importe,sobre:f.sobre,dia:f.dia};});
  $("nTipo").value="gasto";tipoNuevo();
  var sb=$("aSaldos");sb.textContent="";
  porTipo("gasto").concat(porTipo("cartera")).concat(porTipo("viaje")).concat(porTipo("ahorro")).forEach(function(x){
    var c=calc(x),v=x.tipo==="gasto"?c.queda:c.total,f=el("div","reprow"),l=el("span",null,x.nombre+(x.tipo==="gasto"?" (queda este mes)":"")),i=el("input");
    i.type="text";i.inputMode="decimal";i.className="asal";i.dataset.id=x.id;i.dataset.orig=String(r2(v));i.value=fmtImp(v);i.setAttribute("aria-label","Dinero que tienes ahora en "+x.nombre);
    f.appendChild(l);f.appendChild(i);sb.appendChild(f);
    if(x.tipo==="gasto"){
      var f2=el("div","reprow"),l2=el("span","note","↳ Sobrantes de otros meses"),i2=el("input");
      i2.type="text";i2.inputMode="decimal";i2.className="asob";i2.dataset.id=x.id;i2.dataset.orig=String(r2(c.colchon));i2.value=fmtImp(c.colchon);i2.setAttribute("aria-label","Sobrantes de otros meses de "+x.nombre);
      f2.appendChild(l2);f2.appendChild(i2);sb.appendChild(f2);
    }
  });
  var rb=$("aReparto");rb.textContent="";
  repartoActual().forEach(function(x){var f=el("div","reprow"),l=el("span",null,x[0].nombre),i=el("input");i.type="text";i.inputMode="decimal";i.className="arep";i.dataset.id=x[0].id;i.value=String(x[1]).replace(".",",");i.setAttribute("aria-label","Porcentaje del dinero extra para "+x[0].nombre);i.addEventListener("input",sumaRep);f.appendChild(l);f.appendChild(i);rb.appendChild(f);});
  sumaRep();
  pintarRapEdit();pintarFijEdit();suma();$("vAj").classList.add("on");
}
function pintarRapEdit(){
  var box=$("aRapidos");box.textContent="";
  if(!S.rapEdit.length)box.appendChild(el("p","note","Aún no tienes gastos rápidos."));
  S.rapEdit.forEach(function(r,i){
    var f=el("div","three"),n=el("input"),m=el("input"),s=el("select"),x=el("button","btn small","✕");
    n.type="text";n.value=r.nombre;n.placeholder="Café";n.maxLength=24;n.setAttribute("aria-label","Nombre del gasto rápido");
    m.type="text";m.inputMode="decimal";m.value=r.importe?String(r.importe).replace(".",","):"";m.placeholder="€";m.setAttribute("aria-label","Importe del gasto rápido");
    porTipo("gasto").forEach(function(sb){var o=el("option",null,sb.nombre);o.value=sb.id;s.appendChild(o);});
    s.value=r.sobre;if(s.value!==r.sobre&&s.options.length){s.selectedIndex=0;r.sobre=s.value;}s.setAttribute("aria-label","Sobre del gasto rápido");
    n.addEventListener("input",function(){r.nombre=n.value;});m.addEventListener("input",function(){r.importe=m.value;});s.addEventListener("change",function(){r.sobre=s.value;});
    x.type="button";x.setAttribute("aria-label","Quitar gasto rápido");x.addEventListener("click",function(){S.rapEdit.splice(i,1);pintarRapEdit();});
    f.appendChild(n);f.appendChild(m);f.appendChild(s);f.appendChild(x);box.appendChild(f);
  });
}
function pintarFijEdit(){
  var box=$("aFijos");box.textContent="";
  if(!S.fijEdit.length)box.appendChild(el("p","note","Aún no tienes gastos fijos."));
  S.fijEdit.forEach(function(r,i){
    var f=el("div","four"),n=el("input"),m=el("input"),s=el("select"),d=el("input"),x=el("button","btn small","✕");
    n.type="text";n.value=r.nombre;n.placeholder="Netflix";n.maxLength=24;n.setAttribute("aria-label","Nombre del gasto fijo");
    m.type="text";m.inputMode="decimal";m.value=r.importe?String(r.importe).replace(".",","):"";m.placeholder="€";m.setAttribute("aria-label","Importe del gasto fijo");
    porTipo("gasto").forEach(function(sb){var o=el("option",null,sb.nombre);o.value=sb.id;s.appendChild(o);});
    s.value=r.sobre;if(s.value!==r.sobre&&s.options.length){s.selectedIndex=0;r.sobre=s.value;}s.setAttribute("aria-label","Sobre del gasto fijo");
    d.type="text";d.inputMode="numeric";d.value=r.dia||"";d.placeholder="Día";d.setAttribute("aria-label","Día del mes en que se cobra");
    n.addEventListener("input",function(){r.nombre=n.value;});m.addEventListener("input",function(){r.importe=m.value;});s.addEventListener("change",function(){r.sobre=s.value;});d.addEventListener("input",function(){r.dia=d.value;});
    x.type="button";x.setAttribute("aria-label","Quitar gasto fijo");x.addEventListener("click",function(){S.fijEdit.splice(i,1);pintarFijEdit();});
    f.appendChild(n);f.appendChild(m);f.appendChild(s);f.appendChild(d);f.appendChild(x);box.appendChild(f);
  });
}
function sumaRep(){var t=0;Array.prototype.forEach.call(document.querySelectorAll(".arep"),function(i){var v=num(i.value);if(v>0)t+=v;});t=r2(t);$("aRepSuma").textContent="Suma: "+String(t).replace(".",",")+" %"+(Math.abs(t-100)<=0.5?" ✓":" (tiene que sumar 100 %)");return t;}
function tipoNuevo(){var v=$("nTipo").value==="viaje";$("nMensual").hidden=$("nTipo").value==="cartera";$("nFinWrap").hidden=!v;$("nViajeNota").hidden=!v;$("nMensual").placeholder=v?"Presupuesto (€)":"€/mes";suma();}
function suma(){
  var t=0;Array.prototype.forEach.call(document.querySelectorAll(".am"),function(i){var v=num(i.value);if(v>0)t+=v;});
  var n=num($("nMensual").value);if(n>0&&$("nTipo").value!=="viaje")t+=n;
  var c=num($("aCobro").value),txt="Repartido: "+eur.format(t);
  if(c>0){var d=r2(c-t);txt+=d===0?" · cuadra con lo que cobras":d>0?" · te quedan "+eur.format(d)+" sin repartir":" · te pasas "+eur.format(-d);}
  $("aSuma").textContent=txt;
}
function aplicarTema(t){
  try{localStorage.setItem(KT,JSON.stringify(t));}catch(e){}
  var r=document.documentElement;
  if(t==="claro")r.setAttribute("data-theme","light");else if(t==="oscuro")r.setAttribute("data-theme","dark");else r.removeAttribute("data-theme");
}
function guardarAj(ev){
  ev.preventDefault();
  var now=ahora(),err="";
  var nuevos=S.sobres.map(function(s){
    var b=document.querySelector('.ajsobre[data-id="'+s.id+'"]');
    var c={id:s.id,nombre:s.nombre,tipo:s.tipo,orden:s.orden,cambios:s.cambios.map(function(x){return {c:x.c,m:x.m};}),color:s.color,meta:s.meta,metaNombre:s.metaNombre,etiquetas:s.etiquetas.slice()};
    if(!b)return c;
    var nombre=b.querySelector(".an").value.trim(),v=num(b.querySelector(".am").value);
    if(!nombre||!(v>=0)){err="Revisa el nombre y los euros de cada sobre.";return c;}
    c.nombre=nombre;c.color=b.querySelector(".ac").value;
    if(v!==mensualEn(s,now)){c.cambios=c.cambios.filter(function(x){return x.c!==now;});c.cambios.push({c:now,m:v});}
    var et=b.querySelector(".aet");
    if(et)c.etiquetas=et.value.split(",").map(function(x){return x.trim();}).filter(function(x,i,a){return x&&a.indexOf(x)===i;}).slice(0,12);
    var mt=b.querySelector(".amt2");
    if(mt){var mv=mt.value.trim()?num(mt.value):0;if(!(mv>=0)){err="Revisa la meta de "+nombre+".";return c;}c.meta=mv||0;c.metaNombre=b.querySelector(".amn").value.trim();}
    return c;
  });
  var nn=$("nNombre").value.trim(),nm=num($("nMensual").value);
  if(nn){
    var tv=$("nTipo").value,col=COLORES[S.sobres.length%8][0];
    if(tv==="viaje"){var pres=$("nMensual").value.trim()?num($("nMensual").value):0;if(!(pres>=0))err="Revisa el presupuesto del viaje.";
      else nuevos.push({id:uid("s"),nombre:nn,tipo:"viaje",orden:Date.now(),cambios:[{c:now,m:0}],color:col,meta:pres,metaNombre:$("nFin").value||"",etiquetas:[]});}
    else if(tv==="cartera")nuevos.push({id:uid("s"),nombre:nn,tipo:"cartera",orden:Date.now(),cambios:[{c:now,m:0}],color:col,meta:0,metaNombre:"",etiquetas:[]});
    else if(!(nm>=0))err="Pon los euros al mes del sobre nuevo.";
    else nuevos.push({id:uid("s"),nombre:nn,tipo:tv,orden:Date.now(),cambios:[{c:now,m:nm}],color:col,meta:0,metaNombre:"",etiquetas:[]});
  }
  var cobro=num($("aCobro").value);
  if(!(cobro>=0))err="Revisa lo que cobras al mes.";
  var rap=[];
  S.rapEdit.forEach(function(r){var nom=String(r.nombre||"").trim(),im=num(r.importe);if(!nom&&!(im>0))return;if(!nom||!(im>0)||!r.sobre){err="Revisa los gastos rápidos: cada uno necesita nombre, importe y sobre.";return;}rap.push({id:r.id||uid("r"),nombre:nom,importe:im,sobre:r.sobre,etiqueta:r.etiqueta||""});});
  var fij=[];
  S.fijEdit.forEach(function(r){var nom=String(r.nombre||"").trim(),im=num(r.importe),dia=Math.round(num(r.dia));if(!nom&&!(im>0))return;if(!nom||!(im>0)||!r.sobre||!(dia>=1&&dia<=31)){err="Revisa los gastos fijos: cada uno necesita nombre, importe, sobre y un día entre 1 y 31.";return;}fij.push({id:r.id||uid("f"),nombre:nom,importe:im,sobre:r.sobre,dia:dia});});
  var ajustes=[];
  Array.prototype.forEach.call(document.querySelectorAll(".asal"),function(i){
    if(!i.value.trim())return;var v=num(i.value);if(!isFinite(v)){err="Revisa lo que tienes ahora en cada sobre.";return;}
    var d=r2(v-(+i.dataset.orig));if(Math.abs(d)>=0.01)ajustes.push({t:"add",mov:{id:uid("m"),tipo:"ajuste",importe:d,sobre:i.dataset.id,sobreNombre:nombreSobre(i.dataset.id),nota:"Ajuste de saldo",etiqueta:"",fecha:hoyStr(),ts:Date.now()}});
  });
  Array.prototype.forEach.call(document.querySelectorAll(".asob"),function(i){
    if(!i.value.trim())return;var v=num(i.value);if(!isFinite(v)){err="Revisa los sobrantes de cada sobre.";return;}
    var d=r2(v-(+i.dataset.orig));if(Math.abs(d)>=0.01)ajustes.push({t:"add",mov:{id:uid("m"),tipo:"ajuste",importe:d,sobre:i.dataset.id,sobreNombre:nombreSobre(i.dataset.id),nota:"Ajuste de sobrantes",etiqueta:"",fecha:hoyStr(),ts:Date.now(),extra:{sobrante:true}}});
  });
  var rep={},tRep=sumaRep();
  Array.prototype.forEach.call(document.querySelectorAll(".arep"),function(i){var v=num(i.value);if(v>0)rep[i.dataset.id]=v;});
  if(Math.abs(tRep-100)>0.5)err="El reparto del dinero extra tiene que sumar 100 %.";
  var url=$("aUrl").value.trim();
  if(url&&!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url))err="La dirección de la hoja debe empezar por https://script.google.com/macros/s/ y terminar en /exec.";
  if(err){$("ajErr").textContent=err;return;}
  cerrar("vAj");aplicarTema($("aTema").value);
  if(url!==S.url){S.url=url;S.sinc=0;S.fallo=false;grabar();}
  if(JSON.stringify(limpiaSobres(nuevos))!==JSON.stringify(S.sobres))hacer({t:"sobres",sobres:nuevos});
  var suma=Array.prototype.map.call(document.querySelectorAll(".asuma:checked"),function(i){return i.value;});
  var cfg={inicio:primero(),cobro:cobro,rapidos:rap,fijos:fij,cobros:cobros(),reparto:rep,suma:suma};
  if(JSON.stringify(limpiaCfg(cfg))!==JSON.stringify(S.cfg))hacer({t:"cfg",cfg:cfg});
  if(ajustes.length)hacerVarios(ajustes);
  toast("Guardado");pintar();subir();aplicarFijos();
}
/* ---------- copia de seguridad ---------- */
function descargarCopia(){
  var datos=JSON.stringify({app:"mis-sobres",version:1,fecha:new Date().toISOString(),sobres:S.sobres,movs:S.movs,cfg:S.cfg},null,1);
  var nombre="mis-sobres-copia-"+hoyStr()+".json",blob=new Blob([datos],{type:"application/json"});
  try{var f=new File([blob],nombre,{type:"application/json"});if(navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f],title:"Copia de Mis sobres"}).catch(function(){});return;}}catch(e){}
  var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=nombre;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1000);
  toast("Copia descargada");
}
function restaurarCopia(file){
  var lec=new FileReader();
  lec.onload=function(){
    var d=null;try{d=JSON.parse(lec.result);}catch(e){}
    if(!d||d.app!=="mis-sobres"){toast("Ese archivo no es una copia de Mis sobres");return;}
    var ops=[],ids={};S.movs.forEach(function(m){ids[m.id]=1;});
    var bs=limpiaSobres(d.sobres),faltan=bs.filter(function(s){return !sobrePorId(s.id);});
    if(faltan.length)ops.push({t:"sobres",sobres:S.sobres.concat(faltan)});
    limpiaMovs(d.movs).forEach(function(m){if(ids[m.id])return;m.sobreNombre=nombreSobre(m.sobre);ops.push({t:"add",mov:m});});
    if(!ops.length){toast("No faltaba nada: ya lo tienes todo");return;}
    cerrar("vAj");hacerVarios(ops);
    toast("Restaurado: "+(ops.length-(faltan.length?1:0))+" movimientos"+(faltan.length?" y "+faltan.length+" sobres":""));
  };
  lec.readAsText(file);
}

/* ---------- eventos ---------- */
montarTeclado("mov");montarTeclado("tr");montarTeclado("sal");
$("fComp").addEventListener("change",pintarComp);
Array.prototype.forEach.call(document.querySelectorAll('input[name="pago"]'),function(r){r.addEventListener("change",pintarComp);});
$("fPersona").addEventListener("input",pintarComp);
$("fParte").addEventListener("input",function(){S.parteTocada=true;pintarComp();});
Array.prototype.forEach.call(document.querySelectorAll("[data-parte]"),function(b){b.addEventListener("click",function(){
  var imp=num(S.imp.mov)||0,v=b.dataset.parte==="mitad"?r2(imp/(Math.max(1,personasCampo().length)+1)):b.dataset.parte==="nada"?0:imp;
  $("fParte").value=String(v).replace(".",",");S.parteTocada=true;pintarComp();});});
$("formSal").addEventListener("submit",guardarSal);
$("bCobrado").addEventListener("click",heCobrado);
$("fRep").addEventListener("change",pintarRep);
$("fBuscar").addEventListener("input",pintarMovs);
$("bExportar").addEventListener("click",abrirExp);
$("expCerrar").addEventListener("click",function(){cerrar("vExp");});
$("expPdf").addEventListener("click",function(){try{window.print();}catch(e){toast("No se puede imprimir desde aquí");}});
$("expCopiar").addEventListener("click",function(){
  var t=$("expTexto").textContent;
  if(navigator.share){navigator.share({title:$("expTitulo").textContent,text:t}).catch(function(){});return;}
  if(navigator.clipboard)navigator.clipboard.writeText(t).then(function(){toast("Copiado");},function(){toast("No se pudo copiar");});
});
$("nTipo").addEventListener("change",tipoNuevo);
$("aFijoAdd").addEventListener("click",function(){var g=porTipo("gasto");S.fijEdit.push({id:uid("f"),nombre:"",importe:"",sobre:g.length?g[0].id:"",dia:""});pintarFijEdit();});
$("aBackup").addEventListener("click",descargarCopia);
$("aRestore").addEventListener("change",function(){if(this.files&&this.files[0])restaurarCopia(this.files[0]);this.value="";});
$("salCancel").addEventListener("click",function(){S.editando=null;cerrar("vSal");});
$("bGasto").addEventListener("click",function(){abrirMov("gasto");});
$("bIngreso").addEventListener("click",function(){abrirMov("ingreso");});
$("bMover").addEventListener("click",function(){abrirTr("mover");});
$("bAjustes").addEventListener("click",abrirAj);
$("movCancel").addEventListener("click",function(){S.editando=null;cerrar("vMov");});
$("trCancel").addEventListener("click",function(){S.editando=null;cerrar("vTr");});
$("ajCancel").addEventListener("click",function(){cerrar("vAj");});
$("formMov").addEventListener("submit",guardarMov);
$("formTr").addEventListener("submit",guardarTr);
$("formAj").addEventListener("submit",guardarAj);
$("aRapAdd").addEventListener("click",function(){var g=porTipo("gasto");S.rapEdit.push({id:uid("r"),nombre:"",importe:"",sobre:g.length?g[0].id:"",etiqueta:""});pintarRapEdit();});
$("aCobro").addEventListener("input",suma);$("nMensual").addEventListener("input",suma);
$("fCiclo").addEventListener("change",function(){S.ciclo=this.value==="todo"?"todo":+this.value;pintarResumen();pintarMovs();});
$("fSobre").addEventListener("change",function(){pintarResumen();pintarMovs();});
["vMov","vTr","vAj","vSal","vExp"].forEach(function(id){$(id).addEventListener("click",function(e){if(e.target===this)cerrar(id);});});
document.addEventListener("keydown",function(e){if(e.key==="Escape")cerrar("vAj");});
window.addEventListener("online",subir);
document.addEventListener("visibilitychange",function(){if(!document.hidden){pintar();subir();aplicarFijos();Pro.enviar();}});
window.addEventListener("online",function(){Pro.enviar();});
setInterval(function(){if(S.cola.length)subir();},30000);


/* ---------- Sincronización Pro: cifrada en el dispositivo, al instante entre dispositivos ---------- */
var FB_CONFIG=window.MS_FIREBASE||null;
var FBV="10.12.2";
var Pro=(function(){
  var be=null,parar=null,listo=false,enviando=false;
  function b64(buf){var s="",a=new Uint8Array(buf);for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s);}
  function deb64(t){var s=atob(t),a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a;}
  function derivar(clave,sal){
    var enc=new TextEncoder();
    return crypto.subtle.importKey("raw",enc.encode(clave),"PBKDF2",false,["deriveBits"])
      .then(function(k){return crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode("mis-sobres:"+sal),iterations:210000,hash:"SHA-256"},k,256);})
      .then(b64);
  }
  var cacheKey={};
  function llave(){var r=S.pro.key;if(cacheKey[r])return Promise.resolve(cacheKey[r]);
    return crypto.subtle.importKey("raw",deb64(r),"AES-GCM",false,["encrypt","decrypt"]).then(function(k){cacheKey[r]=k;return k;});}
  function cifrar(obj){var iv=crypto.getRandomValues(new Uint8Array(12));
    return llave().then(function(k){return crypto.subtle.encrypt({name:"AES-GCM",iv:iv},k,new TextEncoder().encode(JSON.stringify(obj)));})
      .then(function(c){return {iv:b64(iv),c:b64(c)};});}
  function descifrar(d){return llave().then(function(k){return crypto.subtle.decrypt({name:"AES-GCM",iv:deb64(d.iv)},k,deb64(d.c));})
      .then(function(p){return JSON.parse(new TextDecoder().decode(p));});}
  function backend(){
    if(be)return Promise.resolve(be);
    if(window.MS_BACKEND){be=window.MS_BACKEND;return Promise.resolve(be);}
    if(!FB_CONFIG)return Promise.reject(new Error("sin-config"));
    var u="https://www.gstatic.com/firebasejs/"+FBV+"/";
    return Promise.all([import(u+"firebase-app.js"),import(u+"firebase-auth.js"),import(u+"firebase-firestore.js")]).then(function(m){
      var A=m[0],Au=m[1],F=m[2],app=A.initializeApp(FB_CONFIG),auth=Au.getAuth(app),db;
      try{db=F.initializeFirestore(app,{localCache:F.persistentLocalCache()});}catch(e){db=F.getFirestore(app);}
      be={
        entrar:function(email,pw,crear){return (crear?Au.createUserWithEmailAndPassword:Au.signInWithEmailAndPassword)(auth,email,pw).then(function(r){return r.user.uid;});},
        usuario:function(){return new Promise(function(ok){var off=Au.onAuthStateChanged(auth,function(u){off();ok(u?u.uid:null);});});},
        salir:function(){return Au.signOut(auth);},
        leerMeta:function(uid){return F.getDoc(F.doc(db,"users",uid,"meta","check")).then(function(d){return d.exists()?d.data():null;});},
        ponerMeta:function(uid,data){return F.setDoc(F.doc(db,"users",uid,"meta","check"),data);},
        poner:function(uid,oid,data){data.t=F.serverTimestamp();return F.setDoc(F.doc(db,"users",uid,"ops",oid),data);},
        escuchar:function(uid,cb,err){return F.onSnapshot(F.query(F.collection(db,"users",uid,"ops"),F.orderBy("t")),{includeMetadataChanges:false},function(snap){
          cb(snap.docChanges().filter(function(c){return c.type==="added";}).map(function(c){return {id:c.doc.id,data:c.doc.data()};}));},err);}
      };
      return be;
    });
  }
  function estado(t){S.proEstado=t;var e=$("proEstado");if(e)e.textContent=t;}
  var colaRx=Promise.resolve();
  function recibir(lista){colaRx=colaRx.then(function(){return recibir2(lista);});}
  function recibir2(lista){
    var nuevos=lista.filter(function(x){return !S.vistos[x.id];});if(!nuevos.length){estado("✓ Sincronizado");return;}
    return Promise.all(nuevos.map(function(x){return descifrar(x.data).then(function(op){return {id:x.id,op:op};},function(){return null;});})).then(function(r){
      r.forEach(function(x){if(!x||S.vistos[x.id])return;S.vistos[x.id]=1;aplicar(x.op);});
      grabar();pintar();estado("✓ Sincronizado");
    });
  }
  function enviar(){
    if(!S.pro||!listo||enviando||!S.colaPro.length)return;
    enviando=true;var op=S.colaPro[0];
    cifrar(op).then(function(d){return be.poner(S.pro.uid,op.oid,d);}).then(function(){
      S.colaPro.shift();grabar();enviando=false;estado(S.colaPro.length?"Subiendo…":"✓ Sincronizado");enviar();
    },function(){enviando=false;estado("Sin conexión: se enviará solo");});
  }
  function arrancar(){
    if(!S.pro)return;
    estado("Conectando…");
    backend().then(function(b){return b.usuario();}).then(function(u){
      if(u!==S.pro.uid){estado("Vuelve a entrar en Ajustar sobres");return;}
      listo=true;if(parar)parar();
      parar=be.escuchar(S.pro.uid,recibir,function(){estado("Sin conexión");});
      enviar();
    },function(e){estado(e&&e.message==="sin-config"?"":"Sin conexión: tus datos siguen guardados aquí");});
  }
  /* crear=true: cuenta nueva. Devuelve un texto para mostrar. */
  function activar(email,pw,clave,crear){
    if(!email||!pw)return Promise.reject(new Error("Pon tu correo y una contraseña."));
    if(!clave||clave.length<6)return Promise.reject(new Error("La clave secreta debe tener al menos 6 caracteres."));
    var uidU,key;
    return backend().then(function(b){return b.entrar(email,pw,crear);}).then(function(u){uidU=u;return derivar(clave,u);})
      .then(function(k){key=k;S.pro={uid:uidU,email:email,key:key};return be.leerMeta(uidU);})
      .then(function(meta){
        if(!meta){
          /* Primer dispositivo: sube tus datos actuales */
          return cifrar({ok:"mis-sobres"}).then(function(chk){return be.ponerMeta(uidU,chk);}).then(function(){
            var snap={t:"snap",oid:uid("o"),sobres:S.sobres,movs:S.movs,cfg:S.cfg};
            S.vistos={};S.vistos[snap.oid]=1;S.colaPro=[snap];grabar();listo=true;
            if(parar)parar();parar=be.escuchar(uidU,recibir,function(){estado("Sin conexión");});enviar();
            return "Listo. Tus datos se han subido cifrados. Ahora entra con la misma cuenta y clave en tus otros dispositivos.";
          });
        }
        return descifrar(meta).then(function(x){if(!x||x.ok!=="mis-sobres")throw 0;},function(){throw 0;}).then(function(){
          try{localStorage.setItem("mis-sobres-copia-antes-pro",JSON.stringify({sobres:S.sobres,movs:S.movs,cfg:S.cfg,fecha:Date.now()}));}catch(e){}
          S.vistos={};S.colaPro=[];S.movs=[];grabar();listo=true;
          if(parar)parar();parar=be.escuchar(uidU,recibir,function(){estado("Sin conexión");});
          return "Listo. Este dispositivo ya está sincronizado con los demás.";
        },function(){S.pro=null;grabar();throw new Error("La clave secreta no es correcta.");});
      })
      .catch(function(e){
        if(e&&e.message&&!e.code)throw e;
        var c=(e&&e.code)||"";S.pro=null;grabar();
        throw new Error(c.indexOf("email-already-in-use")>=0?"Ese correo ya tiene cuenta: pulsa «Entrar».":
          c.indexOf("invalid-credential")>=0||c.indexOf("wrong-password")>=0||c.indexOf("user-not-found")>=0?"Correo o contraseña incorrectos.":
          c.indexOf("weak-password")>=0?"La contraseña debe tener al menos 6 caracteres.":
          c.indexOf("invalid-email")>=0?"El correo no es válido.":
          c.indexOf("network")>=0?"Sin conexión. Inténtalo con internet.":"No se ha podido conectar ("+(c||"error")+").");
      });
  }
  function desactivar(){if(parar)parar();parar=null;listo=false;var b=be;S.pro=null;S.colaPro=[];S.vistos={};grabar();estado("");if(b)b.salir().catch(function(){});}
  return {arrancar:arrancar,enviar:enviar,activar:activar,desactivar:desactivar,disponible:function(){return !!(FB_CONFIG||window.MS_BACKEND);}};
})();
function pintarPro(){
  var box=$("proBox");if(!box)return;
  box.hidden=!Pro.disponible();
  $("proOff").hidden=!!S.pro;$("proOn").hidden=!S.pro;
  if(S.pro){$("proQuien").textContent="Conectado como "+S.pro.email;$("proEstado").textContent=S.proEstado||"";}
  $("proErr").textContent="";$("proMsg").textContent="";
}
function botonPro(crear){
  $("proErr").textContent="";$("proMsg").textContent="Conectando…";
  Pro.activar($("proEmail").value.trim(),$("proPw").value,$("proClave").value,crear).then(function(t){
    $("proPw").value="";$("proClave").value="";pintarPro();$("proMsg").textContent=t;
  },function(e){$("proMsg").textContent="";$("proErr").textContent=e.message;});
}

/* ---------- arranque ---------- */
cargar();pintar();subir();aplicarFijos();Pro.arrancar();
Array.prototype.forEach.call(document.querySelectorAll('input[name="dir"]'),function(r){r.addEventListener("change",function(){
  var d=salDir(),c=S.salCuenta||{saldo:0};
  if(d==="ajuste")S.imp.sal=fmtImp(Math.abs(c.saldo));else if(d==="pago"||d==="cobro")S.imp.sal=fmtImp(Math.abs(c.saldo));else S.imp.sal="";
  pintarPantalla("sal");pintarSalForm();});});
$("bPersona").addEventListener("click",function(){abrirSal(null);});
$("bCartera").addEventListener("click",crearCartera);
$("salRenBtn").addEventListener("click",function(){
  var nuevo=$("salRen").value.trim(),viejo=S.salPersona;
  if(!nuevo){$("salErr").textContent="Escribe el nombre nuevo.";return;}
  if(nuevo===viejo)return;
  renombrarPersona(viejo,nuevo);S.salPersona=nuevo;$("salTitulo").textContent="Cuentas con "+nuevo;pintarSalHist();toast("Nombre cambiado a "+nuevo);
});
$("proCrear").addEventListener("click",function(){botonPro(true);});
$("proEntrar").addEventListener("click",function(){botonPro(false);});
$("proSalir").addEventListener("click",function(){Pro.desactivar();pintarPro();});
if("serviceWorker" in navigator){
  var habia=!!navigator.serviceWorker.controller,recargado=false;
  navigator.serviceWorker.addEventListener("controllerchange",function(){if(habia&&!recargado){recargado=true;location.reload();}});
  window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){});});
}
})();

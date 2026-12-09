/* VF&A National — consented request to the public IBGE API, no visitor data included. */
(function(){
'use strict';
const el=id=>document.getElementById(id),button=el('ibge-load'),map=el('ibge-map'),status=el('ibge-status'),caption=el('ibge-caption');
if(!button||!map||!status)return;
const regions=['Norte','Nordeste','Sudeste','Sul','Centro-Oeste'];
const ns='http://www.w3.org/2000/svg';
const project=([lon,lat])=>[(lon+75)*14+20,(6-lat)*14+20];
function pathFor(geo){
 if(!geo||!Array.isArray(geo.features)||!geo.features.length)throw Error('Malha sem feições');
 let count=0;const pieces=[];
 for(const f of geo.features){
  const g=f.geometry;if(!g||!['Polygon','MultiPolygon'].includes(g.type))throw Error('Geometria inesperada');
  const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;
  for(const poly of polys)for(const ring of poly){
   if(!Array.isArray(ring)||ring.length<4)throw Error('Anel inválido');
   const points=ring.map(p=>{if(!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1])||p[0]<-80||p[0]>-25||p[1]<-40||p[1]>10)throw Error('Coordenada fora da faixa esperada');count++;if(count>150000)throw Error('Malha muito extensa');return project(p).map(n=>n.toFixed(2)).join(' ')});
   pieces.push('M'+points.join('L')+'Z');
  }
 }
 if(!pieces.length)throw Error('Malha vazia');return pieces.join(' ');
}
function select(name){for(const p of map.querySelectorAll('path'))p.setAttribute('aria-pressed',String(p.dataset.region===name));const b=Array.from(document.querySelectorAll('#regions button')).find(x=>x.dataset.region===name);if(b)b.click()}
el('regions').addEventListener('click',e=>{if(e.target.dataset.region)for(const p of map.querySelectorAll('path'))p.setAttribute('aria-pressed',String(p.dataset.region===e.target.dataset.region))});
button.addEventListener('click',async()=>{
 button.disabled=true;status.textContent='Consultando a malha territorial do IBGE…';
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const geometries=await Promise.all(regions.map(async(name,i)=>{
   const url='https://servicodados.ibge.gov.br/api/v3/malhas/regioes/'+(i+1)+'?formato=application%2Fvnd.geo%2Bjson&qualidade=minima';
   const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});if(!res.ok)throw Error('Fonte indisponível');
   return {name,d:pathFor(await res.json())}
  }));
  const frag=document.createDocumentFragment();
  for(const item of geometries){const p=document.createElementNS(ns,'path');p.setAttribute('d',item.d);p.setAttribute('fill-rule','evenodd');p.setAttribute('tabindex','0');p.setAttribute('role','button');p.setAttribute('aria-label',item.name);p.setAttribute('aria-pressed','false');p.dataset.region=item.name;const t=document.createElementNS(ns,'title');t.textContent=item.name;p.append(t);p.addEventListener('click',()=>select(item.name));p.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(item.name)}});frag.append(p)}
  map.replaceChildren(frag);map.hidden=false;map.removeAttribute('hidden');caption.hidden=false;status.textContent='Malha simplificada carregada da fonte oficial. Selecione uma região pelo mapa ou pelos botões.';button.hidden=true;
 }catch(e){map.hidden=true;map.setAttribute('hidden','');caption.hidden=true;status.textContent='Não foi possível validar a malha do IBGE nesta conexão. Use os botões regionais e o link para a cartografia oficial.';button.disabled=false}
 finally{clearTimeout(timeout)}
});
})();
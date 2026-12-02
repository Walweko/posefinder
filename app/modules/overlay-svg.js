import {SEGMENTS,validPoint} from "./geometry2d.js";
const NS="http://www.w3.org/2000/svg";
export const POINT_LABELS=["Nariz","Ojo izquierdo","Ojo derecho","Oreja izquierda","Oreja derecha","Hombro izquierdo","Hombro derecho","Codo izquierdo","Codo derecho","Muñeca izquierda","Muñeca derecha","Cadera izquierda","Cadera derecha","Rodilla izquierda","Rodilla derecha","Tobillo izquierdo","Tobillo derecho","Centro de hombros","Centro de pelvis"];
function element(name,attributes){
  const node=document.createElementNS(NS,name);
  Object.entries(attributes).forEach(([key,value])=>node.setAttribute(key,String(value)));
  return node;
}
export function skeletonSVG({points,valid,width,height,kind,opacity,selected,onSelect,signal}){
  const svg=element("svg",{viewBox:`0 0 ${width} ${height}`,preserveAspectRatio:"xMidYMid meet",class:"pose-overlay "+kind,"aria-label":kind==="query"?"Esqueleto de consulta":"Esqueleto de referencia"});
  svg.style.opacity=opacity;
  svg.setAttribute("role","group");
  const segments=SEGMENTS.filter(([a,b])=>a<points.length&&b<points.length&&valid[a]&&valid[b]);
  for(const [a,b] of segments){
    svg.append(element("line",{x1:points[a][0],y1:points[a][1],x2:points[b][0],y2:points[b][1],
      "vector-effect":"non-scaling-stroke",class:a===selected||b===selected?"selected-segment":""}));
  }
  points.forEach((point,index)=>{
    if(!valid[index] || index>16)return;
    const radius=Math.max(width,height)*.009;
    const marker=element(kind==="query"?"circle":"rect",kind==="query"
      ? {cx:point[0],cy:point[1],r:radius}
      : {x:point[0]-radius,y:point[1]-radius,width:radius*2,height:radius*2});
    marker.setAttribute("class",index===selected?"selected-point":"");
    marker.setAttribute("tabindex","0");
    marker.setAttribute("role","button");
    marker.setAttribute("aria-label",POINT_LABELS[index]||"Punto");
    marker.setAttribute("aria-pressed",String(index===selected));
    marker.addEventListener("click",()=>onSelect(index),{signal});
    marker.addEventListener("keydown",event=>{
      if(event.key==="Enter"||event.key===" "){event.preventDefault();onSelect(index);}
    },{signal});
    svg.append(marker);
  });
  return svg;
}

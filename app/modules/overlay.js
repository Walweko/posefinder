import {requestJSON} from "./api.js";
import {FLIP,SEGMENTS,validPoint,validateGeometry,transformPoints,reflectPoints,normalizePose,segmentDifferences,fitMatrix} from "./geometry2d.js";
import {skeletonSVG,POINT_LABELS} from "./overlay-svg.js";

export function initOverlay(signal){
  const $=id=>document.getElementById(id);
  const mode=$("overlayMode"),opacity=$("overlayOpacity");
  let current=null,geometry=null,generation=0,scope=null,drawScope=null;
  let selected=5;
  let originalPhoto=null;
  let originalReference=null;
  function clear(){
    generation++;
    scope?.abort();drawScope?.abort();
    geometry=null;current=null;originalPhoto=null;originalReference=null;
    document.querySelectorAll(".pose-overlay").forEach(svg=>svg.remove());
    $("overlayNormalized").replaceChildren();
    $("overlayAnalysis").replaceChildren();
  }
  function options(){
    $("comparisonContent").dataset.overlay=mode.value;
    const normalized=mode.value==="normalized";
    document.querySelectorAll(".comparison-visual").forEach(node=>{node.hidden=normalized;});
    $("overlayNormalized").hidden=!normalized;
    $("overlayControls").hidden=mode.value==="original";
    $("overlayAnalysis").hidden=mode.value==="original";
    $("comparisonAnnotationLabel").hidden=mode.value!=="original" || current?.snapshot.mode!=="image" || !current?.annotation;
  }
  function selectPoint(index){
    selected=index;
    $("overlayJoint").value=String(index);
    draw();
    $("overlayJoint").focus();
  }
  function draw(){
    drawScope?.abort();drawScope=new AbortController();
    options();
    document.querySelectorAll(".pose-overlay").forEach(svg=>svg.remove());
    $("overlayNormalized").replaceChildren();
    if(mode.value==="original"){
      const photo=$("comparisonOriginal").querySelector("img");
      if(photo&&originalPhoto)photo.src=originalPhoto;
      if(originalReference)$("comparisonReferenceImage").src=originalReference;
      return;
    }
    if(!geometry){
      $("overlayNormalized").textContent=$("overlayStatus").textContent||"Metadatos no disponibles.";
      return;
    }
    const query=geometry.query,reference=geometry.reference;
    const qValid=query.points.map(p=>validPoint(p)),rOriginal=reference.points.map(p=>validPoint(p));
    const rValid=reference.mirrored?FLIP.map(i=>rOriginal[i]):rOriginal;
    const offset=current.snapshot.mode==="image"?.5:0;
    const queryPoints=transformPoints(query.points,query.matrix).map(([x,y,c])=>[x+offset,y+offset,c]);
    let referencePoints=transformPoints(reference.points,reference.matrix).map(([x,y,c])=>[x+.5,y+.5,c]);
    if(reference.mirrored)referencePoints=FLIP.map(i=>referencePoints[i]);
    const settings={opacity:Number(opacity.value),selected,onSelect:selectPoint,signal:drawScope.signal};
    if(mode.value==="images"){
      if(current.snapshot.mode!=="video" && originalReference)$("comparisonReferenceImage").src=originalReference+"&esqueleto=0";
      for(const [kind,data,points,valid,container] of [
        ["query",query,queryPoints,qValid,$("comparisonOriginal")],
        ["reference",reference,referencePoints,rValid,$("comparisonReferenceImage").parentElement]
      ]){
        if(!$(kind==="query"?"overlayQuery":"overlayReference").checked)continue;
        const extended=points.map(p=>[...p]),present=[...valid];
        for(const [a,b] of [[5,6],[11,12]]){
          extended.push([(points[a][0]+points[b][0])/2,(points[a][1]+points[b][1])/2,1]);
          present.push(valid[a]&&valid[b]);
        }
        container.append(skeletonSVG({...settings,kind,points:extended,valid:present,width:data.output[0],height:data.output[1]}));
      }
      if(current.snapshot.mode==="image"&&query.image)$("comparisonOriginal").querySelector("img").src=query.image;
    }else{
      const a=normalizePose(query.points);
      const reflected=reference.mirrored?reflectPoints(reference.points):reference.points;
      const b=normalizePose(reflected);
      const title=document.createElement("h2");title.textContent="Comparación 2D normalizada";
      $("overlayNormalized").append(title);
      if(!a||!b){$("overlayNormalized").append(document.createTextNode("Información insuficiente para alinear las poses."));return;}
      const all=[...a.points.filter((_,i)=>a.confidence[i]>0),...b.points.filter((_,i)=>b.confidence[i]>0)];
      const minX=Math.min(...all.map(p=>p[0])),minY=Math.min(...all.map(p=>p[1]));
      const w=Math.max(...all.map(p=>p[0]))-minX,h=Math.max(...all.map(p=>p[1]))-minY;
      if(w<1e-6||h<1e-6){$("overlayNormalized").append(document.createTextNode("Información insuficiente para alinear las poses."));return;}
      const matrix=fitMatrix(w,h,440,440);
      const stage=document.createElement("div");stage.className="normalized-stage";$("overlayNormalized").append(stage);
      for(const [kind,data] of [["query",a],["reference",b]]){
        if(!$(kind==="query"?"overlayQuery":"overlayReference").checked)continue;
        const points=transformPoints(data.points.map((p,i)=>[p[0]-minX,p[1]-minY,data.confidence[i]]),matrix).map(([x,y,c])=>[x+30,y+30,c]);
        stage.append(skeletonSVG({...settings,kind,points,valid:data.confidence.map(c=>c>0),width:500,height:500}));
      }
    }
    const rNormalized=reference.mirrored?reflectPoints(reference.points):reference.points;
    const segments=segmentDifferences(query.points,rNormalized);
    const analysis=$("overlayAnalysis");analysis.replaceChildren();
    const h=document.createElement("h3");h.textContent="Discrepancias entre segmentos 2D";
    const point=document.createElement("p");
    const q=query.points[selected],r=(reference.mirrored?FLIP.map(i=>reference.points[i]):reference.points)[selected];
    point.textContent=POINT_LABELS[selected]+" · Consulta "+(qValid[selected]?(current.snapshot.mode==="image"?"confianza "+q[2].toFixed(2):"punto generado por el rig"):"ausente o insuficiente")
      +" · Referencia "+(rValid[selected]?"confianza "+r[2].toFixed(2):"ausente o insuficiente");
    const summary=document.createElement("p");
    const comparable=qValid.filter((valid,index)=>valid&&rValid[index]).length;
    summary.textContent=`${qValid.filter(Boolean).length}/17 puntos de consulta · ${rValid.filter(Boolean).length}/17 de referencia · ${comparable}/17 articulaciones comparables · ${segments.length}/14 segmentos comparables.`;
    const table=document.createElement("table");
    const caption=document.createElement("caption");caption.textContent="Diferencia de direcciones proyectadas en 2D";
    table.append(caption);
    for(const segment of segments){
      const row=table.insertRow();
      row.insertCell().textContent=POINT_LABELS[segment.a]+" – "+POINT_LABELS[segment.b];
      row.insertCell().textContent=segment.degrees.toLocaleString("es",{maximumFractionDigits:2})+"°";
    }
    const absent=document.createElement("p");
    const missing=valid=>POINT_LABELS.slice(0,17).filter((_,i)=>!valid[i]).join(", ")||"ninguno";
    absent.textContent="Ausentes o insuficientes · Consulta "+missing(qValid)+". Referencia "+missing(rValid)+".";
    analysis.append(h,point,summary,absent,table);
  }
  async function show(comparison){
    clear();current=comparison;
    originalPhoto=$("comparisonOriginal").querySelector("img")?.src;
    originalReference=$("comparisonReferenceImage").src;
    const token=generation;
    scope=new AbortController();
    $("overlayStatus").textContent="Cargando geometría de la consulta original…";
    options();
    try{
      const source=comparison.geometry;
      if(!source || source.version!==1)throw new Error("Esta consulta no contiene metadatos geométricos. Ejecuta una nueva búsqueda.");
      const conventions=source.conventions;
      if(conventions?.version!==1 || conventions.threshold!==.4 || JSON.stringify(conventions.flip)!==JSON.stringify(FLIP)
        || JSON.stringify(conventions.segments)!==JSON.stringify(SEGMENTS))throw new Error("Convenciones geométricas no compatibles.");
      const {snapshot,reference}=comparison;
      let query;
      if(snapshot.mode==="image")query=source.query;
      else{
        const camera=snapshot.cameras[reference.vista];
        query={version:1,points:snapshot.poses[reference.vista],original:[camera.width,camera.height],output:[camera.width,camera.height],matrix:[1,0,0,0,1,0,0,0,1]};
      }
      let ref;
      if(snapshot.mode==="video"){
        ref=structuredClone(source.frames?.[reference.archivo]);
        if(!ref)throw new Error("El fotograma no contiene la geometría confirmada.");
        if(ref.frame!==Number(reference.archivo.match(/^f(\d{7})\.jpg$/)?.[1]) || !Number.isFinite(ref.fps) || ref.fps<=0)throw new Error("Identidad de fotograma no compatible.");
        if(reference.espejo){
          const width=ref.original[0];
          ref.matrix=[-1,0,width-1,0,1,0,0,0,1];ref.mirrored=true;
        }
      }else{
        const expected=source.index_sha256;
        ref=await requestJSON("/api/geometria/"+reference.id+"?espejo="+(reference.espejo?1:0)+(expected?"&indice="+encodeURIComponent(expected):""),{signal:scope.signal});
        if(ref.reference!==reference.id || expected&&ref.index_sha256!==expected)throw new Error("La geometría pertenece a otra referencia o índice.");
      }
      if(token!==generation||signal.aborted)return;
      geometry={query:validateGeometry(query),reference:validateGeometry(ref)};
      $("overlayStatus").textContent="Geometría original disponible.";
      draw();
    }catch(error){
      if(token!==generation||signal.aborted)return;
      $("overlayStatus").textContent=error.message||"Metadatos geométricos no disponibles.";
      draw();
    }
  }
  for(const id of ["overlayMode","overlayQuery","overlayReference","overlayOpacity"])$(id).addEventListener("input",draw,{signal});
  $("overlayJoint").addEventListener("change",()=>selectPoint(Number($("overlayJoint").value)),{signal});
  POINT_LABELS.slice(0,17).forEach((label,index)=>$("overlayJoint").add(new Option(label,String(index))));
  $("overlayJoint").value=String(selected);
  signal.addEventListener("abort",clear,{once:true});
  return {show,clear};
}

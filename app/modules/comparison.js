import {initOverlay} from "./overlay.js";
import {API_URL} from "./api.js";
import {createComparison,selectComparison,winningCamera} from "./comparison-state.js";
import {comparisonMetrics,referencePresentation} from "./comparison-metrics.js";

export function initComparison({media,signal}) {
  const $=id=>document.getElementById(id);
  const overlay=initOverlay(signal);
  let comparison=null;
  let generation=0;
  let releaseScene=()=>{};
  let photoUrl=null;
  let viewScope=null;

  function cleanup(){
    overlay.clear();
    generation++;
    viewScope?.abort();
    releaseScene();
    releaseScene=()=>{};
    $("comparisonOriginal").querySelectorAll("img").forEach(image=>image.removeAttribute("src"));
    if(photoUrl)URL.revokeObjectURL(photoUrl);
    photoUrl=null;
  }
  function appendMetric(list,label,value){
    const term=document.createElement("dt"),description=document.createElement("dd");
    term.textContent=label;
    description.textContent=value;
    list.append(term,description);
  }
  function presentMetrics(){
    const {snapshot,reference}=comparison;
    const metrics=comparisonMetrics(snapshot,reference);
    $("comparisonSimilarity").textContent=metrics.similarity;
    const list=$("comparisonMetrics");
    list.replaceChildren();
    for(const [label,value] of [
      ["Diferencia angular",metrics.angle],["Cobertura · consulta → referencia",metrics.coverage],
      ["Distancia compuesta",metrics.distance],["Vista ganadora",metrics.view],
      ["Espejo",metrics.mirror],["Instante",metrics.time]
    ])appendMetric(list,label,value);
    const source=document.createElement("dd"),term=document.createElement("dt");
    term.textContent="Procedencia";
    if(typeof reference.fuente==="string" && /^https?:\/\//i.test(reference.fuente)){
      const link=document.createElement("a");
      link.href=reference.fuente;link.target="_blank";link.rel="noopener noreferrer";
      link.textContent=reference.licencia||"Fuente original";
      source.append(link);
    }else source.textContent="No disponible";
    list.append(term,source);
    $("comparisonRanking").textContent=snapshot.mode==="video"
      ? "El video selecciona y deduplica coincidencias por diferencia angular. La similitud es una escala derivada, no una probabilidad."
      : "La galería se ordena por distancia compuesta, que combina direcciones, coordenadas normalizadas y cobertura. La similitud es una escala derivada, no una probabilidad.";
    const parameters=$("comparisonParameters");
    parameters.replaceChildren();
    const modes={pose:"Maniquí 3D",image:"Fotografía",video:"Video"};
    for(const [label,value] of [
      ["Modalidad",modes[snapshot.mode]],["Archivo",snapshot.filename||"No disponible"],
      ["Vistas enviadas",snapshot.poses?String(snapshot.poses.length):"Detección fotográfica"],
      ["Perspectiva",snapshot.mode==="image"?"Fotografía original":snapshot.viewMode==="any"?"Ocho vistas":"Cámara de la consulta"],
      ["Espejo permitido",snapshot.espejo?"Sí":"No"],
      ["Máximo de referencias",snapshot.mode==="video"?"No disponible":String(snapshot.top)],
      ["Tolerancia",snapshot.tolerancia||"No disponible"]
    ])appendMetric(parameters,label,value);
  }

  async function refresh(){
    cleanup();
    const currentGeneration=generation;
    const visible=document.body.dataset.space==="comparador";
    if(!visible)return;
    $("comparisonEmpty").hidden=Boolean(comparison);
    $("comparisonContent").hidden=!comparison;
    if(!comparison)return;
    viewScope=new AbortController();
    const {snapshot,reference}=comparison;
    $("comparisonStatus").textContent="";
    $("comparisonQueryId").textContent="Consulta "+comparison.queryId;
    $("comparisonQueryId").title=comparison.queryId;
    $("comparisonOriginalMeta").textContent=snapshot.mode==="image"
      ? snapshot.filename : "Pose capturada · perspectiva fijada de la vista ganadora";
    $("comparisonReferenceMeta").textContent=snapshot.mode==="video"
      ? "Fotograma · "+comparisonMetrics(snapshot,reference).time+(reference.espejo?" · orientación reflejada":"")
      : "Referencia "+reference.id+(reference.espejo?" · orientación reflejada":"");
    const presentation=referencePresentation(snapshot.mode,reference);
    const image=$("comparisonReferenceImage");
    image.src=API_URL+presentation.url;
    image.classList.toggle("is-reflected",presentation.reflected);
    image.addEventListener("error",()=>{$("comparisonStatus").textContent="La imagen de coincidencia ya no está disponible. Vuelve a ejecutar la búsqueda si el archivo temporal ha caducado.";},{signal:viewScope.signal});
    presentMetrics();
    const list=$("comparisonReferences");
    list.replaceChildren();
    comparison.references.forEach((item,index)=>{
      const button=document.createElement("button");
      button.type="button";
      button.className="comparison-thumbnail";
      button.setAttribute("aria-pressed",String(index===comparison.index));
      const thumb=document.createElement("img");
      const visual=referencePresentation(snapshot.mode,item);
      thumb.src=API_URL+visual.url;
      thumb.alt="";
      thumb.classList.toggle("is-reflected",visual.reflected);
      const text=document.createElement("span");
      text.textContent=(snapshot.mode==="video"?"Fotograma "+comparisonMetrics(snapshot,item).time:"Referencia "+item.id)+" · "+comparisonMetrics(snapshot,item).angle;
      button.append(thumb,text);
      button.addEventListener("click",()=>{
        comparison=selectComparison(comparison,index);
        refresh();
        $("comparisonReferences").children[index]?.focus();
      },{signal:viewScope.signal});
      list.append(button);
    });
    $("comparisonVideoReturn").hidden=snapshot.mode!=="video";
    const original=$("comparisonOriginal");
    original.replaceChildren();
    $("comparisonAnnotationLabel").hidden=snapshot.mode!=="image" || !comparison.annotation;
    if(snapshot.mode==="image"){
      photoUrl=URL.createObjectURL(snapshot.file);
      const photo=document.createElement("img");
      photo.alt="Fotografía original de la consulta";
      photo.src=$("comparisonAnnotation").checked && comparison.annotation?comparison.annotation:photoUrl;
      original.append(photo);
      overlay.show(comparison);
      return;
    }
    const camera=winningCamera(comparison);
    if(!camera){
      original.textContent="La consulta no incluye los datos de cámara necesarios. Ejecuta una nueva búsqueda.";
      return;
    }
    const canvas=document.createElement("canvas");
    canvas.id="comparisonCanvas";
    canvas.setAttribute("role","img");
    canvas.setAttribute("aria-label","Pose original reconstruida con la perspectiva ganadora, sin modificar el Editor");
    original.append(canvas);
    overlay.show(comparison);
    try{
      const {renderComparisonPose}=await import("./comparison-scene.js");
      if(currentGeneration!==generation || signal.aborted)return;
      releaseScene=renderComparisonPose(canvas,snapshot,camera);
    }catch{
      if(currentGeneration===generation)original.textContent="No se pudo cargar el visor de la pose original. La referencia y las métricas siguen disponibles.";
    }
  }
  window.addEventListener("pose-reference-selected",event=>{
    try{comparison=createComparison(event.detail);}
    catch{return;}
    refresh();
  },{signal});
  window.addEventListener("hashchange",refresh,{signal});
  $("comparisonAnnotation").addEventListener("change",refresh,{signal});
  $("comparisonVideoReturn").addEventListener("click",()=>{
    if(!comparison || comparison.snapshot.mode!=="video")return;
    const {snapshot,reference}=comparison;
    const video=$("uploadedVideoPreview");
    const seek=()=>media.video.seek(reference.segundos);
    const transfer=new DataTransfer();
    transfer.items.add(snapshot.file);
    video.addEventListener("loadedmetadata",seek,{once:true,signal});
    $("videoFileInput").files=transfer.files;
    $("videoFileInput").dispatchEvent(new Event("change"));
    document.querySelector("[data-mode=video]").click();
    location.hash="trabajo";
  },{signal});
  signal.addEventListener("abort",cleanup,{once:true});
  refresh();
}

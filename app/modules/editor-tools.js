import {encodePose,decodePose} from "./persistence.js";

export function initEditorTools({state,history,refresh,signal}) {
  const status=document.getElementById("poseStorageStatus");
  const name=document.getElementById("poseName");
  const saved=document.getElementById("savedPoseSelect");
  const key="posefinder.poses.v1";
  let clean=JSON.stringify({pose:state.pose,locked:state.locked});
  function message(text){status.textContent=text;}
  function collection(){
    const items=JSON.parse(localStorage.getItem(key)||"[]");
    if(!Array.isArray(items) || items.length>100)throw new Error("Biblioteca local inválida.");
    return items.map(item=>decodePose(JSON.stringify(item)));
  }
  function list(){
    saved.replaceChildren(new Option("Elegir pose guardada…",""));
    collection().forEach((item,index)=>saved.add(new Option(item.name,String(index))));
  }
  function apply(data){
    const changed=clean!==JSON.stringify({pose:state.pose,locked:state.locked});
    if(changed && !confirm("¿Sustituir la pose con cambios sin guardar?"))return;
    history.edit(()=>{state.pose=structuredClone(data.rotations);state.locked=structuredClone(data.locked);});
    name.value=data.name;
    clean=JSON.stringify({pose:state.pose,locked:state.locked});
    refresh();
    message("Pose recuperada.");
  }
  function safely(action){
    try{action();}catch(error){message(error.message);}
  }
  document.getElementById("savePoseBtn").addEventListener("click",()=>safely(()=>{
    const data=encodePose(state,name.value.trim());
    const items=collection();
    const index=items.findIndex(item=>item.name===data.name);
    if(index>=0 && !confirm("¿Sustituir la pose guardada con este nombre?"))return;
    if(index>=0)items[index]=data;else items.push(data);
    if(items.length>100)throw new Error("La biblioteca local admite hasta 100 poses.");
    localStorage.setItem(key,JSON.stringify(items));
    clean=JSON.stringify({pose:state.pose,locked:state.locked});
    list();message("Pose guardada en este navegador.");
  }),{signal});
  document.getElementById("loadPoseBtn").addEventListener("click",()=>safely(()=>{
    if(saved.value==="")return;
    apply(collection()[Number(saved.value)]);
  }),{signal});
  document.getElementById("exportPoseBtn").addEventListener("click",()=>safely(()=>{
    const data=encodePose(state,name.value.trim());
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=url;link.download="posefinder-pose.json";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    message("Pose exportada.");
  }),{signal});
  const input=document.getElementById("importPoseInput");
  input.addEventListener("change",async()=>{
    const file=input.files?.[0];if(!file)return;
    try{
      if(file.size>65536)throw new Error("El archivo supera los 64 KiB.");
      const data=decodePose(await file.text());
      if(signal.aborted || input.files?.[0]!==file)return;
      apply(data);
    }catch(error){if(!signal.aborted && input.files?.[0]===file)message(error.message);}
    finally{if(input.files?.[0]===file)input.value="";}
  },{signal});
  safely(list);
  return {update(){
    document.getElementById("undoBtn").disabled=!history.canUndo;
    document.getElementById("redoBtn").disabled=!history.canRedo;
    document.getElementById("poseDirty").textContent=clean===JSON.stringify({pose:state.pose,locked:state.locked})?"Pose sin cambios":"Cambios sin guardar";
  }};
}

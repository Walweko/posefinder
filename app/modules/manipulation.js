export function initManipulation({THREE,scene,camera,canvas,controls,rig,state,history,refresh,signal,invalidate = () => {}}) {
  const group=new THREE.Group();
  scene.add(group);
  const geometry=new THREE.TorusGeometry(.13,.004,6,48);
  const material=new THREE.MeshBasicMaterial({color:0xbdbdbd,depthTest:false});
  const ring=new THREE.Mesh(geometry,material);
  ring.renderOrder=40;
  group.add(ring);
  const axisSelect=document.getElementById("rotationAxis");
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),plane=new THREE.Plane();
  const center=new THREE.Vector3(),normal=new THREE.Vector3(),hit=new THREE.Vector3();
  let drag=null;
  function update() {
    group.visible=document.body.dataset.space==="editor" && axisSelect.value!=="free" && !state.locked[state.selected];
    rig.pivots[state.selected].getWorldPosition(center);
    group.position.copy(center);
    const axis=axisSelect.value;
    normal.set(axis==="p"?1:0,axis==="y"?1:0,axis==="r"?1:0);
    if(axis==="free") normal.set(0,0,1);
    normal.applyQuaternion(rig.pivots[state.selected].parent.getWorldQuaternion(new THREE.Quaternion()));
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
    group.updateMatrixWorld(true);
    invalidate();
  }
  function ray(event) {
    const rect=canvas.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointer,camera);
  }
  canvas.addEventListener("pointerdown",event=>{
    if(!group.visible || drag) return;
    ray(event);
    if(!raycaster.intersectObject(ring).length) return;
    plane.setFromNormalAndCoplanarPoint(normal,center);
    if(!raycaster.ray.intersectPlane(plane,hit)) return;
    history.begin();
    drag={id:state.selected,axis:axisSelect.value,value:state.pose[state.selected][axisSelect.value],start:hit.clone().sub(center).normalize(),pointerId:event.pointerId};
    controls.enabled=false;
    canvas.setPointerCapture(event.pointerId);
    event.stopImmediatePropagation();
  },{capture:true,signal});
  canvas.addEventListener("pointermove",event=>{
    if(!drag || drag.pointerId!==event.pointerId) return;
    ray(event);
    if(raycaster.ray.intersectPlane(plane,hit) && !state.locked[drag.id]){
      const current=hit.clone().sub(center).normalize();
      const angle=Math.atan2(normal.dot(new THREE.Vector3().crossVectors(drag.start,current)),drag.start.dot(current));
      state.pose[drag.id][drag.axis]=Math.max(-175,Math.min(175,Math.round(drag.value+THREE.MathUtils.radToDeg(angle))));
      refresh();
    }
    event.stopImmediatePropagation();
  },{capture:true,signal});
  function end(event){
    if(!drag || drag.pointerId!==event.pointerId) return;
    drag=null;
    controls.enabled=true;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    history.commit();
  }
  for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,end,{capture:true,signal});
  axisSelect.addEventListener("change",update,{signal});
  window.addEventListener("hashchange",update,{signal});
  signal.addEventListener("abort",()=>{if(drag)end({pointerId:drag.pointerId});},{once:true});
  return {update};
}

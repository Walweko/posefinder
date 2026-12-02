import {comparisonViewport} from "./comparison-state.js";
import * as THREE from "https://esm.sh/three@0.169.0";
import {createRig} from "./rig.js";
import {createState} from "./state.js";

export function renderComparisonPose(canvas, snapshot, cameraData) {
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true});
  if(!context)throw new Error("WebGL 2 no está disponible para reconstruir la consulta.");
  const renderer=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.06;
  const scene=new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff,0x565656,1.3));
  const light=new THREE.DirectionalLight(0xffffff,2.1);
  light.position.set(-2.1,6,3.5);
  scene.add(light);
  const rim=new THREE.DirectionalLight(0xffffff,1.45);
  rim.position.set(2.8,2.6,-2.9);
  scene.add(rim);
  const rig=createRig(THREE,scene);
  const state=createState();
  state.pose=structuredClone(snapshot.pose);
  state.selected=null;
  rig.sync(state);
  const camera=reconstructCamera(cameraData);
  canvas.style.aspectRatio=cameraData.width+"/"+cameraData.height;
  function draw(){
    const parent=canvas.parentElement;
    const size=comparisonViewport(parent.clientWidth,parent.clientHeight,cameraData.width,cameraData.height);
    if(!size.width || !size.height)return;
    canvas.style.width=size.width+"px";
    canvas.style.height=size.height+"px";
    renderer.setSize(size.width,size.height,false);
    renderer.render(scene,camera);
  }
  const observer=new ResizeObserver(draw);
  observer.observe(canvas.parentElement);
  draw();
  return () => {
    observer.disconnect();
    const resources=new Set(rig.materials);
    scene.traverse(object=>{
      if(object.geometry)resources.add(object.geometry);
      if(object.material)resources.add(object.material);
    });
    resources.forEach(resource=>resource.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

export function reconstructCamera(cameraData) {
  const camera=new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate=false;
  camera.matrix.fromArray(cameraData.world);
  camera.matrixWorld.fromArray(cameraData.world);
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  camera.projectionMatrix.fromArray(cameraData.projection);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  return camera;
}

export function createSkeleton(THREE, scene, pivots) {
  const group=new THREE.Group();
  scene.add(group);
  const material=new THREE.MeshBasicMaterial({color:0xbfbfbf,depthTest:false});
  const active=new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false});
  const geometry=new THREE.SphereGeometry(.014,12,8);
  const nodes={};
  for(const id of Object.keys(pivots)){
    const node=new THREE.Mesh(geometry,material);
    node.userData={jointId:id,isNode:true};
    node.renderOrder=30;
    group.add(node);
    nodes[id]=node;
  }
  const edges=[["neck","shoulder_l"],["neck","shoulder_r"],["shoulder_l","shoulder_r"],["hip_l","hip_r"]];
  for(const side of ["l","r"]) edges.push(
    ["shoulder_"+side,"elbow_"+side],["elbow_"+side,"wrist_"+side],
    ["shoulder_"+side,"hip_"+side],["hip_"+side,"knee_"+side],["knee_"+side,"ankle_"+side]);
  const positions=new Float32Array(edges.length*6);
  const linesGeometry=new THREE.BufferGeometry();
  linesGeometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
  const linesMaterial=new THREE.LineBasicMaterial({color:0xe0e0e0,depthTest:false,transparent:true,opacity:.7});
  const lines=new THREE.LineSegments(linesGeometry,linesMaterial);
  lines.frustumCulled=false;
  lines.renderOrder=29;
  group.add(lines);
  return {group,nodes,edges,pickables:Object.values(nodes),materials:[material,active,linesMaterial],
    update(state){
      for(const [id,node] of Object.entries(nodes)){
        pivots[id].getWorldPosition(node.position);
        node.material=state.selected===id?active:material;
        node.scale.setScalar(state.selected===id?1.5:1);
      }
      edges.forEach(([a,b],i)=>{ nodes[a].position.toArray(positions,i*6);nodes[b].position.toArray(positions,i*6+3); });
      linesGeometry.attributes.position.needsUpdate=true;
    }
  };
}

export function createMannequin(THREE, root, pivots) {
  const matte = new THREE.MeshStandardMaterial({color:0xbcbcbc, roughness:0.92, metalness:0});
  const selected = new THREE.MeshStandardMaterial({color:0xe0e0e0, roughness:0.8});
  const sphere = new THREE.SphereGeometry(1,24,16);
  const geometries = new Map();
  const meshes = [], pickables = [], joints = {};
  function mesh(geometry, parent, position, scale, id) {
    const body = new THREE.Mesh(geometry, matte);
    body.position.set(...position);
    body.scale.set(...scale);
    body.castShadow = body.receiveShadow = true;
    parent.add(body);
    meshes.push(body);
    if (id) {body.userData.jointId=id;pickables.push(body);}
    return body;
  }
  function ellipsoid(parent, position, scale, id) {
    return mesh(sphere,parent,position,scale,id);
  }
  function profile(name, points) {
    if (!geometries.has(name)) {
      const ordered=points[0][1]>points.at(-1)[1]?[...points].reverse():points;
      const curve=new THREE.SplineCurve(ordered.map(([r,y])=>new THREE.Vector2(r,y)));
      const samples=curve.getPoints(40).map(point=>new THREE.Vector2(Math.max(0,point.x),point.y));
      geometries.set(name,new THREE.LatheGeometry(samples,24));
    }
    return geometries.get(name);
  }
  const torso = profile("torso",[[0,-.025],[.12,.025],[.125,.12],[.14,.22],[.185,.32],[.205,.40],[.205,.44],[.13,.49],[.045,.53],[0,.54]]);
  mesh(torso,root,[0,0,0],[1,1,.66]);
  mesh(profile("pelvis",[[0,-.14],[.09,-.12],[.15,-.065],[.15,.015],[.12,.08],[0,.10]]),root,[0,0,0],[1,1,.7]);
  const head = new THREE.SphereGeometry(1,28,20);
  const vertices=head.attributes.position;
  for(let index=0;index<vertices.count;index++){
    const y=vertices.getY(index);
    const taper=y<-.15?1+.35*(y+.15):1;
    vertices.setXYZ(index,vertices.getX(index)*taper, y, vertices.getZ(index));
  }
  head.computeVertexNormals();
  mesh(head,pivots.neck,[0,.225,-.005],[.094,.137,.099],"neck");
  ellipsoid(pivots.neck,[0,.21,.086],[.014,.025,.027],"neck");
  ellipsoid(pivots.neck,[.09,.22,0],[.014,.025,.018],"neck");
  ellipsoid(pivots.neck,[-.09,.22,0],[.014,.025,.018],"neck");
  ellipsoid(pivots.neck,[0,.045,0],[.047,.08,.048],"neck");
  for (const side of ["l","r"]) {
    const arm=profile("arm",[[0,0],[.038,-.012],[.054,-.055],[.052,-.13],[.04,-.23],[.03,-.29],[0,-.30]]);
    const forearm=profile("forearm",[[0,0],[.032,-.01],[.045,-.065],[.037,-.145],[.023,-.25],[0,-.27]]);
    const thigh=profile("thigh",[[0,0],[.065,-.02],[.08,-.10],[.072,-.24],[.047,-.40],[0,-.445]]);
    const shin=profile("shin",[[0,0],[.042,-.02],[.055,-.12],[.04,-.24],[.025,-.39],[0,-.425]]);
    for (const [part,geometry] of [["shoulder",arm],["elbow",forearm],["hip",thigh],["knee",shin]]) {
      mesh(geometry,pivots[part+"_"+side],[0,0,0],[1,1,.9],part+"_"+side);
    }
    ellipsoid(pivots["wrist_"+side],[0,-.06,.008],[.033,.068,.022],"wrist_"+side);
    ellipsoid(pivots["wrist_"+side],[(side==="l"?-1:1)*.027,-.04,.01],[.015,.032,.018],"wrist_"+side);
    ellipsoid(pivots["ankle_"+side],[0,-.027,.065],[.048,.045,.125],"ankle_"+side);
  }
  for (const [id,pivot] of Object.entries(pivots)) {
    const size = id.startsWith("hip") ? .06 : id.startsWith("shoulder") ? .055 : .033;
    const joint=ellipsoid(pivot,[0,0,0],[size,size,size],id);
    joint.userData.isNode=true;
    joints[id]=joint;
  }
  return { meshes,pickables,materials:[matte,selected],
    update(state) { for(const [id,node] of Object.entries(joints)) node.material=state.selected===id?selected:matte; }
  };
}

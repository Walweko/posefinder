export const FLIP=[0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15];
export const SEGMENTS=[[17,0],[17,18],[17,5],[17,6],[5,7],[7,9],[6,8],[8,10],[18,11],[18,12],[11,13],[13,15],[12,14],[14,16]];
export const validPoint=(p,threshold=.4)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&p[2]>=threshold&&p[2]<=1&&(Math.abs(p[0])+Math.abs(p[1])>0);

export function validateGeometry(data){
  if(!data || data.version!==1 || !Array.isArray(data.points) || data.points.length!==17
    || !data.points.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&p[2]>=0&&p[2]<=1)
    || ![data.original,data.output].every(size=>Array.isArray(size)&&size.length===2&&size.every(n=>Number.isFinite(n)&&n>0))
    || !Array.isArray(data.matrix)||data.matrix.length!==9||!data.matrix.every(Number.isFinite)||data.matrix[6]!==0||data.matrix[7]!==0||data.matrix[8]!==1)throw new Error("Metadatos geométricos no disponibles o inválidos.");
  return data;
}
export function transformPoints(points,matrix){
  if(matrix.length!==9||!matrix.every(Number.isFinite))throw new Error("Transformación inválida.");
  return points.map(([x,y,c])=>[matrix[0]*x+matrix[1]*y+matrix[2],matrix[3]*x+matrix[4]*y+matrix[5],c]);
}
export function fitMatrix(width,height,containerWidth,containerHeight){
  if(![width,height,containerWidth,containerHeight].every(n=>Number.isFinite(n)&&n>0))throw new Error("Dimensiones inválidas.");
  const scale=Math.min(containerWidth/width,containerHeight/height);
  return [scale,0,(containerWidth-width*scale)/2,0,scale,(containerHeight-height*scale)/2,0,0,1];
}
export function reflectPoints(points,width=null,swap=true){
  if(width!==null && (!Number.isFinite(width)||width<=0))throw new Error("Dimensiones inválidas.");
  const source=swap?FLIP.map(i=>points[i]):points;
  return source.map(([x,y,c])=>[width===null?-x:width-1-x,y,c]);
}
export function normalizePose(input,threshold=.4){
  if(!Array.isArray(input)||input.length!==17)throw new Error("Se requieren 17 puntos COCO.");
  const valid=input.map(p=>validPoint(p,threshold));
  if(valid.slice(5).filter(Boolean).length<6)return null;
  const points=input.map((p,i)=>valid[i]?[p[0],p[1]]:[0,0]);
  const confidence=input.map((p,i)=>valid[i]?p[2]:0);
  for(const [a,b] of [[5,6],[11,12]]){
    points.push(valid[a]&&valid[b]?[(input[a][0]+input[b][0])/2,(input[a][1]+input[b][1])/2]:[0,0]);
    confidence.push(valid[a]&&valid[b]?Math.min(input[a][2],input[b][2]):0);
  }
  const distance=(a,b)=>Math.hypot(points[a][0]-points[b][0],points[a][1]-points[b][1]);
  let scale=confidence[17]>0&&confidence[18]>0?distance(17,18):0;
  if(scale<1e-6&&confidence[5]>0&&confidence[6]>0)scale=1.3*distance(5,6);
  if(scale<1e-6&&confidence[11]>0&&confidence[12]>0)scale=1.8*distance(11,12);
  const observed=input.filter((_,i)=>valid[i]);
  if(scale<1e-6)scale=.5*Math.max(...[0,1].map(axis=>Math.max(...observed.map(p=>p[axis]))-Math.min(...observed.map(p=>p[axis]))));
  if(scale<1e-6)return null;
  const center=confidence[18]>0?points[18]:confidence[17]>0?points[17]:[0,1].map(axis=>observed.reduce((sum,p)=>sum+p[axis],0)/observed.length);
  return {points:points.map((p,i)=>confidence[i]>0?[(p[0]-center[0])/scale,(p[1]-center[1])/scale]:[0,0]),confidence};
}
export function segmentDifferences(query,reference){
  const a=normalizePose(query),b=normalizePose(reference);
  if(!a||!b)return [];
  return SEGMENTS.flatMap(([i,j])=>{
    if(![a.confidence[i],a.confidence[j],b.confidence[i],b.confidence[j]].every(n=>n>0))return [];
    const av=a.points[j].map((v,k)=>v-a.points[i][k]),bv=b.points[j].map((v,k)=>v-b.points[i][k]);
    const an=Math.hypot(...av),bn=Math.hypot(...bv);
    if(an<=1e-6||bn<=1e-6)return [];
    return [{a:i,b:j,degrees:Math.acos(Math.max(-1,Math.min(1,(av[0]*bv[0]+av[1]*bv[1])/(an*bn))))*180/Math.PI}];
  });
}

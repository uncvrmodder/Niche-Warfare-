import * as THREE from 'three';
import { rng } from './textures.js';

const V = (x,y,z) => new THREE.Vector3(x,y,z);
const { smoothstep } = THREE.MathUtils;

// Fit a textured layer of short coils to the scalp. Each point is measured from
// the head joint so the hair, lenses and jewelry follow the same head rotation.
export function styledHair(kind) {
  const random = rng(353), pale = kind === 'platinum', long = kind === 'locs';
  const pos = [], rgb = [], triangles = [];
  const shade = new THREE.Color(pale ? '#a5997a' : '#161115');
  const highlight = new THREE.Color(pale ? '#fff4d3' : '#46312a');
  const rows = 52, cols = 112;
  const at = (az,t) => {
    const a = Math.abs(az);
    const edge = 0.068 - 0.022*smoothstep(a,0.35,1.1) - 0.045*smoothstep(a,0.95,1.5)
      - 0.063*smoothstep(a,1.6,2.3) + 0.003*Math.sin(6*az);
    const angle = t*Math.acos((edge-0.014)/0.104);
    const bulk = (long ? 0.007 : pale ? 0.012 : 0.02) * (1-smoothstep(t,0.71,1));
    const radial = Math.sin(angle);
    return V((0.08+bulk)*radial*Math.sin(az), 0.109+(0.104+bulk)*Math.cos(angle),
      0.007-(0.105+bulk)*radial*Math.cos(az));
  };
  function vertex(p, color) {
    pos.push(p.x,p.y,p.z);
    rgb.push(color.r,color.g,color.b);
  }
  function quad(i,j) { triangles.push(i,j,i+1,i+1,j,j+1); }
  for (let i=0; i<=rows; i++) {
    const t = i/rows;
    for (let j=0; j<=cols; j++) {
      const az = ((j%cols)/cols-0.5)*2*Math.PI;
      const p = at(az,t);
      const noise = Math.sin(az*41+i*7)*Math.cos(az*31-i)*0.001;
      p.y += noise;
      vertex(p, shade.clone().lerp(highlight, (0.16+random()*0.46)*(1-0.6*t)));
      const k = i*(cols+1)+j;
      if (i<rows && j<cols) quad(k,k+cols+1);
    }
  }
  // Small curled ribbons break up the outline without a draw call per curl.
  const fibers = long ? 380 : 1900;
  for (let i=0; i<fibers; i++) {
    const a = random()*Math.PI*2-Math.PI, t = Math.sqrt(random());
    const root = at(a,t), n = root.clone().sub(V(0,0.109,0.007)).normalize();
    const u = V(Math.cos(a),0,Math.sin(a)), v = n.clone().cross(u).normalize();
    const color = shade.clone().lerp(highlight,0.08+random()*0.87);
    const length = (pale ? 0.005 : 0.009)*(0.35+random())*(1-0.7*t**6);
    for (let j=0; j<=7; j++) {
      const q = j*1.42+a, k = pos.length/3;
      const p = root.clone().addScaledVector(n,length*j/7).addScaledVector(u,0.002*Math.cos(q)).addScaledVector(v,0.002*Math.sin(q));
      vertex(p,color);
      vertex(p.clone().addScaledVector(n,0.0022),color);
      if (j) quad(k-2,k);
    }
  }
  const endOfFibers = pos.length/3;
  if (long) {
    // Part the front locs to leave the face visible. A few have light tips.
    for (let i=0; i<58; i++) {
      const side = i%2 ? -1 : 1, a = side*(0.6+2.52*((i%30)+random())/30);
      const x = Math.sin(a), z = -Math.cos(a), layer = random();
      const curve = new THREE.CatmullRomCurve3([
        at(a,0.06+0.28*layer), at(a,0.54).add(V(x*0.009,0.016,z*0.01)),
        V(x*0.096,0.143,z*0.11), V(x*(0.088+layer*0.018),0.066,z*0.108),
        V(x*0.103+side*0.009,0.002,z*0.116),
        V(x*(0.116+random()*0.027),-0.014-random()*0.078,z*0.129+random()*0.02)
      ]);
      const tube = new THREE.TubeGeometry(curve,32,0.0062,6,false);
      const base = pos.length/3, tint = new THREE.Color(i%9===0 ? '#bf9b69' : '#482e23');
      for (let j=0; j<tube.attributes.position.count; j++) {
        const t = Math.floor(j/7)/32, p = V().fromBufferAttribute(tube.attributes.position,j);
        const n = V().fromBufferAttribute(tube.attributes.normal,j);
        p.addScaledVector(n,0.0014*Math.sin(t*89+j%7*2)-0.004*t**12);
        vertex(p,shade.clone().lerp(tint,smoothstep(t,i%9===0 ? 0.3 : 0.72,1)*(0.5+0.5*random())));
      }
      for (const k of tube.index.array) triangles.push(base+k);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  // Shade the fine fibers with the scalp normal to avoid a speckled silhouette.
  const normals = geo.attributes.normal;
  for (let i=(rows+1)*(cols+1); i<endOfFibers; i++) {
    const n = V().fromBufferAttribute(geo.attributes.position,i).sub(V(0,0.109,0.007)).normalize();
    if (V().fromBufferAttribute(normals,i).dot(n)<0) n.negate();
    normals.setXYZ(i,n.x,n.y,n.z);
  }
  return { geo };
}

export function accessories(put, fit, surface) {
  const silver = new THREE.MeshStandardMaterial({color:0xdedee1, metalness:0.7, roughness:0.2, emissive:0x444348});
  const ring = (r,w) => new THREE.TorusGeometry(r,w,8,32);
  const bead = new THREE.SphereGeometry(0.00135,12,8);
  const septum = surface(0,-0.043);
  put(ring(0.0053,0.00085),silver,0,septum.y-0.001,septum.z-0.001);
  const nostril = surface(0.017,-0.038);
  put(ring(0.0041,0.0007),silver,...nostril.toArray()).rotation.y = -0.65;
  for (const y of [0.013,0.021]) put(bead,silver,...surface(-0.045,y).toArray());
  for (const s of [-1,1]) put(ring(0.0068,0.001),silver,s*0.074,0.047,0.005).rotation.y = s*0.35;
  if (!fit.aviators) return;
  const glass = new THREE.MeshStandardMaterial({ color:0x261e2c, roughness:0.18, metalness:0.4, emissive:0x10101b });
  for (const s of [-1,1]) {
    const outline = new THREE.Shape();
    outline.moveTo(-0.026,0.02);
    outline.bezierCurveTo(-0.018,0.024,0.021,0.023,0.028,0.016);
    outline.bezierCurveTo(0.033,0.01,0.03,-0.017,0.023,-0.021);
    outline.bezierCurveTo(0.012,-0.027,-0.014,-0.026,-0.02,-0.02);
    outline.bezierCurveTo(-0.03,-0.012,-0.032,0.014,-0.026,0.02);
    const rim = new THREE.CatmullRomCurve3(outline.getPoints(10).slice(1).map(p=>V(p.x,p.y,0)),true);
    for (const m of [
      put(new THREE.TubeGeometry(rim,80,0.0012,6,true),silver),
      put(new THREE.ExtrudeGeometry(outline,{depth:0.001,bevelEnabled:false}),glass)
    ]) {
      m.position.set(s*0.037,0.097,-0.103);
      m.scale.x = s;
      m.rotation.y = s*0.2;
    }
    put(new THREE.BoxGeometry(0.003,0.004,0.107),silver,s*0.073,0.101,-0.045).rotation.y=s*0.105;
  }
  for (const y of [0.105,0.118]) put(new THREE.BoxGeometry(0.022,0.002,0.002),silver,0,y,-0.109);
}

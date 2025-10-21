const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]),3));

const fragmentShader=`
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;

float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float smoothNoise(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.0-2.0*f);
  float a=hash(i);
  float b=hash(i+vec2(1.0,0.0));
  float c=hash(i+vec2(0.0,1.0));
  float d=hash(i+vec2(1.0,1.0));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float fbm(vec2 p){
  float t=0.0;
  float amp=0.5;
  for(int j=0;j<5;j++){
    t+=amp*smoothNoise(p);
    p*=2.0;
    amp*=0.5;
  }
  return t;
}
vec3 getRibbonColor(float t){
  vec3 c1=vec3(0.9,0.3,0.5);
  vec3 c2=vec3(0.3,0.6,1.0);
  vec3 c3=vec3(0.8,0.9,0.4);
  vec3 c4=vec3(0.4,0.9,0.7);
  return mix(mix(c1,c2,smoothstep(0.0,0.33,t)),
             mix(c3,c4,smoothstep(0.33,1.0,t)),t);
}
void main(){
  vec2 uv=gl_FragCoord.xy/u_resolution;
  vec2 p=uv*2.0-1.0;
  p.x*=u_resolution.x/u_resolution.y;
  float t=u_time*0.3;
  vec3 col=vec3(0.0);

  // fixed number of ribbons for WebGL1 compatibility
  for(int i=0;i<6;i++){
    float fi=float(i);
    float offset=fi*0.3;
    float speed=0.4+0.1*fi;
    float wave=sin(p.x*3.0+t*speed+offset*2.0)
              +0.3*sin(p.x*6.0-t*0.7-offset);
    float center=mix(-1.2,1.2,fract(fi*0.23+t*0.1));
    float dist=abs(p.y-wave*0.2-center*0.4);
    float mask=smoothstep(0.15,0.0,dist);
    float noiseVal=fbm(p*2.0+vec2(t*0.2,offset*10.0));
    vec3 grad=getRibbonColor(fract(noiseVal+fi*0.15+t*0.05));
    col+=grad*mask;
  }

  col=pow(col,vec3(0.9));
  col+=0.05*vec3(fbm(uv*5.0+u_time*0.1));
  gl_FragColor=vec4(col,1.0);
}`;
const uniforms = {
  u_resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
  u_time: { value: 0 }
};

const material = new THREE.RawShaderMaterial({
  uniforms,
  vertexShader:`precision highp float;attribute vec3 position;void main(){gl_Position=vec4(position,1.);}`,
  fragmentShader
});

scene.add(new THREE.Mesh(geometry, material));

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  uniforms.u_resolution.value.set(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);

let start = performance.now();
function animate(){
  requestAnimationFrame(animate);
  uniforms.u_time.value = (performance.now() - start) * 0.001;
  renderer.render(scene, camera);
}
animate();
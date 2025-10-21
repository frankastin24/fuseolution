const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]),3));

/* ==== Shader ==== */
const fragmentShader = `precision highp float;
uniform vec2 u_resolution;
uniform float u_time,u_speed,u_smear,u_scale,u_audio;
uniform vec2 u_mouse;
uniform int u_paletteIndex;

float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+78.233);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+vec2(1,1));
return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);}
float fbm(vec2 p){float s=0.,a=.6,f=1.;for(int i=0;i<5;i++){s+=a*noise(p*f);f*=2.;a*=.55;}return s;}
vec2 curlNoise(vec2 p){float e=.01;float n1=fbm(p+vec2(e,0)),n2=fbm(p-vec2(e,0)),n3=fbm(p+vec2(0,e)),n4=fbm(p-vec2(0,e));
return vec2((n3-n4)/(2.*e),-(n1-n2)/(2.*e));}
vec3 palette01(float t){vec3 a=vec3(.03,.02,.06),b=vec3(.95,.45,.15),c=vec3(.9,.15,.55);return mix(a,mix(b,c,smoothstep(.3,.8,t)),t);}
vec3 palette02(float t){vec3 a=vec3(0.),b=vec3(0.,.4,.8),c=vec3(.1,.95,.6);return mix(a,mix(b,c,t*t),pow(t,.7));}
vec3 palette03(float t){vec3 a=vec3(.02),b=vec3(.95,.9,.5),c=vec3(.4,.1,.8);return mix(a,mix(b,c,smoothstep(.1,.9,t)),t);}
vec3 choosePalette(float t){if(u_paletteIndex==0)return palette01(t);if(u_paletteIndex==1)return palette02(t);return palette03(t);}

void main(){
  vec2 uv = gl_FragCoord.xy / u_resolution;
  vec2 p = uv - 0.5; // no aspect correction → fills full frame

  float mt = u_time * u_speed + length(u_mouse - uv) * 4.0;
  vec2 q = p * u_scale + vec2(mt*0.1, -mt*0.07);
  vec2 v = curlNoise(q);

  vec2 pos = p;
  float adv = 0.;
  for(int i=0;i<6;i++){
    vec2 vv = curlNoise(pos * u_scale + mt*0.2 + float(i)*0.1);
    pos += vv * (0.02 * u_smear) * (1.0 + 0.6*sin(mt*0.6 + float(i)));
    adv += fbm(pos*1.5 + float(i)*0.3);
  }
  adv /= 6.;

  float r = length(p); // only for slight vignette, not circle mask
  float wob = 0.5 + 0.5 * sin(mt*0.9 + r*6.0);
  float base = fbm(q + adv*1.2 + vec2(0.15*sin(mt*0.5), 0.1*cos(mt*0.33)));
  base += u_audio * 0.6 * pow(smoothstep(0.0,0.7,1.0 - r), 2.0);

  float tone = smoothstep(0.12, 0.9, base * wob);
  tone = pow(tone, 0.9) * (0.7 + 0.3*base);

  vec3 col = choosePalette(tone + 0.05*sin(mt*0.8 + r*4.0));
  float sheen = pow(max(0.0, dot(normalize(vec2(0.6,0.4)), normalize(v))), 2.0);
  col += sheen * 0.12;
  col = mix(col, vec3(col.z,col.x,col.y), 0.08*sin(mt*0.3 + base*6.0));

  float vig = smoothstep(1.0, 0.2, r * 1.4);
  col *= vig;
  col += ((hash(gl_FragCoord.xy)*2.0-1.0)*0.02)*0.5;
  col = pow(col, vec3(0.95));

  gl_FragColor = vec4(col,1.0);
}`;

const uniforms = {
  u_resolution:{value:new THREE.Vector2(window.innerWidth,window.innerHeight)},
  u_time:{value:0},u_speed:{value:.6},u_smear:{value:.9},u_scale:{value:2.2},
  u_mouse:{value:new THREE.Vector2(.5,.5)},u_audio:{value:0.0},u_paletteIndex:{value:0}
};
const material = new THREE.RawShaderMaterial({
  uniforms,
  vertexShader:`precision highp float;attribute vec3 position;void main(){gl_Position=vec4(position,1.);}`,
  fragmentShader
});
scene.add(new THREE.Mesh(geometry, material));

/* Resize */
function resize(){
  const w=window.innerWidth,h=window.innerHeight;
  renderer.setSize(w,h);
  uniforms.u_resolution.value.set(w,h);
}
window.addEventListener("resize", resize);

/* Mouse */
function setMouse(x,y){
  uniforms.u_mouse.value.set(x/window.innerWidth,1.-y/window.innerHeight);
}
window.addEventListener("pointermove",e=>setMouse(e.clientX,e.clientY));
window.addEventListener("pointerdown",e=>setMouse(e.clientX,e.clientY));

/* UI controls */
/*
speed.oninput=e=>uniforms.u_speed.value=parseFloat(e.target.value);
smear.oninput=e=>uniforms.u_smear.value=parseFloat(e.target.value);
scale.oninput=e=>uniforms.u_scale.value=parseFloat(e.target.value);
swapPalette.onclick=()=>uniforms.u_paletteIndex.value=(uniforms.u_paletteIndex.value+1)%3;
*/
/* Audio (optional) */
let ctx,analyser,data;
async function enableAudio(){
  if(ctx) return;
  try{
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const src=ctx.createMediaStreamSource(stream);
    analyser=ctx.createAnalyser();analyser.fftSize=256;
    data=new Uint8Array(analyser.frequencyBinCount);src.connect(analyser);
    audioToggle.checked=true;
  }catch(e){console.warn("Audio init failed",e);}
}
//audioToggle.onchange=e=>{if(e.target.checked)enableAudio();};

/* Loop */
let start=performance.now();
function animate(){
  requestAnimationFrame(animate);
  uniforms.u_time.value=(performance.now()-start)*0.001;
  if(analyser){
    analyser.getByteFrequencyData(data);
    let s=0;for(let i=0;i<10;i++)s+=data[i];
    let avg=s/10/255;
    uniforms.u_audio.value=THREE.MathUtils.lerp(uniforms.u_audio.value,avg,.08);
  }else uniforms.u_audio.value*=.92;
  renderer.render(scene,camera);
}
animate();
// The specimen is one rotating, bevelled solid. Lighting lives in camera
// space so a drag moves the studio reflections across each face.
const vertex = `#version 300 es
precision highp float;
in vec3 p;
in vec3 n;
uniform vec3 spin;
out vec3 norm;
out vec3 world;
out vec3 local;
mat2 rotate(float t){ float c=cos(t), s=sin(t); return mat2(c,s,-s,c); }
vec3 turn(vec3 v){
  v.yz=rotate(spin.x)*v.yz;
  v.zx=rotate(spin.y)*v.zx;
  v.xy=rotate(spin.z)*v.xy;
  return v;
}
void main(){
  local=p/16000.;
  world=turn(local);
  norm=turn(n/16000.);
  gl_Position=vec4(world.xy*3.28, -world.z, 4.-world.z);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 norm;
in vec3 world;
in vec3 local;
out vec4 color;
uniform float time;
float band(float p,float c,float a,float feather){return 1.-smoothstep(a,a+feather,abs(p-c));}
vec3 sky(vec3 r){
  float x=r.x,y=r.y,z=r.z;
  float t=time*.2;
  float m=x*.66+y*.83+z*.21+.17*sin(t);
  vec3 glow=vec3(.030,.002,.021);
  glow+=vec3(.62,.008,.11)*pow(.5+.5*cos(x*6.4-y*3.+1.4),4.);
  glow+=vec3(.64,.01,.33)*pow(.5+.5*sin(y*9.+3.*x+z),6.);
  glow+=vec3(.94,.13,.62)*band(m,.48,.075,.18);
  glow+=vec3(.68,.29,.7)*band(m,.55,.03,.065);
  glow+=vec3(.86,.74,.9)*band(m,.60,.016,.023);
  glow+=vec3(.18,.035,.56)*band(m,-.16,.10,.22);
  glow+=vec3(.97,.46,.95)*band(m,-.08,.02,.04);
  glow+=vec3(1.35,.86,.88)*band(y-x*.51,-.53,.08,.12);
  glow+=vec3(1.,.58,.6)*band(y-x*.51,-.365,.009,.013);
  glow+=vec3(.95,.5,1.)*band(z+x*.3,.03,.08,.13);
  glow+=vec3(1.,.77,1.)*band(x+.3*y,.86,.015,.1);
  return glow;
}
void main(){
  vec3 N=normalize(norm);
  vec3 V=normalize(vec3(0.,0.,4.)-world);
  float f=pow(1.-abs(dot(V,N)),2.);
  vec3 R=reflect(-V,N);
  vec3 P=local;
  float t=time*.38;
  float front=abs(P.z)/.134;
  float wave=.03*sin(7.*P.y+5.*P.x)+.01*sin(14.*P.y+9.*P.x);
  vec3 r=normalize(R+(world*.52)+vec3(wave,wave,0.));
  vec3 base=sky(r);
  vec3 fill=sky(normalize(r+vec3(.32,-.3,.12)));
  float wall=1.-smoothstep(.82,.997,front);
  vec3 c=base*vec3(.85,.78,.87)+vec3(.115,.006,.065)+fill*vec3(.23,.014,.07);
  c=mix(c,base*vec3(.23,.13,.24)+vec3(.045,.005,.05)+fill*vec3(.085,.004,.067),wall);
  float edge=band(front,.982,.002,.011);
  c+=vec3(.08,.01,.045)*band(front,1.,.001,.004);
  c+=vec3(.6,.42,.57)*edge;
  c+=vec3(.26,.07,.38)*band(front,.916,.006,.01);
  float diag=world.x*.65+world.y+.25*sin(t);
  c+=vec3(.4,.09,.19)*band(diag,.63,.03,.15);
  c+=vec3(.9,.57,.75)*band(diag,.69,.002,.014);
  c=mix(c,c*vec3(.32,.38,.59),wall*.89);
  c+=f*(.16+sky(R)*.30)*vec3(.89,.52,.95);
  c+=band(front,.73,.006,.012)*vec3(.73,.17,.53);
  c+=band(front,.62,.003,.012)*vec3(.32,.033,.19);
  c+=band(front,.18,.025,.15)*vec3(.19,.002,.06);
  c+=vec3(.45,.21,.55)*smoothstep(.72,.85,front)*(1.-smoothstep(.92,.998,front));
  c=mix(c,pow(c,vec3(1.65,.93,1.28)),.85);
  c+=.016*fract(sin(dot(gl_FragCoord.xy,vec2(9.886,67.528)))*4327.77);
  color=vec4(c,1.);
}`;

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function gem(canvas, model, keep = false) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: keep,
    powerPreference: "low-power",
  });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const vertices = gl.createBuffer(),
    elements = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, bytes(model.data), gl.STATIC_DRAW);
  for (const [name, offset] of [
    ["p", 0],
    ["n", 6],
  ]) {
    const index = gl.getAttribLocation(program, name);
    gl.vertexAttribPointer(index, 3, gl.SHORT, false, 12, offset);
    gl.enableVertexAttribArray(index);
  }
  const indices = bytes(model.indices);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  const spin = gl.getUniformLocation(program, "spin"),
    time = gl.getUniformLocation(program, "time");
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  function draw(t = 0, x = 0.16, y = -0.38, z = -0.16) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(spin, x, y, z);
    gl.uniform1f(time, t);
    gl.drawElements(gl.TRIANGLES, indices.length / 2, gl.UNSIGNED_SHORT, 0);
  }
  draw.dispose = () => {
    gl.deleteBuffer(vertices);
    gl.deleteBuffer(elements);
    gl.useProgram(null);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  return draw;
}

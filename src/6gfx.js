// ===================== RENDERER: raw WebGL 2, low internal resolution, palette ramps, outlines, dither =====================
const V = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fy, as, n, f) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho(s, n, f) { return new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]); },
  look(e, t, up) { const n = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const z = n([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), r = n(x(up, z)), u = x(z, r); return new Float32Array([r[0], u[0], z[0], 0, r[1], u[1], z[1], 0, r[2], u[2], z[2], 0, -d(r, e), -d(u, e), -d(z, e), 1]); },
  inv(m) { const a = Array.from(m), o = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (let c = 0; c < 4; c++) { let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[c * 4 + r]) > Math.abs(a[c * 4 + p])) p = r; for (let k = 0; k < 4; k++) { [a[k * 4 + c], a[k * 4 + p]] = [a[k * 4 + p], a[k * 4 + c]];[o[k * 4 + c], o[k * 4 + p]] = [o[k * 4 + p], o[k * 4 + c]]; } const d = a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[k * 4 + c] /= d; o[k * 4 + c] /= d; } for (let r = 0; r < 4; r++) if (r != c) { const f = a[c * 4 + r]; for (let k = 0; k < 4; k++) { a[k * 4 + r] -= f * a[k * 4 + c]; o[k * 4 + r] -= f * o[k * 4 + c]; } } } return new Float32Array(o); },
};
const GL_COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float B[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float bayer(vec2 p){ivec2 i=ivec2(p)&3;return (B[i.y*4+i.x]+.5)/16.;}
`;
const GL_FRAG = GL_COMMON + `
uniform sampler2D uPal,uFog,uShad,uBlight,uHeight,uMat;uniform mat4 uSM;uniform vec3 uSun,uEye,uAmb;uniform float uTime,uNight,uFogOn;uniform vec4 uL[8];uniform vec3 uLC[8];
out vec4 o;
vec3 pal(float m,int t){return texelFetch(uPal,ivec2(t,int(m+.5)),0).rgb;}
float shadow(vec3 p,vec3 n){vec4 s=uSM*vec4(p+n*.09,1.);vec3 q=s.xyz*.5+.5;if(q.x<.01||q.y<.01||q.x>.99||q.y>.99||q.z>1.)return 1.;float a=0.;vec2 px=vec2(1./1024.);
 for(int i=0;i<4;i++){vec2 d=vec2(float(i&1),float(i>>1))-.5;a+=texture(uShad,q.xy+d*px*1.3).r<q.z-.0022?0.:.25;}return a;}
vec3 glow(vec3 c,float m,vec3 n,vec3 p,float by){c*=uAmb;for(int i=0;i<8;i++){if(uL[i].w<=0.)continue;vec3 d=uL[i].xyz-p;float r=length(d)/uL[i].w;float k=max(0.,1.-r*r)*(.45+.55*max(0.,dot(n,normalize(d))));k=floor(k*4.+by*.9)/4.;c+=uLC[i]*k*(pal(m,1)*.8+.12)*(.4+.6*uNight);}return c;}
vec3 lit(float m,vec3 n,vec3 p,float tint,float emi){
 float by=bayer(gl_FragCoord.xy);vec3 v=normalize(uEye-p);
 float s=shadow(p,n),nl=dot(n,uSun);float l=max(nl,0.)*s*.78+.2+n.y*.1+tint;
 l+=(by-.5)*.07;int t=l>.62?0:l>.36?1:l>.2?2:3;vec3 c=emi>.5?pal(m,by<.25+.25*sin(uTime*5.+p.x*3.+p.z)?0:1):pal(m,t);
 if(emi<.5){float rim=pow(1.-max(dot(n,v),0.),3.);if(rim*max(nl+.35,0.)*s>.24)c+=vec3(.20,.15,.07)*(1.-uNight*.6);
  c=glow(c,m,n,p,by);}
 return c;}
vec3 fog(vec3 c,vec3 p){if(uFogOn<.5)return c;vec2 f=texture(uFog,p.xz/128.).rg;float by=bayer(gl_FragCoord.xy);
 if(f.g<.12+by*.55)return vec3(.027,.035,.075);if(f.r<.2+by*.55){float g=dot(c,vec3(.3,.5,.2));c=mix(vec3(g)*vec3(.72,.85,1.15),c,.35)*.46;}return c;}
`;
const SH = {
  mesh: [GL_COMMON + `
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in float aM;layout(location=3)in vec3 aV;layout(location=4)in vec4 i0;layout(location=5)in vec4 i1;layout(location=6)in vec4 i2;layout(location=7)in vec4 i3;layout(location=8)in vec4 aT;out vec4 vT;out vec3 vL;
uniform mat4 uVP;uniform float uTime;out vec3 vP,vN;flat out float vM;flat out vec4 vI;out float vH;flat out float vC;
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);}vec3 rz(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z);}
void main(){float pt=step(1024.,aM),a0=aM-pt*1024.;float b=floor(a0/64.);float m=a0-b*64.;vT=aT;vL=aP;vec3 p=aP-aV,n=aN;float w=i2.y,s=sin(i2.x),a=i2.z;
 float sw=a>0.?(a<.3?mix(0.,-2.4,a/.3):a<.55?mix(-2.4,.7,(a-.3)/.25):mix(.7,0.,(a-.55)/.45)):0.;
 if(b==1.){p=rx(p,s*w*.75);n=rx(n,s*w*.75);}else if(b==2.){p=rx(p,-s*w*.75);n=rx(n,-s*w*.75);}
 else if(b==3.){float q=s*w*.5+sw*.25;p=rx(p,q);n=rx(n,q);}else if(b==4.){float q=-s*w*.45+sw;p=rx(p,q);n=rx(n,q);}
 else if(b==5.){float q=sin(i2.x*.5+uTime*1.7+i0.x)*.06+i3.w*.5;p=rx(p,q);n=rx(n,q);}
 else if(b==6.){float q=sin(uTime*6.+i0.x)*.5+.1;p=rz(p,q);n=rz(n,q);}else if(b==7.){float q=-sin(uTime*6.+i0.x)*.5-.1;p=rz(p,q);n=rz(n,q);}
 else if(b==8.){p=ry(p,uTime*2.5);n=ry(n,uTime*2.5);}
 p+=aV;vH=p.y;p.y+=abs(s)*w*.07;p=rx(p,i3.x);n=rx(n,i3.x);p*=vec3(i1.x,i1.x*i3.z,i1.x);n=normalize(n/vec3(1.,i3.z,1.));p=ry(p,i0.w);n=ry(n,i0.w);p+=i0.xyz;
 vP=p;vN=n;vM=m>62.5?48.+i1.y:m;vI=vec4(i1.zw,i2.w,i3.y);vC=pt;gl_Position=uVP*vec4(p,1.);}`,
  GL_FRAG + `in vec3 vP,vN;flat in float vM;flat in vec4 vI;in float vH;flat in float vC;
in vec4 vT;in vec3 vL;
float ph(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float pn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y);}
// painted look: a smooth blend along the ramp, with light, worn edges and brush strokes painted onto each face
vec3 paint(float m,vec3 n,vec3 p){float by=bayer(gl_FragCoord.xy);vec3 v=normalize(uEye-p);bool side=vT.w>0.,fc=vT.z>0.;
 vec2 q=fc?vT.xy*vT.zw:side?vec2(atan(vL.z,vL.x)*.3,vT.y*vT.w):vL.xz;q=floor(q*48.)/48.;vec2 sd=vec2(m*3.7,floor(vT.w*31.));
 float x=.47+n.y*.17+(pn(q*vec2(17.,7.)+sd)*.6+pn(q*vec2(38.,17.)+sd)*.4-.5)*.24+clamp(vL.y-.6,-.5,.5)*.16;
 if(side)x+=(vT.y-.5)*.34;
 if(fc){vec2 e=min(vT.xy,1.-vT.xy)*vT.zw;x+=.24*(1.-smoothstep(.012,.04,min(e.x,e.y)))*(.25+.75*vT.y)-.16*(1.-smoothstep(0.,.07,vT.y*vT.w));}
 if(m==${MT.iron}.||m==${MT.brass}.){float g=sin((vT.x*1.1+vT.y*.8)*6.3+sd.x+sd.y);x+=pow(max(g,0.),5.)*.32-.07;}
 float s=shadow(p,n),nl=dot(n,uSun);x=clamp(x+(max(nl,0.)*s-.3)*.4,0.,1.)*3.;float i=min(floor(x),2.);
 vec3 c=mix(pal(m,3-int(i)),pal(m,2-int(i)),x-i);c=max(mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.3),vec3(0.));
 float rim=pow(1.-max(dot(n,v),0.),3.)*max(nl+.35,0.)*s;c+=vec3(.26,.2,.1)*smoothstep(.12,.4,rim)*(1.-uNight*.6);return glow(c,m,n,p,by);}
void main(){if(vH>vI.z)discard;float by=bayer(gl_FragCoord.xy);if(by<vI.w)discard;bool e=vM>=22.&&vM<=25.||vM==33.||vM>=39.&&vM<=40.||vM==${MT.murk}.||vM==${MT.blue}.||vM==${MT.red}.;
 vec3 c=vC>.5&&!e?paint(vM,normalize(vN),vP):lit(vM,normalize(vN),vP,0.,e?1.:0.);if(vH>vI.z-.09&&vI.z<50.)c=vec3(1.,.85,.5);
 if(vI.y>2.5)c=mix(c,vec3(1.,.25,.2),.6);else if(vI.y>1.5)c=mix(c,vec3(.4,1.,.55),.55);else if(vI.y>.5)c=mix(c,vec3(1.),.3);
 if(vI.x<250.)c=fog(c,vP);o=vec4(c,c.b<.076&&c.r<.028?0.:vI.x/255.);}`],
  land: [GL_COMMON + `
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aM;uniform mat4 uVP;out vec3 vP;flat out vec3 vN;flat out vec2 vM;void main(){vP=aP;vN=aN;vM=aM;gl_Position=uVP*vec4(aP,1.);}`,
  GL_FRAG + `in vec3 vP;flat in vec3 vN;flat in vec2 vM;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){float m=vM.x,by=bayer(gl_FragCoord.xy);vec2 g=floor(vP.xz*5.);float r=h2(g);
 // ragged borders: look the ground type up at a wobbled spot
 if(m!=3.&&m!=5.){vec2 q=g/5.,j=vec2(vn(q*1.3)+vn(q*3.1+5.)*.6,vn(q*1.3+31.)+vn(q*3.1+17.)*.6)-.8;float k=floor(texelFetch(uMat,ivec2(clamp(q+j*2.6,vec2(0.),vec2(127.))),0).r*255.+.5);if(k!=3.&&k!=5.&&(k!=4.)==(m!=4.))m=k;}
 if(m==1.&&r>.9)m=0.;if(m==2.&&r>.95)m=0.;if(m==6.&&r>.9)m=2.;if(m==3.&&vN.y>.45&&r>.55)m=0.;if(m==4.&&r>.9)m=3.;
 float b=texture(uBlight,vP.xz/128.).r;if(m!=3.&&m!=5.&&b>.25+by*.5){m=${MT.blight}.;if(r>.9)m=${MT.drowned}.;if(r>.985)m=${MT.murk}.;}
 float w=vn(g*.35)*.5+vn(g*1.1)*.25;vec3 c=lit(m,vN,vP,(vM.y-.5)*.1+(w-.375)*.45-(vN.y>.9?.37:.14),m==${MT.murk}.?1.:0.);o=vec4(fog(c,vP),0.);}`],
  water: [GL_COMMON + `layout(location=0)in vec2 aP;uniform mat4 uVP;out vec3 vP;void main(){vP=vec3(aP.x*128.,.5,aP.y*128.);gl_Position=uVP*vec4(vP,1.);}`,
  GL_FRAG + `in vec3 vP;float hh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
void main(){float h=texture(uHeight,(vP.xz+.5)/129.).r*12.-2.;float d=.5-h;if(d<=0.)discard;float by=bayer(gl_FragCoord.xy);vec2 g=floor(vP.xz*6.)/6.;
 float ic=vn(g*.22+7.)+.25*vn(g*.9);float w=vn(g*1.1+vec2(uTime*.35,uTime*.2))+vn(g*2.3-vec2(uTime*.3,0.))*.6;float m=${MT.water}.;float t=0.;
 bool ice=ic>.68+(by-.5)*.08;if(ice){m=4.;t=.22;float cr=abs(vn(g*.8)-.5);if(cr<.03)t=-.25;}
 else{if(d<.16+.07*sin(uTime*1.5+g.x*2.+g.y)){m=${MT.foam}.;}else{if(by>.42+d*.4)discard;t=w>1.08?.2:w<.6?-.2:0.;}}
 vec3 c=lit(m,vec3(0.,1.,0.),vP,t-.08,0.);o=vec4(fog(c,vP),0.);}`],
  shad: [GL_COMMON + `layout(location=0)in vec3 aP;uniform mat4 uVP;void main(){gl_Position=uVP*vec4(aP,1.);}`, GL_COMMON + `out vec4 o;void main(){o=vec4(1.);}`],
  post: [GL_COMMON + `void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`,
  GL_COMMON + `uniform sampler2D uC,uD;uniform vec4 uGrade;uniform float uNF;uniform vec2 uR;out vec4 o;
float lin(ivec2 p){float z=texelFetch(uD,p,0).r*2.-1.;return 2.*uNF*.5/( (260.+.5)-z*(260.-.5))*260.;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=ivec2(uR)-1;vec4 c=texelFetch(uC,p,0);float z=lin(p);float ed=0.,hi=0.;
 for(int i=0;i<4;i++){ivec2 q=clamp(p+ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0),ivec2(0),m);float a=texelFetch(uC,q,0).a;float zq=lin(q);if(abs(a-c.a)>.002&&zq<z-.02&&a>.002&&a<.985)ed=1.;if(z-zq>1.5+z*.02&&c.a<.002&&a<.002)ed=max(ed,.55);}
 vec3 k=mix(c.rgb,vec3(.05,.055,.11),ed*.86);k=(k-.5)*1.06+.5;k*=mix(vec3(1.),uGrade.rgb,1.);float by=bayer(gl_FragCoord.xy);
 vec2 u=gl_FragCoord.xy/uR-.5;k*=1.-dot(u,u)*.35;k=floor(k*22.+.25+by*.5)/22.;o=vec4(k,1.);}`],
  blit: [GL_COMMON + `void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`, GL_COMMON + `uniform sampler2D uC;uniform vec2 uR,uS;out vec4 o;void main(){ivec2 p=ivec2(floor(gl_FragCoord.xy/uS*uR));o=vec4(texelFetch(uC,clamp(p,ivec2(0),ivec2(uR)-1),0).rgb,1.);}`],
};

class Gfx {
  constructor(cv) {
    const gl = this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.FP_TEST }); if (!gl) throw new Error('no webgl2'); this.cv = cv; this.P = {};
    for (const k in SH) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, SH[k][0]], [gl.FRAGMENT_SHADER, SH[k][1]]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(k + ': ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(k + ': ' + gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); } this.P[k] = { p, u }; }
    // palette texture
    const pd = new Uint8Array(64 * 4 * 4); RAMPS.forEach((r, i) => r.forEach((c, t) => { const o = (i * 4 + t) * 4; pd[o] = c >> 16; pd[o + 1] = c >> 8 & 255; pd[o + 2] = c & 255; pd[o + 3] = 255; })); this.pal = this.tex(4, 64, pd);
    // model geometry in one buffer
    this.mod = {}; const all = []; let n = 0; for (const k in M3) { const q = new Mesh(); M3[k](q); this.mod[k] = { s: n / 14, n: q.v.length / 14 }; let top = 0; for (let i = 1; i < q.v.length; i += 14) top = Math.max(top, q.v[i]); this.mod[k].top = top; let hy = 0, hz = 0, hn = 0, tp = 0; for (let i = 0; i < q.v.length; i += 14) if ((q.v[i + 6] % 1024 / 64 | 0) == 5) { hy += q.v[i + 1]; hz += q.v[i + 2]; hn++; tp = Math.max(tp, q.v[i + 1]); } if (hn) this.mod[k].head = [hy / hn, hz / hn]; all.push(q.v); n += q.v.length; }
    const vb = new Float32Array(n); let o = 0; for (const v of all) { vb.set(v, o); o += v.length; } this.vb = this.buf(vb); this.ib = gl.createBuffer(); this.cap = 0; this.inst = new Float32Array(16 * 4096); this.lists = {};
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);[[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 3, 28], [8, 4, 40]].forEach(([l, s, f]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 56, f); }); for (let i = 4; i < 8; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    this.sm = 1024; this.shT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1024, 1024); this.par(gl.NEAREST); this.shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shT, 0); gl.drawBuffers([gl.NONE]);
    this.fogT = this.tex(N, N, new Uint8Array(N * N * 2), gl.RG8, gl.RG, gl.LINEAR); this.blT = this.tex(N, N, new Uint8Array(N * N), gl.R8, gl.RED, gl.LINEAR); this.fogC = new Uint8Array(N * N * 2); this.wq = this.buf(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])); this.waO = gl.createVertexArray(); gl.bindVertexArray(this.waO); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.nov = gl.createVertexArray();
    this.w = this.h = 0; this.lights = []; this.sunA = .6; this.frame = 0;
  }
  buf(d) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; }
  par(f) { const gl = this.gl; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
  tex(w, h, d, i, f, fl) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, i || gl.RGBA8, w, h, 0, f || gl.RGBA, gl.UNSIGNED_BYTE, d); this.par(fl || gl.NEAREST); return t; }
  resize(w, h) {
    if (w == this.w && h == this.h) return; const gl = this.gl; this.w = w; this.h = h; for (const k of ['fb', 'fb2']) if (this[k]) gl.deleteFramebuffer(this[k]); for (const k of ['cT', 'dT', 'pT']) if (this[k]) gl.deleteTexture(this[k]);
    this.cT = this.tex(w, h, null); this.pT = this.tex(w, h, null); this.dT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.dT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); this.par(gl.NEAREST);
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.cT, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.dT, 0); this.fb2 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb2); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pT, 0);
  }
  setWorld(w) {
    const gl = this.gl; this.world = w; if (this.landB) gl.deleteBuffer(this.landB); this.landB = this.buf(w.verts); this.landV = gl.createVertexArray(); gl.bindVertexArray(this.landV); gl.bindBuffer(gl.ARRAY_BUFFER, this.landB);[[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, s, f]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, f); });
    const hd = new Uint8Array(129 * 129); for (let i = 0; i < hd.length; i++) hd[i] = clamp((w.h[i] + 2) / 12 * 255, 0, 255); if (this.hT) gl.deleteTexture(this.hT); this.hT = this.tex(129, 129, hd, gl.R8, gl.RED, gl.LINEAR); if (this.mT) gl.deleteTexture(this.mT); this.mT = this.tex(N, N, w.mat, gl.R8, gl.RED); this.fogC.fill(0); this.treeV = -1; this.blV = -1; this.sm0 = null;
  }
  // trees + scenery: static instances grouped by map chunk, rebuilt only when a tree falls
  buildTrees(G) {
    if (this.treeV == G.treeVer && this.treeG == G) return; this.treeV = G.treeVer; this.treeG = G; const gl = this.gl, kinds = ['tree0', 'tree1', 'tree2', 'stump', 'deco0', 'deco1', 'deco2', 'deco3'], bk = Array.from({ length: 64 }, () => kinds.map(() => []));
    const put = (x, z, k, s, r, id) => bk[(z >> 4) * 8 + (x >> 4)][k].push(x, G.ht(x, z) - .04, z, r, s, 0, id, 0, 0, 0, 0, 99, 0, 0, 1, 0);
    for (const i of G.w.trees) { const r = (i * 7919 % 97) / 97, x = i % N + .5 + (r - .5) * .4, z = (i / N | 0) + .5 + ((i * 31 % 89) / 89 - .5) * .4; if (G.treeHp.has(i)) put(x, z, i * 13 % 3, .92 + r * .42, r * 6, 1 + i % 60); else put(x, z, 3, 1, r * 6, 61); }
    const D = G.w.deco; for (let i = 0; i < D.length; i += 3) put(D[i], D[i + 1], 4 + D[i + 2], .8 + (i % 7) * .08, i, 62);
    const out = []; this.tr = []; let o = 0; bk.forEach((b, c) => b.forEach((l, k) => { if (l.length) { this.tr.push({ c, k: kinds[k], o, n: l.length / 16 }); for (const v of l) out.push(v); o += l.length * 4; } })); if (!this.trB) this.trB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.trB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
  }
  // add one instance. o: s team id flash walk walkAmt atk clip fall veil sy droop
  add(m, x, y, z, yaw, o = {}) { const l = this.lists[m] || (this.lists[m] = []); l.push(x, y, z, yaw, o.s ?? 1, o.team ?? 4, o.id ?? 0, o.fl ?? 0, o.ph ?? 0, o.wa ?? 0, o.at ?? 0, o.cl ?? 99, o.fall ?? 0, o.veil ?? 0, o.sy ?? 1, o.nod ?? 0); }
  updFog(G, dt) {
    const gl = this.gl; if (this.fogA === undefined) this.fogA = 0; this.fogA += dt; if (this.fogA > .05) { const k = this.fogFast ? 255 : Math.round(clamp(this.fogA * 420, 8, 90)); this.fogA = 0; this.fogFast = 0; const c = this.fogC, v = G.vis, e = G.expl; for (let i = 0; i < N * N; i++) { const a = v[i] * 255, b = e[i] * 255; let q = c[i * 2]; if (q != a) c[i * 2] = q < a ? Math.min(a, q + k) : Math.max(a, q - k); q = c[i * 2 + 1]; if (q != b) c[i * 2 + 1] = q < b ? Math.min(b, q + k) : b; } gl.bindTexture(gl.TEXTURE_2D, this.fogT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RG, gl.UNSIGNED_BYTE, c); }
    if (this.blV != G.blightVer || this.blG != G) { this.blV = G.blightVer; this.blG = G; gl.bindTexture(gl.TEXTURE_2D, this.blT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.UNSIGNED_BYTE, G.blight); }
  }
  setCam(c, w, h) {
    const as = w / h, por = as < 1, fy = por ? clamp(50 * (1 - (as - .45) * .3), 38, 52) : 34; const pr = V.persp(fy * Math.PI / 180, as, .5, 260), cp = Math.cos(c.pitch), D = c.dist * (por ? 1.28 : 1), eye = [c.x + Math.sin(c.yaw) * cp * D + (c.sx || 0), c.y + Math.sin(c.pitch) * D + (c.sy || 0), c.z + Math.cos(c.yaw) * cp * D]; this.eye = eye; this.vp = V.mul(pr, V.look(eye, [c.x + (c.sx || 0), c.y + (c.sy || 0), c.z], [0, 1, 0])); this.ivp = V.inv(this.vp); this.D = D;
    const m = this.vp, P = []; for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const p = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(p[0], p[1], p[2]); P.push(p.map(v => v / l)); } this.fr = P;
  }
  seen(x, y, z, r) { for (const p of this.fr) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; return true; }
  project(x, y, z) { const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5, .5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5, w]; }
  ray(u, v) { const m = this.ivp, f = z => { const x = u * 2 - 1, y = 1 - v * 2, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w]; }; return [f(-1), f(1)]; }
  pick(G, u, v) { const [a, b] = this.ray(u, v), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); let p = 0; for (let t = 0; t < Math.min(L, 220); t += .4) { const x = a[0] + d[0] / L * t, y = a[1] + d[1] / L * t, z = a[2] + d[2] / L * t; if (y < Math.max(G.ht(x, z), .1)) { let lo = p, hi = t; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (a[1] + d[1] / L * m < G.ht(a[0] + d[0] / L * m, a[2] + d[2] / L * m)) hi = m; else lo = m; } return { x: clamp(a[0] + d[0] / L * hi, 1, N - 1), z: clamp(a[2] + d[2] / L * hi, 1, N - 1) }; } p = t; } return null; }
  flush() { let n = 0; for (const k in this.lists) n += this.lists[k].length; if (n > this.inst.length) this.inst = new Float32Array(n * 1.5 | 0); let o = 0; this.dr = []; for (const k in this.lists) { const l = this.lists[k]; if (l.length) { this.inst.set(l, o); this.dr.push([k, o * 4, l.length / 16]); o += l.length; } } const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.inst.subarray(0, o), gl.DYNAMIC_DRAW); this.lists = {}; }
  drawInst(sh) {
    const gl = this.gl; gl.bindVertexArray(this.vao); const go = (k, o, n) => { const m = this.mod[k]; if (!m) return; for (let i = 0; i < 4; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 64, o + i * 16); gl.drawArraysInstanced(gl.TRIANGLES, m.s, m.n, n); };
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trB); for (const t of this.tr) if (this.chV[t.c] && !(sh && t.k > 'd' && t.k < 't')) go(t.k, t.o, t.n); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); for (const d of this.dr) if (!(sh && /^(ring|dash|cube|beam)/.test(d[0]))) go(d[0], d[1], d[2]);
  }
  uni(p, G, o) {
    const gl = this.gl, u = p.u; gl.useProgram(p.p); const T = (i, t, n) => { if (u[n]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[n], i); } }; T(0, this.pal, 'uPal'); T(1, this.fogT, 'uFog'); T(2, this.shT, 'uShad'); T(3, this.blT, 'uBlight'); T(4, this.hT, 'uHeight'); T(5, this.mT, 'uMat'); gl.activeTexture(gl.TEXTURE0);
    gl.uniformMatrix4fv(u.uVP, false, o.vp || this.vp); if (u.uSM) gl.uniformMatrix4fv(u.uSM, false, o.sm || this.smM); gl.uniform3fv(u.uSun, this.sun); gl.uniform3fv(u.uEye, o.eye || this.eye); gl.uniform3fv(u.uAmb, o.amb || this.amb); gl.uniform1f(u.uTime, o.time ?? this.time); gl.uniform1f(u.uNight, this.nightK); gl.uniform1f(u.uFogOn, o.fog ?? 1); const L = new Float32Array(32), C = new Float32Array(24); if (!o.nol) this.lights.slice(0, 8).forEach((l, i) => { L.set([l.x, l.y, l.z, l.r], i * 4); C.set(l.c, i * 3); }); gl.uniform4fv(u.uL, L); gl.uniform3fv(u.uLC, C);
  }
  daylight(t) { // smooth night factor and sun direction from sim time
    const d = ((t + 40) % DAYLEN) / DAYLEN, k = d < .5 ? 0 : d < .58 ? (d - .5) / .08 : d < .94 ? 1 : 1 - (d - .94) / .06; this.nightK = k; const a = k > .5 ? 2.2 : 1 - d * 2.6, e = k > .5 ? .95 : .55 + Math.sin(clamp(d / .54, 0, 1) * 3.14) * .5, m = lerp(1, 0, Math.abs(k - .5) < .5 ? 1 - Math.abs(k * 2 - 1) : 0); this.sun = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; this.amb = [lerp(1.04, .52, k), lerp(1, .64, k), lerp(.95, .98, k)]; if (k > 0 && k < 1) { const w = 1 - Math.abs(k * 2 - 1); this.amb[0] += .16 * w; this.amb[2] -= .06 * w; } this.d = d;
  }
  render(G, cam, time, sw, sh) {
    const gl = this.gl; this.time = time; this.frame++; this.daylight(G.t); const pd = this.world; this.buildTrees(G);
    this.chV = pd.chunks.map(c => this.seen(c[0] + 8, (c[2] + c[3]) / 2 + 1, c[1] + 8, 12.5 + (c[3] - c[2]) / 2)); this.flush();
    // directional shadow map, re-baked every second frame around the view
    if (this.frame % 2 == 0 || !this.smM) { const R = clamp(this.D * .95, 14, 46), tx = Math.round(cam.x / R * 128) * R / 128, tz = Math.round(cam.z / R * 128) * R / 128, s = this.sun; this.smM = V.mul(V.ortho(R, 1, 140), V.look([tx + s[0] * 70, 3 + s[1] * 70, tz + s[2] * 70], [tx, 3, tz], [0, 1, 0])); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF); gl.viewport(0, 0, 1024, 1024); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false); this.uni(this.P.mesh, G, { vp: this.smM, nol: 1 }); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); this.drawInst(1); gl.useProgram(this.P.shad.p); gl.uniformMatrix4fv(this.P.shad.u.uVP, false, this.smM); gl.bindVertexArray(this.landV); pd.chunks.forEach((c, i) => { if (Math.hypot(c[0] + 8 - cam.x, c[1] + 8 - cam.z) < R + 16) gl.drawArrays(gl.TRIANGLES, c[4], c[5]); }); gl.colorMask(true, true, true, true); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.w, this.h); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clearColor(.027, .035, .075, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.uni(this.P.mesh, G, {}); this.drawInst(0); this.uni(this.P.land, G, {}); gl.bindVertexArray(this.landV); pd.chunks.forEach((c, i) => { if (this.chV[i]) gl.drawArrays(gl.TRIANGLES, c[4], c[5]); }); this.uni(this.P.water, G, {}); gl.bindVertexArray(this.waO); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.finish(this.fb2, 0, sw, sh);
  }
  finish(fb2, grade, sw, sh) {
    const gl = this.gl; gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.nov); const p = this.P.post; gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fb2); gl.viewport(0, 0, this.w, this.h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.cT); gl.uniform1i(p.u.uC, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.dT); gl.uniform1i(p.u.uD, 1); gl.uniform2f(p.u.uR, this.w, this.h); gl.uniform1f(p.u.uNF, 1); gl.uniform4f(p.u.uGrade, 1, 1, 1, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
    if (sw) { const b = this.P.blit; gl.useProgram(b.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, sw, sh); gl.bindTexture(gl.TEXTURE_2D, this.pT); gl.uniform1i(b.u.uC, 0); gl.uniform2f(b.u.uR, this.w, this.h); gl.uniform2f(b.u.uS, sw, sh); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  }
  // icons and portraits: the real 3D models rendered once to tiny canvases
  icon(m, size, o = {}) {
    const gl = this.gl, W = this.w, H = this.h; this.resize(size, size); this.daylight(20); const M = this.mod[m] || this.mod.pouch, top = M.top, big = o.b, hd = o.face && M.head, ty = hd ? hd[0] - .06 : top * .47, D = hd ? 2.1 + Math.max(0, hd[0] - 1) * 1.6 + hd[1] * 1.3 : big ? Math.max(7, top * 2.7) : Math.max(2.7, top * 2.35); const a = o.yaw ?? .55, eye = [Math.sin(a) * D * .93, ty + D * (big ? .5 : .22), Math.cos(a) * D * .93], vp = V.mul(V.persp(.6, 1, .5, 260), V.look(eye, [0, ty, 0], [0, 1, 0])); this.lists = {}; const far = new Float32Array(16); far[15] = 1; far[12] = 5; this.add(m, 0, 0, 0, 0, { team: o.team ?? 0, id: 5 }); this.flush(); const tr = this.tr; this.tr = []; this.chV = []; const sun = this.sun; this.sun = [.45, .75, .5];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, size, size); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.uni(this.P.mesh, null, { vp, eye, sm: far, fog: 0, nol: 1, time: .1, amb: [1.02, 1, .98] }); this.drawInst(0); const px = new Uint8Array(size * size * 4), al = new Uint8Array(size * size * 4); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, al); this.finish(this.fb2, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb2); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px); this.sun = sun; this.tr = tr;
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), im = x.createImageData(size, size); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const s = ((size - 1 - j) * size + i) * 4, d = (j * size + i) * 4, k = q => { const X = i + q[0], Y = size - 1 - j + q[1]; return X >= 0 && Y >= 0 && X < size && Y < size && al[(Y * size + X) * 4 + 3]; }; if (al[s + 3] || k([1, 0]) || k([-1, 0]) || k([0, 1]) || k([0, -1])) { im.data[d] = px[s]; im.data[d + 1] = px[s + 1]; im.data[d + 2] = px[s + 2]; im.data[d + 3] = 255; } } x.putImageData(im, 0, 0); if (W) this.resize(W, H); return c;
  }
}

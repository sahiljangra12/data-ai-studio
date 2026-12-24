/* The intelligence orb: a glass sphere that the studio's dotted data waves pass through. One small shader; it stops when
   it is out of sight, the tab is hidden, or motion is reduced. */
const Orb = (() => {
  const PATH = "M0 0H74A52 52 0 0 1 112 87.5L69 22H59L0 104ZM32 104 64 57 94 100Q85 104 74 104Z";
  const FS = `precision highp float;uniform vec2 R;uniform float T,K,P,D,E,N;uniform sampler2D M;
  float ribs(vec2 p,float amp){float a=0.;float gx=22.;float cx=(floor(p.x*gx)+.5)/gx;for(int i=0;i<11;i++){float f=float(i);
    float y=amp*(.34*sin(cx*1.5+T*.42+f*.17)+.13*sin(cx*3.3-T*.31+f*.33))+(f-5.)*.035*(1.+.7*sin(cx*1.1+T*.2));
    vec2 q=vec2(p.x-cx,p.y-y);float d=length(q);float s=.0085+.004*sin(f*.6+cx*2.+T*.5);a+=smoothstep(s+.008,s-.004,d)*(.35+.65*f/10.);}return min(a,1.);}
  void main(){vec2 u=(gl_FragCoord.xy-.5*R)/R.y*2.3;float px=2.3/R.y;float amp=mix(1.,.12,E)*(1.+.35*P*sin(T*3.));
    vec3 ink=mix(vec3(.11,.11,.13),vec3(.96),N),acc=mix(vec3(0.,.478,1.),vec3(.12,.56,1.),N);
    float r=length(u);vec4 o=vec4(0.);
    float w=ribs(u,amp)*exp(-u.x*u.x*.11)*.55*smoothstep(1.0,1.12,r);o=vec4(ink*w,w);
    float sh=exp(-dot(vec2(u.x*1.05,(u.y+1.03)*5.),vec2(u.x*1.05,(u.y+1.03)*5.)))*(N>.5?.0:.16)*smoothstep(-1.15,-1.04,u.y);o+=vec4(vec3(.05,.1,.25)*sh,sh)*(1.-o.a);
    if(r<1.){float z=sqrt(1.-r*r);vec2 n=u;float fr=pow(1.-z,2.6);
      vec3 c=mix(mix(vec3(.985,.99,1.),vec3(.80,.89,1.),smoothstep(.5,-1.,u.y)),mix(vec3(.10,.11,.14),vec3(.03,.09,.2),smoothstep(.5,-1.,u.y)),N);
      float L=mix(.62,1.75,pow(r,5.));
      float aR=ribs(u*L*1.00,amp*.85),aG=ribs(u*L*1.018,amp*.85),aB=ribs(u*L*1.036,amp*.85);
      vec3 dots=mix(ink,acc,.55*smoothstep(-.6,.7,u.x+.4*sin(T*.3)));
      /* the studio's mark, set inside the glass: a touch of magnification, a coloured edge, and quiet around it */
      vec2 g=u*(1.-.07*(1.-r*r))+vec2(0.,.006*sin(T*.7));vec2 t=g/1.06+.5;vec2 off=vec2(.0032,.0014);
      vec4 mk=texture2D(M,t);float mR=texture2D(M,t-off).r,mB=texture2D(M,t+off).r,quiet=texture2D(M,t).g;
      c=mix(c,dots,vec3(aR,aG,aB)*.92*(1.-.93*quiet));
      float sh2=texture2D(M,t+vec2(-.012,.022)).b;c=mix(c,N>.5?vec3(.0,.02,.06):vec3(.42,.56,.78),sh2*.42*(1.-mk.r));
      vec3 face=mix(mix(vec3(.05,.06,.09),vec3(.13,.17,.27),smoothstep(-.4,.45,u.y)),mix(vec3(.80,.86,.95),vec3(1.),smoothstep(-.4,.45,u.y)),N);
      face+=(N>.5?.10:.30)*exp(-pow((u.x*.8+u.y*.6-(fract(T*.07)*4.-2.))*3.2,2.));
      c=mix(c,face,vec3(mR,mk.r,mB));
      float b=fract(T*.28)*3.6-1.8;float fl=exp(-pow((u.x*.8+u.y*.45-b)*2.6,2.));c+=K*fl*mix(vec3(.0,.25,.55),vec3(.2,.5,.9),N)*(.35+.65*z)*(N>.5?1.:-.0)+K*fl*(N>.5?0.:1.)*(acc-c)*.55;
      float ring=smoothstep(.55,1.,sin(r*13.-T*4.4))*smoothstep(1.,.3,r);c=mix(c,acc,P*ring*.42);
      c=mix(c,acc,.62*fr);c+=vec3(1.)*smoothstep(.93,.985,r)*smoothstep(1.,.985,r)*(.25+.75*smoothstep(-.3,.9,dot(normalize(u),normalize(vec2(-.5,.85)))));
      vec2 h=(u-vec2(-.34,.62))*mat2(.86,.5,-.5,.86);c+=vec3(1.)*.85*smoothstep(1.,.15,length(h*vec2(2.1,6.)));
      float cr=smoothstep(.62,.92,r)*smoothstep(1.,.92,r)*smoothstep(.1,.95,dot(normalize(u),normalize(vec2(.35,-1.))));c+=cr*mix(vec3(.9,.95,1.),vec3(.25,.5,.9),N)*.55;
      vec3 ok=vec3(.19,.78,.35),bad=vec3(1.,.58,.05);c=mix(c,ok,D*smoothstep(.55,1.,r)*.5);c=mix(c,bad,E*smoothstep(.6,1.,r)*.7);
      float a=smoothstep(1.,1.-px*1.6,r)*mix(.90,1.,fr);o=vec4(clamp(c,0.,1.)*a,a)+o*(1.-a);}
    float hal=(D*.20+P*.09)*pow(smoothstep(1.15,1.,r),1.6)*step(1.,r);o+=vec4(mix(acc,vec3(.19,.78,.35),D)*hal,hal)*(1.-o.a);gl_FragColor=o;}`;
  /* Scientific Glass (lab.css): the same sphere and mark in neutral glass with a lavender and emerald edge, not blue */
  const tint = s => !document.documentElement.classList.contains("lab") ? s : [["acc=mix(vec3(0.,.478,1.),vec3(.12,.56,1.),N)", "acc=mix(mix(vec3(.40,.34,.66),vec3(.16,.52,.41),smoothstep(-.7,.8,u.x)),mix(vec3(.65,.61,.85),vec3(.47,.79,.67),smoothstep(-.7,.8,u.x)),N)"], ["vec3(.80,.89,1.)", "vec3(.88,.87,.94)"], ["vec3(.03,.09,.2)", "vec3(.09,.09,.13)"], ["vec3(.0,.25,.55),vec3(.2,.5,.9)", "vec3(.28,.22,.45),vec3(.42,.38,.62)"], ["vec3(.9,.95,1.),vec3(.25,.5,.9)", "vec3(.96,.95,.99),vec3(.38,.36,.52)"], ["vec3(.42,.56,.78)", "vec3(.60,.58,.70)"], ["L*1.018", "L*1.006"], ["L*1.036", "L*1.012"], ["vec3(.13,.17,.27)", "vec3(.17,.17,.21)"], ["vec3(.80,.86,.95)", "vec3(.86,.86,.91)"]].reduce((t, [a, b]) => t.replace(a, b), s);
  let gl, U = {}, cv, raf = 0, last = 0, t = 3, state = "idle", seen = true, dark = false, slow = 0, frames = 0, timer;
  const cur = { K: 0, P: 0, D: 0, E: 0 }, want = { idle: {}, think: { K: 1 }, run: { P: 1, K: .35 }, done: { D: 1 }, error: { E: 1 } };
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function init(canvas) {
    cv = canvas; gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" }); if (!gl) return false;
    const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
    try { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, tint(FS))); gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); for (const u of ["R", "T", "K", "P", "D", "E", "N"]) U[u] = gl.getUniformLocation(p, u); mark(); } catch (e) { console.warn(e); return false; }
    new IntersectionObserver(x => { seen = x[0].isIntersecting; kick(); }).observe(cv); new ResizeObserver(kick).observe(cv); document.addEventListener("visibilitychange", kick); cv.addEventListener("webglcontextlost", e => { e.preventDefault(); gl = null; }); return true;
  }
  /* the mark, drawn from its vector outline at 2048 px (enough for a 4K screen): sharp shape, soft halo and soft shadow in three channels */
  function mark() {
    const n = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE)), mk = (soft, grow) => { const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, n, n); const z = n * .62 / 112; g.translate(n / 2 - 56 * z, n / 2 - 52 * z); g.scale(z, z); g.fillStyle = g.strokeStyle = "#fff"; g.lineJoin = "round"; const p = new Path2D(PATH); g.fill(p, "evenodd"); if (grow) { g.lineWidth = grow; g.stroke(p); }
      if (!soft) return g.getImageData(0, 0, n, n).data; const q = document.createElement("canvas"); q.width = q.height = n / soft; const h = q.getContext("2d"); h.imageSmoothingQuality = "high"; h.drawImage(c, 0, 0, n / soft, n / soft); for (let i = 0; i < 5; i++) { h.globalAlpha = .5; for (const [x, y] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) h.drawImage(q, x, y); } g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = "high"; g.drawImage(q, 0, 0, n, n); return g.getImageData(0, 0, n, n).data; };
    const a = mk(0, 0), b = mk(16, 20), s = mk(32, 0), out = new Uint8Array(n * n * 4); for (let i = 0; i < out.length; i += 4) { out[i] = a[i]; out[i + 1] = b[i]; out[i + 2] = s[i]; out[i + 3] = 255; }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const x = gl.getExtension("EXT_texture_filter_anisotropic"); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  function draw() { const q = Math.min(devicePixelRatio || 1, 3), w = Math.round(cv.clientWidth * q), h = Math.round(cv.clientHeight * q); if (!w || !h || !gl) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.uniform2f(U.R, w, h); gl.uniform1f(U.T, t); for (const k in cur) gl.uniform1f(U[k], cur[k]); gl.uniform1f(U.N, +dark); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function loop(now) {
    raf = 0; if (!gl || !seen || document.hidden || !cv.clientWidth) return; const dt = now - last, idle = state === "idle";
    if (dt >= (idle ? (document.documentElement.dataset.fx === "lite" ? 48 : 32) : 15)) { last = now; const s = Math.min(dt, 60) / 1000; t += s * (idle ? .7 : state === "error" ? .3 : 1.25); let move = 0; for (const k in cur) { const g = want[state][k] || 0; cur[k] += (g - cur[k]) * Math.min(1, s * 6); move += Math.abs(g - cur[k]); } draw();
      if (++frames > 10 && frames < 70 && !idle === false && dt > 70 && dt < 1000 && ++slow > 25) document.documentElement.dataset.fx = "lite"; }
    if (!still()) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!gl) return; if (still()) { for (const k in cur) cur[k] = want[state][k] || 0; draw(); return; } if (!raf) raf = requestAnimationFrame(loop); }
  function set(s) { state = s; clearTimeout(timer); document.querySelectorAll("[data-orb]").forEach(e => e.dataset.s = s); if (s === "done" || s === "error") timer = setTimeout(() => set("idle"), s === "done" ? 1500 : 3200); kick(); }
  return { init, set, kick, theme: d => { dark = d; kick(); }, state: () => state };
})();

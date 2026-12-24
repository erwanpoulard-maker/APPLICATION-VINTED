/**
 * Dessine les vêtements détourés comme de vraies pièces d'étoffe (WebGL 2) :
 * ils ondulent, se laissent pousser par la souris, traînent quand on les déplace, et se plient.
 */
export interface Etoffe {
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Position de la souris par rapport au centre. */
  px?: number;
  py?: number;
  rot?: number;
  souffle?: number;
  vit?: number;
  appui?: number;
  opa?: number;
  /** Trois plis successifs, de 0 (à plat) à 1 (plié). */
  pli?: [number, number, number];
  verso?: [number, number, number];
}

const VS = `#version 300 es
precision highp float;
in vec2 a; uniform vec2 ecran,taille,centre,ptr; uniform float rot,temps,souffle,vit,appui,ombre; uniform vec3 pli;
out vec2 uv; out vec3 pos;
void plier(inout vec3 p,float x0,float s,float t,float c){ // plie ce qui dépasse la ligne x0, du côté s
  float d=(p.x-x0)*s; if(d>0.){ float an=t*3.14159; p.z=p.z*cos(an)+d*sin(an)+c*t; p.x=x0+s*d*cos(an);} }
void main(){
  uv=a; vec2 q=(a-.5)*taille; vec3 p=vec3(q,0.);
  float m=max(taille.x,taille.y);
  p.z+=souffle*m*(.022*sin(q.x/m*7.+temps*1.5+q.y/m*3.)+.014*sin(q.y/m*9.-temps*1.15));
  vec2 d=q-ptr; float r=m*.2; float g=exp(-dot(d,d)/(2.*r*r));
  p.z+=appui*g*m*.13; p.xy-=d*g*appui*.10;
  float bas=pow(a.y,1.6);
  p.x+=vit*(bas-.25)*m*.34; p.z+=abs(vit)*m*.16*sin(a.y*5.+a.x*2.5+temps*3.); p.y-=vit*vit*bas*m*.12;
  if(pli.x>0.) plier(p,taille.x*.16,1.,pli.x,3.);
  if(pli.y>0.) plier(p,-taille.x*.16,-1.,pli.y,6.);
  if(pli.z>0.){ vec3 t=vec3(p.y,p.x,p.z); plier(t,taille.y*.02,1.,pli.z,9.); p=vec3(t.y,t.x,t.z); }
  float c=cos(rot),s=sin(rot); p.xy=mat2(c,s,-s,c)*p.xy;
  float persp=1./(1.-p.z/1500.); vec2 w=centre+p.xy*persp;
  if(ombre>.5) w+=vec2(.05,.075)*m+p.z*vec2(.28,.42);
  pos=vec3(w,p.z);
  gl_Position=vec4(w.x/ecran.x*2.-1.,1.-w.y/ecran.y*2.,-p.z/4000.,1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 uv; in vec3 pos; uniform sampler2D tex; uniform float ombre,opa,dur; uniform vec3 verso; out vec4 o;
void main(){
  if(ombre>.5){ float al=textureLod(tex,uv,3.6).a; o=vec4(vec3(.02,.02,.08)*al*.26*opa,al*.26*opa); return; }
  vec4 c=texture(tex,uv,-.4);
  if(dur>.5){ if(c.a<.5) discard; c.rgb/=max(c.a,.01); c.a=1.; } else if(c.a<.004) discard;
  vec3 n=cross(dFdx(pos),dFdy(pos)); n=normalize(n); if(n.z<0.) n=-n;
  float l=dot(n,normalize(vec3(-.45,-.6,.75))); float s=clamp(1.+(l-.707)*1.25,.55,1.4);
  if(!gl_FrontFacing){ float g=dot(c.rgb,vec3(.33)); c.rgb=verso*(.86+.3*g)*c.a; }
  o=vec4(c.rgb*s,c.a)*opa;
}`;
const UNIFORMES = ["ecran", "taille", "centre", "ptr", "rot", "temps", "souffle", "vit", "appui", "ombre", "pli", "opa", "dur", "verso"] as const;
const MAILLES = 44;

const images = new Map<string, Promise<ImageBitmap>>();
export function imageDe(url: string): Promise<ImageBitmap> {
  let p = images.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => createImageBitmap(b, { premultiplyAlpha: "premultiply" }));
    p.catch(() => images.delete(url));
    images.set(url, p);
  }
  return p;
}

export class Tissu {
  private gl: WebGL2RenderingContext;
  private u = {} as Record<(typeof UNIFORMES)[number], WebGLUniformLocation | null>;
  private textures = new Map<string, WebGLTexture>();
  private nb: number;
  private fini = false;

  constructor(private cv: HTMLCanvasElement) {
    const gl = cv.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error("webgl2");
    this.gl = gl;
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "programme");
    gl.useProgram(p);
    for (const k of UNIFORMES) this.u[k] = gl.getUniformLocation(p, k);

    const N = MAILLES;
    const points: number[] = [];
    const ix: number[] = [];
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) points.push(x / N, y / N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = y * (N + 1) + x;
        ix.push(i, i + N + 1, i + 1, i + 1, i + N + 1, i + N + 2);
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    this.nb = ix.length;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  a(url: string) {
    return this.textures.has(url);
  }

  async charger(url: string): Promise<void> {
    if (this.textures.has(url)) return;
    const image = await imageDe(url);
    if (this.fini || this.textures.has(url)) return;
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textures.set(url, t);
  }

  dessiner(pieces: Etoffe[], temps: number) {
    const { gl, u, cv } = this;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    const d = Math.min(devicePixelRatio || 1, 2);
    const W = Math.round(w * d);
    const H = Math.round(h * d);
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(u.ecran, w, h);
    gl.uniform1f(u.temps, temps);
    for (const p of pieces) {
      const t = this.textures.get(p.url);
      if (!t) continue;
      const pli = p.pli ?? [0, 0, 0];
      const plie = pli[0] > 0;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform2f(u.taille, p.w, p.h);
      gl.uniform2f(u.centre, p.x, p.y);
      gl.uniform2f(u.ptr, p.px ?? 0, p.py ?? 0);
      gl.uniform1f(u.rot, p.rot ?? 0);
      gl.uniform1f(u.souffle, p.souffle ?? 1);
      gl.uniform1f(u.vit, p.vit ?? 0);
      gl.uniform1f(u.appui, p.appui ?? 0);
      gl.uniform3f(u.pli, ...pli);
      gl.uniform1f(u.opa, p.opa ?? 1);
      gl.uniform3f(u.verso, ...(p.verso ?? [0.114, 0.2, 0.941]));
      gl.uniform1f(u.dur, plie ? 1 : 0);
      gl.disable(gl.DEPTH_TEST);
      if (plie) {
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
      } else {
        gl.uniform1f(u.ombre, 1);
        gl.drawElements(gl.TRIANGLES, this.nb, gl.UNSIGNED_SHORT, 0);
      }
      gl.uniform1f(u.ombre, 0);
      gl.drawElements(gl.TRIANGLES, this.nb, gl.UNSIGNED_SHORT, 0);
    }
  }

  fermer() {
    this.fini = true;
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

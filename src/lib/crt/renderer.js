// Pipeline WebGL2 equivalente ao do cool-retro-term:
//
//  fonte (foto/vídeo) ─► tela virtual (vw×vh) ─┬─► blur ─► bloom
//                                              ├─► burn-in (feedback ping-pong)
//                                              ▼
//                                   static (curvatura, rgb shift, bloom, brilho)
//                                              ▼
//         moldura ─────────────────► dynamic (ruído, jitter, hsync, scanlines, cor, flicker) ─► canvas
import { PROGRAMS } from "./shaders.js";

const BLOOM_SIGMA = 9.0;

export class CRTRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", {
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
      alpha: false,
      antialias: false,
    });
    if (!gl) throw new Error("WebGL2 não disponível neste navegador.");
    this.gl = gl;
    this.programs = new Map();
    this.targets = {};
    this.frameKey = "";
    this.burn = { last: 0, prev: 0, needsReset: true };

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.sourceTex = this._createTexture(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    this.blackTex = this._createTexture(gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    this.hasSource = false;
    this.mirror = false;
  }

  /** Espelha a fonte na horizontal (aplicado antes de todos os efeitos). */
  setMirror(on) {
    if (this.mirror === !!on) return;
    this.mirror = !!on;
    this.sourceDirty = true;
  }

  async loadNoise(url) {
    const gl = this.gl;
    const blob = await (await fetch(url)).blob();
    // Cada canal RGBA é um ruído independente: não pode haver premultiplicação.
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    this.noiseTex = this._createTexture(gl.LINEAR, gl.LINEAR, gl.REPEAT);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  }

  /** Envia o frame atual de uma imagem/vídeo/canvas para a GPU. */
  uploadSource(el) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.hasSource = true;
    this.sourceDirty = true;
  }

  resetBurnIn() {
    this.burn.needsReset = true;
  }

  setSize(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /** Renderiza a fonte sem efeitos (comparação antes/depois). */
  renderOriginal() {
    const gl = this.gl;
    this._bindTarget(null);
    const prog = this._program("copy", {});
    gl.useProgram(prog.program);
    this._tex(prog, "src", 0, this.sourceTex);
    gl.uniform1f(prog.loc("uMirror"), this.mirror ? 1 : 0);
    gl.uniform1f(prog.loc("uFlipY"), 1);
    this._draw();
  }

  /**
   * @param s estado de computeState()
   * @param time segundos (já quantizado pelo chamador, se desejado)
   * @param newFrame true quando a fonte mudou (atualiza burn-in)
   */
  render(s, time, newFrame) {
    if (!this.hasSource || !this.noiseTex) return;
    const gl = this.gl;
    const T = this.targets;
    const virtFilter = s.pixelated ? gl.NEAREST : gl.LINEAR;

    this._ensureTarget("virtual", s.vw, s.vh, virtFilter, gl.REPEAT);
    this._ensureTarget("static", s.outW, s.outH, gl.LINEAR, gl.CLAMP_TO_EDGE);

    // 1) fonte -> tela virtual
    if (this.sourceDirty || newFrame || T.virtual.fresh) {
      this._pass("copy", {}, T.virtual, (p) => {
        this._tex(p, "src", 0, this.sourceTex);
        gl.uniform1f(p.loc("uMirror"), this.mirror ? 1 : 0);
      });
      T.virtual.fresh = false;
      this.sourceDirty = false;
    }

    // 2) burn-in (persistência de fósforo)
    let burnTex = this.blackTex;
    if (s.burnInEnabled) {
      const fresh = this._ensureTarget("burnA", s.vw, s.vh, gl.LINEAR, gl.CLAMP_TO_EDGE) |
                    this._ensureTarget("burnB", s.vw, s.vh, gl.LINEAR, gl.CLAMP_TO_EDGE);
      if (fresh || this.burn.needsReset || time < this.burn.last) {
        for (const t of [T.burnA, T.burnB]) {
          this._bindTarget(t);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        this.burn = { last: time, prev: time, needsReset: false };
        newFrame = true;
      }
      if (newFrame) {
        this.burn.prev = this.burn.last;
        this.burn.last = time;
        const [read, write] = [T.burnA, T.burnB];
        this._pass("burnIn", {}, write, (p) => {
          this._tex(p, "txt_source", 0, T.virtual.tex);
          this._tex(p, "burnInSource", 1, read.tex);
          gl.uniform1f(p.loc("burnInLastUpdate"), this.burn.last);
          gl.uniform1f(p.loc("prevLastUpdate"), this.burn.prev);
          gl.uniform1f(p.loc("burnInTime"), s.burnInTime);
        });
        [T.burnA, T.burnB] = [write, read];
      }
      burnTex = T.burnA.tex;
    }

    // 3) bloom (blur gaussiano separável numa cópia de baixa resolução)
    let bloomTex = this.blackTex;
    if (s.loadBloom) {
      const bw = Math.max(16, Math.round(s.frame.viewportSize[0] * 0.25));
      const bh = Math.max(16, Math.round(s.frame.viewportSize[1] * 0.25));
      this._ensureTarget("bloomA", bw, bh, gl.LINEAR, gl.CLAMP_TO_EDGE);
      this._ensureTarget("bloomB", bw, bh, gl.LINEAR, gl.REPEAT);
      this._pass("blur", {}, T.bloomA, (p) => {
        this._tex(p, "src", 0, T.virtual.tex);
        gl.uniform2f(p.loc("dir"), 1 / bw, 0);
        gl.uniform1f(p.loc("sigma"), BLOOM_SIGMA);
      });
      this._pass("blur", {}, T.bloomB, (p) => {
        this._tex(p, "src", 0, T.bloomA.tex);
        gl.uniform2f(p.loc("dir"), 0, 1 / bh);
        gl.uniform1f(p.loc("sigma"), BLOOM_SIGMA);
      });
      bloomTex = T.bloomB.tex;
    }

    // 4) moldura (só re-renderiza quando muda)
    let frameTex = this.blackTex;
    if (s.frameEnabled) {
      const fresh = this._ensureTarget("frame", s.outW, s.outH, gl.LINEAR, gl.CLAMP_TO_EDGE);
      const key = JSON.stringify(s.frame);
      if (fresh || key !== this.frameKey) {
        this._pass("frame", {}, T.frame, (p) => this._uniforms(p, s.frame));
        this.frameKey = key;
      }
      frameTex = T.frame.tex;
    }

    // 5) static
    this._pass("static", s.defines.static, T.static, (p) => {
      this._uniforms(p, s.static);
      this._tex(p, "source", 1, T.virtual.tex);
      this._tex(p, "bloomSource", 2, bloomTex);
    });

    // 6) dynamic -> canvas
    this._pass("dynamic", s.defines.dynamic, null, (p) => {
      this._uniforms(p, s.dynamic);
      gl.uniform1f(p.loc("time"), time);
      gl.uniform1f(p.loc("burnInLastUpdate"), this.burn.last);
      gl.uniform1f(p.loc("burnInTime"), s.burnInTime);
      this._tex(p, "noiseSource", 0, this.noiseTex);
      this._tex(p, "screenBuffer", 1, T.static.tex);
      this._tex(p, "burnInSource", 2, burnTex);
      this._tex(p, "frameSource", 3, frameTex);
      this._tex(p, "originalSource", 4, this.sourceTex);
      gl.uniform1f(p.loc("uMirror"), this.mirror ? 1 : 0);
    });
  }

  // ------------------------------------------------------------ internos
  _pass(name, defines, target, setup) {
    const gl = this.gl;
    const prog = this._program(name, defines);
    this._bindTarget(target);
    gl.useProgram(prog.program);
    gl.uniform1f(prog.loc("uFlipY"), target ? 0 : 1);
    setup(prog);
    this._draw();
  }

  _draw() {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  _bindTarget(t) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height);
  }

  _uniforms(prog, values) {
    const gl = this.gl;
    for (const [k, v] of Object.entries(values)) {
      const loc = prog.loc(k);
      if (loc === null) continue;
      if (typeof v === "number") gl.uniform1f(loc, v);
      else if (v.length === 2) gl.uniform2fv(loc, v);
      else if (v.length === 3) gl.uniform3fv(loc, v);
      else if (v.length === 4) gl.uniform4fv(loc, v);
    }
  }

  _tex(prog, name, unit, tex) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const loc = prog.loc(name);
    if (loc !== null) gl.uniform1i(loc, unit);
  }

  _createTexture(minFilter, magFilter, wrap) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, magFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return tex;
  }

  /** Cria/redimensiona um render target. Retorna true se foi (re)criado. */
  _ensureTarget(name, w, h, filter, wrap) {
    const gl = this.gl;
    let t = this.targets[name];
    if (t && t.w === w && t.h === h) {
      if (t.filter !== filter) {
        gl.bindTexture(gl.TEXTURE_2D, t.tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        t.filter = filter;
      }
      return false;
    }
    if (t) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    const tex = this._createTexture(filter, filter, wrap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    this.targets[name] = { tex, fbo, w, h, filter, fresh: true };
    if (name === "frame") this.frameKey = "";
    return true;
  }

  _program(name, defines) {
    const key = name + JSON.stringify(defines);
    let p = this.programs.get(key);
    if (p) return p;
    const gl = this.gl;
    const [vsSrc, fsSrc] = PROGRAMS[name](defines);
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(`Shader ${name}: ${gl.getShaderInfoLog(sh)}`);
      }
      return sh;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.bindAttribLocation(program, 0, "aPos");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Programa ${name}: ${gl.getProgramInfoLog(program)}`);
    }
    const locs = new Map();
    p = {
      program,
      loc: (n) => {
        if (!locs.has(n)) locs.set(n, gl.getUniformLocation(program, n));
        return locs.get(n);
      },
    };
    this.programs.set(key, p);
    return p;
  }
}

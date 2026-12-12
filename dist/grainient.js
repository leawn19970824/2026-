// Grainient's WebGL shaders adapted from the supplied React Bits component.
const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FIELD = `#version 300 es
precision highp float;
uniform vec3 uRamp[3];
uniform vec2 uDir;
uniform vec2 uSeed;
uniform float uAspect;
uniform float uTime;
uniform float uFlow;
uniform float uSilk;
uniform float uContrast;
uniform float uIntro;
uniform vec4 uStir[24];
uniform float uWeight[24];
uniform vec4 uSwirl[4];
in vec2 vUv;
out vec4 outColor;

vec2 hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash2(i), f);
  float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec2 drift(vec2 p, float t) {
  vec2 w1 = vec2(
    noise(p * 0.85 + vec2(t * 0.11, t * 0.07)),
    noise(p * 0.85 + vec2(4.1, 1.7) - vec2(t * 0.08, t * 0.12))
  );
  vec2 w2 = vec2(
    noise(p * 1.55 + w1 * 1.8 + vec2(1.3, 7.1) + t * 0.05),
    noise(p * 1.55 + w1 * 1.8 + vec2(6.4, 2.2) - t * 0.06)
  );
  return (w1 - 0.5) * 1.1 + (w2 - 0.5) * 0.55;
}

float coordinate(vec2 p) {
  vec2 q = p + vec2(-uDir.y, uDir.x) * uTime * 0.45;
  vec2 warped = p + drift(q + uSeed, uTime) * uFlow * smoothstep(0.0, 1.0, uIntro);
  return dot(warped, uDir) / (uAspect * abs(uDir.x) + abs(uDir.y)) + 0.5;
}

vec3 labToRgb(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  vec3 rgb = clamp(vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ), 0.0, 1.0);
  return mix(rgb * 12.92, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, rgb));
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  for (int i = 0; i < 24; i++) {
    if (uWeight[i] <= 0.0) continue;
    vec2 d = p - uStir[i].xy;
    p -= uStir[i].zw * uWeight[i] * exp(-dot(d, d) / 0.045);
  }
  for (int i = 0; i < 4; i++) {
    if (uSwirl[i].z == 0.0) continue;
    vec2 d = p - uSwirl[i].xy;
    float a = uSwirl[i].z * exp(-dot(d, d) / (uSwirl[i].w * uSwirl[i].w));
    p = uSwirl[i].xy + mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
  }
  float raw = coordinate(p);
  float scaled = clamp(raw, 0.0, 1.0) * 2.0;
  vec3 from = scaled < 1.0 ? uRamp[0] : uRamp[1];
  vec3 to = scaled < 1.0 ? uRamp[1] : uRamp[2];
  vec3 lab = mix(from, to, smoothstep(0.0, 1.0, scaled - min(floor(scaled), 1.0)));
  vec2 grad = vec2(coordinate(p + vec2(0.004, 0.0)) - raw, coordinate(p + vec2(0.0, 0.004)) - raw) / 0.004;
  vec2 slope = grad * sin(3.14159265 * clamp(raw, 0.0, 1.0)) * uSilk * 4.0;
  vec3 normal = normalize(vec3(-slope, 1.0));
  vec3 light = normalize(vec3(-uDir.y, uDir.x, 1.2));
  float diffuse = dot(normal, light) - light.z;
  lab = uRamp[0] + (lab - uRamp[0]) * (1.0 + (diffuse * 0.35 + max(diffuse, 0.0) * diffuse * 0.6) * uSilk);
  lab = mix(uRamp[0], lab, smoothstep(0.0, 1.0, uIntro * 1.5 - length(vUv - 0.5) * 0.6));
  lab.x = (lab.x - 0.55) * uContrast + 0.55;
  outColor = vec4(labToRgb(lab), 1.0);
}`;

const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform float uGrain;
uniform float uGrainSize;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float clump(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  vec3 color = texture(uField, vUv).rgb;
  vec2 pixel = gl_FragCoord.xy + uFrame * vec2(17.0, 59.0);
  float fine = hash(pixel) + hash(pixel + 7.13) - 1.0;
  float coarse = (clump(pixel / max(uGrainSize, 1.0)) - 0.5) * 2.0;
  float grain = mix(fine, coarse, clamp(uGrainSize - 1.0, 0.0, 1.0) * 0.8);
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color += grain * uGrain * (0.45 + 2.2 * luma * (1.0 - luma));
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

function createProgram(gl, fragment) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    if (!shader) { gl.deleteProgram(program); return null; }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      gl.deleteProgram(program);
      return null;
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name.replace('[0]', '')] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

function toLab(hex) {
  const rgb = hex.slice(1).match(/../g);
  const [r, g, b] = rgb.map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function mountGrainient(container, settings) {
  const canvas = container.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return;
  let cleanup = () => {};

  function initialise() {
    const field = createProgram(gl, FIELD);
    const composite = createProgram(gl, COMPOSITE);
    if (!field || !composite) {
      if (field) gl.deleteProgram(field.program);
      if (composite) gl.deleteProgram(composite.program);
      return;
    }
    const { uniforms: fu } = field;
    const { uniforms: cu } = composite;
    const vao = gl.createVertexArray();
    const buffer = gl.createFramebuffer();
    const texture = gl.createTexture();
    gl.bindVertexArray(vao);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const radians = settings.angle * Math.PI / 180;
    const labs = settings.colors.map(toLab);
    const ramp = new Float32Array((settings.lightMode
      ? [[1, 0, 0], ...labs.slice(1).reverse().map(([l, a, b]) => [l + (1 - l) * .2, a * .8, b * .8])]
      : labs).flat());
    const weights = new Float32Array(24);
    const stirs = new Float32Array(96);
    const swirls = new Float32Array(16);
    const trail = [];
    const spins = [];
    const pointer = { x: .5, y: .5, sx: .5, sy: .5, inside: false, vx: 0 };
    let width = 1, height = 1, ratio = 1;
    let time = 0, intro = query.matches ? 1 : 0, last = 0, raf = 0;
    let visible = true, ready = false;
    const events = new AbortController();

    function draw() {
      if (!ready) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.viewport(0, 0, width, height);
      gl.useProgram(field.program);
      gl.uniform3fv(fu.uRamp, ramp);
      gl.uniform2f(fu.uDir, Math.sin(radians), Math.cos(radians));
      gl.uniform2f(fu.uSeed, settings.variation * 3.17, settings.variation * 1.91);
      gl.uniform1f(fu.uAspect, canvas.width / canvas.height);
      gl.uniform1f(fu.uTime, time);
      gl.uniform1f(fu.uFlow, settings.flow);
      gl.uniform1f(fu.uSilk, settings.silk);
      gl.uniform1f(fu.uContrast, settings.contrast);
      gl.uniform1f(fu.uIntro, intro);
      gl.uniform4fv(fu.uStir, stirs);
      gl.uniform1fv(fu.uWeight, weights);
      gl.uniform4fv(fu.uSwirl, swirls);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(composite.program);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(cu.uField, 0);
      gl.uniform1f(cu.uGrain, settings.grainAmount);
      gl.uniform1f(cu.uGrainSize, settings.grainSize * ratio);
      gl.uniform1f(cu.uFrame, Math.floor(time / (.16 * settings.speed) * 24) % 97);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      container.dataset.rendering = 'true';
    }

    function updateTouches(dt) {
      const aspect = canvas.width / canvas.height;
      const prevX = pointer.sx, prevY = pointer.sy;
      const follow = 1 - Math.exp(-dt / .06);
      pointer.sx += (pointer.x - prevX) * follow;
      pointer.sy += (pointer.y - prevY) * follow;
      pointer.vx = (pointer.sx - prevX) / dt * aspect;
      const vy = (pointer.sy - prevY) / dt;
      const velocity = Math.hypot(pointer.vx, vy);
      trail.forEach(sample => { if (sample.done) sample.age += dt; });
      let head = trail[0];
      if (pointer.inside && velocity > .02) {
        if (!head || head.done) {
          head = { age: 0, grow: 0, done: false };
          trail.unshift(head);
          if (trail.length > 24) trail.pop();
        }
        const cap = Math.min(1, 2.2 / velocity);
        head.vector = [(pointer.sx - .5) * aspect, pointer.sy - .5, pointer.vx * cap, vy * cap];
        head.grow = Math.min(1, head.grow + dt / .06);
        head.done = head.grow === 1;
      } else if (head) {
        head.done = true;
      }
      while (trail.at(-1)?.age > 1.3) trail.pop();
      weights.fill(0);
      trail.forEach(({ vector, age, grow }, index) => {
        stirs.set(vector, index * 4);
        weights[index] = (1 - age / 1.3) ** 2 * grow * settings.stir * .05;
      });

      spins.forEach(spin => { spin.age += dt; });
      while (spins.at(-1)?.age > 2.6) spins.pop();
      swirls.fill(0);
      spins.forEach(({ x, y, age, direction }, index) => {
        const envelope = Math.min(1, age / .18) * (1 - age / 2.6) ** 2;
        swirls.set([x, y, direction * 2.4 * envelope, .16 + .1 * Math.min(1, age / .5)], index * 4);
      });
    }

    function frame(now) {
      raf = 0;
      if (!visible || document.hidden || query.matches) return;
      const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60;
      last = now;
      time += dt * settings.speed * .16;
      intro = Math.min(1, intro + dt / 1.6);
      updateTouches(dt);
      draw();
      wake();
    }

    function wake() {
      if (!raf && visible && !document.hidden && !query.matches) raf = requestAnimationFrame(frame);
    }

    function resize() {
      ratio = Math.min(devicePixelRatio || 1, 1.35, 2200 / Math.max(1, container.clientWidth));
      canvas.width = Math.max(1, Math.round(container.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(container.clientHeight * ratio));
      width = Math.max(1, Math.round(canvas.width / 2));
      height = Math.max(1, Math.round(canvas.height / 2));
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!ready) delete container.dataset.rendering;
      draw();
      wake();
    }

    function locate(event) {
      const rect = container.getBoundingClientRect();
      pointer.x = (event.clientX - rect.left) / rect.width;
      pointer.y = 1 - (event.clientY - rect.top) / rect.height;
      const inside = pointer.x >= 0 && pointer.x <= 1 && pointer.y >= 0 && pointer.y <= 1;
      if (inside && !pointer.inside) {
        pointer.sx = pointer.x;
        pointer.sy = pointer.y;
      }
      pointer.inside = inside;
    }

    const listener = { passive: true, signal: events.signal };
    window.addEventListener('pointermove', event => {
      if (visible && !query.matches) locate(event);
    }, listener);
    window.addEventListener('pointerdown', event => {
      if (!visible || query.matches || event.button !== 0) return;
      locate(event);
      if (!pointer.inside) return;
      spins.unshift({ x: (pointer.x - .5) * canvas.width / canvas.height,
        y: pointer.y - .5, age: 0, direction: pointer.vx < 0 ? 1 : -1 });
      if (spins.length > 4) spins.pop();
    }, listener);
    document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false; }, listener);
    document.addEventListener('visibilitychange', () => { last = 0; wake(); }, listener);
    query.addEventListener('change', () => {
      last = 0;
      if (query.matches) {
        trail.length = 0;
        spins.length = 0;
        weights.fill(0);
        swirls.fill(0);
        intro = 1;
        draw();
      } else {
        wake();
      }
    }, listener);

    const sizes = new ResizeObserver(resize);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      last = 0;
      if (!visible) pointer.inside = false;
      wake();
    });

    cleanup = () => {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      visibility.disconnect();
      events.abort();
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(field.program);
      gl.deleteProgram(composite.program);
    };
    sizes.observe(container);
    visibility.observe(container);
    resize();
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    delete container.dataset.rendering;
    cleanup();
  });
  canvas.addEventListener('webglcontextrestored', initialise);
  initialise();
}

mountGrainient(document.querySelector('.grainient-container'), {
  colors: ['#fcfeff', '#5ec1ff', '#5ecdff'],
  angle: 326,
  flow: 1.15,
  silk: 1,
  grainAmount: .02,
  speed: 3,
  grainSize: 2.1,
  contrast: .98,
  variation: 10,
  stir: .8,
  lightMode: true,
});

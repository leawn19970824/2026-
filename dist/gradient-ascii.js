// GradientASCII horizon renderer adapted from the supplied React Bits component
// for the portfolio's static HTML entry point.
const colors = ['#1e3fd8', '#f6f8ff', '#a5d8ff', '#38bdf8'];
const characters = ' =+xX0S8#@';
const cellHeight = 20;
const speed = 3;
const variation = 8;
const atlasCell = [60, 100];
const trailLife = 0.7;
const clickLife = 1.2;
const trailSize = 24;
const clickSize = 4;

const vertexSource = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec2 uCell;
uniform float uTime;
uniform float uTick;
uniform float uIntro;
uniform float uCount;
uniform float uFlicker;
uniform float uFrame;
uniform vec3 uRamp[4];
uniform vec3 uNight;
uniform vec2 uSeed;
uniform vec4 uTrail[${trailSize}];
uniform vec4 uClicks[${clickSize}];
in vec2 vUv;
out vec4 outColor;

float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash22(i), f);
  float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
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

vec4 tone(float t) {
  float x = smoothstep(0.3, 1.0, t) * 3.0;
  int index = int(floor(x));
  return vec4(mix(uRamp[index], uRamp[min(index + 1, 3)], fract(x)), smoothstep(0.0, 0.38, t));
}

vec4 field(vec2 uv, out float reveal) {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) / 1.6;
  vec2 warp = vec2(
    noise(p * 1.6 + uSeed + vec2(0.0, uTime * 0.3)),
    noise(p * 1.6 + uSeed.yx + vec2(4.3, -uTime * 0.24))
  ) - 0.5;
  p += warp * 2.0 * 0.18;

  float span = 0.5 * max(aspect, 1.0);
  float x = p.x / span;
  float arch = -0.17 - 0.2 * x * x + 0.02 * sin(uTime * 0.6);
  float edge = p.y - arch;
  float rim = 0.38 * smoothstep(-0.22, 0.42, edge);
  vec2 sun = vec2(0.08 * sin(uTime * 0.31) * span, 0.58);
  float spread = length((p - sun) / vec2(0.95 * span, 0.75));
  float sky = mix(0.55, 1.0, smoothstep(0.2, 0.95, spread));
  float order = clamp(edge * 1.3, 0.0, 1.0);
  reveal = smoothstep(0.0, 1.0, (uIntro * 1.45 - order) / 0.45);
  vec4 light = mix(tone(rim * mix(0.7, 1.0, reveal)), tone(sky * mix(0.7, 1.0, reveal)),
    smoothstep(0.18, 0.62, edge));
  float alpha = light.a * reveal;
  return vec4(labToRgb(light.rgb) * alpha, alpha);
}

float scrambleAt(vec2 uv) {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = uv * vec2(aspect, 1.0);
  float scramble = 0.0;
  for (int i = 0; i < ${trailSize}; i++) {
    vec4 point = uTrail[i];
    if (point.z <= 0.0) continue;
    vec2 d = p - point.xy;
    scramble = max(scramble, point.z * exp(-dot(d, d) / (0.4 * 0.4)));
  }
  for (int i = 0; i < ${clickSize}; i++) {
    vec4 click = uClicks[i];
    if (click.w <= 0.0) continue;
    float d = length(p - click.xy);
    float ring = (d - click.z * 0.75) / 0.06;
    scramble = max(scramble, exp(-ring * ring) * click.w);
  }
  return scramble;
}

void main() {
  float reveal;
  vec4 base = field(vUv, reveal) * 0.96;
  vec2 coord = gl_FragCoord.xy / uCell;
  vec2 cell = floor(coord);
  vec2 local = fract(coord);
  vec2 uv = clamp((cell + 0.5) * uCell / uResolution, 0.0, 1.0);
  float cellReveal;
  vec4 cellLight = field(uv, cellReveal);
  float value = dot(cellLight.rgb, vec3(0.2126, 0.7152, 0.0722));
  float pick = hash12(cell + ${variation}.0 * 7.31);
  float level = hash12(cell * 1.73 + 4.1 + ${variation}.0);
  float tick = floor(uTick * 9.0 + level * 9.0);
  float wobble = (hash12(cell * 2.31 + tick * 17.7) - 0.5) * uFlicker * 0.4 + (level - 0.5) * 0.1;
  float tone = clamp(pow(value, 0.75) + wobble, 0.0, 1.0);
  float index = floor(tone * (uCount - 1.0) + 0.5);
  float decode = max(scrambleAt(uv), 1.0 - cellReveal);
  if (decode > 0.02) {
    float frame = floor(uTick * 20.0);
    if (hash12(cell * 3.7 + frame * 5.3) < decode * 1.25) {
      index = 1.0 + floor(hash12(cell + frame * 1.37) * (uCount - 1.0));
    }
  }
  vec2 atlasUv = vec2((index + local.x) / uCount, 1.0 - local.y);
  vec2 atlasScale = vec2(uCount, 1.0);
  vec2 dx = dFdx(coord) / atlasScale;
  vec2 dy = dFdy(coord) / atlasScale;
  float glyph = textureGrad(uAtlas, atlasUv, dx, dy).a;
  float halo = textureGrad(uAtlas, atlasUv, dx * 1.9, dy * 1.9).a;
  float present = step(pick, 0.61 * mix(1.0, 0.3 + tone * 1.1, 0.55));
  float coverage = (glyph + halo * 0.12) * 0.68 * present * smoothstep(0.03, 0.1, value)
    * mix(1.0, 0.35 + 0.65 * level, 0.55);
  vec4 light = base + vec4(cellLight.rgb * 0.55 + vec3(0.03) * cellLight.a, 0.6 * cellLight.a) * coverage;
  float alpha = clamp(light.a, 0.0, 1.0);
  vec2 grainPoint = gl_FragCoord.xy + uFrame * vec2(17.0, 59.0);
  float grain = (hash12(grainPoint) + hash12(grainPoint * 1.31) - 1.0) * 0.08 * (0.25 + alpha) * 0.5;
  outColor = vec4(clamp(light.rgb + grain, 0.0, alpha) + uNight * (1.0 - alpha), 1.0);
}`;

function buildProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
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
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

function buildAtlas(gl) {
  const bitmap = document.createElement('canvas');
  const [width, height] = atlasCell;
  bitmap.width = width * characters.length;
  bitmap.height = height;
  const context = bitmap.getContext('2d');
  if (!context) return null;
  context.font = '300 78px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  context.fillStyle = '#fff';
  Array.from(characters).forEach((character, index) => {
    context.fillText(character, (index + 0.5) * width, height / 2 + 3);
  });

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function hexToRgb(hex) {
  return hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255);
}

function toLab(hex) {
  const channels = hexToRgb(hex);
  const [r, g, b] = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}

function mountGradientASCII(hero, canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const trail = [];
  const clicks = [];
  const trailData = new Float32Array(trailSize * 4);
  const clickData = new Float32Array(clickSize * 4);
  let uniforms;
  let frame = 0;
  let visible = false;
  let last = 0;
  let elapsed = 0;

  function initialize() {
    const program = buildProgram(gl);
    if (!program) return;
    if (!buildAtlas(gl)) {
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    uniforms = Object.fromEntries(
      ['uAtlas', 'uResolution', 'uCell', 'uTime', 'uTick', 'uIntro', 'uCount', 'uFlicker', 'uFrame', 'uRamp', 'uNight', 'uSeed', 'uTrail', 'uClicks']
        .map(name => [name, gl.getUniformLocation(program, name)])
    );
    gl.uniform1i(uniforms.uAtlas, 0);
    gl.uniform1f(uniforms.uCount, characters.length);
    gl.uniform3fv(uniforms.uRamp, colors.flatMap(toLab));
    const ink = getComputedStyle(hero).getPropertyValue('--ink').trim();
    gl.uniform3fv(uniforms.uNight, hexToRgb(ink));
    gl.uniform2f(uniforms.uSeed, variation * 3.17, variation * 1.91);
  }

  function fillEvents(events, data, life, isClick) {
    while (events.length && elapsed - events[events.length - 1].time > life) events.pop();
    data.fill(0);
    events.forEach(({ x, y, time }, index) => {
      const age = elapsed - time;
      const fade = (1 - age / life) ** 2;
      data.set(isClick ? [x, y, age, fade] : [x, y, fade, 0], index * 4);
    });
  }

  function draw(now) {
    frame = 0;
    if (!uniforms || !visible || document.hidden) return;
    const reduced = motion.matches;
    const delta = last ? now - last : 34;
    if (!reduced && delta < 30) {
      wake();
      return;
    }
    last = now;
    if (!reduced) elapsed += Math.min(delta, 60) / 1000;
    fillEvents(trail, trailData, trailLife, false);
    fillEvents(clicks, clickData, clickLife, true);
    const intro = reduced ? 1 : Math.min(1, elapsed / 2.4);
    gl.uniform1f(uniforms.uTime, elapsed * speed * 0.5);
    gl.uniform1f(uniforms.uTick, reduced ? 0 : elapsed * speed);
    gl.uniform1f(uniforms.uIntro, intro);
    gl.uniform1f(uniforms.uFlicker, reduced ? 0 : 0.25);
    gl.uniform1f(uniforms.uFrame, reduced ? 0 : Math.floor(elapsed * 24) % 97);
    gl.uniform4fv(uniforms.uTrail, trailData);
    gl.uniform4fv(uniforms.uClicks, clickData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.dataset.rendering = 'true';
    if (!reduced) wake();
  }

  function wake() {
    if (uniforms && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }

  function resize() {
    if (!uniforms) return;
    const width = hero.clientWidth;
    const height = hero.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.25);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
    gl.uniform2f(uniforms.uCell, cellHeight * ratio * atlasCell[0] / atlasCell[1], cellHeight * ratio);
    wake();
  }

  function locate(event) {
    const bounds = hero.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) / bounds.height,
      y: 1 - (event.clientY - bounds.top) / bounds.height,
      time: elapsed
    };
  }

  function addEvent(event, points, limit) {
    if (!uniforms || !visible || motion.matches || event.target.closest('a')) return;
    const point = locate(event);
    if (points === trail && points.length) {
      const head = points[0];
      const gap = Math.hypot(point.x - head.x, point.y - head.y);
      if (gap < 0.018) return;
      const steps = Math.min(5, Math.floor(gap / 0.044));
      for (let i = 1; i <= steps; i++) {
        const t = i / (steps + 1);
        points.unshift({ x: head.x + (point.x - head.x) * t, y: head.y + (point.y - head.y) * t, time: elapsed });
      }
    }
    points.unshift(point);
    points.length = Math.min(points.length, limit);
    wake();
  }

  initialize();
  if (!uniforms) return;
  resize();
  hero.addEventListener('pointermove', event => addEvent(event, trail, trailSize), { passive: true });
  hero.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) addEvent(event, clicks, clickSize);
  }, { passive: true });
  motion.addEventListener('change', () => {
    trail.length = clicks.length = 0;
    last = 0;
    wake();
  });
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    uniforms = undefined;
    delete canvas.dataset.rendering;
  });
  canvas.addEventListener('webglcontextrestored', () => { initialize(); resize(); });
  new ResizeObserver(resize).observe(hero);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    wake();
  }).observe(hero);
}

const canvas = document.querySelector('.gradient-ascii-canvas');
if (canvas) mountGradientASCII(canvas.parentElement, canvas);

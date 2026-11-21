export const imageDitherShader = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform float u_pixelRatio;
uniform float u_time;
uniform sampler2D u_image;
uniform float u_imageAspectRatio;
uniform float u_pxSize;
uniform float u_steps;

out vec4 fragColor;

float bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x / 2. + a.y * a.y * .75);
}

float bayer4(vec2 a) {
  return bayer2(.5 * a) * .25 + bayer2(a);
}

float bayer8(vec2 a) {
  return bayer4(.5 * a) * .25 + bayer2(a);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3. - 2. * f);
  return mix(
    mix(hash(i), hash(i + vec2(1., 0.)), u.x),
    mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x),
    u.y
  );
}

vec2 cover(vec2 uv) {
  float canvas = u_resolution.x / u_resolution.y;
  vec2 scale = canvas > u_imageAspectRatio
    ? vec2(1., u_imageAspectRatio / canvas)
    : vec2(canvas / u_imageAspectRatio, 1.);
  return (uv - .5) * scale + .5;
}

void main() {
  float px = u_pxSize * u_pixelRatio;
  vec2 cell = floor(gl_FragCoord.xy / px);
  vec2 uv = (cell + .5) * px / u_resolution;
  uv.y = 1. - uv.y;
  float t = u_time;

  vec2 drift = vec2(sin(t * .07), cos(t * .05)) * .01;
  vec4 image = texture(u_image, cover((uv - .5) / 1.04 + .5 + drift));
  float lum = dot(vec3(.2126, .7152, .0722), image.rgb);

  float flow = noise(uv * vec2(4., 2.5) + vec2(t * .08, -t * .05));
  float grain = noise(uv * vec2(14., 9.) - vec2(t * .15, t * .1));
  float sweep = smoothstep(.22, 0., abs(fract(uv.x * .7 - uv.y * .3 - t * .025) - .5));
  float brightness = lum * (.72 + .45 * flow + .12 * grain) + sweep * lum * .35;

  float steps = max(u_steps, 1.);
  float threshold = bayer8(cell) - .5;
  float level = floor(clamp(brightness + threshold / steps, 0., 1.) * steps + .5) / steps;
  vec3 color = image.rgb / max(lum, .001) * level;

  fragColor = vec4(color, 1.);
}
`;

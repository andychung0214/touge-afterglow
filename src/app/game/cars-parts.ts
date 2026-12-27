import * as T from 'three';

export type Point = [number, number, number];

const unit = (point: Point) => new T.Vector3(...point);
export const tau = 2 * Math.PI;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const blend = (a: Point, b: Point, t: number): Point => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

/** 車身面板與細節依材質合併，輪圈使用獨立的旋轉軸。 */
export class Surface {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly color = new T.Color();

  grid(
    cols: number,
    rows: number,
    color: number,
    face: Point,
    point: (u: number, v: number) => Point,
  ): void {
    const start = this.positions.length / 3;
    this.color.setHex(color);
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        this.positions.push(...point(i / cols, j / rows));
        this.colors.push(this.color.r, this.color.g, this.color.b);
      }
    }
    const p = unit(point(0, 0));
    const right = unit(point(1 / cols, 0)).sub(p);
    const up = unit(point(0, 1 / rows)).sub(p);
    const reversed = right.cross(up).dot(unit(face)) < 0;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = start + j * (cols + 1) + i;
        const b = a + cols + 1;
        if (reversed) this.indices.push(a, b, a + 1, b, b + 1, a + 1);
        else this.indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }

  quad(a: Point, b: Point, c: Point, d: Point, color: number, face: Point): void {
    this.grid(1, 1, color, face, (u, v) => (v ? (u ? c : d) : u ? b : a));
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number): void {
    const a = w / 2,
      b = h / 2,
      c = d / 2;
    for (const s of [-1, 1]) {
      this.grid(1, 1, color, [s, 0, 0], (u, v) => [x + a * s, y - b + h * v, z - c + d * u]);
      this.grid(1, 1, color, [0, s, 0], (u, v) => [x - a + w * u, y + b * s, z - c + d * v]);
      this.grid(1, 1, color, [0, 0, s], (u, v) => [x - a + w * u, y - b + h * v, z + c * s]);
    }
  }

  tube(a: Point, b: Point, r: number, color: number, n = 8, cap = true, r2 = r): void {
    const axis = unit(b).sub(unit(a)).normalize();
    const normal = new T.Vector3(0, 1, 0);
    if (Math.abs(axis.y) > 0.95) normal.set(1, 0, 0);
    normal.cross(axis).normalize();
    const ortho = new T.Vector3().crossVectors(axis, normal);
    const circle = (u: number, v: number, radius: number): Point => {
      const ca = Math.cos(u * tau) * radius,
        sa = Math.sin(u * tau) * radius;
      return [
        mix(a[0], b[0], v) + ca * normal.x + sa * ortho.x,
        mix(a[1], b[1], v) + ca * normal.y + sa * ortho.y,
        mix(a[2], b[2], v) + ca * normal.z + sa * ortho.z,
      ];
    };
    this.grid(n, 1, color, [normal.x, normal.y, normal.z], (u, v) => circle(u, v, mix(r, r2, v)));
    if (cap) {
      for (const v of [0, 1]) {
        const s = v * 2 - 1;
        this.grid(n, 1, color, [s * axis.x, s * axis.y, s * axis.z], (u, t) =>
          circle(u, v, (1 - t) * (v ? r2 : r)),
        );
      }
    }
  }

  transform(map: (x: number, y: number, z: number) => Point) {
    const p = this.positions;
    for (let i = 0; i < p.length; i += 3) {
      [p[i], p[i + 1], p[i + 2]] = map(p[i], p[i + 1], p[i + 2]);
    }
  }

  mesh(material: T.Material): T.Mesh {
    const geometry = new T.BufferGeometry();
    geometry.setIndex(this.indices);
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    return new T.Mesh(geometry, material);
  }
}

/** 車漆與玻璃共用遠方天際線反射，不必為每台車重繪六面環境貼圖。 */
export function lacquer(glass = false): T.MeshPhongMaterial {
  const material = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: glass ? 0x7790a4 : 0x393a41,
    shininess: glass ? 110 : 56,
    side: T.DoubleSide,
  });
  material.customProgramCacheKey = () => (glass ? 'tinted-glass' : 'clear-coat');
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 sight = normalize(vViewPosition);
      vec3 ray = inverseTransformDirection(reflect(-sight,normal), viewMatrix);
      float horizon = ray.y + .045*sin(7.*ray.x + ray.z) + .032*sin(13.*ray.z);
      float litSky = smoothstep(-.02,.018,horizon);
      float edge = pow(1. - clamp(dot(normal,sight),0.,1.), 3.);
      vec3 skyline = mix(vec3(.46,.46,.55),vec3(.047,.105,.22),smoothstep(.0,.87,ray.y));
      vec3 env = mix(vec3(.008,.013,.023), skyline, litSky);
      float strip = abs(ray.y - .24*ray.z - .31 + .039*ray.x);
      env += vec3(.14,.21,.26)*(1.-smoothstep(.012,.034,strip));
      env += vec3(.22,.19,.15) * smoothstep(.962,.999,dot(ray,normalize(vec3(-1.,.18,-.4))));
      outgoingLight += env * (${glass ? '.64' : '.14'} + edge*.86);
      #include <opaque_fragment>
    `,
    );
  };
  return material;
}

export function lightPools(halfLength: number, halfWidth: number, lampOffset: number) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    uniforms: {
      halfSize: { value: new T.Vector2(halfWidth, halfLength) },
      separation: { value: lampOffset },
      brake: { value: 0 },
    },
    vertexShader: `
      varying vec2 local;
      void main(){
        local = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 local;
      uniform vec2 halfSize;
      uniform float separation, brake;
      void main(){
        vec2 edge = abs(local)-halfSize;
        float occlusion = 1.-smoothstep(-.24,.37,length(max(edge,0.))+min(0.,max(edge.x,edge.y)));
        float tail = local.y-halfSize.y;
        float d = abs(local.x)-separation;
        float red = exp(-7.*d*d - .85*tail*tail) * smoothstep(-.18,.56,tail);
        float head = max(0.,-local.y-halfSize.y);
        float spread = .46+.22*head;
        float front = exp(-d*d/(spread*spread))*smoothstep(0.,.5,head)*(1.-smoothstep(.7,7.5,head));
        float headlight = .33*front, taillight = red*(.16+.32*brake), shadow = .85*occlusion;
        float opacity = max(shadow + (headlight + taillight)*(1.-shadow),.00001);
        vec3 hue = (vec3(.002,.003,.007)*shadow + vec3(1.,.014,.002)*taillight +
                    vec3(.98,.91,.72)*headlight) / opacity;
        gl_FragColor = vec4(hue,opacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const geometry = new T.PlaneGeometry(9, halfLength * 2 + 11);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0.023, -2);
  const mesh = new T.Mesh(geometry, material);
  mesh.renderOrder = 1;
  return mesh;
}

/** 紅色尾燈與頭燈的光暈合併在同一次繪製。 */
export function lensGlow(head: Point, rear: Point, braking: T.IUniform<number>) {
  const positions: number[] = [],
    lamps: number[] = [],
    indices: number[] = [];
  for (const [x, y, z] of [head, rear]) {
    const s = Math.sign(z);
    for (const side of [-1, 1]) {
      const index = lamps.length / 3;
      for (const u of [-1, 1]) {
        for (const v of [-1, 1]) {
          positions.push(side * x + s * u * 0.63, y + v * 0.36, z);
          lamps.push(u, v, s);
        }
      }
      indices.push(index, index + 2, index + 1, index + 2, index + 3, index + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('lamp', new T.Float32BufferAttribute(lamps, 3));
  geometry.setIndex(indices);
  return new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { brake: braking },
      vertexShader: `
      attribute vec3 lamp;
      varying vec4 point;
      void main(){
        vec4 eye = modelViewMatrix*vec4(position,1.);
        float facing=dot(normalize(-eye.xyz),normalMatrix*vec3(0.,0.,lamp.z));
        point = vec4(lamp,smoothstep(.23,.75,facing));
        gl_Position = projectionMatrix*eye;
      }
    `,
      fragmentShader: `
      varying vec4 point;
      uniform float brake;
      void main(){
        vec2 uv=point.xy;
        float bloom = exp(-5.*dot(uv,uv));
        float flare = exp(-1.*uv.x*uv.x-247.*uv.y*uv.y)*(1.-abs(uv.x));
        float alpha = point.w*(.51*bloom+.30*flare);
        if(point.z>0.) gl_FragColor=vec4(1.,.043,.01,alpha*(.65+.72*brake));
        else gl_FragColor=vec4(1.,.953,.81,alpha*.7);
      }
    `,
    }),
  );
}

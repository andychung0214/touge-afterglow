import * as T from 'three';
import { randomStream, seasons } from './scenery-art';

type Pen = CanvasRenderingContext2D;

/** 車庫頂燈、柔光箱及牆腳燈帶。 */
function studio(c: Pen) {
  const gradient = c.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#7283a5');
  gradient.addColorStop(0.32, '#354059');
  gradient.addColorStop(0.56, '#97aac9');
  gradient.addColorStop(0.61, '#222d46');
  gradient.addColorStop(0.76, '#494f60');
  gradient.addColorStop(1, '#121622');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 4; i++) {
    const x = i * 256;
    c.fillStyle = '#1e283a';
    c.fillRect(x + 22, 12, 103, 152);
    c.fillStyle = '#8a97ae';
    c.fillRect(x + 27, 13, 2, 148);
    c.fillStyle = '#cad6eb';
    c.fillRect(x + 104, 44, 16, 94);
    c.fillStyle = '#a64b34';
    c.fillRect(x + 4, 157, 249, 3);
    c.save();
    c.translate(x + 172, 46);
    c.rotate(i % 2 ? 0.095 : -0.135);
    c.shadowColor = '#b0dfff';
    c.shadowBlur = 18;
    c.fillStyle = i % 2 ? '#fff8e3' : '#d3e7ff';
    c.fillRect(-67, -9, 154, 16);
    c.fillRect(-67, 12, 154, 3);
    c.restore();
  }
}

/** 下半部繪製可平移的近景。反射用小圖只在車輛加入場景時產生。 */
function roadside(c: Pen, trackId: number) {
  const style = seasons[trackId];
  const rng = randomStream(981 + trackId);
  c.save();
  c.translate(0, 256);
  c.beginPath();
  c.rect(0, 0, 1024, 256);
  c.clip();
  c.fillStyle = style.land;
  c.fillRect(0, 165, 1024, 91);
  for (let i = 0; i < 76; i++) {
    const x = rng() * 1024;
    const h = 42 + Math.sin(x * (Math.PI / 128)) * 19 + rng() * 70;
    const w = 9 + rng() * 19;
    const shade = new T.Color(style.leaf[i % 4])
      .lerp(new T.Color(style.land), 0.59)
      .multiplyScalar(style.night ? 0.78 : 0.57)
      .getStyle();
    for (const px of [x, x < 512 ? x + 1024 : x - 1024]) {
      if (px < -w || px > 1024 + w) continue;
      c.fillStyle = '#131928';
      c.fillRect(px - 1.7, h + 10, 3.4, 186 - h);
      c.fillStyle = shade;
      c.beginPath();
      c.moveTo(px, h);
      for (let k = 0; k < 80; k++) {
        const a = k * 0.07854;
        const r = 0.79 + rng() * 0.34;
        c.lineTo(px + Math.sin(a) * r * w, h + w * 1.6 * (1 - Math.cos(a) * r));
      }
      c.fill();
    }
  }
  c.fillStyle = style.night ? '#56637e' : '#c0c7d0';
  c.fillRect(0, 185, 1024, 5);
  c.fillStyle = '#232939';
  c.fillRect(0, 191, 1024, 65);
  for (let x = 32; x < 1024; x += 64) {
    c.fillStyle = '#a5a9b0';
    c.fillRect(x, 177, 3, 20);
    c.fillStyle = style.night ? '#ffbf80' : '#eff0ef';
    c.fillRect(x - 1, 176, 5, 5);
  }
  for (const x of [175, 687]) {
    c.fillStyle = '#1f2835';
    c.fillRect(x + 17, 20, 3, 166);
    c.fillRect(x - 5, 18, 24, 3);
    c.shadowColor = '#ffe3b3';
    c.shadowBlur = style.night ? 13 : 0;
    c.fillStyle = style.night ? '#fff1cd' : '#68809d';
    c.fillRect(x - 5, 20, 11, 5);
    c.shadowBlur = 0;
  }
  c.restore();
}

function reflectionMap(scene: T.Scene, trackId?: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = trackId === undefined ? 256 : 512;
  const c = canvas.getContext('2d');
  if (!c) return null;
  if (trackId === undefined) {
    studio(c);
  } else {
    // 重用賽道全景的縮圖，避免即時建立六張反射貼圖。
    const sky = scene.children.find(
      (child) =>
        child instanceof T.Mesh &&
        child.material instanceof T.ShaderMaterial &&
        child.material.uniforms['panorama'],
    ) as T.Mesh<T.BufferGeometry, T.ShaderMaterial> | undefined;
    const panorama = sky?.material.uniforms['panorama'].value?.image;
    if (panorama) c.drawImage(panorama, 0, 0, 1024, 256);
    else {
      const style = seasons[trackId];
      const skyTint = c.createLinearGradient(0, 0, 0, 256);
      skyTint.addColorStop(0, style.top);
      skyTint.addColorStop(0.35, style.sky);
      skyTint.addColorStop(0.48, style.horizon);
      skyTint.addColorStop(0.65, style.land);
      c.fillStyle = skyTint;
      c.fillRect(0, 0, 1024, 256);
    }
    roadside(c, trackId);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = T.RepeatWrapping;
  texture.minFilter = T.LinearMipmapNearestFilter;
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

const roadLight = `
  float h = .47 + ray.y * .303;
  vec3 sky = textureLod(uReflection, vec2(u,.5+.5*h), softness).rgb;
  float forward = dot(ray,vAxis);
  float side = sqrt(max(.001,1.-ray.y*ray.y-forward*forward));
  float treeHeight = .244 + .69*ray.y + .17*abs(forward) - .11*side;
  vec4 tree = textureLod(uReflection,vec2(uTravel+.18*forward+.07*ray.x,.5*clamp(treeHeight,.04,.973)),softness);
  vec3 env = mix(sky,tree.rgb,tree.a*.69) * uExposure + vec3(.013,.02,.029);
`;

const studioLight = `
  vec3 env = textureLod(uReflection,vec2(u,.45+.47*ray.y),softness).rgb * 1.54;
`;

/** 低負載模式沿用原先的天空漸層，不建立環境貼圖。 */
function gradientFinish(glass: boolean) {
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

// 同一場比賽的車輛共用天空與路旁反射，車速和觀察角度各自計算。
const maps = new WeakMap<T.Scene, { texture: T.Texture | null; users: number }>();

export function finishes(root: T.Group, trackId?: number, reflections = true) {
  const travel = { value: 0 };
  if (!reflections) return { paint: gradientFinish(false), glass: gradientFinish(true), travel };
  const atlas = { value: null as T.Texture | null };
  const showroom = trackId === undefined;
  const exposure = showroom ? 1 : [1.22, 0.91, 1.68, 1.04, 1.48, 0.93][trackId];
  const attach = () => {
    if (root.parent instanceof T.Scene && typeof document !== 'undefined') {
      const scene = root.parent;
      const shared = maps.get(scene) ?? { texture: reflectionMap(scene, trackId), users: 0 };
      maps.set(scene, shared);
      shared.users++;
      atlas.value = shared.texture;
      root.removeEventListener('added', attach);
      const release = () => {
        paint.removeEventListener('dispose', release);
        if (--shared.users === 0) {
          shared.texture?.dispose();
          maps.delete(scene);
        }
      };
      paint.addEventListener('dispose', release);
    }
  };
  root.addEventListener('added', attach);

  function lacquer(glass: boolean) {
    const material = new T.MeshPhongMaterial({
      vertexColors: true,
      specular: glass ? 0x344454 : 0x303742,
      shininess: glass ? 104 : 73,
      side: T.DoubleSide,
    });
    material.customProgramCacheKey = () => 'paint-' + glass + '-' + showroom;
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uReflection'] = atlas;
      shader.uniforms['uTravel'] = travel;
      shader.uniforms['uExposure'] = { value: exposure };
      const common = 'varying vec3 vAxis; varying float vHeight;\n';
      shader.vertexShader =
        common +
        shader.vertexShader
          .replace(
            '#include <defaultnormal_vertex>',
            `
        // 鋼板和玻璃的微弧面讓移動中的高光能連續滑過門板。
        objectNormal.y += (1.-abs(objectNormal.y)) * (position.y-${glass ? '1.06' : '.51'}) * .17;
        #include <defaultnormal_vertex>
      `,
          )
          .replace(
            '#include <begin_vertex>',
            `
        #include <begin_vertex>
        vHeight = position.y;
        vAxis = -modelMatrix[2].xyz;
      `,
          );
      shader.fragmentShader =
        common +
        'uniform sampler2D uReflection; uniform float uTravel, uExposure;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 sight = normalize(vViewPosition);
        vec3 ray = inverseTransformDirection(reflect(-sight,normal),viewMatrix);
        float u = .5 + atan(ray.x,-ray.z)*.15915494;
        const float softness = ${glass ? '1.0' : '2.0'};
        ${showroom ? studioLight : roadLight}
        float edge = 1. - clamp(dot(normal,sight),0.,1.);
        float fresnel = edge*edge*edge*edge;
        float occlusion = smoothstep(.12,.93,vHeight);
        ${
          glass
            ? `
          float tint = smoothstep(.77,1.38,vHeight);
          outgoingLight = outgoingLight*.59 + env*(.39+.36*fresnel)*mix(.64,1.03,tint);
        `
            : `
          float coat = .126+.52*fresnel;
          outgoingLight *= mix(.53,1.,occlusion)*(1.-coat*.52);
          outgoingLight += env*coat*mix(.63,1.,occlusion);
        `
        }
        vec3 high = max(outgoingLight-.76,vec3(0.));
        outgoingLight = min(outgoingLight,vec3(.76)) + high/(1.+high*4.1);
        #include <opaque_fragment>
      `,
        );
    };
    return material;
  }
  const paint = lacquer(false);
  return { paint, glass: lacquer(true), travel };
}

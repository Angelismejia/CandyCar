/**
 * Sistema de particulas con reserva fija (object pooling).
 *
 * Creamos de golpe N particulas muertas y las vamos reviviendo. Nunca se
 * asigna ni se libera memoria durante la partida, que es lo que provoca los
 * micro-tirones del recolector de basura justo cuando mas particulas hay
 * (derrapes, turbos, choques).
 *
 * Todo se dibuja con un unico `THREE.Points`: una sola orden de dibujo para
 * miles de chispas.
 */

import * as THREE from 'three';

const MAX_PARTICLES = 1400;

/*
  El tope real sale de multiplicar el de arriba por la fraccion que diga el
  preset de calidad. Se reserva memoria para el tope recortado y no para el
  grande: los buffers se recorren enteros en cada fotograma, asi que un tope
  mas bajo no solo ocupa menos, tambien cuesta menos por fotograma.
*/

interface Particle {
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  drag: number;
  gravity: number;
}

/** Textura redonda y difusa para que las chispas no sean cuadrados. */
function makeSpriteTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export type EffectKind = 'chispa' | 'polvo' | 'turbo' | 'nieve' | 'golpe';

export class ParticleSystem {
  readonly points: THREE.Points;
  private positions: Float32Array;
  private colors: Float32Array;
  private sizes: Float32Array;
  private particles: Particle[] = [];
  private cursor = 0;
  private texture: THREE.Texture;
  private material: THREE.PointsMaterial;
  private geometry: THREE.BufferGeometry;

  private readonly max: number;

  constructor(fraccion = 1) {
    // Nunca por debajo de 200: sin un minimo, un golpe no se ve y el juego
    // parece que no responde, que es peor que ir a menos fotogramas.
    this.max = Math.max(200, Math.round(MAX_PARTICLES * Math.max(0, Math.min(1, fraccion))));
    this.positions = new Float32Array(this.max * 3);
    this.colors = new Float32Array(this.max * 3);
    this.sizes = new Float32Array(this.max);

    for (let i = 0; i < this.max; i++) {
      this.particles.push({
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        drag: 2,
        gravity: 0,
      });
      // Las particulas muertas se esconden lejos y con tamano cero.
      this.positions[i * 3 + 1] = -10000;
      this.sizes[i] = 0;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    this.texture = makeSpriteTexture();
    this.material = new THREE.PointsMaterial({
      map: this.texture,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      size: 1,
      sizeAttenuation: true,
    });
    // PointsMaterial no soporta tamano por particula de serie, asi que
    // inyectamos el atributo `size` en su shader.
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('uniform float size;', 'uniform float size;\nattribute float size_attr;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size_attr;');
    };

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    // El nombre del atributo en el shader es size_attr.
    this.geometry.setAttribute('size_attr', this.geometry.getAttribute('size'));
  }

  /** Revive una particula de la reserva. */
  spawn(
    x: number,
    y: number,
    z: number,
    kind: EffectKind,
    options: { vx?: number; vy?: number; vz?: number; color?: THREE.Color } = {},
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const p = this.particles[i]!;

    const spread = kind === 'golpe' ? 6 : 2.2;
    p.vx = (options.vx ?? 0) + (Math.random() - 0.5) * spread;
    p.vz = (options.vz ?? 0) + (Math.random() - 0.5) * spread;
    p.vy = options.vy ?? Math.random() * 2.4 + 0.6;

    switch (kind) {
      case 'chispa':
        p.maxLife = 0.35 + Math.random() * 0.2;
        p.size = 0.5 + Math.random() * 0.4;
        p.drag = 3;
        p.gravity = -6;
        break;
      case 'turbo':
        p.maxLife = 0.4 + Math.random() * 0.25;
        p.size = 0.8 + Math.random() * 0.6;
        p.drag = 4.5;
        p.gravity = 1.5;
        break;
      case 'polvo':
        p.maxLife = 0.8 + Math.random() * 0.5;
        p.size = 1.2 + Math.random() * 1.1;
        p.drag = 1.6;
        p.gravity = 0.4;
        break;
      case 'golpe':
        p.maxLife = 0.5 + Math.random() * 0.3;
        p.size = 0.9 + Math.random() * 0.8;
        p.drag = 2.4;
        p.gravity = -4;
        break;
      default:
        p.maxLife = 1.4;
        p.size = 0.5;
        p.drag = 0.6;
        p.gravity = -1.2;
    }
    p.life = p.maxLife;

    this.positions[i * 3 + 0] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;

    const color = options.color ?? defaultColor(kind);
    this.colors[i * 3 + 0] = color.r;
    this.colors[i * 3 + 1] = color.g;
    this.colors[i * 3 + 2] = color.b;
    this.sizes[i] = p.size;
  }

  update(dt: number): void {
    for (let i = 0; i < this.max; i++) {
      const p = this.particles[i]!;
      if (p.life <= 0) continue;

      p.life -= dt;
      if (p.life <= 0) {
        this.sizes[i] = 0;
        this.positions[i * 3 + 1] = -10000;
        continue;
      }

      const decay = Math.exp(-p.drag * dt);
      p.vx *= decay;
      p.vz *= decay;
      p.vy = p.vy * decay + p.gravity * dt;

      this.positions[i * 3 + 0] += p.vx * dt;
      this.positions[i * 3 + 1] += p.vy * dt;
      this.positions[i * 3 + 2] += p.vz * dt;

      // Se encogen al morir: mas barato y mas bonito que desvanecer el color.
      this.sizes[i] = p.size * (p.life / p.maxLife);
    }

    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('size') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.points.removeFromParent();
  }
}

function defaultColor(kind: EffectKind): THREE.Color {
  switch (kind) {
    case 'chispa':
      return new THREE.Color('#ffd166');
    case 'turbo':
      return new THREE.Color('#ff8a3d');
    case 'polvo':
      return new THREE.Color('#d8c9b0');
    case 'golpe':
      return new THREE.Color('#ffffff');
    default:
      return new THREE.Color('#ffffff');
  }
}

/**
 * Lineas de velocidad: un tunel de rayas que se estrecha cuando vas muy rapido.
 * Es un efecto de pantalla, no del mundo, asi que vive pegado a la camara.
 */
export class SpeedLines {
  readonly mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private geometry: THREE.PlaneGeometry;

  constructor() {
    this.geometry = new THREE.PlaneGeometry(2, 2);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        intensity: { value: 0 },
        time: { value: 0 },
        tint: { value: new THREE.Color('#ffffff') },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float intensity;
        uniform float time;
        uniform vec3 tint;
        varying vec2 vUv;

        float hash(float n) { return fract(sin(n) * 43758.5453); }

        void main() {
          if (intensity <= 0.001) discard;
          vec2 c = vUv - 0.5;
          float r = length(c);
          float a = atan(c.y, c.x);
          // Rayas radiales que solo aparecen en el borde de la pantalla.
          float lane = floor(a * 14.0 / 3.14159);
          float speedSeed = hash(lane * 3.7);
          float streak = smoothstep(0.26, 0.5, r) *
                         smoothstep(0.9, 0.3, fract(r * 3.0 - time * (2.0 + speedSeed * 3.0)));
          float alpha = streak * intensity * 0.75;
          gl_FragColor = vec4(tint, alpha);
        }
      `,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 999;
  }

  /** `amount` de 0 a 1. */
  update(amount: number, time: number, color?: THREE.Color): void {
    this.material.uniforms.intensity!.value = amount;
    this.material.uniforms.time!.value = time;
    if (color) (this.material.uniforms.tint!.value as THREE.Color).copy(color);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}

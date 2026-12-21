import type * as T from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const ordinary = ["walker", "runner", "brute", "toxic"] as const;
export type Ordinary = (typeof ordinary)[number];
export type Variant = Ordinary | `elite-${Ordinary}`;
export const elites = ordinary.map((type): Variant => `elite-${type}`);
export const actions = ["Idle", "Walk", "Run", "Attack", "Hit", "Stunned", "Death"] as const;
export type Action = (typeof actions)[number];
export type Part = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>;

export function validateClips(clips: T.AnimationClip[]) {
  if (
    clips.length !== actions.length ||
    actions.some((name) => !clips.some((c) => c.name === name && c.duration > 0 && c.tracks.length))
  )
    throw Error("Incomplete enemy animation set");
}

function release(texture: T.Texture) {
  texture.dispose();
  if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap)
    texture.image.close();
}

// Only for the frozen collection. Integrity tests verify identical embedded images
// and samplers by name across variants. Each bank owns its four maps until teardown.
export class EnemyAssets<Model extends { dispose(): void }> {
  private loader = new GLTFLoader();
  private abort = new AbortController();
  private pending = new Map<Variant, Promise<void>>();
  private textures = new Map<string, T.Texture>();
  private models = new Map<Variant, Model>();
  readonly failed = new Set<Variant>();

  textureBytes() {
    let bytes = 0;
    for (const t of this.textures.values()) {
      const image = t.image as { width: number; height: number };
      bytes += image.width * image.height * 4;
    }
    return bytes;
  }
  get(key: Variant) {
    return this.models.get(key);
  }

  load(key: Variant, build: (asset: GLTF, parts: Part[]) => Model) {
    const existing = this.pending.get(key);
    if (existing || this.abort.signal.aborted) return existing ?? Promise.resolve();
    const job = this.prepare(key, build).catch((error) => {
      if (this.abort.signal.aborted) return;
      this.failed.add(key);
      if (import.meta.env.DEV) console.warn("Enemy model unavailable", key, error);
    });
    this.pending.set(key, job);
    return job;
  }

  private async prepare(key: Variant, build: (asset: GLTF, parts: Part[]) => Model) {
    const signal = AbortSignal.any([this.abort.signal, AbortSignal.timeout(10000)]);
    const response = await fetch(`/enemies/${key}.glb`, { signal });
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const asset = await this.loader.parseAsync(await response.arrayBuffer(), "");
    const parts: Part[] = [];
    asset.scene.traverse((node) => {
      if ((node as Part).isSkinnedMesh) parts.push(node as Part);
    });
    const unused = new Set<T.Texture>();
    try {
      for (const { material } of parts) {
        for (const slot of ["map", "normalMap"] as const) {
          const texture = material[slot];
          if (!texture) continue;
          if (signal.aborted) {
            unused.add(texture);
            continue;
          }
          const id = `${slot}:${texture.name}`;
          const shared = this.textures.get(id);
          if (shared && shared !== texture) {
            material[slot] = shared;
            unused.add(texture);
          } else this.textures.set(id, texture);
        }
      }
      signal.throwIfAborted();
      validateClips(asset.animations);
      if (
        !parts.length ||
        parts.some(
          (p) => !p.geometry.hasAttribute("skinWeight") || !p.geometry.hasAttribute("skinIndex"),
        )
      )
        throw Error("Missing skin");
      this.models.set(key, build(asset, parts));
    } catch (error) {
      for (const part of parts) {
        part.geometry.dispose();
        part.material.dispose();
      }
      throw error;
    } finally {
      for (const t of unused) release(t);
      for (const skeleton of new Set(parts.map((p) => p.skeleton))) skeleton.dispose();
    }
  }

  dispose() {
    this.abort.abort();
    for (const model of this.models.values()) model.dispose();
    for (const t of this.textures.values()) release(t);
    this.models.clear();
    this.textures.clear();
    this.pending.clear();
  }
}

import * as T from "three";
import { expect, it } from "vitest";
import { landscape } from "../src/client/rendering/arena.ts";
import { flashlight } from "../src/client/rendering/flashlight.ts";
import { daylight } from "../src/client/rendering/sky.ts";
import { config } from "../src/shared/config.ts";

it("keeps the existing dawn and dusk boundaries and darkens only the night", () => {
  expect(
    [0, 300, 360, 420, 780, 840, 900].map((seconds) => daylight(seconds * config.targetHz).day),
  ).toEqual([1, 1, 0.5, 0, 0, 0.5, 1]);
  const scene = new T.Scene();
  const land = landscape(scene, "low");
  const lights = () => {
    const values: number[] = [];
    scene.traverseVisible((node) => {
      if (node instanceof T.Light) values.push(node.intensity);
    });
    return values;
  };
  const day = lights();
  expect(day[0]).toBeCloseTo(2.43);
  expect(day[1]).toBeCloseTo(1.67);
  const night = 600 * config.targetHz;
  land.update(night);
  const moon = lights(),
    fog = scene.fog?.color.getHex();
  expect(moon.slice(0, 2)).toEqual([0.29, 0.16]);
  expect(moon.slice(2)).toEqual([20, 20, 43]);
  land.update(night, true);
  expect(lights()).toEqual([0, 0]);
  land.update(night);
  expect(lights()).toEqual(moon);
  expect(scene.fog?.color.getHex()).toBe(fog);
  land.update(0);
  expect(lights()).toEqual(day);
  land.dispose();
  expect(scene.children).toHaveLength(0);
});
it("keeps a stable local beam through the doorway and limits range at walls", () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const lamp = flashlight(scene);
  const beam = scene.children.find((n) => n instanceof T.SpotLight);
  if (!(beam instanceof T.SpotLight)) throw Error();
  expect(lamp.enabled()).toBe(false);
  lamp.set(true);
  camera.position.set(0, 1.6, 14);
  lamp.aim(camera, { x: 0, z: 11 }, 0);
  expect(beam.distance).toBeGreaterThan(15);
  camera.position.x = 4;
  lamp.aim(camera, { x: 4, z: 11 }, 0.3);
  expect(beam.position.y).toBeCloseTo(1.2);
  expect(beam.distance).toBeLessThan(7);
  expect(beam.castShadow).toBe(false);
  lamp.set(false);
  expect(beam.intensity).toBe(0);
  lamp.dispose();
  expect(scene.children).toHaveLength(0);
});

// Review-only optical scatter. Extract the saturated red cores before labels
// and vignette. No lights or runtime postprocessing are added to the assets.
export function glow(ctx, radius) {
  const { width, height } = ctx.canvas;
  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const pixels = ctx.getImageData(0, 0, width, height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    const core = Math.max(0, d[i] - Math.max(d[i + 1], d[i + 2]) * 1.65 - 118);
    d[i] = 255;
    d[i + 1] = 3;
    d[i + 2] = 8;
    d[i + 3] = core * 3;
  }
  mask.getContext("2d").putImageData(pixels, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const [scale, strength] of [
    [1, 0.82],
    [2.5, 0.45],
  ]) {
    ctx.globalAlpha = strength;
    ctx.filter = `blur(${radius * scale}px)`;
    ctx.drawImage(mask, 0, 0);
  }
  ctx.restore();
}

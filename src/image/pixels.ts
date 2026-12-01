/** Raw RGBA pixels, the same layout as ImageData but usable outside the browser. */
export interface PixelImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

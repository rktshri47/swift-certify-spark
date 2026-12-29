/** Resizes a picked photo in the browser to a small JPEG (base64, no prefix). */
export async function shrinkPhoto(file: File, longest = 600): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, longest / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85).split(",")[1]!;
}

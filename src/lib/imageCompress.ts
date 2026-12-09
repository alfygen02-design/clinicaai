function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This photo could not be opened. Please try another photo."));
    img.src = src;
  });
}

// Shrinks a phone photo to a small JPEG so it uploads quickly on mobile data.
// Browsers apply the photo's rotation automatically when drawing it.
export async function compressImage(file: File, maxSide = 2000, quality = 0.8): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = Math.min(1, maxSide / longest);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Your browser could not process the photo.");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) {
      throw new Error("The photo could not be prepared. Please try again.");
    }
    return new File([blob], "page.jpg", { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
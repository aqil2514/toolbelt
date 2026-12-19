import { useEffect, useState } from "react";

/** Ukuran asli gambar dalam piksel, atau null selama belum terbaca. */
export function useImageSize(src?: string) {
  const [size, setSize] = useState<{
    src: string;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (!src) return;
    const image = new Image();
    image.onload = () =>
      setSize({
        src,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [src]);

  return size && size.src === src ? size : null;
}

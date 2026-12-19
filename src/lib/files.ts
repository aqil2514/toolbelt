export const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

export const AUDIO_EXTENSIONS = [
  "mp3",
  "wav",
  "m4a",
  "mp4",
  "ogg",
  "opus",
  "flac",
  "aac",
  "webm",
];

export const extensionOf = (path: string) =>
  path.slice(path.lastIndexOf(".") + 1).toLowerCase();

export const nameOf = (path: string) => path.split(/[\\/]/).pop()!;

export const megabytes = (bytes: number) =>
  `${Math.round(bytes / 1_000_000)} MB`;

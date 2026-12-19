import { convertFileSrc } from "@tauri-apps/api/core";

/** Format yang diminta whisper.cpp. */
const SAMPLE_RATE = 16000;

/**
 * Membaca rekaman (audio atau video) memakai decoder bawaan WebView, lalu
 * mengubahnya menjadi WAV mono 16 kHz. Tidak perlu ffmpeg.
 */
export async function toWav(path: string) {
  const response = await fetch(convertFileSrc(path));
  if (!response.ok) throw new Error("File tidak bisa dibaca.");
  const data = await response.arrayBuffer();

  // decodeAudioData sekaligus menyamakan sample rate dengan milik context.
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const audio = await context.decodeAudioData(data).catch(() => {
    throw new Error("Audio di file ini tidak bisa dibaca. Coba format lain.");
  });

  return encodeWav(audio);
}

/** WAV PCM 16-bit, semua channel dirata-rata menjadi satu. */
function encodeWav(audio: AudioBuffer) {
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
    audio.getChannelData(i),
  );
  const dataSize = audio.length * 2;
  const bytes = new Uint8Array(44 + dataSize);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) =>
    bytes.set(new TextEncoder().encode(value), offset);

  text(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true); // panjang bagian fmt
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // byte per detik
  view.setUint16(32, 2, true); // byte per sample
  view.setUint16(34, 16, true); // bit per sample
  text(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < audio.length; i++) {
    let sum = 0;
    for (const channel of channels) sum += channel[i];
    const sample = Math.max(-1, Math.min(1, sum / channels.length));
    view.setInt16(44 + i * 2, sample * 0x7fff, true);
  }

  return bytes;
}

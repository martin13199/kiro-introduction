import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = join(root, 'assets');
mkdirSync(assetsDir, { recursive: true });
writeFileSync(join(assetsDir, '.gitkeep'), '');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

function writePng(path, width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4);
    rgba.copy(row, 1, y * width * 4, (y + 1) * width * 4);
    rows.push(row);
  }
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
}

function setPixel(rgba, width, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width || y >= 32) {
    return;
  }
  const i = (y * width + x) * 4;
  rgba[i] = r;
  rgba[i + 1] = g;
  rgba[i + 2] = b;
  rgba[i + 3] = a;
}

function fillCircle(rgba, width, cx, cy, radius, r, g, b, a) {
  const rr = radius * radius;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= rr) {
        setPixel(rgba, width, x, y, r, g, b, a);
      }
    }
  }
}

const width = 192;
const height = 32;
const rgba = Buffer.alloc(width * height * 4);

for (let frame = 0; frame < 6; frame++) {
  const ox = frame * 32;
  const squish = frame === 1 ? 2 : frame === 5 ? 4 : 0;
  const stretch = frame === 2 ? 2 : 0;
  const rx = 10 - squish + (frame === 2 ? -1 : 0);
  const ry = 11 + stretch - (frame === 5 ? 2 : 0);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dx = x - 16;
      const dy = y - 16;
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) {
        const edge = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 0.72;
        setPixel(rgba, width, ox + x, y, edge ? 204 : 255, edge ? 204 : 255, edge ? 204 : 255, 255);
      }
    }
  }
  if (frame >= 4) {
    setPixel(rgba, width, ox + 11, 12, 170, 34, 34, 255);
    setPixel(rgba, width, ox + 12, 13, 170, 34, 34, 255);
    setPixel(rgba, width, ox + 13, 14, 170, 34, 34, 255);
    setPixel(rgba, width, ox + 19, 12, 170, 34, 34, 255);
    setPixel(rgba, width, ox + 18, 13, 170, 34, 34, 255);
    setPixel(rgba, width, ox + 17, 14, 170, 34, 34, 255);
  } else {
    fillCircle(rgba, width, ox + 12, 13, frame === 2 ? 2 : 1, 26, 26, 26, 255);
    fillCircle(rgba, width, ox + 20, 13, frame === 2 ? 2 : 1, 26, 26, 26, 255);
  }
}

writePng(join(assetsDir, 'ghosty.png'), width, height, rgba);

function writeWav(path, duration, sampleFn) {
  const sampleRate = 44100;
  const count = Math.floor(sampleRate * duration);
  const dataSize = count * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < count; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.002);
    const fadeOut = Math.min(1, (duration - t) / 0.005);
    const sample = Math.max(-1, Math.min(1, sampleFn(t) * fadeIn * fadeOut));
    buffer.writeInt16LE(sample * 32767, 44 + i * 2);
  }
  writeFileSync(path, buffer);
}

writeWav(join(assetsDir, 'jump.wav'), 0.1, (t) => {
  const freq = 440 + (660 - 440) * (t / 0.1);
  const phase = t * freq;
  return (2 * Math.abs(2 * (phase - Math.floor(phase + 0.5))) - 1) * 0.35;
});

writeWav(join(assetsDir, 'game_over.wav'), 0.3, (t) => {
  const freq = 220 - 80 * (t / 0.3);
  return Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 6) * 0.45;
});

console.log('Wrote assets/ghosty.png, jump.wav, game_over.wav');

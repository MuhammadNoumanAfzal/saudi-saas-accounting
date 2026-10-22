import { createRequire } from 'node:module';
const { PNG } = createRequire(import.meta.url)('pngjs');

export function validateOrganizationLogo(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > 280_000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return 'Choose a PNG logo up to 200 KB.';
  try {
    const data = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64');
    if (data.length > 200 * 1024 || data.length < 33 || data.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw Error();
    const width = data.readUInt32BE(16), height = data.readUInt32BE(20);
    if (!width || !height || width > 512 || height > 512) return 'Logo dimensions must be at most 512 by 512 pixels.';
    PNG.sync.read(data, { checkCRC: true });
    return null;
  } catch { return 'Logo file is not a valid PNG image.'; }
}

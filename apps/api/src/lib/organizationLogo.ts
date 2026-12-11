export function validateOrganizationLogo(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (
    typeof value !== 'string' ||
    !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  ) {
    return 'Choose a PNG, JPG, or WebP logo up to 2 MB.';
  }
  try {
    const data = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64');
    if (data.length > 2 * 1024 * 1024 || data.length < 16) {
      return 'Logo image must be 2 MB or smaller.';
    }
    return null;
  } catch {
    return 'Logo file is not a valid image.';
  }
}

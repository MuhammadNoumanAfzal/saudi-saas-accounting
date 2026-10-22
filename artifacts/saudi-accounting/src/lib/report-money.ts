export function exactReportAmount(value: unknown): string {
  const input = String(value ?? '');
  if (!/^-?\d+\.\d{2}$/.test(input)) return input;
  const [whole, fraction] = input.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + fraction;
}

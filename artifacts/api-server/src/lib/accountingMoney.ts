export function accountingError(message: string, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}
export function moneyUnits(value: unknown, scale = 2): bigint {
  const text = String(value ?? '0');
  if (!new RegExp(`^\\d{1,16}(\\.\\d{1,${scale}})?$`).test(text)) {
    throw accountingError(`Amounts must be non-negative exact decimals with at most ${scale} places.`);
  }
  const [whole, fraction = ''] = text.split('.');
  return BigInt(whole) * 10n ** BigInt(scale) + BigInt(fraction.padEnd(scale, '0'));
}
export function moneyText(value: bigint, scale = 2): string {
  const sign = value < 0n ? '-' : '', absolute = value < 0n ? -value : value;
  const divisor = 10n ** BigInt(scale);
  return `${sign}${absolute / divisor}.${String(absolute % divisor).padStart(scale, '0')}`;
}
export function paymentInput(body: any, key: unknown) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(key || ''))) {
    throw accountingError('A UUID Idempotency-Key is required. Reuse it when retrying this payment.');
  }
  const amount = moneyUnits(body?.amount);
  if (amount <= 0n || amount > 999999999999999999n) throw accountingError('Payment must be positive and within supported precision.');
  const date = body?.paymentDate ? new Date(body.paymentDate) : null;
  if (date && !Number.isFinite(date.getTime())) throw accountingError('Payment date is invalid.');
  const code = String(body?.accountCode || '10200');
  if (!/^[0-9A-Za-z_-]{1,50}$/.test(code)) throw accountingError('Select a valid cash or bank account.');
  return { amount: moneyText(amount), key: String(key), accountCode: code,
    paymentDate: date?.toISOString() || null, reference: String(body?.referenceNumber || '').trim().slice(0,100) };
}

/** "CF" + 5 digits */
export function generateOrderId(): string {
  return `CF${Math.floor(10000 + Math.random() * 90000)}`;
}

/** "A" + 3 digits */
export function generateToken(): string {
  return `A${Math.floor(100 + Math.random() * 900)}`;
}

/** Short random id for local entities. */
export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Voucher code like "ALU-7K2Q". */
export function voucherCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `ALU-${code}`;
}

/** The payload encoded in order QRs (same id + token as the order). */
export function orderQrValue(orderId: string, token: string): string {
  return `CINEFLOW|${orderId}|${token}`;
}

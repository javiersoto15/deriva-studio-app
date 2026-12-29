/** WhatsApp opens recipient selection; staff review and send the message themselves. */
export function whatsappUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

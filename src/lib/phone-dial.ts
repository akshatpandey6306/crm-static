export function phoneDialHref(value: string | null | undefined) {
  const phone = value?.trim();
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return undefined;
  return `tel:${phone.startsWith('+') ? '+' : ''}${digits}`;
}

export function whatsappHref(value: string | null | undefined) {
  const digits = value?.replace(/\D/g, '') ?? '';
  return digits ? `https://wa.me/${digits}` : undefined;
}

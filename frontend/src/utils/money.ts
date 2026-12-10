export function totalAmount(price: string, quantity: number): string {
  const [whole = '0', fraction = ''] = price.split('.')
  const cents = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2))
  const total = cents * BigInt(quantity)
  return `${total / 100n}.${String(total % 100n).padStart(2, '0')}`
}

export function displayAmount(price: string): string { return totalAmount(price, 1) }

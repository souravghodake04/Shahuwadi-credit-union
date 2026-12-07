const inrFormatter = new Intl.NumberFormat('en-IN');

export function formatINR(amount: number): string {
  return `₹${inrFormatter.format(Math.round(amount))}`;
}

export function formatNumberIN(amount: number): string {
  return inrFormatter.format(Math.round(amount));
}

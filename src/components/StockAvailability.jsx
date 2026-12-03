export default function StockAvailability({ stock, unit }) {
  const valid = Number.isInteger(stock) && stock >= 0 && stock <= 2147483647;
  const available = valid && stock > 0;
  const text = !valid
    ? 'Информация об остатке недоступна'
    : available
      ? `Остаток: ${stock}${typeof unit === 'string' && unit.trim() ? ` ${unit.trim()}` : ''}`
      : 'Нет в наличии';

  return <p className={`stock-availability ${available ? 'stock-availability--available' : 'stock-availability--unavailable'}`}>{text}</p>;
}

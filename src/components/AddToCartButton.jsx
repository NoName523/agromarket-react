import { useCart } from '../CartContext';

export default function AddToCartButton({ product, onAdd }) {
  const { items, add } = useCart();
  const quantity = items.find((item) => item.id === product.id)?.quantity || 0;
  const available = Number.isInteger(product.stock) && product.stock >= 0 && product.stock <= 2147483647
    ? product.stock : 0;
  return <>
    <button type="button" className="card-button" disabled={available === 0 || quantity >= available}
      onClick={() => { add(product); onAdd?.(product); }}>
      {available === 0 ? 'Нет в наличии' : 'В корзину'}
    </button>
    {quantity > 0 && <span>В корзине: {quantity}</span>}
    {quantity > available && <p className="form-error">Количество в корзине превышает доступный остаток: {available}.</p>}
  </>;
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../CartContext';
import { apiFetch } from '../api';

export default function CartPage({ user, authLoading }) {
  const { items, setQuantity, clear, total } = useCart();
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function checkout(event) {
    event.preventDefault();
    const trimmed = address.trim();
    if (trimmed.length < 5 || trimmed.length > 200) {
      setError('Адрес должен содержать от 5 до 200 символов.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch('/orders', {
        method: 'POST',
        body: { items: items.map(({ id, quantity }) => ({ productId: id, quantity })), address: trimmed },
      });
      clear();
      navigate(`/orders?created=${encodeURIComponent(result.id)}`);
    } catch (err) {
      if (err.status === 409 && err.details?.length) {
        setError(err.details.map((item) => `${item.name || 'Товар'}: доступно ${item.available}`).join('; '));
      } else setError(err.message);
    } finally { setBusy(false); }
  }

  return <main className="page"><section className="panel cart-page">
    <h1>Корзина</h1>
    {items.length === 0 ? <p>Корзина пуста.</p> : <>
      <div className="cart-table-wrap"><table className="cart-table">
        <thead><tr><th>Товар</th><th>Цена</th><th>Количество</th><th>Сумма</th><th></th></tr></thead>
        <tbody>{items.map((item) => <tr key={item.id}>
          <td>{item.name}</td><td>{item.price} тг</td>
          <td><button type="button" aria-label={`Уменьшить количество ${item.name}`}
            disabled={busy} onClick={() => setQuantity(item.id, item.quantity - 1)}>−</button>
          <span> {item.quantity} </span>
          <button type="button" aria-label={`Увеличить количество ${item.name}`}
            disabled={busy || item.quantity >= item.stock} onClick={() => setQuantity(item.id, item.quantity + 1)}>+</button></td>
          <td>{Number(item.price) * item.quantity} тг</td>
          <td><button type="button" disabled={busy} onClick={() => setQuantity(item.id, 0)}>Удалить</button></td>
        </tr>)}</tbody>
      </table></div>
      <p><strong>Итого: {total} тг</strong></p>
      <form className="stack-form" onSubmit={checkout}>
        <label htmlFor="order-address">Адрес доставки</label>
        <input id="order-address" value={address} onChange={(event) => setAddress(event.target.value)} required maxLength={200} />
        {error && <p className="form-error" role="alert">{error}</p>}
        {!authLoading && user?.role !== 'user' && <p>Для оформления войдите как покупатель.</p>}
        <button disabled={busy || authLoading || user?.role !== 'user'}>{busy ? 'Оформление…' : 'Оформить заказ'}</button>
      </form>
    </>}
  </section></main>;
}

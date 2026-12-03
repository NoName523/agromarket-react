import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api';

export default function MyOrdersPage({ user, authLoading }) {
  const [params] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  useEffect(() => {
    if (authLoading || user?.role !== 'user') return;
    let active = true;
    apiFetch('/orders/my').then((data) => { if (active) setOrders(data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authLoading, user]);
  async function cancel(order) {
    setBusyId(order.id);
    setError('');
    try {
      const updated = await apiFetch(`/orders/${order.id}/cancel`, { method: 'POST' });
      setOrders((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
    } catch (err) { setError(err.message); } finally { setBusyId(null); }
  }
  const created = params.get('created');
  return <main className="page"><section className="panel">
    <h1>Мои заказы</h1>
    {created && /^\d+$/.test(created) && <p className="form-success">Заказ №{created} оформлен</p>}
    {authLoading ? <p>Проверка сеанса…</p> : user?.role !== 'user' ? <p>Войдите как покупатель.</p> : <>
      {loading && <p role="status">Загрузка заказов…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!loading && !error && orders.length === 0 && <p>Заказов пока нет.</p>}
      <div className="order-list">{orders.map((order) => <article className="order-row" key={order.id}>
        <strong>Заказ №{order.id}</strong><span>Статус: {order.status}</span>
        <ul>{order.items.map((item) => <li key={item.productId}>{item.name} — {item.quantity} × {item.unit_price} тг</li>)}</ul>
        <span>Итого: {order.total_price} тг</span>
        {order.status === 'new' && <button disabled={busyId === order.id} onClick={() => cancel(order)}>Отменить</button>}
      </article>)}</div>
    </>}
  </section></main>;
}

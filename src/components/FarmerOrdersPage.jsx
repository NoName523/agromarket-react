import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

export default function FarmerOrdersPage({ user, authLoading }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    if (authLoading || user?.role !== 'farmer') return;
    let active = true;
    apiFetch('/orders/incoming').then((data) => { if (active) setOrders(data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authLoading, user]);
  return <main className="page"><section className="panel">
    <h1>Входящие заказы</h1>
    {authLoading ? <p>Проверка сеанса…</p> : user?.role !== 'farmer' ? <p>Страница доступна фермеру.</p> : <>
      {loading && <p role="status">Загрузка заказов…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!loading && !error && orders.length === 0 && <p>Входящих заказов пока нет.</p>}
      <div className="order-list">{orders.map((item) => <article className="order-row" key={`${item.order_id}-${item.product_id}`}>
        <strong>Заказ №{item.order_id}</strong><span>Покупатель: {item.buyer_name}</span>
        <span>Адрес: {item.address}</span><span>Товар: {item.product_name}</span>
        <span>Количество: {item.quantity}</span><span>Цена: {item.unit_price} тг</span>
      </article>)}</div>
    </>}
  </section></main>;
}

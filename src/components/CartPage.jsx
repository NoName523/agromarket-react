import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../CartContext';
import { apiFetch } from '../api';

const IDEMPOTENCY_STORAGE = 'cart-checkout-idempotency';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readAttempt() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(IDEMPOTENCY_STORAGE));
    return UUID.test(saved?.key) && /^[0-9a-f]{64}$/.test(saved?.fingerprint) ? saved : null;
  } catch { return null; }
}

async function fingerprintOf(signature) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(signature));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function checkoutKey(signature, retryOnly) {
  const fingerprint = await fingerprintOf(signature);
  const saved = readAttempt();
  if (saved?.fingerprint === fingerprint) return saved;
  if (retryOnly) throw new Error('Order changed');
  const key = crypto.randomUUID();
  sessionStorage.setItem(IDEMPOTENCY_STORAGE, JSON.stringify({ key, fingerprint }));
  return { key, fingerprint };
}

export default function CartPage({ user, authLoading }) {
  const { items, setQuantity, clear, total, refreshProducts } = useCart();
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [refresh, setRefresh] = useState({ key: null, problems: {}, changes: {} });
  const [savedAttempt, setSavedAttempt] = useState(readAttempt);
  const [matchedAttempt, setMatchedAttempt] = useState(null);
  const latestItems = useRef(items);
  const submitting = useRef(false);
  const navigate = useNavigate();
  const itemIds = items.map((item) => item.id).sort((a, b) => a - b).join(',');
  const refreshKey = `${itemIds}:${refreshVersion}`;
  const refreshing = items.length > 0 && refresh.key !== refreshKey;
  const body = { items: items.map(({ id, quantity }) => ({ productId: id, quantity })), address: address.trim() };
  const signature = JSON.stringify({ ...body, items: [...body.items].sort((a, b) => a.productId - b.productId) });

  useEffect(() => {
    let active = true;
    if (savedAttempt) fingerprintOf(signature).then((fingerprint) => {
      if (active) setMatchedAttempt({ signature, matches: fingerprint === savedAttempt.fingerprint });
    }).catch(() => {});
    return () => { active = false; };
  }, [savedAttempt, signature]);

  useEffect(() => { latestItems.current = items; }, [items]);
  useEffect(() => {
    let active = true;
    const snapshot = latestItems.current;
    if (!snapshot.length) return () => { active = false; };
    Promise.all(snapshot.map(async (item) => {
      try {
        const product = await apiFetch(`/products/${item.id}`, { token: null });
        if (!product || product.id !== item.id || typeof product.name !== 'string' || !product.name.trim() ||
            !((typeof product.price === 'number' || (typeof product.price === 'string' && /^\d+$/.test(product.price))) &&
              Number.isSafeInteger(Number(product.price)) && Number(product.price) >= 0) ||
            !Number.isInteger(product.stock) || product.stock < 0 || typeof product.unit !== 'string') {
          throw new Error('Invalid product');
        }
        return { item, product };
      } catch (err) {
        return { item, problem: err.status === 404 ? 'unavailable' : 'error' };
      }
    })).then((results) => {
      if (!active) return;
      const products = [];
      const problems = {};
      const changes = {};
      for (const { item, product, problem } of results) {
        if (problem) { problems[item.id] = problem; continue; }
        products.push(product);
        changes[item.id] = {
          ...(Number(item.price) !== Number(product.price) ? { price: [item.price, product.price] } : {}),
          ...(item.stock !== product.stock ? { stock: [item.stock, product.stock] } : {}),
        };
      }
      refreshProducts(products);
      setRefresh({ key: refreshKey, problems, changes });
    });
    return () => { active = false; };
  }, [itemIds, refreshKey, refreshProducts]);

  const invalidItems = items.some((item) => refresh.problems[item.id] || item.quantity > item.stock);
  const canCheckout = !busy && !authLoading && user?.role === 'user' && !refreshing && !invalidItems;
  const canRetry = !busy && !authLoading && user?.role === 'user' && !refreshing && invalidItems &&
    !items.some((item) => refresh.problems[item.id] === 'error') &&
    matchedAttempt?.signature === signature && matchedAttempt.matches;

  async function checkout(event, retryOnly = false) {
    event.preventDefault();
    if (submitting.current || !(retryOnly ? canRetry : canCheckout) || !items.length) return;
    const trimmed = address.trim();
    if (trimmed.length < 5 || trimmed.length > 200) {
      setError('Адрес должен содержать от 5 до 200 символов.');
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const attempt = await checkoutKey(signature, retryOnly);
      setSavedAttempt(attempt);
      const result = await apiFetch('/orders', { method: 'POST', headers: { 'Idempotency-Key': attempt.key }, body });
      try { sessionStorage.removeItem(IDEMPOTENCY_STORAGE); } catch { /* The order has already succeeded. */ }
      clear();
      navigate(`/orders?created=${encodeURIComponent(result.id)}`);
    } catch (err) {
      if (err.status === 409 && err.details?.length) {
        setError(err.details.map((item) => `${item.name || 'Товар'}: доступно ${item.available}`).join('; '));
      } else setError(err.status === undefined ? 'Не удалось подготовить безопасное оформление заказа.' : err.message);
    } finally { submitting.current = false; setBusy(false); }
  }

  return <main className="page"><section className="panel cart-page">
    <h1>Корзина</h1>
    {items.length === 0 ? <p>Корзина пуста.</p> : <>
      {refreshing && <p role="status">Обновляем данные товаров…</p>}
      {!refreshing && items.some((item) => refresh.problems[item.id] === 'error') &&
        <p className="form-error">Не удалось обновить данные товаров. <button type="button" onClick={() => setRefreshVersion((v) => v + 1)}>Повторить</button></p>}
      <div className="cart-table-wrap"><table className="cart-table">
        <thead><tr><th>Товар</th><th>Цена</th><th>Количество</th><th>Сумма</th><th></th></tr></thead>
        <tbody>{items.map (item => <tr key={item.id}>
          <td>{item.name}
            {!refreshing && refresh.changes[item.id]?.price && <p className="cart-warning">Цена товара изменилась: {refresh.changes[item.id].price[0]} → {refresh.changes[item.id].price[1]} тг</p>}
            {!refreshing && refresh.changes[item.id]?.stock && <p className="cart-warning">Остаток товара изменился: {refresh.changes[item.id].stock[0]} → {refresh.changes[item.id].stock[1]}</p>}
            {!refreshing && refresh.problems[item.id] === 'unavailable' && <p className="form-error">Товар больше недоступен. Удалите его из корзины.</p>}
            {!refreshing && !refresh.problems[item.id] && item.quantity > item.stock && <p className="form-error">Недостаточно товара: доступно {item.stock}. Уменьшите количество или удалите товар.</p>}
          </td><td>{item.price} тг</td>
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
        <input id="order-address" value={address} disabled={busy} onChange={(event) => setAddress(event.target.value)} required maxLength={200} />
        {error && <p className="form-error" role="alert">{error}</p>}
        {!authLoading && user?.role !== 'user' && <p>Для оформления войдите как покупатель.</p>}
        <button disabled={!canCheckout}>{busy ? 'Оформление…' : 'Оформить заказ'}</button>
        {canRetry && <button type="button" onClick={(event) => checkout(event, true)}>Повторить отправку заказа</button>}
      </form>
    </>}
  </section></main>;
}

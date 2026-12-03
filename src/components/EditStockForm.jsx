import { useState } from 'react';
import { apiFetch } from '../api';
import { productUpdateSchema } from '../generated/schemas.js';

export default function EditStockForm({ product, onUpdated, onAuthError }) {
  const [stock, setStock] = useState(String(product.stock ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    const parsed = productUpdateSchema.safeParse({ stock });
    if (!parsed.success) {
      setError('Укажите целый остаток от 0 до 2147483647.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/products/${product.id}`, { method: 'PATCH', body: parsed.data });
      setMessage('Остаток обновлён.');
      await onUpdated();
    } catch (err) {
      setError(err.message);
      onAuthError(err);
    } finally {
      setBusy(false);
    }
  }

  return <form className="stock-form" onSubmit={submit}>
    <label htmlFor={`stock-${product.id}`}>Остаток товара</label>
    <input id={`stock-${product.id}`} type="number" min="0" max="2147483647" step="1"
      value={stock} onChange={(event) => setStock(event.target.value)} required />
    <button type="submit" disabled={busy}>Сохранить остаток</button>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p className="form-success" role="status">{message}</p>}
  </form>;
}

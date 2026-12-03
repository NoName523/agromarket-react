import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, Link } from 'react-router-dom';
import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { CartProvider } from '../CartContext';
import { API_URL } from '../api';
import { server } from '../test/server';
import CartPage from './CartPage';

const product = { id: 2, name: 'Honey', price: 25, stock: 3, quantity: 2, unit: 'кг' };
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  server.use(http.get(`${API_URL}/products/2`, () => HttpResponse.json(product)));
});
function Destination() {
  const location = useLocation();
  return <p>Заказы {location.search}</p>;
}
function show(user = { role: 'user' }) {
  localStorage.setItem('cart', JSON.stringify([product]));
  return render(<MemoryRouter initialEntries={['/cart']}><CartProvider><Routes>
    <Route path="/cart" element={<CartPage user={user} />} />
    <Route path="/orders" element={<Destination />} />
  </Routes></CartProvider></MemoryRouter>);
}
function enterAddress() { fireEvent.change(screen.getByLabelText('Адрес доставки'), { target: { value: '  Test address  ' } }); }
async function ready() { await waitFor(() => expect(screen.getByRole('button', { name: 'Оформить заказ' })).toBeEnabled()); }

describe('CartPage', () => {
  it('renders a stored cart and total', () => {
    show();
    expect(screen.getByText('Итого: 50 тг')).toBeInTheDocument();
  });
  it('changes quantities within stock', () => {
    show();
    fireEvent.click(screen.getByLabelText('Увеличить количество Honey'));
    expect(screen.getByLabelText('Увеличить количество Honey')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Уменьшить количество Honey'));
    expect(screen.getByText('Итого: 50 тг')).toBeInTheDocument();
  });
  it('removes a product', () => {
    show();
    fireEvent.click(screen.getByText('Удалить'));
    expect(screen.getByText('Корзина пуста.')).toBeInTheDocument();
  });
  it('requires buyer authorization', () => {
    show(null);
    expect(screen.getByRole('button', { name: 'Оформить заказ' })).toBeDisabled();
  });
  it('rejects a short trimmed address', async () => {
    show();
    await ready();
    fireEvent.change(screen.getByLabelText('Адрес доставки'), { target: { value: '  ab  ' } });
    fireEvent.click(screen.getByText('Оформить заказ'));
    expect(await screen.findByRole('alert')).toHaveTextContent('от 5 до 200');
  });
  it('sends only items and address, clears and navigates on success', async () => {
    let body;
    server.use(http.post(`${API_URL}/orders`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ id: 42 }, { status: 201 });
    }));
    show();
    await ready();
    enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    expect(await screen.findByText('Заказы ?created=42', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(body).toEqual({ items: [{ productId: 2, quantity: 2 }], address: 'Test address' });
    await waitFor(() => expect(JSON.parse(localStorage.getItem('cart'))).toEqual([]));
  });
  it.each([
    [{ productId: 2, name: 'Honey', available: 1 }],
    [[{ productId: 2, name: 'Honey', available: 1 }]],
  ])('shows a stock conflict and keeps the cart', async (details) => {
    server.use(http.post(`${API_URL}/orders`, () => HttpResponse.json({ error: 'Insufficient stock', details }, { status: 409 })));
    show();
    await ready();
    enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Honey: доступно 1');
    expect(JSON.parse(localStorage.getItem('cart'))).toHaveLength(1);
  });

  it('refreshes price, name and unit and warns about the price change', async () => {
    server.use(http.get(`${API_URL}/products/2`, () => HttpResponse.json({ ...product, name: 'New honey', unit: 'л', price: 40 })));
    show();
    expect(await screen.findByText('Цена товара изменилась: 25 → 40 тг')).toBeInTheDocument();
    expect(screen.getByText('Итого: 80 тг')).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('cart'))[0]).toMatchObject({ name: 'New honey', price: 40, unit: 'л' }));
  });

  it('warns when stock decreases below quantity and permits correcting it', async () => {
    server.use(http.get(`${API_URL}/products/2`, () => HttpResponse.json({ ...product, stock: 1 })));
    show();
    expect(await screen.findByText('Остаток товара изменился: 3 → 1')).toBeInTheDocument();
    expect(screen.getByText(/Недостаточно товара: доступно 1/)).toBeInTheDocument();
    expect(screen.getByText('Оформить заказ')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Уменьшить количество Honey'));
    expect(screen.getByText('Оформить заказ')).toBeEnabled();
  });

  it('retains a zero-stock item across reload until the buyer removes it', async () => {
    server.use(http.get(`${API_URL}/products/2`, () => HttpResponse.json({ ...product, stock: 0 })));
    const view = show();
    expect(await screen.findByText(/Недостаточно товара: доступно 0/)).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem('cart'))[0].stock).toBe(0));
    view.unmount();
    render(<MemoryRouter><CartProvider><CartPage user={{ role: 'user' }} /></CartProvider></MemoryRouter>);
    expect(await screen.findByText(/Недостаточно товара: доступно 0/)).toBeInTheDocument();
    expect(screen.getByText('Оформить заказ')).toBeDisabled();
    fireEvent.click(screen.getByText('Удалить'));
    expect(screen.getByText('Корзина пуста.')).toBeInTheDocument();
  });

  it('retains a deleted item and blocks checkout until it is removed', async () => {
    server.use(http.get(`${API_URL}/products/2`, () => new HttpResponse(null, { status: 404 })));
    show();
    expect(await screen.findByText(/Товар больше недоступен/)).toBeInTheDocument();
    expect(screen.getByText('Оформить заказ')).toBeDisabled();
    expect(JSON.parse(localStorage.getItem('cart'))).toHaveLength(1);
    fireEvent.click(screen.getByText('Удалить'));
    expect(screen.getByText('Корзина пуста.')).toBeInTheDocument();
  });

  it('blocks checkout until refresh succeeds and preserves old data on error', async () => {
    server.use(http.get(`${API_URL}/products/2`, async () => { await delay(80); return HttpResponse.error(); }));
    show();
    expect(screen.getByRole('status')).toHaveTextContent('Обновляем');
    expect(screen.getByText('Оформить заказ')).toBeDisabled();
    expect(await screen.findByText(/Не удалось обновить данные товаров/)).toBeInTheDocument();
    expect(screen.getByText('Итого: 50 тг')).toBeInTheDocument();
    expect(screen.getByText('Оформить заказ')).toBeDisabled();
  });

  it('refreshes again when the cart is reopened', async () => {
    let calls = 0;
    server.use(http.get(`${API_URL}/products/2`, () => { calls++; return HttpResponse.json({ ...product, price: calls === 1 ? 30 : 35 }); }));
    localStorage.setItem('cart', JSON.stringify([product]));
    render(<MemoryRouter initialEntries={['/cart']}><CartProvider><Routes>
      <Route path="/cart" element={<><Link to="/other">Уйти</Link><CartPage user={{ role: 'user' }} /></>} />
      <Route path="/other" element={<Link to="/cart">Вернуться</Link>} />
    </Routes></CartProvider></MemoryRouter>);
    expect(await screen.findByText('Итого: 60 тг')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Уйти'));
    fireEvent.click(screen.getByText('Вернуться'));
    expect(await screen.findByText('Итого: 70 тг')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('reuses a UUID after a network error and clears it after success', async () => {
    const keys = [];
    let body;
    server.use(http.post(`${API_URL}/orders`, async ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'));
      body = await request.json();
      return keys.length === 1 ? HttpResponse.error() : HttpResponse.json({ id: 42 }, { status: 201 });
    }));
    show(); await ready(); enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    await screen.findByRole('alert');
    expect(keys[0]).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
    const saved = sessionStorage.getItem('cart-checkout-idempotency');
    expect(saved).not.toContain('Test address');
    expect(JSON.parse(saved)).toEqual({ key: keys[0], fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/) });
    fireEvent.click(screen.getByText('Оформить заказ'));
    await screen.findByText('Заказы ?created=42');
    expect(keys[1]).toBe(keys[0]);
    expect(body).toEqual({ items: [{ productId: 2, quantity: 2 }], address: 'Test address' });
    expect(sessionStorage.getItem('cart-checkout-idempotency')).toBeNull();
  });

  it('creates new keys after address or quantity changes', async () => {
    const keys = [];
    server.use(http.post(`${API_URL}/orders`, ({ request }) => { keys.push(request.headers.get('Idempotency-Key')); return HttpResponse.error(); }));
    show(); await ready(); enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    await screen.findByRole('alert');
    fireEvent.change(screen.getByLabelText('Адрес доставки'), { target: { value: 'Another address' } });
    fireEvent.click(screen.getByText('Оформить заказ'));
    await waitFor(() => expect(keys).toHaveLength(2));
    await waitFor(() => expect(screen.getByText('Оформить заказ')).toBeEnabled());
    fireEvent.click(screen.getByLabelText('Уменьшить количество Honey'));
    fireEvent.click(screen.getByText('Оформить заказ'));
    await waitFor(() => expect(keys).toHaveLength(3));
    expect(new Set(keys).size).toBe(3);
  });

  it('reuses the saved key after reopening the page with the same order', async () => {
    const keys = [];
    server.use(http.post(`${API_URL}/orders`, ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'));
      return HttpResponse.error();
    }));
    const view = show(); await ready(); enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    await screen.findByRole('alert');
    view.unmount();
    render(<MemoryRouter><CartProvider><CartPage user={{ role: 'user' }} /></CartProvider></MemoryRouter>);
    await ready(); enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[1]).toBe(keys[0]);
  });

  it('does not send two requests when checkout is submitted twice', async () => {
    let requests = 0;
    server.use(http.post(`${API_URL}/orders`, async () => {
      requests++;
      await delay(80);
      return HttpResponse.error();
    }));
    show(); await ready(); enterAddress();
    const form = screen.getByLabelText('Адрес доставки').closest('form');
    fireEvent.submit(form);
    fireEvent.submit(form);
    await screen.findByRole('alert');
    expect(requests).toBe(1);
  });

  it.each([true, false])('retries a lost response after stock becomes zero (order exists: %s)', async (orderExists) => {
    let stock = 1;
    const requests = [];
    server.use(
      http.get(`${API_URL}/products/2`, () => HttpResponse.json({ ...product, stock })),
      http.post(`${API_URL}/orders`, async ({ request }) => {
        requests.push({ key: request.headers.get('Idempotency-Key'), body: await request.json() });
        if (requests.length === 1) { stock = 0; return HttpResponse.error(); }
        return orderExists ? HttpResponse.json({ id: 42 }, { status: 200 })
          : HttpResponse.json({ error: 'Insufficient stock', details: { productId: 2, name: 'Honey', available: 0 } }, { status: 409 });
      }),
    );
    localStorage.setItem('cart', JSON.stringify([{ ...product, stock: 1, quantity: 1 }]));
    const renderCart = () => render(<MemoryRouter initialEntries={['/cart']}><CartProvider><Routes>
      <Route path="/cart" element={<CartPage user={{ role: 'user' }} />} />
      <Route path="/orders" element={<Destination />} />
    </Routes></CartProvider></MemoryRouter>);
    const view = renderCart(); await ready(); enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    await screen.findByRole('alert');
    view.unmount();
    renderCart();
    expect(await screen.findByText(/Недостаточно товара: доступно 0/)).toBeInTheDocument();
    expect(screen.getByText('Оформить заказ')).toBeDisabled();
    enterAddress();
    const retry = await screen.findByRole('button', { name: 'Повторить отправку заказа' });
    fireEvent.click(retry);
    if (orderExists) expect(await screen.findByText('Заказы ?created=42')).toBeInTheDocument();
    else expect(await screen.findByRole('alert')).toHaveTextContent('Honey: доступно 0');
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
  });

  it('never offers the stored key for a changed address with insufficient stock', async () => {
    server.use(http.post(`${API_URL}/orders`, () => HttpResponse.error()));
    const view = show(); await ready(); enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    await screen.findByRole('alert');
    server.use(http.get(`${API_URL}/products/2`, () => HttpResponse.json({ ...product, stock: 0 })));
    view.unmount();
    render(<MemoryRouter><CartProvider><CartPage user={{ role: 'user' }} /></CartProvider></MemoryRouter>);
    await screen.findByText(/Недостаточно товара: доступно 0/);
    enterAddress();
    await screen.findByRole('button', { name: 'Повторить отправку заказа' });
    fireEvent.change(screen.getByLabelText('Адрес доставки'), { target: { value: 'Another address' } });
    expect(screen.queryByRole('button', { name: 'Повторить отправку заказа' })).not.toBeInTheDocument();
  });
});

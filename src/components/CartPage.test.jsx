import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { CartProvider } from '../CartContext';
import { API_URL } from '../api';
import { server } from '../test/server';
import CartPage from './CartPage';

const product = { id: 2, name: 'Honey', price: 25, stock: 3, quantity: 2 };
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
    enterAddress();
    fireEvent.click(screen.getByText('Оформить заказ'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Honey: доступно 1');
    expect(JSON.parse(localStorage.getItem('cart'))).toHaveLength(1);
  });
});

import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { API_URL } from '../api';
import { server } from '../test/server';
import MyOrdersPage from './MyOrdersPage';
import FarmerOrdersPage from './FarmerOrdersPage';
import Header from './Header';

const buyer = { id: 1, role: 'user' };
const farmer = { id: 2, role: 'farmer' };
const order = { id: 42, status: 'new', total_price: '50', items: [{ productId: 2, name: 'Honey', quantity: 2, unit_price: 25 }] };
const show = (component, path = '/orders') => render(<MemoryRouter initialEntries={[path]}>{component}</MemoryRouter>);

describe('MyOrdersPage', () => {
  it('shows created notice and empty state', async () => {
    server.use(http.get(`${API_URL}/orders/my`, () => HttpResponse.json([])));
    show(<MyOrdersPage user={buyer} />, '/orders?created=42');
    expect(screen.getByText('Заказ №42 оформлен')).toBeInTheDocument();
    expect(await screen.findByText('Заказов пока нет.')).toBeInTheDocument();
  });
  it('shows errors', async () => {
    server.use(http.get(`${API_URL}/orders/my`, () => HttpResponse.json({ error: 'Ошибка загрузки' }, { status: 500 })));
    show(<MyOrdersPage user={buyer} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Ошибка загрузки');
  });
  it('shows positions and cancels a new order', async () => {
    server.use(
      http.get(`${API_URL}/orders/my`, () => HttpResponse.json([order])),
      http.post(`${API_URL}/orders/42/cancel`, () => HttpResponse.json({ id: 42, status: 'cancelled' })),
    );
    show(<MyOrdersPage user={buyer} />);
    expect(await screen.findByText(/Honey/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Отменить' }));
    expect(await screen.findByText('Статус: cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Отменить' })).not.toBeInTheDocument();
  });
  it.each([404, 409])('shows the cancellation error on HTTP %i and preserves the order', async (status) => {
    server.use(
      http.get(`${API_URL}/orders/my`, () => HttpResponse.json([order])),
      http.post(`${API_URL}/orders/42/cancel`, () => HttpResponse.json({ error: 'Отмена недоступна' }, { status })),
    );
    show(<MyOrdersPage user={buyer} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Отменить' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Отмена недоступна');
    expect(screen.getByText('Заказ №42')).toBeInTheDocument();
  });
});

describe('FarmerOrdersPage', () => {
  it('blocks buyers without requesting incoming orders', () => {
    show(<FarmerOrdersPage user={buyer} />);
    expect(screen.getByText('Страница доступна фермеру.')).toBeInTheDocument();
  });
  it('shows incoming data for farmer without email or phone', async () => {
    server.use(http.get(`${API_URL}/orders/incoming`, () => HttpResponse.json([
      { order_id: 1, product_id: 2, buyer_name: 'Buyer', address: 'Address', product_name: 'Honey', quantity: 2, unit_price: 25, email: 'secret@example.invalid', phone: '12345' },
    ])));
    show(<FarmerOrdersPage user={farmer} />);
    expect(await screen.findByText('Покупатель: Buyer')).toBeInTheDocument();
    expect(screen.getByText('Адрес: Address')).toBeInTheDocument();
    expect(screen.queryByText(/secret@example/)).not.toBeInTheDocument();
    expect(screen.queryByText(/12345/)).not.toBeInTheDocument();
  });
  it('shows the farmer link only to farmers', () => {
    const view = show(<Header user={buyer} />);
    expect(screen.queryByRole('link', { name: 'Входящие заказы' })).not.toBeInTheDocument();
    view.rerender(<MemoryRouter><Header user={farmer} /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Входящие заказы' })).toHaveAttribute('href', '/farmer/orders');
  });
});

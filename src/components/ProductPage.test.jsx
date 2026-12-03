import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { API_URL } from '../api';
import { server } from '../test/server';
import App from '../App';
import ProductPage from './ProductPage';
import { CartProvider } from '../CartContext';

describe('product page', () => {
  it('opens a direct product URL and renders the API product name', async () => {
    server.use(http.get(`${API_URL}/products/7`, () => HttpResponse.json({ id: 7, name: 'Яблоки', price: 500, stock: 4, unit: 'кг' })));
    window.history.replaceState(null, '', '/products/7');
    try {
      render(<App />);
      expect(await screen.findByRole('heading', { level: 1, name: 'Яблоки' })).toBeInTheDocument();
      expect(screen.getByText('Остаток: 4 кг')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Вернуться в каталог' })).toHaveAttribute('href', '/#catalog');
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('shows unavailable and disables the cart button when stock is zero', async () => {
    server.use(http.get(`${API_URL}/products/8`, () => HttpResponse.json({ id: 8, name: 'Молоко', price: 500, stock: 0, unit: 'л' })));
    render(<CartProvider><ProductPage id="8" /></CartProvider>);
    expect(await screen.findByText('Нет в наличии', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Нет в наличии' })).toBeDisabled();
  });

  it.each([-1, 2147483648, null, '4'])('does not display invalid stock %s as available', async (stock) => {
    server.use(http.get(`${API_URL}/products/9`, () => HttpResponse.json({ id: 9, name: 'Мёд', price: 500, stock, unit: 'кг' })));
    render(<CartProvider><ProductPage id="9" /></CartProvider>);
    expect(await screen.findByText('Информация об остатке недоступна')).toBeInTheDocument();
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('shows a missing product error', async () => {
    server.use(http.get(`${API_URL}/products/999`, () => HttpResponse.json({ error: 'Товар не найден' }, { status: 404 })));
    render(<CartProvider><ProductPage id="999" /></CartProvider>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Товар не найден');
  });
});

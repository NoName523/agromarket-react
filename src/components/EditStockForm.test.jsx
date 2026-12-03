import { render, screen, fireEvent } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { server } from '../test/server';
import { API_URL } from '../api';
import EditStockForm from './EditStockForm';

describe('EditStockForm', () => {
  it('validates and sends the numeric stock in a product PATCH', async () => {
    let body;
    const onUpdated = vi.fn();
    server.use(http.patch(`${API_URL}/products/7`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ id: 7, stock: 12 });
    }));
    render(<EditStockForm product={{ id: 7, stock: 4 }} onUpdated={onUpdated} onAuthError={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Остаток товара'), { target: { value: '12' } });
    fireEvent.click(screen.getByText('Сохранить остаток'));
    expect(await screen.findByRole('status')).toHaveTextContent('Остаток обновлён');
    expect(body).toEqual({ stock: 12 });
    expect(onUpdated).toHaveBeenCalledOnce();
  });

  it('refuses invalid stock before sending a request', () => {
    render(<EditStockForm product={{ id: 7, stock: 4 }} onUpdated={vi.fn()} onAuthError={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Остаток товара'), { target: { value: '-1' } });
    fireEvent.submit(screen.getByText('Сохранить остаток').closest('form'));
    expect(screen.getByRole('alert')).toHaveTextContent('Укажите целый остаток');
  });
});

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CartProvider, useCart } from './CartContext';

const product = { id: 1, name: 'Honey', price: 10, stock: 2 };
function Probe() {
  const { items, add, setQuantity, clear, total, count } = useCart();
  return <><span>{count}:{total}:{items.length}</span>
    <button onClick={() => add(product)}>add</button>
    <button onClick={() => setQuantity(1, 1)}>set</button>
    <button onClick={clear}>clear</button></>;
}
const show = () => render(<CartProvider><Probe /></CartProvider>);

describe('CartContext', () => {
  it('handles broken saved JSON', () => {
    localStorage.setItem('cart', '{bad');
    show();
    expect(screen.getByText('0:0:0')).toBeInTheDocument();
  });
  it('combines products and limits stock', () => {
    show();
    fireEvent.click(screen.getByText('add'));
    fireEvent.click(screen.getByText('add'));
    fireEvent.click(screen.getByText('add'));
    expect(screen.getByText('2:20:1')).toBeInTheDocument();
  });
  it('persists quantity changes', () => {
    show();
    fireEvent.click(screen.getByText('add'));
    fireEvent.click(screen.getByText('add'));
    fireEvent.click(screen.getByText('set'));
    expect(JSON.parse(localStorage.getItem('cart'))[0].quantity).toBe(1);
  });
  it('loads and clears stored cart', () => {
    localStorage.setItem('cart', JSON.stringify([{ ...product, quantity: 2 }]));
    show();
    expect(screen.getByText('2:20:1')).toBeInTheDocument();
    fireEvent.click(screen.getByText('clear'));
    expect(JSON.parse(localStorage.getItem('cart'))).toEqual([]);
  });
});

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CartProvider, useCart } from './CartContext';
import AddToCartButton from './components/AddToCartButton';

const product = { id: 1, name: 'Honey', price: 10, stock: 2 };
function Probe() {
  const { items, add, setQuantity, clear, total, count } = useCart();
  return <><span>{count}:{total}:{items.length}</span>
    <button onClick={() => add(product)}>add</button>
    <button onClick={() => add({ ...product, stock: 0 })}>zero</button>
    <button onClick={() => add({ ...product, stock: -1 })}>invalid</button>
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
  it('preserves items whose stored quantity exceeds zero or reduced stock', () => {
    localStorage.setItem('cart', JSON.stringify([{ ...product, stock: 0, quantity: 2 }]));
    show();
    expect(screen.getByText('2:20:1')).toBeInTheDocument();
    fireEvent.click(screen.getByText('set'));
    expect(JSON.parse(localStorage.getItem('cart'))[0]).toMatchObject({ stock: 0, quantity: 1 });
  });
  it('does not reduce an existing quantity when a repeated add has lower stock', () => {
    localStorage.setItem('cart', JSON.stringify([{ ...product, stock: 5, quantity: 5 }]));
    show();
    fireEvent.click(screen.getByText('add'));
    fireEvent.click(screen.getByText('zero'));
    fireEvent.click(screen.getByText('invalid'));
    expect(screen.getByText('5:50:1')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('cart'))[0].quantity).toBe(5);
  });
  it('warns when the quantity in the cart exceeds the available stock', () => {
    localStorage.setItem('cart', JSON.stringify([{ ...product, stock: 5, quantity: 5 }]));
    render(<CartProvider><AddToCartButton product={product} /></CartProvider>);
    expect(screen.getByText(/Количество в корзине превышает доступный остаток: 2/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'В корзину' })).toBeDisabled();
  });
});

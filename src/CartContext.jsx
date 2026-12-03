import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);

function loadCart() {
  try {
    const value = JSON.parse(localStorage.getItem('cart') || '[]');
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value.filter((item) => {
      if (!item || !Number.isInteger(item.id) || item.id < 1 || seen.has(item.id) ||
          typeof item.name !== 'string' || !Number.isFinite(Number(item.price)) || Number(item.price) < 0 ||
          !Number.isInteger(item.stock) || item.stock < 0 ||
          !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > item.stock) return false;
      seen.add(item.id);
      return true;
    });
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadCart);
  useEffect(() => {
    try { localStorage.setItem('cart', JSON.stringify(items)); } catch { /* Storage may be unavailable. */ }
  }, [items]);

  const value = useMemo(() => ({
    items,
    add(product) {
      if (!Number.isInteger(product.stock) || product.stock < 1) return;
      setItems((current) => {
        const existing = current.find((item) => item.id === product.id);
        if (existing) {
          return current.map((item) => item.id === product.id
            ? { ...item, ...product, quantity: Math.min(item.quantity + 1, product.stock) } : item);
        }
        return [...current, { ...product, quantity: 1 }];
      });
    },
    setQuantity(productId, quantity) {
      if (!Number.isInteger(quantity)) return;
      setItems((current) => current.flatMap((item) => {
        if (item.id !== productId) return [item];
        if (quantity <= 0) return [];
        return [{ ...item, quantity: Math.min(quantity, item.stock) }];
      }));
    },
    clear() { setItems([]); },
    total: items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0),
    count: items.reduce((sum, item) => sum + item.quantity, 0),
  }), [items]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// Context consumers share the same module as the provider.
// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart requires CartProvider');
  return cart;
}

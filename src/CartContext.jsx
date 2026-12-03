import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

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
          !Number.isInteger(item.quantity) || item.quantity < 1) return false;
      seen.add(item.id);
      return true;
    });
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadCart);
  const refreshProducts = useCallback((products) => {
    const byId = new Map(products.map((product) => [product.id, product]));
    setItems((current) => current.map((item) => {
      const product = byId.get(item.id);
      return product ? { ...item, name: product.name, price: product.price, stock: product.stock, unit: product.unit } : item;
    }));
  }, []);
  useEffect(() => {
    try { localStorage.setItem('cart', JSON.stringify(items)); } catch { /* Storage may be unavailable. */ }
  }, [items]);

  const value = useMemo(() => ({
    items,
    refreshProducts,
    add(product) {
      if (!Number.isInteger(product.stock) || product.stock < 1) return;
      setItems((current) => {
        const existing = current.find((item) => item.id === product.id);
        if (existing) {
          if (existing.quantity >= product.stock) return current;
          return current.map((item) => item.id === product.id
            ? { ...item, ...product, quantity: item.quantity + 1 } : item);
        }
        return [...current, { ...product, quantity: 1 }];
      });
    },
    setQuantity(productId, quantity) {
      if (!Number.isInteger(quantity)) return;
      setItems((current) => current.flatMap((item) => {
        if (item.id !== productId) return [item];
        if (quantity <= 0) return [];
        if (quantity > item.quantity && quantity > item.stock) return [item];
        return [{ ...item, quantity }];
      }));
    },
    clear() { setItems([]); },
    total: items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0),
    count: items.reduce((sum, item) => sum + item.quantity, 0),
  }), [items, refreshProducts]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// Context consumers share the same module as the provider.
// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart requires CartProvider');
  return cart;
}

import { Link } from 'react-router-dom';

function Header({ cartCount = 0, user, onLogout }) {
  return (
    <header className="site-header">
      <a href="/#catalog">🌾 АгроМаркет</a>
      <nav aria-label="Основная навигация">
        <ul className="nav-links">
          <li><a href="/#catalog">Каталог</a></li>
          <li><a href="/#delivery">Доставка</a></li>
          <li><a href="/#contact">Контакты</a></li>
          <li><a href="/#auth">{user ? 'Аккаунт' : 'Вход'}</a></li>
          {user?.role === 'user' && <li><Link to="/orders">Мои заказы</Link></li>}
          {user?.role === 'farmer' && <li><Link to="/farmer/orders">Входящие заказы</Link></li>}
        </ul>
      </nav>
      <div className="header-actions">
        {user && <span className="user-name">Здравствуйте, {user.name}</span>}
        {user && <button type="button" className="logout-button" onClick={onLogout}>Выйти</button>}
        <Link className="cart-badge" to="/cart">🛒 Корзина: {cartCount}</Link>
      </div>
    </header>
  );
}

export default Header;

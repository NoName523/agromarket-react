import '@testing-library/jest-dom/vitest'
import { cleanup, render as rtlRender, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProductCard from './ProductCard'
import { CartProvider } from '../CartContext'

function render(element) { return rtlRender(<CartProvider>{element}</CartProvider>) }

const product = {
  id: 7,
  name: '\u041e\u0440\u0433\u0430\u043d\u0438\u0447\u0435\u0441\u043a\u0438\u0435 \u044f\u0431\u043b\u043e\u043a\u0438',
  price: 1250,
  stock: 10,
  unit: 'кг',
  image: '/images/apples.jpg',
}

afterEach(cleanup)

describe('ProductCard', () => {
  it('links the product name to its detail page', () => {
    render(<ProductCard product={product} onAdd={vi.fn()} />)
    expect(screen.getByRole('link', { name: product.name })).toHaveAttribute('href', `/products/${product.id}`)
  })
  it('shows the product name and price', () => {
    render(<ProductCard product={product} onAdd={vi.fn()} />)

    expect(screen.getByRole('heading', { name: product.name })).toBeInTheDocument()
    expect(screen.getByText(/1250/)).toBeInTheDocument()
  })

  it('renders an XSS-like product name as text without creating executable markup', () => {
    const maliciousName = '<img src=x onerror=alert(1)>'
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const { container } = render(
      <ProductCard product={{ ...product, name: maliciousName }} onAdd={vi.fn()} />,
    )

    expect(screen.getByRole('heading', { name: maliciousName })).toBeInTheDocument()
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.querySelector('img[src="x"]')).not.toBeInTheDocument()
    expect(container.querySelector('[onerror]')).not.toBeInTheDocument()
    expect(alertSpy).not.toHaveBeenCalled()

    alertSpy.mockRestore()
  })

  it('calls onAdd with the product when the cart button is clicked', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    render(<ProductCard product={product} onAdd={onAdd} />)

    await user.click(screen.getByRole('button', { name: '\u0412 \u043a\u043e\u0440\u0437\u0438\u043d\u0443' }))

    expect(onAdd).toHaveBeenCalledExactlyOnceWith(product)
  })

  it('disables ordering when stock is empty', () => {
    render(<ProductCard product={{ ...product, stock: 0 }} />)
    expect(screen.getByRole('button', { name: 'Нет в наличии' })).toBeDisabled()
    expect(screen.getByText('Нет в наличии', { selector: 'p' })).toBeInTheDocument()
  })

  it('displays the stock and unit beside the price', () => {
    render(<ProductCard product={{ ...product, stock: 4, unit: 'л' }} />)
    expect(screen.getByText('Остаток: 4 л')).toBeInTheDocument()
  })

  it.each([-1, 1.5, 2147483648, null, '4'])('does not show invalid stock %s as available', (stock) => {
    render(<ProductCard product={{ ...product, stock }} />)
    expect(screen.getByText('Информация об остатке недоступна')).toBeInTheDocument()
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('shows the cart quantity and prevents adding beyond stock', async () => {
    const user = userEvent.setup()
    render(<ProductCard product={{ ...product, stock: 1 }} />)
    const button = screen.getByRole('button', { name: 'В корзину' })
    await user.click(button)
    expect(screen.getByText('В корзине: 1')).toBeInTheDocument()
    expect(button).toBeDisabled()
  })

  it('shows the featured badge when featured is true', () => {
    render(<ProductCard product={product} onAdd={vi.fn()} featured />)

    expect(screen.getByText('\u0422\u043e\u0432\u0430\u0440 \u043d\u0435\u0434\u0435\u043b\u0438')).toBeInTheDocument()
  })

  it('shows a delete button and passes the product to onDelete', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn()
    render(<ProductCard product={product} onAdd={vi.fn()} onDelete={onDelete} />)
    const deleteButton = screen.getByRole('button', { name: '\u0423\u0434\u0430\u043b\u0438\u0442\u044c \u0442\u043e\u0432\u0430\u0440' })

    await user.click(deleteButton)

    expect(onDelete).toHaveBeenCalledExactlyOnceWith(product)
  })
})

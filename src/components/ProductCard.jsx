import AddToCartButton from './AddToCartButton';
import EditStockForm from './EditStockForm';
import StockAvailability from './StockAvailability';

function ProductCard({ product, onAdd, onDelete, onUpdated, onAuthError, featured }) {
    return (
        <article className={featured ? 'card card--featured' : 'card'}>
            {featured === true && <span className="badge">Товар недели</span>}
            <img src={product.image} alt={product.name} />
            <div className="card-body">
                <h3><a href={`/products/${product.id}`}>{product.name}</a></h3>
                <p className="card-price">{product.price} тг</p>
                <StockAvailability stock={product.stock} unit={product.unit} />
                <AddToCartButton product={product} onAdd={onAdd} />
                {onUpdated && <EditStockForm product={product} onUpdated={onUpdated} onAuthError={onAuthError} />}
                {onDelete && <button type="button" className="delete-button"
                    onClick={() => onDelete(product)}>
                    Удалить товар
                </button>}
            </div>
        </article>
    );
}

export default ProductCard;

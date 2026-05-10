const Cart = require('../models/Cart');
const Book = require('../models/Book');

const MAX_QTY = 5; // Max quantity per book per user

// Helper to populate items in a JSONB cart
const populateCartItems = async (cart) => {
    if (!cart || !cart.items || cart.items.length === 0) return cart;
    
    const bookIds = cart.items.map(item => item.bookId);
    const books = await Book.findAll({ where: { id: bookIds } });
    const booksMap = {};
    books.forEach(b => booksMap[b.id] = b);
    
    const populatedItems = cart.items.map(item => {
        const book = booksMap[item.bookId] || null;
        return {
            ...item,
            book: book ? { ...book.toJSON(), _id: book.id } : null
        };
    });
    
    return { ...cart.toJSON(), _id: cart.id, items: populatedItems };
};

// @desc    Get user's cart
const getCart = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });
        
        let cart = await Cart.findOne({ where: { user: userEmail } });
        
        if (!cart) {
            cart = await Cart.create({ user: userEmail, items: [] });
        }
        
        const populated = await populateCartItems(cart);
        res.status(200).json(populated);
    } catch (error) {
        next(error);
    }
};

// @desc    Add item to cart
const addToCart = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });
        
        const { bookId, quantity = 1 } = req.body;
        if (!bookId) return res.status(400).json({ error: 'Book ID is required' });

        const book = await Book.findByPk(bookId);
        if (!book) return res.status(404).json({ error: 'Book not found' });

        let cart = await Cart.findOne({ where: { user: userEmail } });
        
        let items = cart ? [...cart.items] : [];
        let itemIndex = items.findIndex(item => item.bookId === bookId);
        let currentQtyInCart = itemIndex > -1 ? items[itemIndex].quantity : 0;

        const requestedTotalQty = currentQtyInCart + Number(quantity);
        const allowedMax = Math.min(MAX_QTY, book.stock ?? 0);

        if (requestedTotalQty > allowedMax) {
            if (book.stock < MAX_QTY) {
                return res.status(400).json({ error: `Cannot add more. Only ${book.stock} in stock.` });
            }
            return res.status(400).json({ error: `You can only purchase a maximum of ${MAX_QTY} copies of a single book.` });
        }

        if (!cart) {
            cart = await Cart.create({
                user: userEmail,
                items: [{ bookId, quantity: Number(quantity) }]
            });
        } else {
            if (itemIndex > -1) {
                items[itemIndex].quantity = requestedTotalQty;
            } else {
                items.push({ bookId, quantity: Number(quantity) });
            }
            await cart.update({ items });
        }

        const populated = await populateCartItems(cart);
        res.status(200).json(populated);
    } catch (error) {
        next(error);
    }
};

// @desc    Update item quantity in cart
const updateCartItem = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });
        
        const { bookId } = req.params;
        const { quantity } = req.body;

        if (quantity < 1) return res.status(400).json({ error: 'Quantity must be at least 1' });

        const book = await Book.findByPk(bookId);
        if (!book) return res.status(404).json({ error: 'Book not found' });

        const allowedMax = Math.min(MAX_QTY, book.stock ?? 0);
        if (quantity > allowedMax) {
            if (book.stock < MAX_QTY) {
                return res.status(400).json({ error: `Only ${book.stock} in stock.` });
            }
            return res.status(400).json({ error: `You can only purchase a maximum of ${MAX_QTY} copies of a single book.` });
        }

        const cart = await Cart.findOne({ where: { user: userEmail } });
        if (!cart) return res.status(404).json({ error: 'Cart not found' });

        let items = [...cart.items];
        const itemIndex = items.findIndex(item => item.bookId === bookId);
        
        if (itemIndex > -1) {
            items[itemIndex].quantity = Number(quantity);
            await cart.update({ items });
            const populated = await populateCartItems(cart);
            return res.status(200).json(populated);
        } else {
            res.status(404).json({ error: 'Item not found in cart' });
        }
    } catch (error) {
        next(error);
    }
};

// @desc    Remove item from cart
const removeFromCart = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });
        
        const { bookId } = req.params;
        const cart = await Cart.findOne({ where: { user: userEmail } });
        if (!cart) return res.status(404).json({ error: 'Cart not found' });

        const items = cart.items.filter(item => item.bookId !== bookId);
        await cart.update({ items });

        const populated = await populateCartItems(cart);
        res.status(200).json(populated);
    } catch (error) {
        next(error);
    }
};

// @desc    Clear cart
const clearCart = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });
        
        const cart = await Cart.findOne({ where: { user: userEmail } });
        if (cart) {
            await cart.update({ items: [] });
        }
        
        res.status(200).json({ message: 'Cart cleared successfully' });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getCart,
    addToCart,
    updateCartItem,
    removeFromCart,
    clearCart
};

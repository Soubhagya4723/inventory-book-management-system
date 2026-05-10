const Wishlist = require('../models/Wishlist');
const Book = require('../models/Book');

const getEmail = (req) => req.user?.email || req.user?.userEmail || req.user?.id;

// GET /api/wishlist
const getWishlist = async (req, res, next) => {
    try {
        const email = getEmail(req);
        if (!email) return res.status(401).json({ error: 'Unauthorized' });

        const wishlist = await Wishlist.findOne({ where: { user: email } });
        if (!wishlist || !wishlist.books || wishlist.books.length === 0) return res.status(200).json([]);

        const books = await Book.findAll({ where: { id: wishlist.books } });
        res.status(200).json(books);
    } catch (err) { next(err); }
};

// POST /api/wishlist/:bookId
const toggleWishlist = async (req, res, next) => {
    try {
        const email  = getEmail(req);
        if (!email) return res.status(401).json({ error: 'Unauthorized' });
        const { bookId } = req.params;

        let wishlist = await Wishlist.findOne({ where: { user: email } });
        if (!wishlist) {
            wishlist = await Wishlist.create({ user: email, books: [bookId] });
            return res.status(200).json({ added: true, message: 'Added to wishlist' });
        }

        let books = [...wishlist.books];
        const idx = books.findIndex(id => String(id) === String(bookId));
        
        if (idx === -1) {
            books.push(bookId);
            await wishlist.update({ books });
            return res.status(200).json({ added: true,  message: 'Added to wishlist' });
        } else {
            books.splice(idx, 1);
            await wishlist.update({ books });
            return res.status(200).json({ added: false, message: 'Removed from wishlist' });
        }
    } catch (err) { next(err); }
};

// GET /api/wishlist/check/:bookId
const checkWishlist = async (req, res, next) => {
    try {
        const email = getEmail(req);
        if (!email) return res.status(200).json({ wishlisted: false });
        const wishlist = await Wishlist.findOne({ where: { user: email } });
        const wishlisted = wishlist?.books?.some(id => String(id) === String(req.params.bookId)) ?? false;
        res.status(200).json({ wishlisted });
    } catch (err) { next(err); }
};

module.exports = { getWishlist, toggleWishlist, checkWishlist };

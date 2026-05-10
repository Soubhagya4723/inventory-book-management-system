const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Book = require('../models/Book');
const Address = require('../models/Address');
const { Op } = require('sequelize');
let stripe;
if (process.env.STRIPE_SECRET_KEY) {
    stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
} else {
    console.warn("⚠️ STRIPE_SECRET_KEY is missing. Stripe features will fail if called.");
}
const { logStockActivity } = require('./stockActivityController');

// ── Platform Commission Rate (10%) ──────────────────────────────────────────
const PLATFORM_COMMISSION_RATE = 0.10;

// Helper to calculate total from cart items and DB prices
const calculateCartTotal = async (cartItems) => {
    let total = 0;
    const items = [];
    for (const item of cartItems) {
        const book = await Book.findByPk(item.bookId || item.book);
        if (book) {
            const lineTotal = book.price * item.quantity;
            total += lineTotal;

            let vendorEarning = 0;
            let platformFee = 0;
            if (book.vendorId) {
                platformFee = parseFloat((lineTotal * PLATFORM_COMMISSION_RATE).toFixed(2));
                vendorEarning = parseFloat((lineTotal - platformFee).toFixed(2));
            }

            items.push({
                bookId: book.id,
                title: book.bookTitle || 'Unknown Title',
                quantity: item.quantity,
                price: book.price,
                vendorEarning,
                platformFee,
            });
        }
    }
    return { total, items };
};

// Helper to populate items in a JSONB order
const populateOrderItems = async (orders) => {
    const isArray = Array.isArray(orders);
    const orderList = isArray ? orders : [orders];
    
    const formattedOrders = [];
    for (const order of orderList) {
        let items = order.items || [];
        if (items.length > 0) {
            const bookIds = items.map(item => item.bookId);
            const books = await Book.findAll({ where: { id: bookIds } });
            const booksMap = {};
            books.forEach(b => booksMap[b.id] = b);
            
            items = items.map(item => ({
                ...item,
                book: booksMap[item.bookId] ? { ...booksMap[item.bookId].toJSON(), _id: booksMap[item.bookId].id } : null
            }));
        }
        
        formattedOrders.push({
            ...order.toJSON(),
            _id: order.id,
            items
        });
    }
    return isArray ? formattedOrders : formattedOrders[0];
};

const createPaymentIntent = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });

        const cart = await Cart.findOne({ where: { user: userEmail } });
        if (!cart || cart.items.length === 0) return res.status(400).json({ error: 'Cart is empty' });

        const { total } = await calculateCartTotal(cart.items);

        if (!stripe) return res.status(500).json({ error: 'Stripe is not configured on the server.' });

        const paymentIntent = await stripe.paymentIntents.create({
            amount: Math.round(total * 100),
            currency: 'usd',
            automatic_payment_methods: { enabled: true },
            metadata: { userEmail }
        });

        res.status(200).json({ clientSecret: paymentIntent.client_secret });
    } catch (error) {
        next(error);
    }
};

const createOrder = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        const { paymentIntentId, addressId } = req.body;

        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });
        if (!paymentIntentId || !addressId) return res.status(400).json({ error: 'PaymentIntent ID and Address ID are required' });

        const address = await Address.findOne({ where: { id: addressId, user: userEmail } });
        if (!address) return res.status(404).json({ error: 'Address not found or unauthorized' });

        if (!stripe) return res.status(500).json({ error: 'Stripe is not configured on the server.' });

        const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
        if (paymentIntent.status !== 'succeeded') return res.status(400).json({ error: 'Payment has not succeeded yet' });

        const cart = await Cart.findOne({ where: { user: userEmail } });
        if (!cart || cart.items.length === 0) return res.status(400).json({ error: 'Cart is empty' });

        const { total, items } = await calculateCartTotal(cart.items);

        const order = await Order.create({
            user: userEmail,
            items,
            totalAmount: total,
            shippingAddressId: addressId,
            paymentStatus: 'Succeeded',
            orderStatus: 'Pending',
            stripePaymentIntentId: paymentIntentId
        });

        // Decrement stock and log activity
        for (const item of items) {
            const book = await Book.findByPk(item.bookId);
            if (book) {
                const stockBefore = book.stock ?? 0;
                const stockAfter = Math.max(0, stockBefore - item.quantity);
                await book.update({ stock: stockAfter });
                await logStockActivity({
                    bookId: book.id,
                    bookTitle: book.bookTitle,
                    type: 'stock_out',
                    quantity: item.quantity,
                    stockBefore,
                    stockAfter,
                    performedBy: userEmail,
                    note: `User purchase — Order #${order.id.slice(-8).toUpperCase()}`,
                });
            }
        }

        await cart.update({ items: [] });
        res.status(201).json(order);
    } catch (error) {
        next(error);
    }
};

const getUserOrders = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });

        const orders = await Order.findAll({
            where: { user: userEmail },
            include: [{ model: Address, as: 'shippingAddress' }],
            order: [['createdAt', 'DESC']]
        });

        const populated = await populateOrderItems(orders);
        res.status(200).json(populated);
    } catch (error) {
        next(error);
    }
};

const getOrderById = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        if (!userEmail) return res.status(401).json({ error: 'User email not found in token' });

        const order = await Order.findOne({
            where: { id: req.params.id, user: userEmail },
            include: [{ model: Address, as: 'shippingAddress' }]
        });

        if (!order) return res.status(404).json({ error: 'Order not found' });

        const populated = await populateOrderItems(order);
        res.status(200).json(populated);
    } catch (error) {
        next(error);
    }
};

const getAllOrders = async (req, res, next) => {
    try {
        const orders = await Order.findAll({
            include: [{ model: Address, as: 'shippingAddress' }],
            order: [['createdAt', 'DESC']]
        });

        const populated = await populateOrderItems(orders);
        res.status(200).json(populated);
    } catch (error) {
        next(error);
    }
};

const getVendorOrders = async (req, res, next) => {
    try {
        const vendorId = req.user.id;
        const vendorBooks = await Book.findAll({ where: { vendorId }, attributes: ['id'] });
        const vendorBookIds = vendorBooks.map(b => b.id);

        if (vendorBookIds.length === 0) return res.status(200).json([]);

        // In Postgres, check if items JSONB array contains any object with bookId in vendorBookIds
        // Using raw query or specific operator for array intersection if needed, 
        // but for now let's just fetch all and filter manually as it's safer across DB versions.
        const allOrders = await Order.findAll({
            include: [{ model: Address, as: 'shippingAddress' }],
            order: [['createdAt', 'DESC']]
        });

        const vendorOrders = allOrders.filter(order => 
            order.items.some(item => vendorBookIds.includes(item.bookId))
        ).map(order => {
            const vendorItems = order.items.filter(item => vendorBookIds.includes(item.bookId));
            const vendorTotal = vendorItems.reduce((sum, item) => sum + (item.vendorEarning || (item.price * item.quantity * 0.9)), 0);
            const platformFeeTotal = vendorItems.reduce((sum, item) => sum + (item.platformFee || (item.price * item.quantity * 0.1)), 0);

            return {
                _id: order.id,
                user: order.user,
                items: vendorItems,
                vendorTotal: parseFloat(vendorTotal.toFixed(2)),
                platformFee: parseFloat(platformFeeTotal.toFixed(2)),
                totalAmount: order.totalAmount,
                shippingAddress: order.shippingAddress,
                paymentStatus: order.paymentStatus,
                orderStatus: order.orderStatus,
                createdAt: order.createdAt,
            };
        });

        res.status(200).json(vendorOrders);
    } catch (error) {
        next(error);
    }
};

const updateOrderStatus = async (req, res, next) => {
    try {
        const { status } = req.body;
        const order = await Order.findByPk(req.params.id);
        if (!order) return res.status(404).json({ error: 'Order not found' });

        if (req.user.role === 'vendor') {
            const vendorBooks = await Book.findAll({ where: { vendorId: req.user.id }, attributes: ['id'] });
            const vendorBookIds = vendorBooks.map(b => b.id);
            const hasVendorItem = order.items.some(item => vendorBookIds.includes(item.bookId));
            if (!hasVendorItem) return res.status(403).json({ error: 'Access denied' });
        }

        await order.update({ orderStatus: status });
        res.status(200).json(order);
    } catch (error) {
        next(error);
    }
};

const cancelOrder = async (req, res, next) => {
    try {
        const userEmail = req.user?.email || req.user?.userEmail || req.user?.id;
        const order = await Order.findOne({ where: { id: req.params.id, user: userEmail } });
        if (!order) return res.status(404).json({ error: 'Order not found or unauthorized' });

        if (!['Pending', 'Processing'].includes(order.orderStatus)) {
            return res.status(400).json({ error: `Order cannot be cancelled. It is already "${order.orderStatus}".` });
        }

        for (const item of order.items) {
            const book = await Book.findByPk(item.bookId);
            if (book) {
                const stockBefore = book.stock ?? 0;
                const stockAfter = stockBefore + item.quantity;
                await book.update({ stock: stockAfter });
                await logStockActivity({
                    bookId: book.id,
                    bookTitle: book.bookTitle,
                    type: 'stock_in',
                    quantity: item.quantity,
                    stockBefore,
                    stockAfter,
                    performedBy: userEmail,
                    note: `Order cancelled — Order #${order.id.slice(-8).toUpperCase()}`,
                });
            }
        }

        await order.update({ orderStatus: 'Cancelled' });
        res.status(200).json({ message: 'Order cancelled successfully.', order });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createPaymentIntent,
    createOrder,
    getUserOrders,
    getOrderById,
    getAllOrders,
    getVendorOrders,
    updateOrderStatus,
    cancelOrder
};

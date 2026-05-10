const User = require('./User');
const Book = require('./Book');
const StockActivity = require('./StockActivity');
const Cart = require('./Cart');
const Order = require('./Order');
const Address = require('./Address');
const Settlement = require('./Settlement');
const Waitlist = require('./Waitlist');

const setupAssociations = () => {
    // User and Book
    User.hasMany(Book, { foreignKey: 'vendorId', as: 'books' });
    Book.belongsTo(User, { foreignKey: 'vendorId', as: 'vendor' });

    // Book and StockActivity
    Book.hasMany(StockActivity, { foreignKey: 'bookId', as: 'activities' });
    StockActivity.belongsTo(Book, { foreignKey: 'bookId', as: 'book' });

    // Order and Address
    Order.belongsTo(Address, { foreignKey: 'shippingAddressId', as: 'shippingAddress' });

    // Settlement and User
    User.hasMany(Settlement, { foreignKey: 'vendorId', as: 'settlements' });
    Settlement.belongsTo(User, { foreignKey: 'vendorId', as: 'vendor' });

    // Waitlist and Book
    Book.hasMany(Waitlist, { foreignKey: 'bookId', as: 'waitlistEntries' });
    Waitlist.belongsTo(Book, { foreignKey: 'bookId', as: 'book' });
};

module.exports = { setupAssociations };

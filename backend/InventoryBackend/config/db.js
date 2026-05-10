const sequelize = require('./database');
const { setupAssociations } = require('../models/associations');

const connectDB = async () => {
    try {
        await sequelize.authenticate();
        console.log('PostgreSQL Connected successfully.');
        
        // Setup relationships
        setupAssociations();
        
        // Sync models
        await sequelize.sync({ alter: true });
        console.log('Database synced.');
    } catch (error) {
        console.error('Unable to connect to PostgreSQL:', error.message);
        process.exit(1);
    }
};

module.exports = { connectDB, sequelize };

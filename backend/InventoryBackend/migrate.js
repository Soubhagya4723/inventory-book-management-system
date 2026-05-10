const { connectDB } = require('./config/db');
const { seedAdminUser } = require('./controllers/authController');

const runMigration = async () => {
    try {
        console.log('Connecting to PostgreSQL for migration...');
        await connectDB();
        
        // Seed Admin
        console.log('Seeding admin account...');
        await seedAdminUser();

        console.log('Migration completed successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Migration failed:', err.message);
        process.exit(1);
    }
};

runMigration();

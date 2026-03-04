import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { User } from '../users/user.entity';
import { UserRole } from '../users/enums/user-role.enum';

/**
 * Admin Seed Script
 *
 * Creates a default ADMIN user if one doesn't already exist.
 * Uses NestJS Standalone Application to leverage the same
 * configuration, modules, and database connection as the main app.
 *
 * Usage: npm run seed:admin
 */

const ADMIN_EMAIL = 'admin@example.com';
const ADMIN_PASSWORD = 'Admin123!';
const SALT_ROUNDS = 10;

async function bootstrap() {
    const logger = new Logger('AdminSeed');

    // Create a standalone NestJS app (no HTTP server)
    const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error', 'warn', 'log'],
    });

    try {
        const dataSource = app.get(DataSource);
        const userRepository = dataSource.getRepository(User);

        // Check if admin already exists
        const existingAdmin = await userRepository.findOne({
            where: { email: ADMIN_EMAIL },
        });

        if (existingAdmin) {
            if (existingAdmin.role === UserRole.ADMIN) {
                logger.log(`✅ Admin user already exists: ${ADMIN_EMAIL}`);
            } else {
                // User exists but is not admin — promote to admin
                existingAdmin.role = UserRole.ADMIN;
                await userRepository.save(existingAdmin);
                logger.log(`⬆️  User ${ADMIN_EMAIL} promoted to ADMIN role`);
            }
        } else {
            // Create new admin user
            const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, SALT_ROUNDS);

            const admin = userRepository.create({
                email: ADMIN_EMAIL,
                passwordHash,
                role: UserRole.ADMIN,
                isActive: true,
            });

            await userRepository.save(admin);
            logger.log(`🎉 Admin user created successfully!`);
        }

        logger.log(`📧 Email:    ${ADMIN_EMAIL}`);
        logger.log(`🔑 Password: ${ADMIN_PASSWORD}`);
        logger.warn(`⚠️  Change the default password after first login!`);
    } catch (error) {
        logger.error('❌ Failed to seed admin user:', error);
        process.exit(1);
    } finally {
        await app.close();
    }
}

bootstrap();

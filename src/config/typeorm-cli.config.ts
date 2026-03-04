import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';

dotenv.config();

/**
 * TypeORM CLI DataSource configuration.
 * Used by migration:generate, migration:run, and migration:revert commands.
 *
 * This is separate from the NestJS runtime config because the CLI
 * runs outside the NestJS DI container and needs a standalone DataSource.
 */
export default new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    entities: ['src/**/*.entity.ts'],
    migrations: ['src/migrations/*.ts'],
    synchronize: false, // CLI should never auto-sync
});

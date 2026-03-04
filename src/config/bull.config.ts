import { BullRootModuleOptions } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';

export const getBullConfig = (
    config: ConfigService,
): BullRootModuleOptions => ({
    connection: {
        host: config.get<string>('REDIS_HOST', 'localhost'),
        port: config.get<number>('REDIS_PORT', 6379),
    },
    defaultJobOptions: {
        removeOnComplete: true, // Keep DB clean, we track status in Postgres
        removeOnFail: false, // Keep failed jobs for DLQ/Retry analysis
        attempts: 3, // Retry up to 3 times
        backoff: {
            type: 'exponential',
            delay: 1000, // 1s, then 2s, then 4s...
        },
    },
});

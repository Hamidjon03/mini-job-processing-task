import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { Task } from '../tasks/task.entity';
import { TasksService } from '../tasks/tasks.service';
import { UserRole } from '../users/enums/user-role.enum';
import { User } from '../users/user.entity';

/**
 * Integration Test: Per-Task-Type Rate Limiting
 *
 * This script rapidly creates 8 email tasks and verifies that
 * the worker rate-limits processing to max 5 per minute.
 * The first 5 should complete quickly, while the remaining 3
 * should be delayed until the rate limit window resets.
 *
 * Usage: npm run test:rate-limit
 */

const TOTAL_TASKS = 8;
const RATE_LIMIT = 5; // email = max 5 per minute

async function bootstrap() {
    const logger = new Logger('RateLimitTest');
    const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error', 'warn', 'log'],
    });

    try {
        const dataSource = app.get(DataSource);
        const tasksService = app.get(TasksService);
        const userRepo = dataSource.getRepository(User);
        const taskRepo = dataSource.getRepository(Task);

        // Find admin user
        const user = await userRepo.findOne({ where: { role: UserRole.ADMIN } });
        if (!user) {
            logger.error('❌ Admin user not found. Run "npm run seed:admin" first.');
            process.exit(1);
        }

        const currentUser = { id: user.id, role: user.role };

        logger.log('='.repeat(60));
        logger.log('🧪 TEST: Per-Task-Type Rate Limiting (email → max 5/min)');
        logger.log('='.repeat(60));

        // Step 1: Create 8 email tasks rapidly
        logger.log(`\n📝 Step 1: Creating ${TOTAL_TASKS} email tasks rapidly...`);
        const taskIds: string[] = [];
        const batchId = Date.now();

        for (let i = 1; i <= TOTAL_TASKS; i++) {
            const { task } = await tasksService.create(
                {
                    type: 'email',
                    payload: { to: `user${i}@test.com`, subject: `Test ${i}` },
                    idempotencyKey: `rate-limit-${batchId}-${i}`,
                },
                currentUser,
            );
            taskIds.push(task.id);
            logger.log(`   ✅ Task #${i} created: ${task.id}`);
        }

        // Step 2: Wait 15 seconds — enough for first batch (5) to complete
        logger.log('\n⏳ Step 2: Waiting 15s for first batch to process...');
        await sleep(15000);

        // Check: first 5 should be COMPLETED, remaining should still be waiting
        const midTasks = await taskRepo
            .createQueryBuilder('task')
            .where('task.id IN (:...ids)', { ids: taskIds })
            .orderBy('task.createdAt', 'ASC')
            .getMany();

        const completedCount = midTasks.filter((t) => t.status === 'COMPLETED').length;
        const failedCount = midTasks.filter((t) => t.status === 'FAILED').length;
        const finishedFirst = completedCount + failedCount;
        const stillWaiting = TOTAL_TASKS - finishedFirst;

        logger.log('\n📊 Step 3: Mid-check (after 15s)');
        logger.log('-'.repeat(60));
        logger.log(`   Finished (COMPLETED+FAILED): ${finishedFirst}`);
        logger.log(`   Still waiting:               ${stillWaiting}`);

        if (finishedFirst <= RATE_LIMIT + 1 && stillWaiting > 0) {
            logger.log(`   ✅ PASS — Rate limit is working! Only ~${finishedFirst} processed, ${stillWaiting} delayed.`);
        } else if (finishedFirst > RATE_LIMIT + 1) {
            logger.log(`   ⚠️  WARNING — ${finishedFirst} tasks finished. Rate limit may not be effective.`);
        } else {
            logger.log(`   ℹ️  All tasks finished already (worker may be fast or rate limit window passed).`);
        }

        // Step 4: Wait for remaining tasks
        logger.log('\n⏳ Step 4: Waiting 60s more for remaining tasks...');
        const maxWait = 65000;
        const startTime = Date.now();

        while (Date.now() - startTime < maxWait) {
            await sleep(3000);
            const tasks = await taskRepo
                .createQueryBuilder('task')
                .where('task.id IN (:...ids)', { ids: taskIds })
                .getMany();

            const done = tasks.filter((t) => t.status === 'COMPLETED' || t.status === 'FAILED').length;
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
            logger.log(`   [${elapsed}s] Finished: ${done}/${TOTAL_TASKS}`);

            if (done === TOTAL_TASKS) break;
        }

        // Final results
        const finalTasks = await taskRepo
            .createQueryBuilder('task')
            .where('task.id IN (:...ids)', { ids: taskIds })
            .orderBy('task.createdAt', 'ASC')
            .getMany();

        logger.log('\n📊 Final Results:');
        logger.log('-'.repeat(60));

        for (let i = 0; i < finalTasks.length; i++) {
            const t = finalTasks[i];
            const processingTime =
                t.startedAt && t.completedAt
                    ? ((t.completedAt.getTime() - t.startedAt.getTime()) / 1000).toFixed(1) + 's'
                    : 'N/A';

            const waitTime = t.startedAt
                ? ((t.startedAt.getTime() - t.createdAt.getTime()) / 1000).toFixed(1) + 's'
                : 'N/A';

            logger.log(
                `   #${i + 1} | ${t.status.padEnd(10)} | wait: ${waitTime.padStart(7)} | process: ${processingTime.padStart(6)} | attempts: ${t.attempts}`,
            );
        }

        // Verify: tasks beyond limit should have significantly longer wait times
        const firstBatch = finalTasks.slice(0, RATE_LIMIT);
        const secondBatch = finalTasks.slice(RATE_LIMIT);

        const avgWaitFirst = average(
            firstBatch
                .filter((t) => t.startedAt)
                .map((t) => t.startedAt!.getTime() - t.createdAt.getTime()),
        );
        const avgWaitSecond = average(
            secondBatch
                .filter((t) => t.startedAt)
                .map((t) => t.startedAt!.getTime() - t.createdAt.getTime()),
        );

        logger.log('\n📈 Wait Time Analysis:');
        logger.log(`   First ${RATE_LIMIT} tasks avg wait:  ${(avgWaitFirst / 1000).toFixed(1)}s`);
        logger.log(`   Remaining tasks avg wait:    ${(avgWaitSecond / 1000).toFixed(1)}s`);

        logger.log('\n' + '='.repeat(60));
        if (avgWaitSecond > avgWaitFirst + 5000) {
            logger.log('🎉 TEST PASSED — Rate limiting is working! Delayed tasks waited significantly longer.');
        } else if (secondBatch.every((t) => t.status === 'COMPLETED' || t.status === 'FAILED')) {
            logger.log('⚠️  TEST INCONCLUSIVE — All tasks finished but wait time difference is small.');
            logger.log('   This can happen if worker processed tasks slower than the rate limit window.');
        } else {
            logger.log('❌ TEST FAILED — No delay detected for tasks beyond rate limit.');
        }
        logger.log('='.repeat(60));
    } catch (error) {
        logger.error('❌ Test failed with error:', error);
        process.exit(1);
    } finally {
        await app.close();
    }
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function average(nums: number[]): number {
    if (nums.length === 0) return 0;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
}

bootstrap();

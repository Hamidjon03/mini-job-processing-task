import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { Task } from '../tasks/task.entity';
import { TasksService } from '../tasks/tasks.service';
import { UserRole } from '../users/enums/user-role.enum';
import { User } from '../users/user.entity';

/**
 * Integration Test: Worker Retry & Dead Letter Queue (DLQ)
 *
 * This script creates multiple tasks, waits for the worker to process them,
 * and verifies that failed tasks are retried up to 3 times before being
 * moved to the DLQ (status = FAILED).
 *
 * Since the mock service has a ~25% failure rate, we create 10 tasks
 * to statistically guarantee at least one failure.
 *
 * Usage: npm run test:retry
 */

const POLL_INTERVAL_MS = 2000;
const MAX_WAIT_MS = 90000; // 1.5 minutes max wait
const TOTAL_TASKS = 20;

async function bootstrap() {
    const logger = new Logger('RetryTest');
    const app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error', 'warn', 'log'],
    });

    try {
        const dataSource = app.get(DataSource);
        const tasksService = app.get(TasksService);
        const userRepo = dataSource.getRepository(User);
        const taskRepo = dataSource.getRepository(Task);

        // Find or use existing user
        let user = await userRepo.findOne({ where: { role: UserRole.ADMIN } });
        if (!user) {
            logger.error('❌ Admin user not found. Run "npm run seed:admin" first.');
            process.exit(1);
        }

        const currentUser = { id: user.id, role: user.role };

        logger.log('='.repeat(60));
        logger.log('🧪 TEST: Worker Retry & DLQ');
        logger.log('='.repeat(60));

        // Step 1: Create 10 tasks
        logger.log(`\n📝 Step 1: Creating ${TOTAL_TASKS} tasks...`);
        const createdTasks: Task[] = [];

        for (let i = 1; i <= TOTAL_TASKS; i++) {
            const key = `retry-test-${Date.now()}-${i}`;
            const { task } = await tasksService.create(
                {
                    type: 'notification', // Use a type with no strict rate limit (defaults to 100/min)
                    payload: { testIndex: i },
                    idempotencyKey: key,
                },
                currentUser,
            );
            createdTasks.push(task);
            logger.log(`   ✅ Task #${i} created: ${task.id}`);
        }

        // Step 2: Wait for all tasks to finish (COMPLETED or FAILED)
        logger.log(`\n⏳ Step 2: Waiting for worker to process all tasks (max ${MAX_WAIT_MS / 1000}s)...`);

        const taskIds = createdTasks.map((t) => t.id);
        const startTime = Date.now();
        let allDone = false;

        while (!allDone && Date.now() - startTime < MAX_WAIT_MS) {
            await sleep(POLL_INTERVAL_MS);

            const tasks = await taskRepo
                .createQueryBuilder('task')
                .where('task.id IN (:...ids)', { ids: taskIds })
                .getMany();

            const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
            const failed = tasks.filter((t) => t.status === 'FAILED').length;
            const processing = tasks.filter((t) => t.status === 'PROCESSING').length;
            const pending = tasks.filter((t) => t.status === 'PENDING').length;

            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            logger.log(
                `   [${elapsed}s] PENDING: ${pending} | PROCESSING: ${processing} | COMPLETED: ${completed} | FAILED: ${failed}`,
            );

            if (completed + failed === TOTAL_TASKS) {
                allDone = true;
            }
        }

        // Step 3: Analyze results
        logger.log('\n📊 Step 3: Results');
        logger.log('-'.repeat(60));

        const finalTasks = await taskRepo
            .createQueryBuilder('task')
            .where('task.id IN (:...ids)', { ids: taskIds })
            .getMany();

        const completedTasks = finalTasks.filter((t) => t.status === 'COMPLETED');
        const failedTasks = finalTasks.filter((t) => t.status === 'FAILED');

        logger.log(`   ✅ COMPLETED: ${completedTasks.length}/${TOTAL_TASKS}`);
        logger.log(`   ❌ FAILED:    ${failedTasks.length}/${TOTAL_TASKS}`);

        // Verify retry behavior
        if (failedTasks.length > 0) {
            logger.log('\n🔍 Failed Task Details (DLQ):');
            for (const t of failedTasks) {
                logger.log(`   Task ${t.id}:`);
                logger.log(`     attempts:  ${t.attempts}`);
                logger.log(`     lastError: ${t.lastError}`);

                // Verify: attempts should be 3 (max retries)
                if (t.attempts >= 3) {
                    logger.log(`     ✅ PASS — Reached max retries (${t.attempts})`);
                } else {
                    logger.log(`     ⚠️  WARNING — Only ${t.attempts} attempts (expected 3)`);
                }

                // Verify: lastError should mention DLQ
                if (t.lastError?.includes('DLQ')) {
                    logger.log(`     ✅ PASS — Marked as DLQ`);
                } else {
                    logger.log(`     ⚠️  WARNING — lastError doesn't mention DLQ`);
                }
            }
        } else {
            logger.log('\n⚠️  No tasks failed this run (all succeeded). This is possible with 75% success rate.');
            logger.log('   Re-run the test to get some failures, or increase TOTAL_TASKS.');
        }

        // Final summary
        logger.log('\n' + '='.repeat(60));
        if (failedTasks.length > 0 && failedTasks.every((t) => t.attempts >= 3)) {
            logger.log('🎉 TEST PASSED — Retry + DLQ working correctly!');
        } else if (failedTasks.length === 0) {
            logger.log('⚠️  TEST INCONCLUSIVE — No failures occurred. Re-run.');
        } else {
            logger.log('❌ TEST FAILED — Some tasks did not reach 3 attempts.');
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

bootstrap();

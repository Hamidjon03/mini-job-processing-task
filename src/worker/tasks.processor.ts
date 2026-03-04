import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { DelayedError, Job, Queue } from 'bullmq';
import { TasksService } from '../tasks/tasks.service';
import { MockService } from '../mock/mock.service';

@Processor('tasks-queue')
export class TasksProcessor extends WorkerHost {
    private readonly logger = new Logger(TasksProcessor.name);

    constructor(
        private readonly tasksService: TasksService,
        private readonly mockService: MockService,
        @InjectQueue('tasks-queue') private readonly tasksQueue: Queue,
    ) {
        super();
    }

    async process(job: Job<any, any, string>): Promise<any> {
        const { taskId, payload } = job.data;
        const taskType = job.name;

        // --- Per-Task-Type Rate Limiting via Redis Fixed Window ---
        const redis = await this.tasksQueue.client;
        const rateLimitKey = `ratelimit:${taskType}`;
        const limits: Record<string, number> = { email: 5, report: 2 };
        const maxPerMinute = limits[taskType] || 100; // Default 100 per min

        const count = await redis.incr(rateLimitKey);
        if (count === 1) {
            await redis.expire(rateLimitKey, 60); // Set 1 minute window
        }

        if (count > maxPerMinute) {
            const ttl = await redis.ttl(rateLimitKey);
            const delayMs = ttl > 0 ? ttl * 1000 : 60000;
            this.logger.warn(`Rate limit exceeded for task type "${taskType}". Delaying job for ${delayMs}ms.`);

            // Move job back to Delayed queue and throw DelayedError (Doesn't burn 'attempts' count)
            await job.moveToDelayed(Date.now() + delayMs, job.token);
            throw new DelayedError();
        }
        // -----------------------------------------------------------

        this.logger.log(`Processing job ${job.id} for task ${taskId} of type ${taskType}`);

        // Update status to PROCESSING
        await this.tasksService.startProcessing(taskId);

        try {
            // Execute mock background work
            await this.mockService.processTask(taskId, payload);

            // Mark as COMPLETED upon success
            await this.tasksService.completeTask(taskId);
            this.logger.log(`Job ${job.id} completed successfully`);
        } catch (error) {
            this.logger.error(`Job ${job.id} failed`, error instanceof Error ? error.stack : String(error));

            // We only increment attempts and log the error here.
            // We DO NOT set status to FAILED yet, because BullMQ will retry it.
            // A separate QueueEvents listener will mark it FAILED if it exhausts all retries (DLQ).
            await this.tasksService.recordAttempt(taskId, error instanceof Error ? error.message : 'Unknown error');

            // Re-throw to let BullMQ know the job failed (for retries/DLQ)
            throw error;
        }
    }
}

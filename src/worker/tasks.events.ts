import { OnQueueEvent, QueueEventsHost, QueueEventsListener } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { TasksService } from '../tasks/tasks.service';

@QueueEventsListener('tasks-queue')
export class TasksEventsListener extends QueueEventsHost {
    private readonly logger = new Logger(TasksEventsListener.name);

    constructor(private readonly tasksService: TasksService) {
        super();
    }

    @OnQueueEvent('failed')
    async onFailed(
        args: { jobId: string; failedReason: string; prev?: string }, // BullMQ failed event payload
    ) {
        this.logger.error(`Event: Job ${args.jobId} failed. Reason: ${args.failedReason}`);

        // The jobId in our payload is the idempotencyKey. 
        // We need to fetch the task to see how many attempts were made.
        // However, BullMQ event arguments do not contain exact `attemptsMade` count right here natively,
        // so we get the job directly or increment Postgres and check our DB counter.

        // Instead of querying BullMQ, we can rely on TasksService.
        const task = await this.tasksService.findByIdempotencyKey(args.jobId);

        // If it hit 3 attempts, it is permanently failed (DLQ).
        if (task && task.attempts >= 3) {
            this.logger.error(`Job ${args.jobId} has reached max retries and is moved to DLQ.`);
            await this.tasksService.markAsFailed(task.id, 'DLQ: Max retries exceeded. ' + args.failedReason);
        }
    }
}

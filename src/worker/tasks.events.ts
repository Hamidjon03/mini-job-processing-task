import { InjectQueue, OnQueueEvent, QueueEventsHost, QueueEventsListener } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { TasksService } from '../tasks/tasks.service';

@QueueEventsListener('tasks-queue')
export class TasksEventsListener extends QueueEventsHost {
    private readonly logger = new Logger(TasksEventsListener.name);

    constructor(
        private readonly tasksService: TasksService,
        @InjectQueue('tasks-queue') private readonly tasksQueue: Queue,
    ) {
        super();
    }

    @OnQueueEvent('failed')
    async onFailed(
        args: { jobId: string; failedReason: string; prev?: string },
    ) {
        this.logger.error(`Event: Job ${args.jobId} failed. Reason: ${args.failedReason}`);

        // Fetch the actual job from BullMQ to get taskId from job.data
        // This works for both original and reprocessed tasks (where jobId has a retry suffix)
        const job = await this.tasksQueue.getJob(args.jobId);

        if (!job) {
            this.logger.warn(`Job ${args.jobId} not found in queue — may have been removed.`);
            return;
        }

        const { taskId } = job.data;

        // BullMQ's attemptsMade is the authoritative retry count
        // When attemptsMade >= configured attempts (3), the job is permanently failed
        if (job.attemptsMade >= 3) {
            this.logger.error(`Task ${taskId} (Job ${args.jobId}) has reached max retries — moved to DLQ.`);
            await this.tasksService.markAsFailed(taskId, 'DLQ: Max retries exceeded. ' + args.failedReason);
        }
    }
}

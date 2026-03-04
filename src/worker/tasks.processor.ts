import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { TasksService } from '../tasks/tasks.service';
import { MockService } from './mock.service';

@Processor('tasks-queue')
export class TasksProcessor extends WorkerHost {
    private readonly logger = new Logger(TasksProcessor.name);

    constructor(
        private readonly tasksService: TasksService,
        private readonly mockService: MockService,
    ) {
        super();
    }

    async process(job: Job<any, any, string>): Promise<any> {
        const { taskId, payload } = job.data;
        this.logger.log(`Processing job ${job.id} for task ${taskId} of type ${job.name}`);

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

            // Update status to FAILED and record error message
            await this.tasksService.failTask(taskId, error instanceof Error ? error.message : 'Unknown error');

            // Re-throw to let BullMQ know the job failed (for retries/DLQ)
            throw error;
        }
    }
}
